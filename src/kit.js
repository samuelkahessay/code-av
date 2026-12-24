// Every function returns a string or a plain object. Only save() writes, and spoken() and dialogue() run say and ffmpeg.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { MASTER_RATE } from './audio.js';
import { esc, parseScene } from './scene.js';
import { report, sources, spoken as measure } from './media.js';
import { bind, surfaces } from './light.js';
import { styleName, within } from './style.js';

export { esc };

export function rng(seed) {
  return () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 2 ** 32;
}

export const many = (count, fn) => Array.from({ length: count }, (_, i) => fn(i)).join('');

const fmt = (v) =>
  Array.isArray(v)
    ? v.map(fmt).join(' ')
    : typeof v === 'number'
      ? String(Math.round(v * 1000) / 1000)
      : String(v);

const flat = (children) =>
  [children]
    .flat(Infinity)
    .filter((c) => c != null && c !== false)
    .join('');

// Children are markup from el(). Pass text content through esc().
export function el(tag, attrs = {}, ...children) {
  const head = Object.entries(attrs)
    .filter(([, v]) => v != null && v !== false)
    .map(([k, v]) => ' ' + k + '="' + esc(fmt(v)) + '"')
    .join('');
  const body = flat(children);
  return '<' + tag + head + (body ? '>' + body + '</' + tag + '>' : '/>');
}

const curves = {
  linear: null,
  in: ['.42 0 1 1'],
  out: ['0 0 .58 1'],
  inOut: ['.42 0 .58 1'],
  // Chromium rejects control points outside 0..1, so overshoot adds a keyframe past each target.
  overshoot: ['.2 .6 .4 1', '.45 0 .55 1'],
};
const PAST = 0.12;

// Timing for a number of steps, or for explicit keyTimes in 0..1.
export function ease(name, segments = 1) {
  if (!Object.hasOwn(curves, name)) throw Error('Unknown ease ' + name + '. Use ' + Object.keys(curves).join(', '));
  const curve = curves[name];
  let times =
    typeof segments === 'number' ? Array.from({ length: segments + 1 }, (_, i) => i / segments) : segments;
  if (name === 'overshoot')
    times = times.flatMap((t, i) => (i ? [times[i - 1] + (t - times[i - 1]) * 0.7, t] : [t]));
  return {
    calcMode: curve ? 'spline' : 'linear',
    // Three decimals would move a cue by up to 45 ms in a 90 second track.
    keyTimes: times.map((t) => String(+t.toFixed(6))).join(';'),
    keySplines:
      curve &&
      times
        .slice(1)
        .map((_, i) => curve[i % curve.length])
        .join(';'),
  };
}

function past(from, to) {
  const a = fmt(from)
      .split(/[\s,]+/)
      .map(Number),
    b = fmt(to)
      .split(/[\s,]+/)
      .map(Number);
  if (a.length !== b.length || [...a, ...b].some(Number.isNaN))
    throw Error('overshoot needs numeric values of equal length, got ' + fmt(from) + ' and ' + fmt(to));
  return b.map((v, i) => v + (v - a[i]) * PAST);
}

function timing(values, dur, { id, begin, repeat = 'indefinite', ease: name, keyTimes }) {
  let list = Array.isArray(values) ? values : String(values).split(';');
  const curve = name || keyTimes ? ease(name ?? 'linear', keyTimes ?? list.length - 1) : {};
  if (name === 'overshoot') list = list.flatMap((v, i) => (i ? [past(list[i - 1], v), v] : [v]));
  return {
    id,
    values: list.map(fmt).join(';'),
    dur: fmt(dur) + 's',
    begin: begin == null ? null : fmt(begin) + 's',
    ...curve,
    ...(repeat === 'freeze' ? { fill: 'freeze' } : { repeatCount: repeat }),
  };
}

// values is an array (items may be [x, y] pairs) or a ';' list. repeat is 'indefinite', 'freeze' or a count.
// id names the animation, so a lesson action can start it on a word.
export const animate = (attr, values, dur, opts = {}) =>
  el('animate', { attributeName: attr, ...timing(values, dur, opts) });

