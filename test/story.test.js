import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { wav, MASTER_RATE } from '../src/audio.js';

const home = mkdtempSync(join(tmpdir(), 'code-av-story-'));
process.env.CODE_AV_HOME = home;
const { setup, sources } = await import('../src/media.js');
const { el, measured } = await import('../src/kit.js');
const { person } = await import('../src/cast.js');
const { story } = await import('../src/story.js');
const { parseScene } = await import('../src/scene.js');
setup();
after(() => rmSync(home, { recursive: true, force: true }));

// Two bursts of voice, from 0.2 to 0.6 and from 0.8 to 1.2 seconds.
const take = Float32Array.from({ length: 1.4 * MASTER_RATE }, (_, i) => {
  const t = i / MASTER_RATE;
  return (t > 0.2 && t < 0.6) || (t > 0.8 && t < 1.2) ? 0.6 * Math.sin(2 * Math.PI * 300 * t) : 0;
});
writeFileSync(join(home, 'audio', 'take.wav'), wav(take, MASTER_RATE));
const file = { type: 'file', file: 'take.wav', volume: 1 };
const look = { skin: '#8d5a3a', shade: '#74452b', top: '#3c7a5b', trim: '#e6b94a', bottom: '#33415e', hairColor: '#20151a' };
const near = (a, b, by = 0.03) => assert.ok(Math.abs(a - b) <= by, a + ' is not near ' + b);
const actor = (shot, name) => person(shot.id(name), look, { at: [200, 500], scale: 0.6, span: [shot.start, shot.end], keys: [{}] });
const base = { size: [400, 600], title: 'Two shots' };

test('shots follow the voice: words, cuts and camera use the measured recording', () => {
  const seen = [];
  const out = story({
    ...base,
    shots: [
      { lead: 0.5, hold: 0.4, turns: [{ who: 'ann', audio: file, text: 'One two', translation: 'Un deux' }],
        draw: (s) => (seen.push(s), { body: actor(s, 'ann'), camera: [{ t: s.start, x: 200, y: 300 }, { t: s.at(0, 1), x: 200, y: 300, zoom: 1.2 }] }) },
      { lead: 0.3, hold: 0.5, turns: [{ who: 'bo', seconds: 0.6, text: 'Hush' }],
        draw: (s) => (seen.push(s), { body: actor(s, 'bo') }) },
    ],
  });
  const [first, second] = seen;
  near(first.lines[0].start, 0.5);
  near(first.lines[0].end, 1.5);
  near(first.at(0, 1), 1.1, 0.05);
  assert.equal(first.end, second.start);
  near(first.end, 1.9);
  near(out.duration, second.start + 0.3 + 0.6 + 0.5);
  near(out.audio[0].at + 0.2, first.lines[0].start);
  assert.equal(out.lesson.lines.length, 2);
  assert.equal(out.lesson.lines[0].translation, 'Un deux');
  assert.ok(out.lesson.lines[0].end <= first.end);
  parseScene(JSON.stringify(out));
});

test('a word cannot start before its line, whatever the lead', () => {
  for (let lead = 0.3; lead < 3; lead += 0.17) {
    const shot = { lead, turns: [{ who: 'ann', audio: file, onsets: [0.05], text: 'Hello' }], draw: (s) => ({ body: actor(s, 'ann') }) };
    const [line] = story({ ...base, shots: [shot] }).lesson.lines;
    assert.equal(line.times[0], line.start);
  }
});

test('one character can speak, think silently and talk from off screen in a single shot', () => {
  const out = story({
    ...base,
    shots: [{
      turns: [
        { who: 'ann', audio: file, text: 'Out loud' },
        { who: 'ann', seconds: 0.5, text: 'Hm' },
        { who: 'bo', audio: file, text: 'Off screen', off: true },
      ],
      draw: (s) => ({ body: actor(s, 'ann') }),
    }],
  });
  const { speakers, lines } = out.lesson;
  assert.equal(speakers[lines[0].speaker].mouth, 's0-ann-mouth');
  assert.equal(speakers[lines[1].speaker].mouth, undefined);
  assert.equal(speakers[lines[2].speaker].mouth, undefined);
  parseScene(JSON.stringify(out));
});

