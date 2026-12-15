// Independent implementation of the MDCT basis and its profiles, Qwen-SVG §3.3.
// Shared pure functions are also embedded in the standalone SVG player.
export const RATE = 16000;
export const MASTER_RATE = 48000;
// A profile name is q followed by its level count.
export const PROFILES = { q9: 9, q31: 31 };
const N = 512;

export function basis() {
  const n = 512,
    table = [];
  for (let k = 0; k < n; k++) {
    const row = new Float32Array(2 * n);
    for (let r = 0; r < row.length; r++) {
      row[r] =
        Math.sin((Math.PI / (2 * n)) * (r + 0.5)) *
        Math.cos((Math.PI / n) * (r + 0.5 + n / 2) * (k + 0.5));
    }
    table.push(row);
  }
  return table;
}

let cache;
export function encode(pcm, profile) {
  const levels = PROFILES[profile];
  if (!levels) throw Error('Unknown audio profile ' + profile);
  const table = (cache ??= basis());
  const groups = [];
  // Our bin edges and noise seed are local choices. The report specifies eleven envelopes.
  const edges = [0, 4, 8, 16, 24, 36, 54, 80, 120, 190, 300, N];
  const bands = edges.slice(1).map((end, i) => ({ from: edges[i], end, knots: [] }));
  const block = new Float32Array(N * 2);
  const coeff = new Float64Array(N);
  for (let m = 0; m <= Math.ceil(pcm.length / N); m++) {
    const first = (m - 1) * N;
    block.fill(0);
    block.set(pcm.subarray(Math.max(0, first), first + 2 * N), Math.max(0, -first));
    if (!block.some((v) => Math.abs(v) > 1e-6)) continue;
    let peak = 0;
    for (let k = 0; k < N; k++) {
      let sum = 0;
      const row = table[k];
      for (let r = 0; r < row.length; r++) sum += block[r] * row[r];
      coeff[k] = (2 * sum) / N;
      peak = Math.max(peak, Math.abs(coeff[k]));
    }
    if (peak < 1e-7) continue;
    const db = Math.round(20 * Math.log10(peak));
    const scale = 10 ** (-db / 20);
    const runs = [];
    let run,
      band = 0;
    const residual = new Float64Array(bands.length),
      counts = new Uint16Array(bands.length);
    for (let k = 0; k < N; k++) {
      const q =
        Math.sign(coeff[k]) * Math.min(levels, Math.round(levels * Math.sqrt(Math.abs(coeff[k]) * scale)));
      if (!q) {
        while (k >= bands[band].end) band++;
        residual[band] += coeff[k] ** 2;
        counts[band]++;
        run = null;
        continue;
      }
      if (!run || run.q.length === 16) {
        run = { k, q: [] };
        runs.push(run);
      }
      run.q.push(q);
    }
    for (let j = 0; j < bands.length; j++) {
      const db = Math.max(-120, Math.round(10 * Math.log10(residual[j] / (counts[j] || 1))));
      const knots = bands[j].knots;
      if (knots.length >= 2 && knots.at(-2)[1] === db && knots.at(-1)[1] === db) knots.pop();
      knots.push([m, db]);
    }
    const start = m - (m % 16);
    if (groups.at(-1)?.start !== start) groups.push({ start, gainDb: db, frames: [] });
    const group = groups.at(-1);
    group.frames.push({
      at: +((m * N) / RATE).toFixed(3),
      gainOffsetDb: db - group.gainDb,
      bins: runs.map(({ k, q }) => k + ':' + q.join(',')).join(' '),
    });
  }
  return {
    samples: pcm.length,
    profile,
    groups,
    bands: bands.filter((b) => b.knots.some((k) => k[1] > -120)),
  };
}

export function decode(track, table) {
  const out = new Float32Array(track.samples),
    n = 512,
    levels = +track.profile.slice(1);
  let seed = 931551;
  const weights = new Float64Array(n);
  const bands = (track.bands || []).map((b) => ({ ...b, cursor: 0 }));
  for (const group of track.groups) {
    for (const frame of group.frames) {
      weights.fill(0);
      const m = Math.round((frame.at * 16000) / n);
      const first = (m - 1) * n;
      const gain = 10 ** ((group.gainDb + frame.gainOffsetDb) / 20);
      const lo = Math.max(0, -first),
        hi = Math.min(2 * n, out.length - first);
      for (const run of frame.bins.split(' ')) {
        const [start, values] = run.split(':');
        let k = Number(start);
        for (const q of values.split(',').map(Number)) {
          weights[k++] = Math.sign(q) * gain * (q / levels) ** 2;
        }
      }
      for (const band of bands) {
        const points = band.knots;
        while (band.cursor + 1 < points.length && points[band.cursor + 1][0] <= m) band.cursor++;
        const [a, x] = points[band.cursor],
          [b, y] = points[band.cursor + 1] || [a, x];
        const db = x + ((y - x) * (m - a)) / (b - a || 1);
        if (db <= -120) continue;
        const rms = 10 ** (db / 20);
        for (let k = band.from; k < band.end; k++)
          if (weights[k] === 0) {
            seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
            weights[k] = (seed / 2147483648 - 1) * Math.sqrt(3) * rms;
          }
      }
      for (let k = 0; k < n; k++) {
        const weight = weights[k];
        if (weight === 0) continue;
        const row = table[k];
        for (let r = lo; r < hi; r++) out[first + r] += weight * row[r];
      }
    }
  }
  let peak = 0;
  for (const x of out) peak = Math.max(peak, Math.abs(x));
  if (peak > 0.96) for (let i = 0; i < out.length; i++) out[i] *= 0.96 / peak;
  return out;
}