// Chromium turns the light off on art that sits at exactly 180 degrees, so a turn stops a hair short of it.
const shy = (turn) => {
  if (Array.isArray(turn)) return [shy(turn[0]), ...turn.slice(1)];
  return Math.abs(turn % 360) === 180 ? turn - 0.05 * Math.sign(turn) : turn;
};
export const move = (type, values, dur, opts = {}) =>
  el('animateTransform', {
    attributeName: 'transform',
    type,
    ...timing(type === 'rotate' && Array.isArray(values) ? values.map(shy) : values, dur, opts),
    additive: opts.additive && 'sum',
  });

// Attaches children at [x, y], turned angle degrees about that point. Draw children with the joint at 0 0.
// A move('rotate', degrees, ...) child replaces angle while it runs and keeps the attachment.
export const joint = ([x, y], angle, ...children) =>
  el(
    'g',
    { transform: 'translate(' + fmt([x, y]) + ')' },
    el('g', { transform: 'rotate(' + fmt(angle) + ')' }, ...children),
  );

// stops are [offset, color, opacity?]. Linear gradients run top to bottom unless attrs say otherwise.
export function gradient(id, stops, { radial, ...attrs } = {}) {
  return el(
    radial ? 'radialGradient' : 'linearGradient',
    { id, ...(radial ? {} : { x2: 0, y2: 1 }), ...attrs },
    stops.map(([offset, color, opacity]) =>
      el('stop', { offset, 'stop-color': color, 'stop-opacity': opacity }),
    ),
  );
}

const box = { x: 0, y: 0, width: 1, height: 1, 'color-interpolation-filters': 'sRGB' };
const noise = (frequency, octaves, seed, extra = {}, ...children) =>
  el(
    'feTurbulence',
    { type: 'fractalNoise', baseFrequency: frequency, numOctaves: octaves, seed, ...extra },
    ...children,
  );

// Each look returns a <filter>. Apply it with filter="url(#id)".
export const looks = {
  // amount 0 is invisible, 1 is heavy.
  grain(id, { amount = 0.5, frequency = 0.8, seed = 2 } = {}) {
    const c = amount / 3,
      row = [c, c, c, 0, 0.5 - amount / 2];
    return el(
      'filter',
      { id, ...box },
      noise(frequency, 2, seed),
      el('feColorMatrix', {
        type: 'matrix',
        values: [...row, ...row, ...row, 0, 0, 0, 0, 1],
        result: 'grain',
      }),
      el('feBlend', { in: 'grain', in2: 'SourceGraphic', mode: 'soft-light' }),
      el('feComposite', { in2: 'SourceGraphic', operator: 'in' }),
    );
  },
  // Raise cover for fewer, thinner clouds.
  clouds(
    id,
    { color = '#ffffff', frequency = [0.003, 0.012], octaves = 5, seed = 7, density = 3, cover = 0.48 } = {},
  ) {
    if (!/^#[\da-f]{6}$/i.test(color)) throw Error('clouds color must be #rrggbb, got ' + color);
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16) / 255);
    return el(
      'filter',
      { id, ...box },
      noise(frequency, octaves, seed),
      el('feColorMatrix', {
        type: 'matrix',
        values: [0, 0, 0, 0, r, 0, 0, 0, 0, g, 0, 0, 0, 0, b, density, 0, 0, 0, -density * cover],
      }),
      el('feComposite', { in2: 'SourceGraphic', operator: 'in' }),
    );
  },
  relief(
    id,
    {
      light = '#ffc9a0',
      azimuth = 335,
      elevation = 27,
      depth = 10,
      strength = 1.9,
      frequency = [0.011, 0.028],
      octaves = 4,
      seed = 11,
    } = {},
  ) {
    return el(
      'filter',
      { id, 'color-interpolation-filters': 'sRGB' },
      noise(frequency, octaves, seed, { result: 'bump' }),
      el(
        'feDiffuseLighting',
        {
          in: 'bump',
          surfaceScale: depth,
          diffuseConstant: strength,
          'lighting-color': light,
          result: 'lit',
        },
        el('feDistantLight', { azimuth, elevation }),
      ),
      el('feComposite', { in: 'lit', in2: 'SourceAlpha', operator: 'in', result: 'shade' }),
      el('feBlend', { in: 'SourceGraphic', in2: 'shade', mode: 'multiply' }),
    );
  },
  // drift is a loop length in seconds that makes the surface move.
  ripple(id, { frequency = [0.005, 0.1], octaves = 2, seed = 4, scale = 30, drift } = {}) {
    const [fx, fy = fx] = [frequency].flat();
    return el(
      'filter',
      { id, x: '-5%', y: '-5%', width: '110%', height: '110%' },
      noise(
        [fx, fy],
        octaves,
        seed,
        { result: 'waves' },
        drift &&
          animate(
            'baseFrequency',
            [
              [fx, fy],
              [fx * 1.04, fy * 1.08],
              [fx, fy],
            ],
            drift,
            { ease: 'inOut' },
          ),
      ),
      el('feDisplacementMap', {
        in: 'SourceGraphic',
        in2: 'waves',
        scale,
        xChannelSelector: 'R',
        yChannelSelector: 'G',
      }),
    );
  },
  glow(id, { blur = 10, strength = 1.5 } = {}) {
    return el(
      'filter',
      { id, x: '-50%', y: '-50%', width: '200%', height: '200%' },
      el('feGaussianBlur', { in: 'SourceGraphic', stdDeviation: blur }),
      el('feComponentTransfer', { result: 'bloom' }, el('feFuncA', { type: 'linear', slope: strength })),
      el('feMerge', {}, el('feMergeNode', { in: 'bloom' }), el('feMergeNode', { in: 'SourceGraphic' })),
    );
  },
};