test('sounds step back under a voice, and stop with the picture', () => {
  const tone = (at, duration = 0.2) => ({ type: 'tone', at, hz: 440, duration, volume: 0.4, release: 0.15 });
  const make = (extra) =>
    story({
      ...base, ...extra,
      shots: [{ lead: 0.5, hold: 1, turns: [{ who: 'ann', audio: file, text: 'One two' }], draw: (s) => ({ body: actor(s, 'ann'), audio: [tone(0.05), tone(0.9)] }) }],
      audio: (duration) => [tone(duration - 0.1), tone(duration - 0.01)],
    });
  const out = make({});
  const tones = out.audio.filter((c) => c.type === 'tone');
  const at = (t) => tones.find((c) => Math.abs(c.at - t) < 1e-6);
  assert.equal(at(0.05).volume, 0.4);
  assert.ok(at(0.9).volume < 0.2);
  assert.equal(tones.length, 3);
  const last = at(out.duration - 0.1);
  near(last.at + last.duration, out.duration, 1e-6);
  assert.ok(last.release < last.duration);
  assert.equal(make({ duck: 1 }).audio.find((c) => c.at === 0.9).volume, 0.4);
  assert.throws(() => make({ duck: 0 }), /duck/);
  parseScene(JSON.stringify(out));
});

test('a recording plays slower at the same pitch, and its measured words move with it', () => {
  const [{ data }] = measured([{ ...file, speed: 0.5 }]);
  const end = data.findLastIndex((v) => Math.abs(v) > 0.1) / MASTER_RATE;
  near(end, 2.4, 0.04);
  // Count zero crossings inside the second burst. Halving the speed must not halve the pitch.
  const slice = data.slice(1.8 * MASTER_RATE, 2.2 * MASTER_RATE);
  let crossings = 0;
  for (let i = 1; i < slice.length; i++) if (slice[i - 1] < 0 !== slice[i] < 0) crossings++;
  near(crossings / 2 / 0.4, 300, 15);
  let slow;
  story({ ...base, shots: [{ lead: 0.6, turns: [{ who: 'ann', audio: { ...file, speed: 0.5 }, text: 'One two' }], draw: (s) => ((slow = s), { body: actor(s, 'ann') }) }] });
  near(slow.at(0, 1) - slow.at(0, 0), 1.2, 0.1);
  const cue = (patch) => JSON.stringify({ svg: '<svg viewBox="0 0 16 16"/>', duration: 3, audio: [{ ...file, ...patch }] });
  assert.throws(() => parseScene(cue({ speed: 0.4 })));
  // One second of recording lasts two at half speed, so this cue would run past the end.
  assert.throws(() => parseScene(cue({ at: 1.5, duration: 1, speed: 0.5 })), /outside duration/);
  // offset and duration are recording seconds, so speed must not cut the clip short.
  const { scene } = parseScene(cue({ offset: 0.7, duration: 0.6, speed: 0.5 }));
  const [cut] = sources(scene, home);
  near(cut.data.length / MASTER_RATE, 1.2, 0.01);
});

test('mistakes in a shot list name the problem', () => {
  const one = (turn) => () => story({ ...base, shots: [{ turns: [turn], draw: () => ({ body: el('g') }) }] });
  assert.throws(() => story({ ...base, shots: [] }), /at least one shot/);
  assert.throws(one({ who: 'ann', text: 'Hi' }), /audio cue or a length/);
  assert.throws(one({ who: 'ann', seconds: 1 }), /text or words/);
  assert.throws(one({ who: 'ann', seconds: 1, text: 'One two', onsets: [0] }), /one onset per word/);
  assert.throws(one({ who: 'ann', seconds: 1, text: 'Hi', mood: 'sad' }), /Unknown turn field mood/);
});
