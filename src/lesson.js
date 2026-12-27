import { z } from 'zod';
import { actionTargets, mouthTargets } from './relight-copies.js';
import { wordTimes, mouthKeys } from './timing.js';

const seconds = z.number().min(0).max(90);
const label = z
  .string()
  .trim()
  .min(1)
  .max(180)
  .regex(/^[^\x00-\x1f\ufffe\uffff]+$/u);
const color = z.string().regex(/^#[a-f\d]{6}$/i);
const coord = z.number().min(0).max(3840);
const id = z.string().regex(/^[a-zA-Z_][\w.-]*$/);
const speaker = z.strictObject({
  x: coord.optional(),
  y: coord.optional(),
  align: z.enum(['left', 'center', 'right']).default('center'),
  width: coord.min(1).optional(),
  size: coord.min(1).optional(),
  tail: z.union([z.tuple([coord, coord]), id]).optional(),
  mouth: id.optional(),
  rest: id.optional(),
  name: label.max(24).optional(),
  accent: color.default('#cf4169'),
  ink: color.default('#28231f'),
  border: color.default('#dfd6c3'),
  separator: z.enum([' ', '']).default(' '),
  mode: z.enum(['highlight', 'reveal']).default('highlight'),
});
const word = z.strictObject({
  text: label,
  reading: label.optional(),
  color: color.optional(),
  gloss: label.optional(),
  breakBefore: z.boolean().optional(),
});
export const lessonSchema = z.strictObject({
  hold: z.number().min(0).max(5).default(0.25),
  panel: z.boolean().optional(),
  speakers: z.array(speaker).min(1).max(32).prefault([{}]),
  lines: z
    .array(
      z.strictObject({
        speaker: z.number().int().nonnegative().default(0),
        cue: z.number().int().nonnegative().optional(),
        start: seconds.optional(),
        end: seconds.optional(),
        text: label.optional(),
        words: z.array(word).min(1).max(48).optional(),
        translation: label.optional(),
        actions: z
          .array(
            z.strictObject({
              id,
              word: z.number().int().nonnegative().optional(),
              offset: z.number().min(-90).max(90).default(0),
            }),
          )
          .max(32)
          .optional(),
        times: z.array(seconds.nullable()).min(1).max(48).optional(),
      }),
    )
    .min(1)
    .max(160),
});

function tokens(line) {
  return line.words ?? line.text.split(/\s+/u).map((text) => ({ text }));
}

const plain = (text) => text.toLowerCase().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');

// The run of translation words that a taught word means, as [from, to), or null.
function glossed(translation, gloss) {
  const all = (translation ?? '').split(/\s+/u).map(plain),
    want = gloss.split(/\s+/u).map(plain);
  const from = all.findIndex((_, i) => want.every((w, j) => all[i + j] === w));
  return from < 0 ? null : [from, from + want.length];
}

function voice(scene, line) {
  if (line.cue != null) return line.cue;
  const indices = scene.audio.flatMap((a, i) => (['speech', 'file'].includes(a.type) ? [i] : []));
  return indices.length === 1 ? indices[0] : undefined;
}

export function checkLesson(scene, art) {
  if (!scene.lesson) return;
  if (scene.captions.length || scene.audio.some((a) => a.caption))
    throw Error('Lesson lines already provide subtitles. Remove separate captions.');
  const targets = new Set();
  let previous = 0,
    count = 0;
  for (const [i, line] of scene.lesson.lines.entries()) {
    const fail = (reason) => {
      throw Error('Lesson line ' + i + ': ' + reason);
    };
    const style = scene.lesson.speakers[line.speaker];
    if (!style) fail('unknown speaker.');
    if (!!line.text === !!line.words) fail('provide either text or words.');
    const words = tokens(line);
    for (const w of words) if (w.gloss && !glossed(line.translation, w.gloss)) fail('gloss is not in the translation: ' + w.gloss);
    if (words.length > 48 || (count += words.length) > 1600)
      fail('limit 48 words per line and 1600 per scene.');
    const cue = voice(scene, line);
    if (cue != null && !['speech', 'file'].includes(scene.audio[cue]?.type))
      fail('expected a speech or file cue.');
    if (style.mouth && cue == null) fail('mouth animation needs a voice cue.');
    if (line.start == null && line.end == null) {
      if (cue == null) fail('give start and end or a voice cue.');
    } else {
      if (!(line.start >= previous && line.end > line.start && line.end <= scene.duration))
        fail('give ordered, nonoverlapping start and end times inside the scene.');
      previous = line.end;
    }
    for (const action of line.actions ?? []) {
      if (action.word >= words.length) fail('unknown word index.');
      const animation = art.animations.get(action.id);
      if (!animation || animation.hasAttribute('end') || targets.has(action.id))
        fail('use a unique animation id without an absolute end: ' + action.id);
      targets.add(action.id);
    }
    if (line.times) {
      if (line.times.length !== words.length || line.start == null)
        fail('give one onset or null per word inside an explicit line interval.');
      let at = line.start,
        index = 0;
      for (const [j, t] of [...line.times, line.end].entries()) {
        if (t == null) continue;
        if (t - at < (j - index) * 1e-6) fail('word times must increase within the line.');
        at = t;
        index = j;
      }
    }
  }
  for (const s of scene.lesson.speakers) {
    const group = art.groups.get(s.mouth);
    if (s.mouth && (!group?.hidden || group.transformed))
      throw Error('Use a hidden, untransformed <g display="none"> for mouth #' + s.mouth);
    if (s.rest && (!s.mouth || !art.groups.has(s.rest) || art.groups.get(s.rest).hidden))
      throw Error('Use a visible <g> and a mouth for resting mouth #' + s.rest);
    if (typeof s.tail === 'string' && !art.groups.has(s.tail))
      throw Error('Missing lesson tail group #' + s.tail);
    if (Array.isArray(s.tail) && (s.tail[0] > art.w || s.tail[1] > art.h))
      throw Error('Lesson tail is outside the artboard.');
  }
}

// Preserve good estimates between corrections. Move only onsets that cross a fixed boundary.
function lineTimes(line, track) {
  const { words, start, end, times } = line;
  if (times?.every((t) => t != null)) return times;
  const result = wordTimes(
    words.map((w) => w.text),
    start,
    end,
    track,
  );
  if (!times) return result;
  let left = -1;
  for (const [right, limit] of [...times, end].entries()) {
    if (limit == null) continue;
    const from = left < 0 ? start : times[left];
    const gap = Math.min(0.01, (limit - from) / (right - left));
    for (let j = left + 1; j < right; j++) {
      const earliest = j === 0 ? start : result[j - 1] + gap;
      result[j] = Math.min(limit - (right - j) * gap, Math.max(earliest, result[j]));
    }
    if (right < times.length) result[right] = limit;
    left = right;
  }
  return result;
}

export function resolveLesson(scene, tracks, spoken) {
  const lines = scene.lesson.lines.map((line) => {
    const style = scene.lesson.speakers[line.speaker],
      words = tokens(line);
    const text = words.map((w) => w.text).join(style.separator);
    return { ...line, text, words, style, cue: voice(scene, line) };
  });
  // Consecutive untimed lines may share one recording. Divide its audible span once.
  for (let i = 0; i < lines.length;) {
    const first = lines[i],
      track = tracks[first.cue];
    let j = i + 1;
    if (first.start == null) {
      while (j < lines.length && lines[j].cue === first.cue && lines[j].start == null) j++;
      const { start, end } = spoken.find((s) => s.cue === first.cue);
      const onsets = wordTimes(
        lines.slice(i, j).flatMap((l) => l.words.map((w) => w.text)),
        start,
        end,
        track,
      );
      let k = 0;
      for (const line of lines.slice(i, j)) {
        line.start = k ? onsets[k] : start;
        line.times = onsets.slice(k, k + line.words.length);
        k += line.words.length;
        line.end = onsets[k] ?? end;
      }
    } else {
      first.times = lineTimes(first, track);
    }
    if (i && first.start < lines[i - 1].end) throw Error('Lesson line ' + i + ' overlaps the previous line.');
    i = j;
  }
  for (const [i, line] of lines.entries()) {
    if (scene.lesson.lines[i].end == null) {
      line.voiceEnd = line.end;
      line.end = Math.min(line.end + scene.lesson.hold, lines[i + 1]?.start ?? scene.duration);
    }
  }
  return lines;
}

export function bindActions(art, lines, duration) {
  let changed = false;
  for (const line of lines) {
    for (const { id, word, offset } of line.actions ?? []) {
      const begin = (word == null ? line.start : line.times[word]) + offset;
      if (begin < 0 || begin >= duration) throw Error('Lesson action #' + id + ' starts outside the scene.');
      for (const anim of actionTargets(art, id)) {
        if (anim && !anim.hasAttribute('end')) anim.setAttribute('begin', time(begin));
      }
      changed = true;
    }
  }
  if (changed) art.body = art.serialize();
}

const family = 'Arial, PingFang SC, Heiti SC, Noto Sans Ethiopic, sans-serif';

// Use the same browser and fonts that draw the final frames. No authored markup runs here.
async function measure(page, lines) {
  const content = new Set(['i i', 'ii']);
  for (const line of lines) {
    if (line.style.name) content.add(line.style.name);
    for (const w of line.words) {
      content.add(w.text);
      if (w.reading) content.add(w.reading);
    }
    if (line.translation) for (const w of line.translation.split(/\s+/u)) content.add(w);
  }
  const anchors = lines.map(({ start, end, style }) =>
    typeof style.tail === 'string' ? { start, end, id: style.tail } : null,
  );
  return page.evaluate(
    ({ family, strings, anchors }) => {
      const svg = document.documentElement;
      const text = svg.appendChild(document.createElementNS(svg.namespaceURI, 'text'));
      text.setAttribute('font-family', family);
      text.setAttribute('font-size', '100');
      text.setAttribute('font-weight', '700');
      const widths = strings.map((s) => {
        text.textContent = s;
        return [s, text.getComputedTextLength() / 100];
      });
      text.remove();
      const paths = anchors.map((anchor) => {
        if (!anchor) return null;
        const { start, end, id } = anchor,
          node = document.getElementById(id);
        const count = Math.ceil((end - start) * 12);
        return Array.from({ length: count + 1 }, (_, i) => {
          svg.setCurrentTime(start + ((end - start) * i) / count);
          const { e, f } = node.getCTM();
          if (!Number.isFinite(e + f)) throw Error('Invalid lesson tail position for #' + id);
          return [e, f];
        });
      });
      return { widths, paths };
    },
    { family, strings: [...content], anchors },
  );
}

function wrap(items, limit, gap) {
  const rows = [];
  for (const item of items) {
    let row = rows.at(-1);
    if (!row || item.breakBefore || row.width + gap + item.width > limit) {
      row = { width: 0, items: [] };
      rows.push(row);
    }
    row.width += (row.items.length ? gap : 0) + item.width;
    row.items.push(item);
  }
  return rows;
}

function layout(line, { w, h }, widths) {
  const s = line.style,
    align = { left: 0, center: 0.5, right: 1 }[s.align];
  const x = s.x ?? (0.05 + align * 0.9) * w;
  const available = Math.min(
    s.width ?? 0.9 * w,
    align ? x / align : w,
    align < 1 ? (w - x) / (1 - align) : w,
  );
  const desired = s.size ?? Math.min(w * 0.062, h * 0.075);
  const space = widths.get('i i') - widths.get('ii');
  const gap = s.separator ? space : 0.12;
  const words = line.words.map((word, i) => ({
    ...word,
    at: line.times[i],
    until: line.times[i + 1] ?? line.end,
    width: Math.max(widths.get(word.text), word.reading ? widths.get(word.reading) * 0.54 : 0),
  }));
  const taught = line.words.flatMap((w) => (w.gloss && w.color ? [[...glossed(line.translation, w.gloss), w.color]] : []));
  const translation =
    line.translation?.split(/\s+/u).map((text, i) => ({
      text,
      width: widths.get(text) * 0.6,
      color: taught.find(([from, to]) => i >= from && i < to)?.[2],
    })) ?? [];
  const reading = words.some((word) => word.reading);
  const pad = s.tail ? 0.48 : 0.85;
  const size = Math.min(
    desired,
    available / (2 * pad + Math.max(...words.concat(translation).map((i) => i.width))),
  );
  const limit = available / size - 2 * pad;
  const rows = wrap(words, limit, gap),
    sub = wrap(translation, limit, space * 0.6);
  const badge = s.name ? widths.get(s.name) * 0.5 + 0.7 : 0;
  const width = Math.max(s.tail ? 2 : 0, badge && badge + 0.8, Math.max(...rows.concat(sub).map((r) => r.width)) + 2 * pad);
  const step = reading ? 1.83 : 1.2;
  const height = rows.length * step + sub.length * 0.78 + (s.tail ? 0.92 : 1.13);
  const y = s.y ?? Math.max(0.05 * h, 0.91 * h - height * size);
  if (
    (badge && y < 0.4 * size) ||
    size < desired * 0.65 ||
    width * size > available + 1e-6 ||
    y + height * size > h ||
    rows.length > 3 ||
    sub.length > 3
  )
    throw Error(
      'Lesson at ' + line.start + 's does not fit. Split the line or adjust the speaker position or width.',
    );
  return { x: x - width * size * align, y, width, height, size, rows, sub, step, gap, badge };
}

const round = (n) => +n.toFixed(6);
const time = (n) => n.toFixed(6) + 's';

function panel(line, box, escape, path) {
  const { x, y, width, height, size, rows, sub, step, gap, badge } = box;
  const { style: s, start, end } = line;
  const fade = Math.min(0.065, (end - start) / 3);
  const parts = [
    `<g transform="translate(${round(x)} ${round(y)}) scale(${round(size)})" font-family="${family}" text-anchor="middle" font-weight="700" opacity="0">`,
    `<animate attributeName="opacity" begin="${time(start)}" dur="${time(end - start)}" values="0;1;1;0" keyTimes="0;${fade / (end - start)};${1 - fade / (end - start)};1"/>`,
    `<g><animateTransform attributeName="transform" type="translate" begin="${time(start)}" dur="${time(fade * 1.7)}" values="0 0.25;0 0"/>`,
  ];
  const outline = `stroke="${s.border}" stroke-width="${s.tail ? 0.13 : 0.05}"`;
  const tail = (stroke) => {
    if (!s.tail) return '';
    const shapes = (path ?? [s.tail]).map(([px, py]) => {
      const tx = (px - x) / size,
        ty = (py - y) / size;
      if ((tx < 0 || tx > width) && ty > -0.5 && ty < height + 0.5) {
        const side = tx < 0 ? 0.13 : width - 0.13;
        const cy = Math.max(1, Math.min(height - 1, ty));
        return `M${round(side)} ${round(cy - 0.5)}L${round(tx)} ${round(ty)}L${round(side)} ${round(cy + 0.5)}`;
      }
      const base = Math.max(0.95, Math.min(width - 0.95, tx));
      const edge = ty < height / 2 ? 0.13 : height - 0.13;
      return `M${round(base - 0.5)} ${round(edge)}L${round(tx)} ${round(ty)}L${round(base + 0.5)} ${round(edge)}`;
    });
    const animation = path
      ? `<animate attributeName="d" begin="${time(start)}" dur="${time(end - start)}" values="${shapes.join(';')}"/>`
      : '';
    return `<path d="${shapes[0]}" fill="#fffefb" ${stroke} stroke-linejoin="round">${animation}</path>`;
  };
  parts.push(
    tail(outline),
    `<rect width="${width}" height="${height}" rx="0.68" fill="#fffefb" ${outline}/>`,
    tail(''),
  );
  if (badge)
    parts.push(
      `<rect x="0.4" y="-0.4" width="${round(badge)}" height="0.8" rx="0.4" fill="${s.accent}"/>`,
      `<text x="${round(0.4 + badge / 2)}" y="0.18" font-size="0.5" fill="#fffefb">${escape(s.name)}</text>`,
    );
  for (const [i, row] of rows.entries()) {
    let left = (width - row.width) / 2;
    const baseline = (i + 1) * step + (s.tail ? 0.14 : 0.32);
    for (const word of row.items) {
      const cx = left + word.width / 2;
      const color = word.color || s.ink;
      const show = s.mode === 'reveal';
      parts.push(
        show
          ? `<g fill="${color}" opacity="0.23"><animate attributeName="opacity" from="0.23" to="1" begin="${time(word.at)}" dur="${time(Math.min(0.067, word.until - word.at))}" fill="freeze"/>`
          : `<g fill="#b9b1a6"><set attributeName="fill" to="${s.accent}" begin="${time(word.at)}" end="${time(word.until)}"/><set attributeName="fill" to="${color}" begin="${time(word.until)}"/>`,
      );
      if (word.reading)
        parts.push(`<text x="${cx}" y="${baseline - 1.08}" font-size="0.54">${escape(word.reading)}</text>`);
      parts.push(`<text x="${cx}" y="${baseline}" font-size="1">${escape(word.text)}</text></g>`);
      left += word.width + gap;
    }
  }
  for (const [i, row] of sub.entries()) {
    const cy = rows.length * step + (s.tail ? 1 : 1.18) + i * 0.78;
    parts.push(
      `<text x="${width / 2}" y="${cy}" font-size="0.6" fill="#464244">${row.items
        .map((w, j) => (j ? ' ' : '') + (w.color ? `<tspan fill="${w.color}">${escape(w.text)}</tspan>` : escape(w.text)))
        .join('')}</text>`,
    );
  }
  return parts.join('') + '</g></g>';
}

function speaking({ start, end: stop, voiceEnd, style }, track, art) {
  let keys = mouthKeys(start, voiceEnd ?? stop, track);
  // Hand the face back to its expression once the voice stops, even while the caption stays up.
  if (track && style.rest) keys = keys.slice(0, keys.findLastIndex(([, v]) => v > 0) + 2);
  const end = keys.at(-1)[0];
  // Nothing else draws the lips while a resting mouth is hidden, so a closed mouth stays a visible line.
  const shut = style.rest ? 0.18 : 0.04;
  const values = keys.map(([, v]) => round(0.65 + 0.45 * v) + ' ' + round(shut + (1.04 - shut) * v)).join(';');
  const times = keys.map(([t]) => round((t - start) / (end - start))).join(';');
  const during = `begin="${time(start)}" dur="${time(end - start)}"`;
  return mouthTargets(art, style)
    .map(({ mouth, rest }) => {
      const target = `href="#${mouth}" ${during}`;
      return (
        (rest ? `<set href="#${rest}" ${during} attributeName="display" to="none"/>` : '') +
        `<set ${target} attributeName="display" to="inline"/>` +
        `<animateTransform ${target} attributeName="transform" type="scale" values="${values}" keyTimes="${times}"/>`
      );
    })
    .join('');
}

export async function lessonSvg(page, lines, art, tracks, escape) {
  const metrics = page && (await measure(page, lines));
  const widths = metrics && new Map(metrics.widths);
  return lines
    .map((line, i) => {
      const mouth = line.style.mouth ? speaking(line, tracks[line.cue], art) : '';
      if (!metrics) return mouth;
      return mouth + panel(line, layout(line, art, widths), escape, metrics.paths[i]);
    })
    .join('');
}