// A layer at its own distance. The subject is at 1, scenery behind it is farther and what the lens looks past is nearer.
// camera() moves far planes less and near planes more. blur is how far out of focus the plane is, in units.
export const plane = (distance, body, { blur = 0 } = {}) => {
  if (!(distance > 0)) throw Error('A plane needs a distance above 0.');
  const markup = blur ? el('g', { filter: 'url(#veil-' + Math.round(blur * 10) + ')' }, body) : el('g', {}, body);
  return { distance, toString: () => markup };
};

// Pans and zooms about the artboard centre. keyframes are [{ t, x, y, zoom }] from t 0, x and y the point in view.
// body is markup, or a list that may hold planes.
export function camera(
  body,
  keyframes,
  { size: [w, h], ease: name = 'inOut', repeat = 'freeze', begin } = {},
) {
  const frames = keyframes.map(({ t, x = w / 2, y = h / 2, zoom = 1 }) => ({ t, x, y, zoom }));
  const dur = frames.at(-1).t;
  if (frames.length < 2 || frames[0].t !== 0 || !(dur > 0))
    throw Error('camera needs two or more keyframes from t 0.');
  const opts = { ease: name, keyTimes: frames.map((f) => f.t / dur), repeat, begin };
  const view = (distance, content) => {
    const seen = frames.map((f) => ({ x: w / 2 + (f.x - w / 2) / distance, y: h / 2 + (f.y - h / 2) / distance, zoom: 1 + (f.zoom - 1) / distance }));
    const [first] = seen;
    return el(
      'g',
      { transform: 'translate(' + fmt([w / 2, h / 2]) + ')' },
      el(
        'g',
        { transform: 'scale(' + fmt(first.zoom) + ')' },
        move(
          'scale',
          seen.map((f) => f.zoom),
          dur,
          opts,
        ),
        el(
          'g',
          { transform: 'translate(' + fmt([-first.x, -first.y]) + ')' },
          move(
            'translate',
            seen.map((f) => [-f.x, -f.y]),
            dur,
            opts,
          ),
          content,
        ),
      ),
    );
  };
  const runs = [];
  for (const part of [body].flat(Infinity)) {
    const distance = part?.distance ?? 1;
    if (runs.at(-1)?.distance === distance) runs.at(-1).content.push(part);
    else runs.push({ distance, content: [part] });
  }
  return runs.map(({ distance, content }) => view(distance, content)).join('');
}

