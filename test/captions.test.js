import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { voiced, wav, MASTER_RATE } from '../src/audio.js';
import { parseScene, resolveCaptions } from '../src/scene.js';

const dir = mkdtempSync(join(tmpdir(), 'code-av-captions-'));
process.env.CODE_AV_HOME = dir;
const { render } = await import('../src/render.js');
const { setup } = await import('../src/media.js');
const kit = await import('../src/kit.js');
after(() => rmSync(dir, { recursive: true, force: true }));

function take(length, from, to, floor = 0) {
  let seed = 7;
  return Float32Array.from({ length: Math.round(length * MASTER_RATE) }, (_, i) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const t = i / MASTER_RATE,
      hiss = floor * (seed / 2147483648 - 1);
    return hiss + (t >= from && t < to ? 0.5 * Math.sin((2 * Math.PI * 220 * i) / MASTER_RATE) : 0);
  });
}
const near = (a, b) => Math.abs(a - b) <= 0.03;

test('voiced finds a tone between silences, over a noise floor, and null for silence', () => {
  for (const floor of [0, 0.003]) {
    const [start, end] = voiced(take(1.2, 0.313, 0.871, floor), MASTER_RATE);
    assert.ok(near(start, 0.313) && near(end, 0.871), floor + ': ' + start + ' ' + end);
  }
  assert.equal(voiced(new Float32Array(9600), MASTER_RATE), null);
});

const scene = (patch) =>
  JSON.stringify({
    title: 'Voice',
    duration: 2,
    fps: 10,
    background: '#ffffff',
    svg: '<svg viewBox="0 0 320 180"><circle cx="160" cy="60" r="20" fill="#3060c0"/></svg>',
    audio: [{ type: 'file', file: 'take.wav', at: 0.3, caption: { text: 'Hello there' } }],
    ...patch,
  });
setup();
writeFileSync(join(dir, 'audio', 'take.wav'), wav(take(1.5, 0.5, 1.1, 0.004), MASTER_RATE));

const bare = { type: 'file', file: 'take.wav', at: 0.3 };

test('preview and export report the voiced span of each spoken cue, check does not', async () => {
  const source = scene({ audio: [{ type: 'tone', hz: 440, duration: 0.2 }, bare] });
  const { spoken } = await render(source, { mode: 'preview' });
  assert.equal(spoken.length, 1);
  assert.ok(spoken[0].cue === 1 && near(spoken[0].start, 0.8) && near(spoken[0].end, 1.4));
  assert.deepEqual((await render(source)).spoken, spoken);
  assert.equal((await render(source, { mode: 'check' })).spoken, undefined);
});

test('preview rejects a cue that runs past the duration', async () => {
  await assert.rejects(
    render(scene({ audio: [{ ...bare, at: 1 }] }), { mode: 'preview' }),
    /Audio cue 0 at 1s ends at 2\.500s/,
  );
});

function boxPixel(png) {
  const rgb = execFileSync('ffmpeg', ['-v', 'error', '-i', png, '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-']);
  const at = (152 * 320 + 22) * 3;
  return rgb[at] + rgb[at + 1] + rgb[at + 2];
}

test('a file cue caption follows the voice in preview, SVG frames, SRT and scene.json', async () => {
  const inside = await render(scene(), { mode: 'preview', time: 1.1 });
  assert.equal(inside.spoken.length, 1);
  const [{ cue, start, end }] = inside.spoken;
  assert.ok(cue === 0 && near(start, 0.8) && near(end, 1.4), start + ' ' + end);
  assert.equal(inside.captions, 1);
  assert.ok(boxPixel(inside.files.png) < 200);
  for (const time of [0.5, 1.75]) {
    const outside = await render(scene(), { mode: 'preview', time });
    assert.deepEqual(outside.spoken, inside.spoken);
    assert.equal(boxPixel(outside.files.png), 765);
  }

  const exported = await render(scene());
  assert.deepEqual(exported.spoken, inside.spoken);
  const stamp = (t) => '00:00:0' + t.toFixed(3).replace('.', ',');
  assert.equal(
    readFileSync(exported.files.srt, 'utf8'),
    '1\n' + stamp(start) + ' --> ' + stamp(end + 0.25) + '\nHello there\n',
  );
  const saved = JSON.parse(readFileSync(exported.files.source, 'utf8'));
  assert.deepEqual(saved.audio[0].caption, { text: 'Hello there' });
  assert.deepEqual(saved.captions, []);
});

