import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { wav, MASTER_RATE } from '../src/audio.js';
import { parseScene } from '../src/scene.js';

const home = mkdtempSync(join(tmpdir(), 'code-av-lessons-'));
process.env.CODE_AV_HOME = home;
const { render, canvas, browser } = await import('../src/render.js');
const { setup } = await import('../src/media.js');
setup();
after(() => rmSync(home, { recursive: true, force: true }));

const svg = `<svg viewBox="0 0 400 500">
  <g transform="translate(0 75)">
    <animateTransform attributeName="transform" type="translate" from="80 75" to="320 75" dur="2s"/>
    <g id="speaker"/>
    <g id="mouth" display="none"><ellipse rx="12" ry="10"/></g>
  </g>
</svg>`;
const source = (lesson, patch = {}) => JSON.stringify({ svg, duration: 2, fps: 6, lesson, ...patch });
const file = { type: 'file', file: 'voice.wav', at: 0.2 };
const sample = Float32Array.from({ length: 1.5 * MASTER_RATE }, (_, i) => {
  const t = i / MASTER_RATE;
  return (t > 0.1 && t < 0.48) || (t > 0.92 && t < 1.38) ? 0.6 * Math.sin(2 * Math.PI * 320 * t) : 0;
});
writeFileSync(join(home, 'audio', file.file), wav(sample, MASTER_RATE));
const simple = { text: 'Two words', start: 0.1, end: 1.9 };

test('lesson validation catches ambiguous text, overlapping lines, broken references and unsafe markup', () => {
  for (const line of [
    { ...simple, times: [0.5] },
    { ...simple, times: [0.6, 0.6] },
    { ...simple, times: [0, 0.8] },
    { ...simple, times: [0.5, 1.9] },
    { ...simple, words: [{ text: 'one' }] },
    { ...simple, cue: 0 },
    { ...simple, speaker: 1 },
    { ...simple, end: 3 },
    { text: 'Untimed' },
    { ...simple, text: 'Oops\x00' },
  ])
    assert.throws(() => parseScene(source({ lines: [line] })));
  assert.throws(() => parseScene(source({ lines: [simple, simple] })), /overlap/);
  assert.throws(() => parseScene(source({ lines: [simple] }, { captions: [simple] })), /subtitles/);
  for (const speaker of [
    { mouth: 'speaker' },
    { tail: 'missing' },
    { tail: 'x" onload="' },
    { ink: 'url(#x)' },
  ])
    assert.throws(() => parseScene(source({ speakers: [speaker], lines: [simple] }, { audio: [file] })));
});

test('one take supplies line boundaries, subtitles, word onsets and mouth movement without keyframes', async () => {
  const lesson = {
    speakers: [{ mouth: 'mouth', tail: 'speaker', y: 250 }],
    lines: [{ text: 'Hello' }, { text: 'World' }],
  };
  const result = await render(source(lesson, { audio: [file] }));
  const read = (key) => readFileSync(result.files[key], 'utf8');
  const [first, second] = JSON.parse(read('timings'));
  assert.ok(Math.abs(first.start - 0.3) < 0.04 && first.end === second.start);
  assert.ok(second.times[0] >= 1 && second.times[0] < 1.5);
  assert.ok(second.end <= 2 && second.end > 1.7);
  assert.match(read('srt'), /Hello\n\n2\n.*\nWorld/);
  assert.equal(JSON.parse(read('source')).lesson.lines[0].times, undefined);
  const again = await render(read('source'), { mode: 'preview' });
  assert.equal(readFileSync(again.files.timings, 'utf8'), read('timings'));
  const engine = await browser();
  try {
    const { page } = await canvas(engine, readFileSync(again.files.svg, 'utf8'), 400, 500, true);
    const inspect = (t) =>
      page.evaluate((t) => {
        document.documentElement.pauseAnimations();
        document.documentElement.setCurrentTime(t);
        const mouth = document.getElementById('mouth');
        const tail = document.querySelector('path');
        return [
          getComputedStyle(mouth).display,
          mouth.getCTM().d,
          tail.getPointAtLength(tail.getTotalLength() / 2).matrixTransform(tail.getCTM()).x,
        ];
      }, t);
    assert.equal((await inspect(0.1))[0], 'none');
    const open = await inspect(0.45),
      pause = await inspect(0.85);
    assert.equal(open[0], 'inline');
    assert.ok(open[1] > pause[1] + 0.4);
    assert.ok(pause[2] - open[2] > 25);
    assert.equal((await inspect(1.75))[0], 'none');
  } finally {
    await engine.close();
  }
});

