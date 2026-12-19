// Word onsets and mouth openness for a spoken line, from text weights and, when given, the voice's loudness.
// Pure and deterministic: no recognizer, no external tools.
import { MASTER_RATE } from './audio.js';

const HOP = 0.01, // seconds per loudness frame
  RANGE_DB = 30, // loudness below the reference by more than this is silence
  FLOOR = 1e-9, // mean square below this is digital silence
  FILL = 0.1, // a silence shorter than this stays inside a word
  BLIP = 0.04, // a sound shorter than this is not speech
  MOUTH_RATE = 12;

function checkWindow(start, end) {
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end > 90 || start >= end)
    throw Error('Timing needs finite start < end inside 0..90 seconds.');
}

function checkTrack(track) {
  if (track == null) return null;
  if (!Number.isFinite(track.cue?.at) || !(track.data?.length >= 0))
    throw Error('A timing track needs cue.at seconds and sample data.');
  return track;
}

// Relative speaking time of a token. A Han, Hangul or Ethiopic character is a syllable, a kana a mora,
// a digit a short word and another letter about a third of a syllable. Combining marks add nothing.
function weight(token) {
  let units = 0;
  for (const ch of token) {
    if (!/[\p{L}\p{N}]/u.test(ch)) continue;
    if (/[\p{Script=Han}\p{Script=Hangul}\p{Script=Ethiopic}]/u.test(ch)) units += 3;
    else if (/[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(ch)) units += 2;
    else if (/\p{N}/u.test(ch)) units += 3;
    else units += 1;
  }
  return 2 + units;
}

const CLOSE = `["'»”’)\\]]*$`,
  STOP = new RegExp(`[.!?…。！？؟।።፧]${CLOSE}`, 'u'),
  COMMA = new RegExp(`[,;:、，；：،፣፤፥፦]${CLOSE}`, 'u');
const pause = (token) => (STOP.test(token) ? 6 : COMMA.test(token) ? 3 : 0);

// Mean square per HOP frame of the track over [start, end); time outside the track is silent.
function frames(track, start, end) {
  const n = Math.max(1, Math.ceil((end - start) / HOP - 1e-9)),
    power = new Float64Array(n);
  if (!track) return power;
  const { data } = track,
    at = track.cue.at;
  for (let f = 0; f < n; f++) {
    const t0 = start + f * HOP,
      a = Math.round((t0 - at) * MASTER_RATE),
      b = Math.round((Math.min(end, t0 + HOP) - at) * MASTER_RATE);
    if (b <= a) continue;
    let sum = 0;
    for (let i = Math.max(0, a), last = Math.min(data.length, b); i < last; i++) sum += data[i] ** 2;
    power[f] = sum / (b - a);
  }
  return power;
}

// The reference is the 95th percentile of the audible frames, so it ignores how much of the window is silent
// and a few clipped peaks. Returns null when nothing is audible.
function level(power) {
  const audible = [...power].filter((p) => p > FLOOR).sort((a, b) => a - b);
  if (!audible.length) return null;
  const ref = audible[Math.min(audible.length - 1, Math.floor(audible.length * 0.95))];
  return { ref, gate: Math.max(FLOOR, ref * 10 ** (-RANGE_DB / 10)) };
}

// Speech runs as [from, to] seconds, with short gaps closed and blips dropped.
function segments(power, start, end, gate) {
  const runs = [];
  for (let f = 0; f < power.length; f++) {
    if (power[f] < gate) continue;
    const from = start + f * HOP,
      to = Math.min(end, start + (f + 1) * HOP),
      last = runs.at(-1);
    if (last && from - last[1] < FILL - 1e-9) last[1] = to;
    else runs.push([from, to]);
  }
  return runs.filter(([from, to]) => to - from >= BLIP - 1e-9);
}

function analyse(track, start, end) {
  const power = frames(track, start, end),
    loud = level(power);
  return { power, loud, runs: loud ? segments(power, start, end, loud.gate) : [] };
}

// Places the words on the voiced time line. Each pause is a likely word boundary: aligning it to a word
// costs the distance from that word's weighted position, ignoring it costs the pause length (capped).
function voicedOnsets(weights, runs) {
  const n = weights.length,
    S = runs.length,
    at = [0];
  for (const [from, to] of runs) at.push(at.at(-1) + to - from);
  const total = at[S],
    cum = [0];
  for (const w of weights) cum.push(cum.at(-1) + w);
  const p = cum.map((c) => (total * c) / cum[n]);
  const toTime = (v) => {
    for (let s = 0; s < S; s++) if (v < at[s + 1]) return runs[s][0] + v - at[s];
    return runs[S - 1][1];
  };

  // f[b][k]: best cost with pauses 1..b handled and words 1..k available to them.
  const f = Array.from({ length: S }, () => new Float64Array(n)),
    how = Array.from({ length: S }, () => new Uint8Array(n));
  for (let b = 1; b < S; b++) {
    const skip = Math.min(0.6, Math.max(0.1, runs[b][0] - runs[b - 1][1]));
    for (let k = 0; k < n; k++) {
      let best = f[b - 1][k] + skip,
        move = 1;
      if (k > 0 && f[b][k - 1] < best) {
        best = f[b][k - 1];
        move = 0;
      }
      if (k > 0 && f[b - 1][k - 1] + Math.abs(p[k] - at[b]) < best) {
        best = f[b - 1][k - 1] + Math.abs(p[k] - at[b]);
        move = 2;
      }
      f[b][k] = best;
      how[b][k] = move;
    }
  }
  const anchors = [];
  for (let b = S - 1, k = n - 1; b > 0;) {
    const move = how[b][k];
    if (move === 0) k--;
    else if (move === 1) b--;
    else anchors.push([k--, b--]);
  }
  anchors.push([0, 0]);
  anchors.reverse();

  const onsets = new Array(n);
  anchors.forEach(([k, b], i) => {
    const [nk, nb] = anchors[i + 1] ?? [n, S],
      v0 = at[b],
      v1 = at[nb];
    for (let m = k; m < nk; m++)
      onsets[m] = toTime(v0 + ((v1 - v0) * (cum[m] - cum[k])) / (cum[nk] - cum[k]));
  });
  return onsets;
}

/**
 * Onset seconds for each token of a line spoken over [start, end).
 * With a track ({cue:{at}, data} at MASTER_RATE) the words follow its voiced time and pauses;
 * in silence or without a track they follow text weights. Onsets are strictly increasing, >= start and < end.
 */
export function wordTimes(words, start, end, track) {
  if (!Array.isArray(words) || !words.length || !words.every((w) => typeof w === 'string' && w.length))
    throw Error('Timing needs a nonempty list of nonempty words.');
  checkWindow(start, end);
  const n = words.length,
    gap = Math.min(0.01, (end - start) / (n + 1));
  if (gap < 1e-6) throw Error('Window too short for ' + n + ' words.');
  const weights = words.map(weight),
    { runs } = analyse(checkTrack(track), start, end);

  let onsets;
  if (runs.length) onsets = voicedOnsets(weights, runs);
  else {
    const spans = weights.map((w, i) => w + (i < n - 1 ? pause(words[i]) : 0)),
      total = spans.reduce((a, b) => a + b, 0);
    let before = 0;
    onsets = spans.map((w) => {
      const t = start + ((end - start) * before) / total;
      before += w;
      return t;
    });
  }

  onsets[0] = Math.max(onsets[0], start);
  for (let k = 1; k < n; k++) onsets[k] = Math.max(onsets[k], onsets[k - 1] + gap);
  onsets[n - 1] = Math.min(onsets[n - 1], end - gap);
  for (let k = n - 2; k >= 0; k--) onsets[k] = Math.min(onsets[k], onsets[k + 1] - gap);
  return onsets;
}

const round = (x, digits) => Math.round(x * 10 ** digits) / 10 ** digits;
const IDLE = [0.15, 0.8, 0.45, 0.2, 0.95, 0.5, 0.1, 0.7, 0.35];

/**
 * Mouth keys [seconds, openness 0..1] from start to end at about 12 Hz, for SMIL scale values.
 * The first key is exactly start, the last exactly end, both closed. With a track the openness follows
 * its loudness relative to the line's own reference and is 0 in silence; without one it is a fixed chatter.
 */
export function mouthKeys(start, end, track) {
  checkWindow(start, end);
  track = checkTrack(track);
  const times = [start];
  for (let i = 1; start + i / MOUTH_RATE < end - 0.25 / MOUTH_RATE; i++)
    times.push(round(start + i / MOUTH_RATE, 6));
  times.push(end);

  let open;
  if (!track) open = (t, i) => IDLE[(i - 1) % IDLE.length];
  else {
    const { power, loud, runs } = analyse(track, start, end),
      half = 0.5 / MOUTH_RATE;
    open = (t) => {
      if (!runs.some(([from, to]) => from < t + half && to > t - half)) return 0;
      let sum = 0,
        count = 0;
      for (let f = Math.max(0, Math.floor((t - half - start) / HOP)); f < power.length; f++) {
        const mid = start + (f + 0.5) * HOP;
        if (mid >= t + half) break;
        if (mid >= t - half) {
          sum += power[f];
          count++;
        }
      }
      const p = count ? sum / count : 0;
      if (p < loud.gate) return 0;
      return Math.min(1, Math.max(0, (10 * Math.log10(p / loud.ref) + RANGE_DB) / RANGE_DB));
    };
  }
  return times.map((t, i) => [t, i === 0 || i === times.length - 1 ? 0 : round(open(t, i), 3)]);
}
