import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { basis, encode, decode, mix } from '../src/audio.js';
import { parseScene } from '../src/scene.js';

const dir = mkdtempSync(join(tmpdir(), 'code-av-audio-'));
process.env.CODE_AV_HOME = dir;
const { render, browser, canvas } = await import('../src/render.js');
const { sources } = await import('../src/media.js');
after(() => rmSync(dir, { recursive: true, force: true }));

const table = basis();
const snr = (x, y) => {
  let signal = 0,
    noise = 0;
  for (let i = 0; i < x.length; i++) {
    signal += x[i] ** 2;
    noise += (x[i] - y[i]) ** 2;
  }
  return 10 * Math.log10(signal / noise);
};
const scene = (patch) =>
  JSON.stringify({
    title: 'Tone',
    duration: 1,
    fps: 4,
    background: '#000000',
    svg: '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="8" fill="#fff"/></svg>',
    audio: [{ type: 'tone', hz: 1000, at: 0.1, duration: 0.8 }],
    ...patch,
  });

test('q31 keeps a voiced signal at least 8 dB cleaner than q9', () => {
  // Syllables of a 130 to 170 Hz glide with 40 harmonics falling as 1/h.
  const voice = Float32Array.from({ length: 32000 }, (_, i) => {
    const t = i / 16000,
      phase = 2 * Math.PI * (130 * t + 10 * t * t);
    let x = 0;
    for (let h = 1; h <= 40; h++) x += Math.sin(h * phase) / h;
    return 0.3 * x * Math.sin(Math.PI * 3 * t) ** 2;
  });
  const q9 = encode(voice, 'q9'),
    q31 = encode(voice, 'q31');
  assert.equal(q31.profile, 'q31');
  assert.ok(snr(voice, decode(q31, table)) - snr(voice, decode(q9, table)) >= 8);
  assert.throws(() => encode(voice, 'q12'), /Unknown audio profile/);
});

test('export writes the master mix as 48 kHz mono WAV and MP4 audio', async () => {
  const { files } = await render(scene());
  const buf = readFileSync(files.wav);
  assert.equal(buf.readUInt16LE(22), 1);
  assert.equal(buf.readUInt32LE(24), 48000);
  assert.equal(buf.readUInt16LE(34), 16);
  const pcm = Float64Array.from({ length: (buf.length - 44) / 2 }, (_, i) => buf.readInt16LE(44 + 2 * i));
  assert.equal(pcm.length, 48000);
  assert.ok(pcm.slice(0, 4790).every((x) => x === 0) && pcm.slice(43210).every((x) => x === 0));
  // Between attack and release, fit gain and phase of a 1 kHz sine over 600 whole periods.
  const steady = pcm.slice(6000, 6000 + 48 * 600);
  let a = 0,
    b = 0;
  steady.forEach((x, i) => {
    a += (2 * x * Math.sin((2 * Math.PI * i) / 48)) / steady.length;
    b += (2 * x * Math.cos((2 * Math.PI * i) / 48)) / steady.length;
  });
  const ideal = steady.map((_, i) => a * Math.sin((2 * Math.PI * i) / 48) + b * Math.cos((2 * Math.PI * i) / 48));
  // The 16-bit master reaches about 95 dB here and the q31 codec path about 53 dB.
  assert.ok(snr(ideal, steady) > 70);
  const { streams } = JSON.parse(
    execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-of', 'json', files.mp4]),
  );
  const sound = streams.find((s) => s.codec_type === 'audio');
  assert.equal(sound.sample_rate, '48000');
  assert.equal(sound.channels, 1);
});

test('a q9 scene exports profile q9 and plays the samples Node decodes', async () => {
  const source = scene({ audioProfile: 'q9' });
  const { files } = await render(source);
  const svg = readFileSync(files.svg, 'utf8');
  assert.match(svg, /<vr:audio [^>]*profile="q9"/);
  const { scene: parsed } = parseScene(source);
  const { track } = mix(parsed.duration, sources(parsed, dir), parsed.audioProfile);
  const engine = await browser();
  try {
    const { page, errors } = await canvas(engine, svg, 64, 64, true);
    await page.evaluate(() => {
      const original = AudioBuffer.prototype.copyToChannel;
      AudioBuffer.prototype.copyToChannel = function (a, c) {
        window.sound = Array.from(a);
        original.call(this, a, c);
      };
    });
    await page.mouse.click(32, 32);
    await page.waitForFunction(
      () => window.sound && document.documentElement.getCurrentTime() > 0.1,
      null,
      { timeout: 3000 },
    );
    assert.deepEqual(await page.evaluate(() => window.sound), Array.from(decode(track, table)));
    assert.deepEqual(errors, []);
  } finally {
    await engine.close();
  }
});