test('multilingual labels follow exact onsets, escape text and wrap inside the panel', async () => {
  const lesson = {
    speakers: [{ width: 270, size: 36, accent: '#cc3300' }],
    lines: [
      {
        start: 0,
        end: 2,
        times: [0, 1],
        translation: 'Hello & welcome <here>',
        words: [
          { text: 'ሰላም', reading: 'selam' },
          { text: '你好', reading: 'nǐ hǎo', breakBefore: true },
        ],
      },
    ],
  };
  const { files } = await render(source(lesson), { mode: 'preview' });
  assert.match(readFileSync(files.srt, 'utf8'), /ሰላም 你好\nHello & welcome <here>/);
  const engine = await browser();
  try {
    const { page } = await canvas(engine, readFileSync(files.svg, 'utf8'), 400, 500, true);
    const colors = await page.evaluate(() => {
      document.documentElement.pauseAnimations();
      document.documentElement.setCurrentTime(0.4);
      const labels = [...document.querySelectorAll('text')];
      const rect = document.querySelector('rect').getBoundingClientRect();
      const fits = labels.every((l) => {
        const r = l.getBoundingClientRect();
        return r.left >= rect.left && r.right <= rect.right && r.top >= rect.top && r.bottom <= rect.bottom;
      });
      const at = (t) => {
        document.documentElement.pauseAnimations();
        document.documentElement.setCurrentTime(t);
        return labels.slice(0, 4).map((l) => getComputedStyle(l).fill);
      };
      return [fits, at(0.5), at(1)];
    });
    assert.ok(colors[0]);
    assert.deepEqual(colors[1].slice(0, 2), ['rgb(204, 51, 0)', 'rgb(204, 51, 0)']);
    assert.deepEqual(colors[2].slice(2), colors[1].slice(0, 2));
    assert.notEqual(colors[2][0], colors[1][0]);
  } finally {
    await engine.close();
  }
  await assert.rejects(
    render(source({ ...lesson, speakers: [{ width: 30, size: 36 }] }), { mode: 'preview' }),
    /does not fit/,
  );
});

test('dialogue sequences recordings with their quiet tails and calculates the entire scene duration', async () => {
  const { dialogue } = await import('../src/kit.js');
  const audio = { type: 'file', file: file.file };
  const turns = [
    { audio, text: 'first' },
    { audio, text: 'second' },
  ];
  const clip = dialogue(turns, { gap: 0.25 });
  assert.deepEqual(
    clip.audio.map((c) => c.at),
    [0.25, 2],
  );
  assert.equal(clip.duration, 3.75);
  const source = JSON.stringify({ svg, ...clip });
  const result = await render(source, { mode: 'preview' });
  const [a, b] = JSON.parse(readFileSync(result.files.timings));
  assert.ok(a.start > 0.3 && a.end < b.start && b.start > 2.05);
  assert.throws(() => dialogue([{ audio: file, text: 'already timed' }]), /untimed/);
  assert.throws(() => dialogue(turns, { gap: -1 }));
});

test('a word starts an authored action and retimes it when the narration changes', async () => {
  const svg =
    '<svg viewBox="0 0 400 500"><circle r="8"><set id="pop" attributeName="r" to="30"/></circle></svg>';
  const action = { id: 'pop', word: 1, offset: -0.1 };
  const input = (at, actions = [action]) =>
    source({ lines: [{ ...simple, times: [0.1, at], actions }] }, { svg });
  for (const at of [0.8, 1.4]) {
    const { files } = await render(input(at), { mode: 'preview' });
    const engine = await browser();
    try {
      const { page } = await canvas(engine, readFileSync(files.svg, 'utf8'), 400, 500, true);
      const sizes = await page.evaluate((at) => {
        const root = document.documentElement;
        root.pauseAnimations();
        return [at - 0.12, at - 0.08].map((t) => {
          root.setCurrentTime(t);
          return document.querySelector('circle').r.animVal.value;
        });
      }, at);
      assert.deepEqual(sizes, [8, 30]);
    } finally {
      await engine.close();
    }
  }
  assert.throws(() => parseScene(input(1, [action, action])), /unique animation/);
  assert.throws(() => parseScene(input(1, [{ id: 'pop', word: 2 }])), /word index/);
  assert.throws(() => parseScene(input(1, [{ id: 'missing' }])), /animation id/);
  await assert.rejects(render(input(1, [{ id: 'pop', offset: -2 }]), { mode: 'preview' }), /outside/);
});

test('a partial correction preserves fixed onsets and keeps adjacent estimates in order', async () => {
  const line = { ...simple, text: 'one two three four', times: [null, 0.13, null, 0.2] };
  const { files } = await render(source({ lines: [line] }), { mode: 'preview' });
  const [{ times }] = JSON.parse(readFileSync(files.timings));
  assert.equal(times[1], 0.13);
  assert.equal(times[3], 0.2);
  assert.ok(times[0] >= line.start && times[0] < times[1]);
  assert.ok(times[2] > times[1] && times[2] < times[3]);
  assert.throws(() => parseScene(source({ lines: [{ ...line, times: [0.5, null, 0.4, null] }] })));
});