// Moves each layer by shift × depth over dur seconds. Depth 0 stays still.
export function parallax(layers, { shift: [dx, dy = 0], dur, ...opts }) {
  return el(
    'g',
    {},
    layers.map(({ depth, body }) =>
      el(
        'g',
        {},
        move(
          'translate',
          [
            [0, 0],
            [dx * depth, dy * depth],
          ],
          dur,
          { repeat: 'freeze', ...opts },
        ),
        body,
      ),
    ),
  );
}

// Art under one light in one style. A function is called in that style, so the figures it draws take it too.
export const drawn = (part, light, style = styleName()) => within(style, () => bind(flat(typeof part === 'function' ? part() : part), light, style));

// light names how materials in the artwork are lit, and lights adds named lights of your own. style names the hand that
// draws. Pass body and defs as functions so the figures in them are drawn in that style too.
export function scene({ size: [w, h], defs, body, light, lights, style = styleName(), ...rest }) {
  const [art, own] = [body, defs].map((part) => drawn(part, light, style));
  const written = [own, ...surfaces(art + own, lights)].join('');
  const svg = el(
    'svg',
    { xmlns: 'http://www.w3.org/2000/svg', viewBox: fmt([0, 0, w, h]) },
    written && el('defs', {}, written),
    art,
  );
  return { ...rest, svg };
}

// The voiced span of each speech and file cue, as a render reports it, to time animation to the voice.
// Runs say and ffmpeg in a temporary folder. File cues read the audio folder.
export function spoken(audio) {
  return report(measure(decodeCues(audio)));
}

// Decodes cues once, so a caller can measure and place them. Returns the cue and its samples.
export function measured(audio) {
  return audio.length ? decodeCues(audio) : [];
}

function decodeCues(audio) {
  const { scene } = parseScene(JSON.stringify({ svg: '<svg viewBox="0 0 16 16"/>', duration: 90, audio }));
  const dir = mkdtempSync(join(tmpdir(), 'code-av-'));
  try {
    return sources(scene, dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// Measure full clips for sequencing. Captions use just the audible portion at render time.
export function dialogue(turns, { speakers, gap = 0.5, hold = gap, panel } = {}) {
  if (!turns.length || !Number.isFinite(gap) || gap < 0 || gap > 5)
    throw Error('Give at least one turn and a gap from 0 to 5 seconds.');
  const lines = turns.map(({ audio, ...line }, cue) => {
    if (!['speech', 'file'].includes(audio?.type) || audio.at != null || audio.caption ||
        line.cue != null || line.start != null || line.end != null || line.times != null)
      throw Error('Give each turn an untimed speech or file cue and lesson text.');
    if (!line.text && !line.words && audio.type === 'speech') line.text = audio.text;
    return { ...line, cue };
  });
  const tracks = decodeCues(turns.map((t) => t.audio));
  const pause = Math.round(gap * MASTER_RATE);
  let sample = pause;
  const audio = tracks.map(({ cue, data }) => {
    const at = sample / MASTER_RATE;
    sample += data.length + pause;
    return { ...cue, at };
  });
  const duration = sample / MASTER_RATE;
  if (duration > 90) throw Error('Dialogue exceeds 90 seconds. Split it into shorter scenes.');
  const lesson = { lines, speakers, hold };
  if (panel !== undefined) lesson.panel = panel;
  return { duration, audio, lesson };
}

// Validates like the renderer, then writes pretty JSON.
export function save(url, data) {
  parseScene(JSON.stringify(data));
  writeFileSync(url, JSON.stringify(data, null, 2) + '\n');
}
