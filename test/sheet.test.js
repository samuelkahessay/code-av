import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const dir = mkdtempSync(join(tmpdir(), 'reel-sheet-'));
process.env.CODE_AV_HOME = dir;
after(() => rmSync(dir, { recursive: true, force: true }));
const { render } = await import('../src/render.js');
const doc = (s) => '<svg viewBox="0 0 320 180">' + s + '</svg>';
const moving = JSON.stringify({
  title: 'Sheet',
  duration: 1,
  fps: 12,
  svg: doc(
    '<circle r="18" fill="red" cy="50" cx="30"><animate attributeName="cx" values="30;290" dur="1s"/></circle>',
  ),
});
const rgb = (file, pix = 'rgb24') =>
  execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-pix_fmt', pix, '-f', 'rawvideo', '-'], {
    maxBuffer: 1 << 24,
  });
const size = (file) =>
  execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', file])
    .toString()
    .trim();

test('preview contact sheet tiles evenly spaced, labeled frames in reading order', async () => {
  const result = await render(moving, { mode: 'preview', frames: 6, time: 0.5 });
  assert.deepEqual(result.sheetTimes, [0.083, 0.25, 0.417, 0.583, 0.75, 0.917]);
  const gap = 6,
    width = 2 * 320 + 3 * gap;
  assert.equal(size(result.files.sheet), width + ',' + (3 * 180 + 4 * gap));
  const bytes = rgb(result.files.sheet);
  const centers = result.sheetTimes.map((t, i) => {
    const x0 = gap + (i % 2) * (320 + gap),
      y = gap + Math.floor(i / 2) * (180 + gap) + 50;
    const red = [];
    for (let x = 0; x < 320; x++) {
      const p = (y * width + x0 + x) * 3;
      if (bytes[p] > 200 && bytes[p + 1] < 80) red.push(x);
    }
    assert.ok(red.length, 'circle visible in tile ' + i);
    const center = (red[0] + red.at(-1)) / 2;
    assert.ok(Math.abs(center - (30 + 260 * t)) < 4, `tile ${i} center ${center} at ${t}s`);
    return center;
  });
  for (let i = 1; i < centers.length; i++) assert.ok(centers[i] > centers[i - 1]);
  let light = 0;
  for (let y = gap; y < gap + 24; y++)
    for (let x = gap; x < gap + 80; x++) if (bytes[(y * width + x) * 3 + 2] > 200) light++;
  assert.ok(light > 20, 'label drawn');
  assert.equal(size(result.files.png), '320,180');
  assert.equal(rgb(result.files.png, 'rgba')[(12 * 320 + 12) * 4 + 3], 0);
  assert.doesNotMatch(readFileSync(result.files.svg, 'utf8'), /0\.083|<rect/);
  const styled = moving.replace(
    '<svg ',
    '<svg text-anchor=\\"end\\" direction=\\"rtl\\" letter-spacing=\\"9\\" font-style=\\"italic\\" ',
  );
  assert.notEqual(styled, moving);
  const inherited = await render(styled, { mode: 'preview', frames: 6 });
  assert.ok(bytes.equals(rgb(inherited.files.sheet)), 'label ignores text attributes on the root');
});
test('a scene narrower than the smallest shrunk tile still gets a sheet', async () => {
  const small = JSON.stringify({
    duration: 4,
    fps: 6,
    svg: '<svg viewBox="0 0 24 24"><rect width="24" height="24" fill="orange"/></svg>',
  });
  const result = await render(small, { mode: 'preview', frames: 2 });
  assert.equal(size(result.files.sheet), 2 * 24 + 3 * 6 + ',' + (24 + 2 * 6));
});

test('contact sheets need a timed scene in preview mode', async () => {
  const still = doc('<text x="10" y="40">Still</text>');
  await assert.rejects(render(still, { mode: 'preview', frames: 4 }), /still/i);
  await assert.rejects(render(moving, { mode: 'export', frames: 4 }), /preview/);
  await assert.rejects(render(moving, { mode: 'check', frames: 4 }), /preview/);
  for (const frames of [0, 17, 2.5, null])
    await assert.rejects(render(moving, { mode: 'preview', frames }), /1 to 16/);
  assert.equal((await render(moving, { mode: 'preview' })).files.sheet, undefined);
});

async function previewClient(t, source) {
  const c = new Client({ name: 'test', version: '1' });
  await c.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: ['src/mcp.js'],
      env: { ...process.env, CODE_AV_HOME: dir },
    }),
  );
  t.after(() => c.close());
  return (args) => c.callTool({ name: 'reel_render', arguments: { mode: 'preview', source, ...args } });
}

