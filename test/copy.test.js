import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { execFileSync } from 'node:child_process';
import { parseScene } from '../src/scene.js';

const dir = mkdtempSync(join(tmpdir(), 'code-av-copy-'));
process.env.CODE_AV_HOME = dir;
const { render } = await import('../src/render.js');
const { copyable, sources, paths } = await import('../src/media.js');
after(() => rmSync(dir, { recursive: true, force: true }));

mkdirSync(paths.audio, { recursive: true });
const ffmpeg = (...args) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args]);
const make = (name, ...args) => {
  ffmpeg(
    '-f',
    'lavfi',
    '-i',
    'sine=frequency=440:sample_rate=48000:duration=1',
    '-f',
    'lavfi',
    '-i',
    'sine=frequency=660:sample_rate=48000:duration=1',
    '-filter_complex',
    '[0][1]join=inputs=2:channel_layout=stereo',
    ...args,
    join(paths.audio, name),
  );
  return readFileSync(join(paths.audio, name));
};
const fixture = make('voice.m4a', '-c:a', 'aac', '-b:a', '96k', '-movflags', '+faststart');
const fixtureSeconds = 1;
// Packet bytes, then each packet's timing and checksum with the stream header and extradata.
const payload = (file) => ffmpeg('-i', file, '-map', '0:a', '-c', 'copy', '-f', 'data', 'pipe:1');
const packets = (file) =>
  ffmpeg('-i', file, '-map', '0:a', '-c', 'copy', '-f', 'framecrc', 'pipe:1')
    .toString()
    .replace(/^#software.*\n/m, '');

const cue = { type: 'file', file: 'voice.m4a', volume: 1 };
const scene = (patch) =>
  JSON.stringify({
    title: 'Copy',
    duration: 1,
    fps: 10,
    svg: '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="8" fill="#fff"/></svg>',
    mp4Audio: 'copy',
    audio: [cue],
    ...patch,
  });
const patched = (name, edit) => {
  const bytes = Buffer.from(fixture);
  edit(bytes);
  writeFileSync(join(paths.audio, name), bytes);
  return bytes;
};

test('copy puts the exact AAC packets in the MP4 and keeps the WAV, SVG and delivered files normal', async () => {
  const { files } = await render(scene());
  assert.ok(payload(join(paths.audio, 'voice.m4a')).length > 1000);
  assert.ok(payload(files.mp4).equals(payload(join(paths.audio, 'voice.m4a'))));
  assert.equal(packets(files.mp4), packets(join(paths.audio, 'voice.m4a')));
  const { streams } = JSON.parse(
    execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-of', 'json', files.mp4]),
  );
  const sound = streams.find((s) => s.codec_type === 'audio');
  assert.equal(sound.codec_name, 'aac');
  assert.equal(sound.channels, 2);
  assert.deepEqual(readdirSync(dirname(files.mp4)).sort(), [
    'frame.png',
    'movie.mp4',
    'scene.json',
    'scene.svg',
    'sound.wav',
  ]);
  const wav = readFileSync(files.wav);
  assert.equal(wav.readUInt16LE(22), 1);
  assert.equal(wav.readUInt32LE(24), 48000);
  assert.equal((wav.length - 44) / 2, 48000);
  assert.match(readFileSync(files.svg, 'utf8'), /<vr:audio [^>]*profile="q31" samples="16000"/);
  assert.equal(JSON.parse(readFileSync(files.source, 'utf8')).mp4Audio, 'copy');
});

test('scenes without mp4Audio keep the default mix and their saved source', () => {
  const plain = { ...JSON.parse(scene()), mp4Audio: undefined, audio: [{ ...cue, volume: 0.75 }] };
  assert.equal('mp4Audio' in parseScene(JSON.stringify(plain)).scene, false);
  assert.equal(parseScene(scene({ mp4Audio: 'mix', audio: [{ ...cue, at: 0.2 }] })).scene.mp4Audio, 'mix');
  assert.throws(() => parseScene(scene({ mp4Audio: 'remux' })), /mp4Audio/);
});

test('copy refuses cues that would move, cut, scale or mix the recording', () => {
  for (const audio of [
    [],
    [{ ...cue, volume: undefined }],
    [{ ...cue, volume: 0.9 }],
    [{ ...cue, at: 0.1 }],
    [{ ...cue, offset: 0.1 }],
    [{ ...cue, duration: 1 }],
    [{ ...cue, file: 'voice.wav' }],
    [cue, { type: 'tone', hz: 440, duration: 0.2 }],
    [{ type: 'speech', text: 'Hi', volume: 1 }],
  ])
    assert.throws(() => parseScene(scene({ audio })), /mp4Audio copy/);
});

test('copy accepts a timeline within 30 ms of the recording, inclusive, and no further', () => {
  for (const duration of [fixtureSeconds - 0.03, fixtureSeconds, fixtureSeconds + 0.03])
    assert.equal(copyable(fixture, duration), fixture);
  for (const duration of [fixtureSeconds - 0.031, fixtureSeconds + 0.031])
    assert.throws(() => copyable(fixture, duration), /within 30 ms of the recording, 1.000s/);
  const nearEnd = { duration: 1.03, audio: [cue] };
  assert.equal(sources(parseScene(scene(nearEnd)).scene, dir)[0].copy.length, fixture.length);
});

test('copy checks the bytes, not the name, and refuses edits, links, layouts and other codecs', () => {
  const refuse = (bytes, pattern) => assert.throws(() => copyable(bytes, fixtureSeconds), pattern);
  refuse(make('wave.m4a', '-f', 'wav'), /needs an M4A file/);
  refuse(make('adts.m4a', '-c:a', 'aac', '-f', 'adts'), /needs an M4A file/);
  refuse(make('late.m4a', '-c:a', 'aac'), /moov before its media data/);
  refuse(make('alac.m4a', '-c:a', 'alac', '-movflags', '+faststart'), /needs AAC audio/);
  // MPEG audio in MP4 shares the mp4a sample entry, so only FFmpeg's demuxer tells it from AAC.
  const mpeg = make('mpeg-in.m4a', '-c:a', 'mp2', '-movflags', '+faststart', '-f', 'mp4');
  assert.ok(mpeg.includes('mp4a'));
  refuse(mpeg, /needs AAC audio/);
  refuse(
    make('two.m4a', '-c:a', 'aac', '-map', '0:a', '-map', '0:a', '-movflags', '+faststart'),
    /one track/,
  );
  refuse(fixture.subarray(0, fixture.indexOf('mdat') - 20), /Malformed|moov/);

  const elst = fixture.indexOf('elst') + 4;
  assert.equal(fixture.readUInt32BE(elst + 4), 1);
  // Cutting half a second from the start, playing at half speed or adding a second edit is an edit.
  refuse(patched('cut.m4a', (b) => b.writeInt32BE(24000, elst + 12)), /without edits/);
  refuse(patched('slow.m4a', (b) => b.writeInt32BE(0x8000, elst + 16)), /without edits/);
  refuse(patched('two-edits.m4a', (b) => b.writeUInt32BE(2, elst + 4)), /without edits/);
  refuse(patched('short.m4a', (b) => b.writeUInt32BE(800, elst + 8)), /without edits/);
  const url = fixture.indexOf('url ');
  refuse(patched('linked.m4a', (b) => b.writeUInt32BE(0, url + 4)), /self-contained/);
  refuse(make('fragments.m4a', '-c:a', 'aac', '-movflags', 'frag_keyframe+empty_moov'), /unfragmented/);
});

test('a refused recording fails preview before anything is delivered', async () => {
  patched('cut.m4a', (b) => b.writeInt32BE(24000, b.indexOf('elst') + 16));
  const before = readdirSync(paths.renders).length;
  await assert.rejects(
    render(scene({ audio: [{ ...cue, file: 'cut.m4a' }] }), { mode: 'preview' }),
    /without edits/,
  );
  assert.equal(readdirSync(paths.renders).length, before);
});

test('copy keeps voiced lesson timing inside the scene when AAC padding extends beyond it', async () => {
  const input = scene({ duration: 0.98, lesson: { lines: [{ text: 'Hello world' }] } });
  const { files, spoken } = await render(input, { mode: 'preview' });
  assert.ok(spoken[0].end <= 0.98);
  const [line] = JSON.parse(readFileSync(files.timings));
  assert.equal(line.end, 0.98);
  assert.ok(line.times[1] > line.times[0] && line.times[1] < 0.98);
});
