import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MASTER_RATE } from '../src/audio.js';
import { wordTimes, mouthKeys } from '../src/timing.js';

// A voice track at `at` seconds: 220 Hz bursts over [from, to) seconds of its own time, silence elsewhere.
function track(at, length, bursts, gain = 0.5) {
  const data = Float32Array.from({ length: Math.round(length * MASTER_RATE) }, (_, i) => {
    const t = i / MASTER_RATE;
    return bursts.some(([from, to]) => t >= from && t < to)
      ? gain * Math.sin((2 * Math.PI * 220 * i) / MASTER_RATE)
      : 0;
  });
  return { cue: { at }, data };
}
const near = (actual, expected, tolerance = 0.03) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} is not within ${tolerance} of ${expected}`);

function assertOnsets(onsets, count, start, end) {
  assert.equal(onsets.length, count);
  assert.ok(onsets.every(Number.isFinite));
  assert.ok(onsets[0] >= start, `${onsets[0]} starts before ${start}`);
  assert.ok(onsets.at(-1) < end, `${onsets.at(-1)} is not before ${end}`);
  for (let i = 1; i < onsets.length; i++)
    assert.ok(onsets[i] > onsets[i - 1], `onset ${i} does not increase`);
}

test('without audio, onsets start at start, stay before end and give longer words more time', () => {
  const words = ['a', 'remarkably', 'long', 'line'],
    onsets = wordTimes(words, 2, 6);
  assertOnsets(onsets, 4, 2, 6);
  assert.equal(onsets[0], 2);
  assert.ok(onsets[2] - onsets[1] > 2 * (onsets[1] - onsets[0]));
  assert.deepEqual(wordTimes(words, 2, 6), onsets);
  assert.deepEqual(wordTimes(['solo'], 0, 1), [0]);
});

test('punctuation leaves a pause after its word when there is no audio', () => {
  const plain = wordTimes(['Hello', 'there', 'world'], 0, 3),
    comma = wordTimes(['Hello,', 'there', 'world'], 0, 3),
    stop = wordTimes(['Hello.', 'there', 'world'], 0, 3);
  assert.ok(comma[1] > plain[1] && stop[1] > comma[1]);
  assert.ok(wordTimes(['你好。', '世界'], 0, 2)[1] > wordTimes(['你好', '世界'], 0, 2)[1]);
  assert.ok(wordTimes(['قال،', 'نعم'], 0, 2)[1] > wordTimes(['قال', 'نعم'], 0, 2)[1]);
});

test('weights follow each script: CJK characters are syllables and combining marks add no time', () => {
  for (const words of [
    ['東京', 'に', '行きます'],
    ['안녕하세요', '여러분'],
    ['नमस्ते', 'दुनिया'],
    ['Привет', 'мир', '!'],
    ['🙂', '42', 'ok'],
    ['שלום', 'עולם'],
  ])
    assertOnsets(wordTimes(words, 1, 3), words.length, 1, 3);
  const [, han] = wordTimes(['北京大学', 'x'], 0, 1),
    [, latin] = wordTimes(['abcd', 'x'], 0, 1);
  assert.ok(han > latin, 'four Han syllables take longer than four Latin letters');
  assert.deepEqual(wordTimes(['كَتَبَ', 'x'], 0, 1), wordTimes(['كتب', 'x'], 0, 1));
});

test('with audio, the first word lands on the voice even when the cue and the voice start late', () => {
  // The cue starts at 2 s, its voice 0.5 s later. The scene window opens at 1 s.
  const voice = track(2, 2, [
      [0.5, 0.8],
      [1.1, 1.5],
    ]),
    onsets = wordTimes(['first', 'second'], 1, 5, voice);
  assertOnsets(onsets, 2, 1, 5);
  near(onsets[0], 2.5);
  near(onsets[1], 3.1);
});

test('a long pause becomes a word boundary and no word starts inside it', () => {
  const voice = track(1, 4, [
      [0, 0.3],
      [0.35, 0.65],
      [1.85, 2.2],
    ]),
    onsets = wordTimes(['one', 'two', 'three'], 0, 4, voice);
  assertOnsets(onsets, 3, 0, 4);
  near(onsets[0], 1);
  near(onsets[2], 2.85);
  assert.ok(onsets[1] > 1.15 && onsets[1] < 1.5, `two starts at ${onsets[1]}`);
  assert.ok(
    onsets.every((t) => t < 1.66 || t > 2.84),
    'no onset in the pause',
  );
});

test('with audio, words split continuous speech by weight across languages', () => {
  const voice = track(0, 2, [[0.5, 1.5]]),
    [, ni] = wordTimes(['東京都', 'に'], 0, 2, voice);
  // Weights 2 + 9 and 2 + 2: the particle starts 11/15 of the way through the voiced second.
  near(ni, 0.5 + 11 / 15);
  const paused = track(0, 3, [
      [0.2, 0.9],
      [1.6, 2.0],
    ]),
    onsets = wordTimes(['こんにちは', '世界'], 0, 3, paused);
  near(onsets[0], 0.2);
  near(onsets[1], 1.6);
});

test('audio outside the scene window is ignored', () => {
  const voice = track(0, 3, [
    [0.2, 0.6],
    [1.5, 1.9],
  ]);
  near(wordTimes(['late'], 1, 3, voice)[0], 1.5);
  const onsets = wordTimes(['a', 'b', 'c'], 0.3, 0.5, voice);
  assertOnsets(onsets, 3, 0.3, 0.5);
  near(onsets[0], 0.3, 0.001);
});

test('a silent track, or one that misses the window, falls back to text weights', () => {
  const words = ['quiet', 'words', 'here'],
    expected = wordTimes(words, 1, 4);
  assert.deepEqual(wordTimes(words, 1, 4, track(0, 5, [])), expected);
  assert.deepEqual(wordTimes(words, 1, 4, track(10, 1, [[0, 1]])), expected);
  assert.deepEqual(wordTimes(words, 1, 4, { cue: { at: 0 }, data: new Float32Array(0) }), expected);
});

test('onsets stay strict and in bounds when there are many words or the voice runs to the end', () => {
  const many = Array.from({ length: 200 }, (_, i) => 'w' + i);
  assertOnsets(wordTimes(many, 10, 10.05), 200, 10, 10.05);
  assertOnsets(wordTimes(many, 10, 10.05, track(10, 1, [[0, 1]])), 200, 10, 10.05);
  const end = wordTimes(['tail', 'end'], 0, 1, track(0, 1, [[0.9, 1]]));
  assertOnsets(end, 2, 0, 1);
  assertOnsets(wordTimes(['x', 'y'], 89.9, 90), 2, 89.9, 90);
});

test('wordTimes rejects bad words, windows and tracks', () => {
  for (const words of [[], [''], ['ok', 3], 'text', null]) assert.throws(() => wordTimes(words, 0, 1));
  for (const [start, end] of [
    [1, 1],
    [2, 1],
    [-1, 1],
    [0, 91],
    [0, NaN],
    [Infinity, 2],
  ])
    assert.throws(() => wordTimes(['a'], start, end));
  assert.throws(() => wordTimes(['a'], 0, 1, { cue: {}, data: new Float32Array(1) }));
  assert.throws(() => wordTimes(['a', 'b'], 0, 1e-6));
});

function assertKeys(keys, start, end) {
  assert.equal(keys[0][0], start);
  assert.equal(keys.at(-1)[0], end);
  assert.equal(keys[0][1], 0);
  assert.equal(keys.at(-1)[1], 0);
  for (let i = 1; i < keys.length; i++) {
    assert.ok(keys[i][0] > keys[i - 1][0], `key ${i} does not increase`);
    assert.ok(keys[i][0] - keys[i - 1][0] <= 1 / 12 + 1e-6);
  }
  assert.ok(keys.every(([, v]) => v >= 0 && v <= 1));
}

test('mouth keys cover exactly start to end at 12 Hz', () => {
  const keys = mouthKeys(1.25, 3.5, track(1, 3, [[0, 3]]));
  assertKeys(keys, 1.25, 3.5);
  assert.ok(Math.abs(keys.length - 2.25 * 12) <= 2);
  near(keys[1][0] - keys[0][0], 1 / 12, 1e-6);
  assertKeys(mouthKeys(0, 0.01), 0, 0.01);
  assert.equal(mouthKeys(0, 0.01).length, 2);
});

test('the mouth closes in silence and opens on speech, however loud the voice is', () => {
  const bursts = [
      [0.2, 0.8],
      [1.8, 2.4],
    ],
    keys = mouthKeys(0, 3, track(0, 3, bursts));
  assertKeys(keys, 0, 3);
  const at = (from, to) => keys.filter(([t]) => t >= from && t <= to).map(([, v]) => v);
  assert.ok(
    at(0.35, 0.65).every((v) => v > 0.8),
    'open while speaking',
  );
  assert.ok(
    at(1.0, 1.6).every((v) => v === 0),
    'closed in the pause',
  );
  assert.ok(
    at(0, 0.1).every((v) => v === 0),
    'closed before the voice',
  );
  const quiet = mouthKeys(0, 3, track(0, 3, bursts, 0.005));
  keys.forEach(([t, v], i) => {
    assert.equal(quiet[i][0], t);
    near(quiet[i][1], v, 0.01);
  });
});

test('mouth keys follow loudness within a line and use only the window of the track', () => {
  const at = 2,
    data = Float32Array.from({ length: 2 * MASTER_RATE }, (_, i) => {
      const gain = i < MASTER_RATE ? 0.5 : 0.05;
      return gain * Math.sin((2 * Math.PI * 220 * i) / MASTER_RATE);
    }),
    keys = mouthKeys(1.5, 4.5, { cue: { at }, data });
  assertKeys(keys, 1.5, 4.5);
  const mean = (from, to) => {
    const v = keys.filter(([t]) => t >= from && t <= to).map(([, x]) => x);
    return v.reduce((a, b) => a + b, 0) / v.length;
  };
  assert.equal(mean(1.6, 1.9), 0);
  assert.ok(mean(2.2, 2.8) > mean(3.2, 3.8) + 0.3, 'louder speech opens wider');
  assert.equal(mean(4.1, 4.4), 0);
});

test('mouth keys without a track chatter deterministically, and a silent track keeps them closed', () => {
  const idle = mouthKeys(0, 2);
  assertKeys(idle, 0, 2);
  assert.ok(idle.filter(([, v]) => v > 0.5).length >= 6);
  assert.deepEqual(mouthKeys(0, 2), idle);
  assert.ok(mouthKeys(0, 2, track(0, 2, [])).every(([, v]) => v === 0));
  assert.throws(() => mouthKeys(3, 2));
  assert.throws(() => mouthKeys(0, 1, { data: new Float32Array(4) }));
});

test('Ethiopic syllables and punctuation receive reading time', () => {
  const onset = (first) => wordTimes([first, 'abc'], 0, 1)[1];
  assert.ok(onset('ሰላም') > onset('abc'));
  assert.ok(onset('ሰላም።') > onset('ሰላም፣'));
  assert.ok(onset('ሰላም፣') > onset('ሰላም'));
});