export function signal(cue) {
  const pcm = new Float32Array(Math.round(cue.duration * MASTER_RATE));
  // smooth is a one-pole coefficient defined at 16 kHz. Keep its cutoff and its level below 8 kHz.
  const smooth = cue.smooth ** (16000 / MASTER_RATE),
    level = Math.sqrt(MASTER_RATE / 16000);
  let phase = 0,
    y = 0,
    seed = 1253451;
  for (let i = 0; i < pcm.length; i++) {
    const t = i / MASTER_RATE,
      f = i / pcm.length;
    const env = Math.min(1, t / cue.attack, (cue.duration - t) / cue.release);
    if (cue.type === 'noise') {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      y = y * smooth + (1 - smooth) * level * (seed / 2147483648 - 1);
      pcm[i] = y * env;
    } else {
      const hz = cue.hz * ((cue.toHz ?? cue.hz) / cue.hz) ** f;
      phase += (2 * Math.PI * hz) / MASTER_RATE;
      pcm[i] = Math.sin(phase) * env;
    }
  }
  return pcm;
}

// Low-pass at 7650 Hz with a Blackman-windowed sinc: flat to the 7400 Hz tone limit, 75 dB down from 8 kHz.
const H = 192,
  fc = 7650 / MASTER_RATE;
const taps = Float64Array.from({ length: 2 * H + 1 }, (_, r) => {
  const i = r - H;
  const sinc = i ? Math.sin(2 * Math.PI * fc * i) / (Math.PI * i) : 2 * fc;
  return sinc * (0.42 + 0.5 * Math.cos((Math.PI * i) / H) + 0.08 * Math.cos((2 * Math.PI * i) / H));
});
const tapSum = taps.reduce((a, b) => a + b);

export function downsample(pcm) {
  const step = MASTER_RATE / RATE,
    out = new Float32Array(Math.ceil(pcm.length / step));
  for (let j = 0; j < out.length; j++) {
    const c = j * step;
    let sum = 0;
    for (let i = Math.max(-H, -c); i <= H && c + i < pcm.length; i++) sum += taps[i + H] * pcm[c + i];
    out[j] = sum / tapSum;
  }
  return out;
}

// The span in seconds from the first to the last 20 ms window within 35 dB of the loudest window.
// Null for digital silence.
export function voiced(data, rate) {
  const size = Math.round(rate * 0.02),
    power = [];
  for (let i = 0; i < data.length; i += size) {
    const end = Math.min(data.length, i + size);
    let sum = 0;
    for (let j = i; j < end; j++) sum += data[j] ** 2;
    power.push(sum / (end - i));
  }
  const loudest = power.reduce((a, b) => Math.max(a, b), 0);
  if (loudest < 1e-10) return null;
  const floor = loudest * 10 ** -3.5;
  const first = power.findIndex((p) => p >= floor),
    last = power.findLastIndex((p) => p >= floor);
  return [(first * size) / rate, Math.min(data.length, (last + 1) * size) / rate];
}

export function mix(duration, tracks, profile) {
  const pcm = new Float32Array(Math.round(duration * MASTER_RATE));
  for (const { cue, data } of tracks) {
    const off = Math.round(cue.at * MASTER_RATE);
    if (off + data.length > pcm.length + 1)
      throw Error(
        'Audio at ' +
          cue.at +
          's ends at ' +
          ((off + data.length) / MASTER_RATE).toFixed(3) +
          's. Increase duration or shorten the cue.',
      );
    for (let i = 0; i < data.length && off + i < pcm.length; i++) pcm[off + i] += cue.volume * data[i];
  }
  let peak = 0;
  for (const x of pcm) {
    if (!Number.isFinite(x)) throw Error('Bad audio sample');
    peak = Math.max(peak, Math.abs(x));
  }
  if (peak < 1e-6) throw Error('Empty or silent audio. Check the selected voice, gain and source.');
  if (peak > 0.87) for (let i = 0; i < pcm.length; i++) pcm[i] *= 0.87 / peak;
  return { master: pcm, track: encode(downsample(pcm), profile) };
}

export function wav(samples, rate) {
  const buf = Buffer.alloc(44 + 2 * samples.length);
  buf.write('RIFF');
  buf.writeUInt32LE(buf.length - 8, 4);
  buf.write('WAVEfmt ', 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(rate, 24);
  buf.writeUInt32LE(rate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(samples.length * 2, 40);
  samples.forEach((x, i) => buf.writeInt16LE(Math.round(x * 32767), 44 + 2 * i));
  return buf;
}
