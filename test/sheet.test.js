import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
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
  for (const frames of [0, 17, 2.5])
    await assert.rejects(render(moving, { mode: 'preview', frames }), /1 to 16/);
  assert.equal((await render(moving, { mode: 'preview' })).files.sheet, undefined);
});

test('MCP preview returns the contact sheet as its image', async () => {
  const c = new Client({ name: 'test', version: '1' });
  await c.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: ['src/mcp.js'],
      env: { ...process.env, CODE_AV_HOME: dir },
    }),
  );
  try {
    const res = await c.callTool({
      name: 'reel_render',
      arguments: { mode: 'preview', source: moving, frames: 6 },
    });
    assert.ok(!res.isError, res.content[0].text);
    const { files, sheetTimes } = JSON.parse(res.content[0].text);
    assert.equal(sheetTimes.length, 6);
    assert.equal(res.content[1].mimeType, 'image/png');
    assert.equal(res.content[1].data, readFileSync(files.sheet).toString('base64'));
  } finally {
    await c.close();
  }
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
