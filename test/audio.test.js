import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { basis, encode, decode } from '../src/audio.js';
import { parseScene } from '../src/scene.js';

const dir = mkdtempSync(join(tmpdir(), 'code-av-audio-'));
process.env.CODE_AV_HOME = dir;
const { render, browser, canvas } = await import('../src/render.js');
const { score } = await import('../src/media.js');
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

test('a q9 scene exports profile q9 and plays the samples Node decodes', async () => {
  const source = scene({ audioProfile: 'q9' });
  const { files } = await render(source);
  const svg = readFileSync(files.svg, 'utf8');
  assert.match(svg, /<vr:audio [^>]*profile="q9"/);
  const { track } = score(parseScene(source).scene, dir);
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
