import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

// The output folder is read when the source loads, so it is set first.
const home = mkdtempSync(join(tmpdir(), 'reel-movie-'));
process.env.CODE_AV_HOME = home;
const { animate, el, scene } = await import('../src/kit.js');
const { lit } = await import('../src/light.js');
const { browser, canvas, frame, render } = await import('../src/render.js');
const { makeSvg } = await import('../src/document.js');
const { parseScene } = await import('../src/scene.js');
const { build } = await import('../examples/firefly-inn.js');
after(() => rmSync(home, { recursive: true, force: true }));

test('pages that share an export write every frame in order and the same bytes each time', async () => {
  const count = 22;
  const made = scene({
    size: [320, 180],
    duration: count / 20,
    fps: 20,
    background: '#000000',
    body: [
      el('rect', { width: 10, height: 40, fill: '#fff' }, animate('x', [0, count * 10], count / 20)),
      el('circle', { cx: 160, cy: 120, r: 30, fill: '#a07050', filter: lit('clay') }, animate('r', [30, 44, 30], count / 20)),
    ],
  });
  const runs = await Promise.all([0, 1].map(() => render(JSON.stringify(made))));
  for (const { files } of runs) assert.ok(files.mp4.startsWith(home), 'renders stay in the test folder');
  const [first, second] = runs.map(({ files }) => readFileSync(files.mp4));
  assert.ok(first.equals(second), 'two exports differ');
  const gray = execFileSync('ffmpeg', ['-v', 'error', '-i', runs[0].files.mp4, '-vf', 'scale=out_range=full,format=gray,crop=320:2:0:20', '-f', 'rawvideo', '-pix_fmt', 'gray', '-']);
  assert.equal(gray.length, 640 * count);
  for (let i = 0; i < count; i++) {
    const row = gray.subarray(i * 640, i * 640 + 320);
    const edge = row.findIndex((v) => v > 128);
    assert.ok(Math.abs(edge - i * 10) <= 1, 'frame ' + i + ' shows the bar at ' + edge);
  }
});

test('a detailed lit scene gives the same bytes each time, also on a busy computer', async () => {
  const { audio, ...made } = build();
  const source = JSON.stringify({ ...made, duration: 0.4 });
  const alone = await render(source);
  const together = await Promise.all([0, 1, 2].map(() => render(source)));
  const [first, ...rest] = [alone, ...together].map(({ files }) => readFileSync(files.mp4));
  for (const movie of rest) assert.ok(movie.equals(first), 'exports of one scene differ');
});

test('a moment gives the same picture every time a page returns to it', async () => {
  const { scene: made, art } = parseScene(JSON.stringify(build()));
  const engine = await browser();
  after(() => engine.close());
  const { page } = await canvas(engine, makeSvg({ scene: made, art }, null, false), art.w, art.h);
  const seen = { 6.334: new Set(), 7.434: new Set() };
  for (let i = 0; i < 10; i++) for (const time in seen) seen[time].add((await frame(page, +time)).toString('base64'));
  assert.deepEqual(Object.values(seen).map((pictures) => pictures.size), [1, 1]);
});
