import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { parseScene, subtitles } from '../src/scene.js';
import { sample } from '../src/guide.js';
import { sources } from '../src/media.js';
import { basis, encode, decode, mix, wav } from '../src/audio.js';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
const dir = mkdtempSync(join(tmpdir(), 'reel-tests-'));
after(() => rmSync(dir, { recursive: true, force: true }));
const doc = (s) => '<svg viewBox="0 0 320 180">' + s + '</svg>';
const example = {
  ...sample,
  duration: 1,
  svg: doc(
    '<circle r="18" fill="red" cy="50" cx="30"><animate attributeName="cx" values="30;290" dur="1s"/></circle>',
  ),
  fps: 12,
  captions: [{ start: 0.2, end: 0.8, text: 'ሰላም', translation: 'Hi & hello' }],
  audio: [{ type: 'tone', hz: 440, duration: 0.7, at: 0.1 }],
};
const audio = Float32Array.from(
  { length: 16000 },
  (_, i) => 0.37 * Math.sin((i * 2 * Math.PI * 429.6875) / 16000),
);
const table = basis();
test('q9 overlap-add, first and last hop, run length, amplitude rule', () => {
  const encoded = encode(audio, 'q9'),
    y = decode(encoded, table);
  assert.equal(y.length, audio.length);
  for (const g of encoded.groups)
    for (const f of g.frames)
      for (const run of f.bins.split(' ')) assert.ok(run.split(':')[1].split(',').length <= 16);
  for (const pair of [
    [0, 511],
    [512, 15000],
    [15000, 16000],
  ]) {
    const [a, b] = pair;
    let sum = 0;
    for (let i = a; i < b; i++) sum += (audio[i] - y[i]) ** 2;
    assert.ok(Math.sqrt(sum / (b - a)) < 0.052);
  }
  const synth = (q) =>
    decode(
      {
        samples: 1024,
        profile: 'q9',
        groups: [{ gainDb: -10, frames: [{ at: 0.032, gainOffsetDb: 0, bins: '27:' + q }] }],
      },
      table,
    );
  const lo = synth(-3),
    hi = synth(-6);
  assert.ok(hi.some((x) => x > 0.01));
  for (let i = 0; i < 1024; i++) assert.equal(lo[i] * 4, hi[i]);
  assert.equal(wav(y, 16000).length, 32044);
});
test('local artwork, multiline fenced JSON and Unicode SRT', () => {
  assert.equal(parseScene('\x60\x60\x60json\n' + JSON.stringify(example) + '\n\x60\x60\x60').art.w, 320);
  assert.match(subtitles(example.captions), /00:00:00,200 --> 00:00:00,800\nሰላም\nHi & hello/);
  assert.equal(parseScene(readFileSync('examples/lantern.svg', 'utf8')).art.animated, false);
  assert.equal(parseScene(readFileSync('examples/blue-hour.json', 'utf8')).scene.duration, 8);
  assert.equal(parseScene(readFileSync('examples/night-market.json', 'utf8')).scene.captions.length, 2);
});
test('reject active content, recursive references and external URLs before rendering', () => {
  for (const raw of [
    '<script>alert(0)</script>',
    '<image href="file:///etc/passwd"/>',
    '<g onclick="x"/>',
    '<foreignObject/>',
    '<g id="x"><use href="#x"/></g>',
    '<use href="https://example.org"/>',
    '<rect fill="url(https://example.org)"/>',
    '<g style="fill:red"/>',
    '<set attributeName="href" to="#a"/>',
    '<g id="foo"/><g id="foo"/>',
    '<path fill="url(#unknown)"/>',
  ]) {
    assert.throws(() => parseScene(JSON.stringify({ svg: doc(raw), duration: 1 })), raw);
  }
  assert.throws(() => parseScene('<!DOCTYPE a>' + doc('')));
  assert.throws(() => parseScene('<svg viewBox="0 0 400 400"><g></svg>'));
});
test('invalid timelines, paths and bounds fail with actionable errors', () => {
  for (const patch of [
    { audio: [{ type: 'file', file: '../invalid.mp3' }] },
    { duration: 0 },
    { unknown: true },
    { captions: [{ text: 'hi', start: 0, end: 4 }] },
    { fps: 100 },
    { duration: undefined },
    { audio: [{ type: 'tone', hz: 200, at: 0.9, duration: 0.5 }] },
  ]) {
    assert.throws(() => parseScene(JSON.stringify({ ...example, ...patch })));
  }
});
test('MCP handshake, preview, re-open across clients, export, playback, audio and frame timing', async () => {
  const client = async () => {
    const c = new Client({ name: 'test', version: '1' });
    const transport = new StdioClientTransport({
      command: process.execPath,
      args: ['src/mcp.js'],
      env: { ...process.env, CODE_AV_HOME: dir },
    });
    await c.connect(transport);
    return c;
  };
  let c = await client();
  try {
    const call = async (name, args) => {
      const res = await c.callTool({ name, arguments: args });
      if (res.isError) throw Error(res.content[0].text);
      return res.content;
    };
    assert.equal((await c.listTools()).tools.length, 3);
    const guide = (await call('reel_guide', {}))[0].text;
    assert.match(guide, /code-av/);
    assert.match(guide, /lesson\.speakers/);
    const lesson = await call('reel_render', {
      mode: 'preview',
      source: readFileSync('examples/lesson.json', 'utf8'),
      time: 4.1,
      image: false,
    });
    const { files: lessonFiles, id: lessonId } = JSON.parse(lesson[0].text);
    const timing = JSON.parse(readFileSync(lessonFiles.timings, 'utf8'));
    assert.equal(timing[1].words[1], 'ስር');
    const reopened = JSON.parse((await call('reel_source', { reference: lessonId }))[0].text);
    assert.deepEqual(reopened.lesson.lines[1].actions, [{ id: 'lift', word: 1, offset: 0 }]);
    const preview = await call('reel_render', {
      mode: 'preview',
      source: JSON.stringify(example),
      time: 0.5,
    });
    assert.equal(preview[1].mimeType, 'image/png');
    const id = JSON.parse(preview[0].text).id;
    await c.close();
    c = await client();
    const orig = JSON.parse((await call('reel_source', { reference: id }))[0].text);
    assert.equal(orig.svg, example.svg);
    const { files } = JSON.parse((await call('reel_render', { source: id }))[0].text);
    assert.match(readFileSync(files.srt, 'utf8'), /ሰላም/);
    const media = JSON.parse(
      execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-of', 'json', files.mp4]),
    );
    assert.equal(media.streams[0].nb_frames, '12');
    assert.equal(media.streams[0].codec_name, 'h264');
    assert.equal(media.streams[1].codec_name, 'aac');
    assert.ok(Math.abs(+media.streams[1].duration - 1) < 0.025);
    // Verify the first and last frame contain the moving red target in the expected position.
    const bytes = execFileSync('ffmpeg', [
      '-v',
      'error',
      '-i',
      files.mp4,
      '-vf',
      'crop=320:2:0:50',
      '-pix_fmt',
      'rgb24',
      '-f',
      'rawvideo',
      '-',
    ]);
    const redAt = (f, x) => bytes[(f * 640 + x) * 3] > 210;
    assert.ok(redAt(0, 30) && !redAt(0, 268) && redAt(11, 268) && !redAt(11, 30));
    const { canvas, browser } = await import('../src/render.js');
    const engine = await browser();
    try {
      const svg = readFileSync(files.svg, 'utf8');
      assert.match(svg, /<vr:cosine/);
      assert.doesNotMatch(svg, /data:audio/);
      const { page, errors } = await canvas(engine, svg, 320, 180, true);
      await page.evaluate(() => {
        const original = AudioBuffer.prototype.copyToChannel;
        AudioBuffer.prototype.copyToChannel = function (a, c) {
          window.sound = Array.from(a);
          original.call(this, a, c);
        };
      });
      await page.mouse.click(80, 55);
      await page.waitForFunction(
        () => window.sound && document.documentElement.getCurrentTime() > 0.14,
        null,
        { timeout: 3000 },
      );
      const samples = await page.evaluate(() => window.sound);
      const { scene } = parseScene(JSON.stringify(example));
      const { track } = mix(scene.duration, sources(scene, dir), scene.audioProfile);
      assert.equal(samples.length, 16000);
      assert.deepEqual(samples, Array.from(decode(track, table)));
      await page.keyboard.press('Space');
      assert.equal(await page.evaluate(() => document.documentElement.animationsPaused()), true);
      await page.keyboard.press('r');
      await page.waitForFunction(() => document.documentElement.getCurrentTime() > 0.9, null, {
        timeout: 3000,
      });
      assert.deepEqual(errors, []);
    } finally {
      await engine.close();
    }
    const still = JSON.parse(
      (await call('reel_render', { source: doc('<text x="10" y="40">Still</text>') }))[0].text,
    );
    assert.equal(still.files.mp4, undefined);
    assert.doesNotMatch(readFileSync(still.files.svg, 'utf8'), /<script/);
    writeFileSync(join(dir, 'audio', 'cue.wav'), wav(audio, 16000));
    const fileSource = {
      ...example,
      audio: [{ type: 'file', file: 'cue.wav', at: 0.05, offset: 0.2, duration: 0.5 }],
    };
    writeFileSync(join(dir, 'scenes', 'test.json'), JSON.stringify(fileSource));
    const reused = JSON.parse((await call('reel_render', { source: 'test.json' }))[0].text);
    assert.ok(readFileSync(reused.files.wav).length > 32000);
    await assert.rejects(call('reel_render', { source: '../../test.json' }));
    if (process.platform !== 'win32') {
      symlinkSync(join(dir, 'audio', 'cue.wav'), join(dir, 'scenes', 'evil.svg'));
      await assert.rejects(call('reel_render', { source: 'evil.svg' }), /outside/);
    }
  } finally {
    await c.close();
  }
});
