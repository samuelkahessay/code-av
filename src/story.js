// A shot list timed to the voice. Each shot is drawn after its lines are measured, so action can follow the words.
import { camera, drawn, el, measured, scene } from './kit.js';
import { styleName, styleOf, within } from './style.js';
import { MASTER_RATE, voiced } from './audio.js';
import { wordTimes } from './timing.js';

const seconds = (value, name) => {
  if (!Number.isFinite(value) || value < 0 || value > 90) throw Error('Give ' + name + ' as 0 to 90 seconds.');
  return value;
};

// Where each word starts inside its clip, from authored onsets or from the pauses in the recording.
function lineOf(turn, track) {
  const { audio, seconds: length, onsets, who, off, after, text, words, translation, ...extra } = turn;
  if (Object.keys(extra).length) throw Error('Unknown turn field ' + Object.keys(extra)[0]);
  if (!audio === !length) throw Error('Give each turn either an audio cue or a length in seconds.');
  const list = words ?? text?.split(/\s+/u).map((t) => ({ text: t }));
  if (!list?.length) throw Error('Give each turn text or words.');
  const [from, to] = track ? (voiced(track.data, MASTER_RATE) ?? []) : [0, seconds(length, 'a turn length')];
  if (from === undefined) throw Error('A turn has a silent recording.');
  const starts = onsets ?? wordTimes(list.map((w) => w.text), from, to, track && { cue: { at: 0 }, data: track.data });
  if (starts.length !== list.length) throw Error('Give one onset per word.');
  return { who, off, after, translation, words: list, from, to, starts: starts.map((t) => Math.max(from, t)), clip: track ? track.data.length / MASTER_RATE : to };
}

// Sounds under a voice get quieter by the factor duck, and a sound near the end stops with the picture.
function settle(cues, lines, duck, duration) {
  return cues.flatMap((cue) => {
    if (cue.type !== 'tone' && cue.type !== 'noise') return [cue];
    const left = duration - cue.at;
    if (left < 0.04) return [];
    const kept = left < cue.duration ? { ...cue, duration: left, release: Math.min(cue.release ?? 0, left * 0.6) } : cue;
    const under = lines.some((l) => l.voiced && cue.at < l.end && cue.at + kept.duration > l.start);
    return [under ? { ...kept, volume: (kept.volume ?? 0.75) * duck } : kept];
  });
}

/**
 * Builds a scene from shots. speakers maps a name to its lesson speaker style, over the panel colours of the shot's style.
 * A shot has turns, lead (seconds before its first line), gap, hold (reaction time after the last line), and draw.
 * draw(shot) returns { body, camera, audio }. shot has start, end, light, id(name), lines[i] with start, end and words[j],
 * and at(line, word, offset). Camera keyframes and cues use scene seconds.
 * audio is a list of cues, or a function of the finished duration that returns one. duck scales tones and noise under a voice.
 * light names the light of the whole story, and a shot's own light replaces it. finish grades each frame and lets
 * highlights bloom. Set it to false, on the story or on one shot, to leave the drawn colours alone.
 */
export function story({ size, shots, speakers = {}, lesson = {}, light = 'day', style = styleName(), finish = true, frame = true, gap = 0.35, lead = 0.35, hold = 0.6, duck = 0.35, defs, over, audio: bed = [], ...rest }) {
  if (!shots?.length) throw Error('Give at least one shot.');
  const turns = shots.flatMap((s) => s.turns ?? []);
  const tracks = measured(turns.flatMap((t) => (t.audio ? [t.audio] : [])));
  const audio = [],
    lines = [],
    styles = [],
    index = new Map();
  let clock = 0,
    used = 0;
  if (!(duck > 0 && duck <= 1)) throw Error('Give duck as a factor above 0, up to 1.');
  const cuts = shots.map((shot, n) => {
    const start = clock;
    let t = start + seconds(shot.lead ?? lead, 'lead');
    const said = (shot.turns ?? []).map((turn, i) => {
      const track = turn.audio && tracks[used++];
      const line = lineOf(turn, track);
      if (i) t += seconds(line.after ?? shot.gap ?? gap, 'gap');
      const at = t - line.from;
      if (at < 0) throw Error('Shot ' + n + ' needs a longer lead before its first voice.');
      const spokenAt = { who: line.who, voiced: !!track, start: t, end: t + line.to - line.from, words: line.starts.map((s) => t + (s - line.from)) };
      t = spokenAt.end;
      const seen = turn.audio && !line.off;
      const key = n + ' ' + line.who + ' ' + seen;
      if (!index.has(key)) {
        index.set(key, styles.length);
        const id = 's' + n + '-' + line.who;
        const own = Object.fromEntries(Object.entries(speakers[line.who] ?? {}).filter(([, v]) => v !== undefined));
        styles.push({ ...styleOf(shot.style ?? style).panel, ...own, ...(seen && { mouth: id + '-mouth', rest: id + '-rest' }) });
      }
      const item = { speaker: index.get(key), start: spokenAt.start, end: spokenAt.end, words: line.words, times: spokenAt.words };
      if (track) {
        item.cue = audio.length;
        audio.push({ ...turn.audio, at });
      }
      if (line.translation) item.translation = line.translation;
      lines.push(item);
      return spokenAt;
    });
    clock = t + seconds(shot.hold ?? hold, 'hold');
    if (!(clock > start)) throw Error('Shot ' + n + ' has no length. Give it a hold.');
    return { ...shot, n, start, end: clock, lines: said };
  });
  const keep = lesson.hold ?? 0.25;
  lines.forEach((line, i) => {
    const cut = cuts.find((c) => line.start < c.end);
    line.end = Math.min(line.end + keep, cut.end, lines[i + 1]?.start ?? clock);
  });
  const duration = Math.ceil(clock * 1000) / 1000;
  const extra = [...(typeof bed === 'function' ? bed(duration) : bed)];
  const body = cuts.map(({ n, draw, start, end, light: own = light, style: hand = style, finish: graded = finish, lines: said }) => {
    const view = within(hand, () => draw({
      start,
      end,
      span: [start, end],
      light: own,
      style: hand,
      lines: said,
      id: (name) => 's' + n + '-' + name,
      at: (line, word = 0, offset = 0) => said[line].words[word] + offset,
    }));
    extra.push(...(view.audio ?? []));
    const keys = view.camera?.map((k) => ({ ...k, t: k.t - start }));
    const picture = drawn(el('g', { filter: graded ? 'url(#grade)' : null }, keys ? camera(view.body, keys, { size, begin: start }) : view.body), own, hand);
    return el(
      'g',
      { display: n ? 'none' : 'inline' },
      n > 0 && el('set', { attributeName: 'display', to: 'inline', begin: start + 's', fill: 'freeze' }),
      n < cuts.length - 1 && el('set', { attributeName: 'display', to: 'none', begin: end + 's', fill: 'freeze' }),
      picture,
    );
  });
  const painted = (part) => drawn(part, light, style);
  return scene({
    ...rest,
    light,
    // Each part is already painted in its own style, so what carries no mark here is toy.
    style: 'toy',
    size,
    duration,
    defs: painted(defs),
    body: [body, frame && painted(() => styleOf(style).frame?.(size)), painted(over)],
    audio: [...audio, ...settle(extra, cuts.flatMap((c) => c.lines), duck, duration)],
    ...(lines.length ? { lesson: { ...lesson, hold: keep, speakers: styles, lines } } : {}),
  });
}