test('MCP preview returns the contact sheet as its image', async (t) => {
  const preview = await previewClient(t, moving);
  const res = await preview({ frames: 6 });
  assert.ok(!res.isError, res.content[0].text);
  const { files, sheetTimes } = JSON.parse(res.content[0].text);
  assert.equal(sheetTimes.length, 6);
  assert.equal(res.content[1].mimeType, 'image/png');
  assert.equal(res.content[1].data, readFileSync(files.sheet).toString('base64'));
});

const tiles = (count, cols, at) =>
  Array.from({ length: count }, (_, i) => at(6 + (i % cols) * 326, 6 + Math.floor(i / cols) * 186));
test('a fade keeps every tile and shows its opacity over black', async () => {
  const fade = JSON.stringify({
    duration: 4,
    fps: 6,
    svg: doc('<rect width="320" height="180" fill="#ff8000"><animate attributeName="opacity" values="0;1" dur="4s"/></rect>'),
  });
  const result = await render(fade, { mode: 'preview', frames: 4 });
  assert.equal(size(result.files.sheet), '658,378');
  const bytes = rgb(result.files.sheet);
  const red = tiles(4, 2, (x, y) => bytes[((y + 120) * 658 + x + 160) * 3]);
  result.sheetTimes.forEach((t, i) => assert.ok(Math.abs(red[i] - (255 * t) / 4) < 8, `tile ${i} red ${red[i]}`));
});
test('labels stay put when the scene moves its camera or hides its root', async () => {
  const camera = JSON.stringify({
    duration: 1,
    fps: 12,
    svg:
      '<svg viewBox="0 0 320 180" transform="translate(-90 0)" opacity="0"><rect width="320" height="180" fill="#804000"/>' +
      '<animate attributeName="viewBox" values="0 0 320 180;120 60 160 90" dur="1s" fill="freeze"/></svg>',
  });
  const result = await render(camera, { mode: 'preview', frames: 4 });
  const bytes = rgb(result.files.sheet);
  const light = tiles(4, 2, (x0, y0) => {
    let n = 0;
    for (let y = y0; y < y0 + 24; y++)
      for (let x = x0; x < x0 + 80; x++) if (bytes[(y * 658 + x) * 3 + 2] > 200) n++;
    return n;
  });
  light.forEach((n, i) => assert.ok(n > 20, `label drawn in tile ${i}, ${n} light pixels`));
});

const onset = JSON.stringify({
  title: 'Onset',
  duration: 2,
  fps: 12,
  svg: doc(
    '<circle cx="72" cy="65" r="47" fill="#e9bd7d"/>' +
    '<ellipse cx="72" cy="84" rx="16" ry="1"><animate attributeName="ry" values="1;11;1" dur="2s"/></ellipse>' +
    '<rect x="200" y="40" width="80" height="80" fill="#00ff00" opacity="0"><set attributeName="opacity" to="1" begin="0.35s"/></rect>',
  ),
});
const chosen = [0.35, 0.349, 1.5, 0.35, 0.3, 0.1 + 0.2];
test('chosen times keep their order and repeats at an onset that rounds down in float32', async () => {
  const times = [...chosen];
  const pending = render(onset, { mode: 'preview', times, time: 0.4 });
  times.reverse();
  const result = await pending;
  assert.deepEqual(result.sheetTimes, chosen);
  assert.equal(size(result.files.sheet), '658,564');
  const bytes = rgb(result.files.sheet);
  const lit = tiles(6, 2, (x, y) => bytes[((y + 80) * 658 + x + 240) * 3 + 1] > 200);
  assert.deepEqual(lit, [true, false, true, true, false, false]);
  const crops = tiles(6, 2, (x0, y0) => {
    const rows = Array.from({ length: 180 }, (_, y) => {
      const start = ((y0 + y) * 658 + x0) * 3;
      return bytes.subarray(start, start + 320 * 3);
    });
    return Buffer.concat(rows);
  });
  assert.ok(crops[0].equals(crops[3]), 'a repeated time draws the same tile');
  assert.ok(!crops[1].equals(crops[4]), 'labels tell 0.349 s from 0.3 s');
  assert.ok(crops[4].equals(crops[5]), 'float noise does not lengthen the 0.3 s label');
  assert.equal(result.time, 0.4);
  assert.equal(rgb(result.files.png, 'rgba')[(80 * 320 + 240) * 4 + 1], 255, 'single frame still follows time');
  assert.doesNotMatch(readFileSync(result.files.source, 'utf8'), /0\.349|times/);
  assert.doesNotMatch(readFileSync(result.files.svg, 'utf8'), /0\.349/);
});