test('caption errors name the cue', async () => {
  await assert.rejects(
    render(scene({ captions: [{ start: 1, end: 1.2, text: 'Busy' }] }), { mode: 'preview' }),
    (err) => /audio cue 0/.test(err.message) && /at 1s/.test(err.message),
  );
  assert.throws(
    () => parseScene(scene({ audio: [{ type: 'file', file: 'take.wav', caption: { translation: 'Hola' } }] })),
    /audio\.0\.caption\.text/,
  );
  assert.throws(
    () => parseScene(scene({ audio: [{ type: 'speech', text: 'One\nTwo', caption: {} }] })),
    /Audio cue 0 .*caption\.text/,
  );
  assert.equal((await render(scene(), { mode: 'check' })).captions, 1);
});

test('resolveCaptions holds each voiced caption until the next caption or the duration', () => {
  const { scene: parsed } = parseScene(
    scene({
      captions: [{ start: 1.5, end: 1.9, text: 'Then this' }],
      audio: [
        { type: 'file', file: 'take.wav', at: 0, caption: { text: 'First', translation: 'Primero' } },
        { type: 'file', file: 'take.wav', at: 0.3 },
        { type: 'speech', text: 'Last word', at: 1.2, caption: {} },
      ],
    }),
  );
  const captions = resolveCaptions(parsed, [
    { cue: 2, start: 1.92, end: 1.98 },
    { cue: 1, start: 0.3, end: 0.5 },
    { cue: 0, start: 0.9, end: 1.4 },
  ]);
  assert.deepEqual(captions, [
    { start: 0.9, end: 1.5, text: 'First', translation: 'Primero' },
    { start: 1.5, end: 1.9, text: 'Then this' },
    { start: 1.92, end: 2, text: 'Last word' },
  ]);
  assert.throws(
    () => resolveCaptions(parsed, [{ cue: 0, start: 1.4, end: 1.6 }]),
    /the caption of audio cue 0 at 1\.4s ends at 1\.6s, after the caption at 1\.5s starts/,
  );
});

test('kit spoken gives the spans a preview reports', async () => {
  const audio = JSON.parse(scene()).audio;
  const { spoken } = await render(scene(), { mode: 'preview' });
  assert.deepEqual(kit.spoken(audio), spoken);
});

test('a speech cue with an empty caption captions its own text', { skip: process.platform !== 'darwin' }, async () => {
  const result = await render(
    scene({ audio: [{ type: 'speech', text: 'Good morning.', at: 0.2, caption: {} }] }),
    { mode: 'preview', time: 0.5 },
  );
  const [{ start, end }] = result.spoken;
  assert.ok(near(start, 0.2) && end > start + 0.3, start + ' ' + end);
  assert.match(readFileSync(result.files.srt, 'utf8'), /--> .*\nGood morning\.\n$/);
  assert.ok(boxPixel(result.files.png) < 200);
});
test('a hold is cut at the exact boundary, even when a measured time was rounded past it', () => {
  const cut = (duration, captions, spoken) =>
    resolveCaptions(
      parseScene(
        JSON.stringify({
          svg: '<svg viewBox="0 0 320 180"/>',
          duration,
          captions,
          audio: [{ type: 'file', file: 'take.wav', caption: { text: 'Soon' } }],
        }),
      ).scene,
      spoken,
    );
  assert.equal(cut(0.971792, [], [{ cue: 0, start: 0, end: 0.86 }])[0].end, 0.971792);
  assert.equal(cut(0.971792, [], [{ cue: 0, start: 0, end: 0.972 }])[0].end, 0.971792);
  const next = 28 / 24;
  const both = cut(4, [{ start: next, end: 2, text: 'Later' }], [{ cue: 0, start: 0.35, end: 0.97 }]);
  assert.equal(both[0].end, next);
});
test('a cue caption and an authored caption that meet within a millisecond do not overlap', () => {
  const meet = (captions, spoken) =>
    resolveCaptions(
      parseScene(
        JSON.stringify({
          svg: '<svg viewBox="0 0 320 180"/>',
          duration: 4,
          captions,
          audio: [{ type: 'file', file: 'take.wav', caption: { text: 'Take' } }],
        }),
      ).scene,
      spoken,
    );
  const cut = 28 / 24;
  const after = meet([{ start: cut, end: 2, text: 'Next' }], [{ cue: 0, start: 0, end: 1.167 }]);
  assert.deepEqual([after[0].end, after[1].start], [cut, cut]);
  const edge = 29 / 24;
  const before = meet([{ start: 0.5, end: edge, text: 'Before' }], [{ cue: 0, start: 1.208, end: 2 }]);
  assert.deepEqual([before[0].end, before[1].start], [edge, edge]);
  assert.throws(() => meet([{ start: cut, end: 2, text: 'Next' }], [{ cue: 0, start: 0, end: 1.169 }]), /overlap/);
  const gap = meet([{ start: 0.5, end: cut, text: 'Before' }], [{ cue: 0, start: 1.167, end: 2 }]);
  assert.deepEqual([gap[0].end, gap[1].start], [cut, cut]);
});
test('a cue caption starts on the frame where its voice starts, with no blank frame after an authored caption', async () => {
  const cut = 28 / 24;
  writeFileSync(join(dir, 'audio', 'edge.wav'), wav(take(0.5, 0, 0.5), MASTER_RATE));
  const voice = { type: 'file', file: 'edge.wav', at: cut, caption: { text: 'Second' } };
  for (const captions of [[], [{ start: 0.5, end: cut, text: 'First' }]]) {
    const source = scene({ fps: 24, audio: [voice], captions });
    const at = async (time) => await render(source, { mode: 'preview', time });
    const [early, meeting, late] = [await at(cut - 0.01), await at(cut), await at(cut + 0.01)];
    assert.deepEqual(meeting.spoken, [{ cue: 0, start: 1.167, end: 1.667 }]);
    assert.ok(boxPixel(meeting.files.png) < 200, 'a caption shows on the meeting frame');
    assert.ok(readFileSync(meeting.files.png).equals(readFileSync(late.files.png)));
    assert.ok(!readFileSync(meeting.files.png).equals(readFileSync(early.files.png)));
  }
});
test('only the next caption shows on the frame where two captions meet', async () => {
  const cut = 28 / 24;
  const handoff = JSON.stringify({
    duration: 2,
    fps: 24,
    background: '#23395a',
    svg: '<svg viewBox="0 0 320 180"/>',
    captions: [
      { start: 0.35, end: cut, text: 'Good morning.' },
      { start: cut, end: 1.9, text: 'Next' },
    ],
  });
  const at = async (time) => readFileSync((await render(handoff, { mode: 'preview', time })).files.png);
  const [early, meeting, late] = [await at(cut - 0.01), await at(cut), await at(cut + 0.01)];
  assert.ok(meeting.equals(late), 'the meeting frame shows only the next caption');
  assert.ok(!meeting.equals(early));
});
test('a caption that starts on a frame time shows on that frame, in preview and movie', async () => {
  const source = scene({ fps: 30, duration: 1, audio: [], captions: [{ start: 0.7, end: 0.9, text: 'Now' }] });
  const preview = await render(source, { mode: 'preview', time: 0.7 });
  assert.ok(boxPixel(preview.files.png) < 200, 'preview');
  const exported = await render(source);
  const frames = execFileSync('ffmpeg', [
    ...['-v', 'error', '-i', exported.files.mp4, '-vf', 'select=between(n\\,20\\,21)', '-fps_mode', 'passthrough'],
    ...['-pix_fmt', 'rgb24', '-f', 'rawvideo', '-'],
  ]);
  const at = (152 * 320 + 22) * 3,
    size = 320 * 180 * 3;
  assert.ok(frames[at] > 200 && frames[size + at] < 80, 'movie: ' + frames[at] + ' ' + frames[size + at]);
});