test('sheet times are rejected before any render work', async () => {
  const renders = join(dir, 'renders');
  const count = () => (existsSync(renders) ? readdirSync(renders).length : 0);
  const before = count();
  for (const frames of [4, 1])
    await assert.rejects(render(onset, { mode: 'preview', frames, times: [0.3, 0.35] }), /not both/);
  for (const mode of ['check', 'export'])
    await assert.rejects(render(onset, { mode, times: [0.3, 0.35] }), /preview/);
  await assert.rejects(render(doc('<text x="10" y="40">Still</text>'), { mode: 'preview', times: [0, 0] }), /still/i);
  const invalid = [
    [], [0.3], Array(3), Array(17).fill(0.3), [0.3, '0.35'], [0.3, NaN], [0.3, Infinity],
    [-0.1, 0.3], [0.3, 2], '0.3 0.35', null,
  ];
  for (const times of invalid)
    await assert.rejects(render(onset, { mode: 'preview', times }), /2 to 16 sheet times/, JSON.stringify(times));
  assert.equal(count(), before);
});

test('CLI sheet takes --times and rejects mixed or invalid arguments', () => {
  const file = join(dir, 'onset.json');
  writeFileSync(file, onset);
  const cli = (args, input) =>
    spawnSync(process.execPath, ['src/cli.js', ...args], {
      input,
      encoding: 'utf8',
      env: { ...process.env, CODE_AV_HOME: dir },
    });
  const listed = cli(['sheet', '-', '--times', '0.35', '0.349', '0.35'], onset);
  assert.equal(listed.status, 0, listed.stderr);
  const { sheetTimes, files } = JSON.parse(listed.stdout);
  assert.deepEqual(sheetTimes, [0.35, 0.349, 0.35]);
  assert.ok(existsSync(files.sheet));
  const plain = cli(['sheet', file]);
  assert.equal(plain.status, 0, plain.stderr);
  assert.deepEqual(JSON.parse(plain.stdout).sheetTimes, [0.111, 0.333, 0.556, 0.778, 1, 1.222, 1.444, 1.667, 1.889]);
  for (const args of [
    ['sheet', file, '9', '--times', '0.3', '0.35'],
    ['sheet', file, '0.3', '0.35'],
    ['sheet', '--times', '0.3', '0.35'],
    ['preview', file, '--times', '0.3', '0.35'],
  ]) {
    const run = cli(args);
    assert.equal(run.status, 1, args.join(' '));
    assert.match(run.stdout, /^Usage: .*--times <seconds>/, args.join(' '));
  }
  for (const values of [['0.3'], ['0.3', 'soon'], ['0.3', ''], ['0.3', '2'], ['0.3', '0.35', '--times']]) {
    const run = cli(['sheet', file, '--times', ...values]);
    assert.equal(run.status, 1, values.join(' '));
    assert.match(run.stderr, /2 to 16 sheet times/, values.join(' '));
  }
});

test('MCP keeps sheet times separate from saved lesson timing on replay', async (t) => {
  const lesson = { panel: false, lines: [{ text: 'Go', start: 0, end: 1.5, times: [0.35] }] };
  const preview = await previewClient(t, JSON.stringify({ ...JSON.parse(onset), lesson }));
  const res = await preview({ times: [0.35, 0.349, 0.35] });
  assert.ok(!res.isError, res.content[0].text);
  const { id, files, sheetTimes } = JSON.parse(res.content[0].text);
  assert.deepEqual(sheetTimes, [0.35, 0.349, 0.35]);
  assert.equal(res.content[1].data, readFileSync(files.sheet).toString('base64'));
  const single = await preview({ source: id });
  assert.ok(!single.isError, single.content[0].text);
  const one = JSON.parse(single.content[0].text);
  const saved = JSON.parse(readFileSync(one.files.source, 'utf8'));
  assert.equal(saved.lesson.panel, false);
  assert.deepEqual(saved.lesson.lines[0].times, [0.35]);
  assert.ok(!('times' in saved));
  assert.equal(one.files.sheet, undefined);
  assert.equal(single.content[1].data, readFileSync(one.files.png).toString('base64'));
  const both = await preview({ times: [0.3, 0.35], frames: 4 });
  assert.ok(both.isError);
  assert.match(both.content[0].text, /not both/);
  for (const times of [[0.3, 'late'], [0.3], [0.3, 2]]) {
    const bad = await preview({ times });
    assert.ok(bad.isError, JSON.stringify(times));
  }
});
