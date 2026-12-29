import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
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
  assert.ok(!('panel' in clip.lesson));
  const clean = dialogue(turns, { gap: 0.25, panel: false });
  assert.deepEqual(clean.lesson, { ...clip.lesson, panel: false });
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

test('a hidden panel keeps the voice, mouth, word action, timings and subtitles of the shown lesson', async () => {
  const stage = `<svg viewBox="0 0 400 500"><rect width="400" height="500" fill="#203040"/>
  <g transform="translate(120 70)"><g id="mouth" display="none"><ellipse rx="40" ry="30" fill="#e04050"/></g></g>
  <g transform="translate(40 330)"><g id="speaker"/></g>
  <circle cx="290" cy="70" r="8" fill="#ffd040"><set id="pop" attributeName="r" to="40"/></circle>
</svg>`;
  const input = (panel) =>
    source(
      {
        panel,
        speakers: [{ mouth: 'mouth', tail: 'speaker' }],
        lines: [{ text: 'Hello' }, { text: 'World', actions: [{ id: 'pop', word: 0 }] }],
      },
      { svg: stage, audio: [file] },
    );
  const shown = await render(input(), { time: 0.5 });
  const kept = await render(input(true), { time: 0.5 });
  const hidden = await render(input(false), { time: 0.5 });
  const read = (result, key) => readFileSync(result.files[key]);
  for (const key of ['svg', 'png', 'srt']) assert.ok(read(kept, key).equals(read(shown, key)), key);
  for (const key of ['timings', 'srt', 'wav']) assert.ok(read(hidden, key).equals(read(shown, key)), key);
  const decode = (result, ...args) =>
    execFileSync('ffmpeg', ['-v', 'error', '-i', result.files.mp4, ...args, '-'], { maxBuffer: 1 << 26 });
  const pcm = decode(hidden, '-map', '0:a', '-f', 's16le');
  assert.ok(pcm.equals(decode(shown, '-map', '0:a', '-f', 's16le')));
  const audible = (time) => {
    const start = time * MASTER_RATE;
    for (let i = start; i < start + MASTER_RATE / 50; i++)
      if (Math.abs(pcm.readInt16LE(i * 2)) > 1000) return true;
    return false;
  };
  assert.deepEqual([0, 0.5, 0.9, 1.25, 1.75].map(audible), [false, true, false, true, false]);
  assert.match(read(shown, 'svg').toString(), /<text/);
  assert.doesNotMatch(read(hidden, 'svg').toString(), /<text/);

  assert.equal('panel' in JSON.parse(read(shown, 'source')).lesson, false);
  assert.equal(JSON.parse(read(hidden, 'source')).lesson.panel, false);
  const replay = await render(read(hidden, 'source').toString(), { mode: 'preview', time: 0.5 });
  for (const key of ['timings', 'srt', 'png']) assert.ok(read(replay, key).equals(read(hidden, key)), key);
  assert.ok(!read(replay, 'png').equals(read(shown, 'png')));

  const [W, H] = [400, 500];
  const a = decode(shown, '-pix_fmt', 'rgb24', '-f', 'rawvideo'),
    b = decode(hidden, '-pix_fmt', 'rgb24', '-f', 'rawvideo');
  const red = (movie, f, x, y) => movie[((f * H + y) * W + x) * 3];
  const changedPixels = (first, frame, second, otherFrame, from = 0, to = H) => {
    let n = 0;
    for (let i = from * W; i < to * W; i++) {
      const p = (frame * W * H + i) * 3,
        q = (otherFrame * W * H + i) * 3;
      for (let channel = 0; channel < 3; channel++) {
        if (Math.abs(first[p + channel] - second[q + channel]) <= 48) continue;
        n++;
        break;
      }
    }
    return n;
  };
  const rest = 0,
    speech = 3,
    onset = Math.ceil(JSON.parse(read(shown, 'timings'))[1].times[0] * 6),
    top = 140;
  assert.equal(changedPixels(a, rest, b, rest), 0);
  assert.ok(changedPixels(a, speech, a, rest, top) > 1000, 'the shown panel is on screen');
  for (const f of [speech, onset - 1, onset]) {
    assert.equal(changedPixels(a, f, b, f, 0, top), 0, 'mouth and action at frame ' + f);
    assert.equal(changedPixels(b, f, b, rest, top), 0, 'no panel or tail at frame ' + f);
  }
  assert.ok(red(b, rest, 120, 70) < 80 && red(b, speech, 120, 70) > 150, 'mouth');
  assert.ok(red(b, onset - 1, 315, 70) < 80 && red(b, onset, 315, 70) > 200, 'action');
});

test('nested lights retime only matching actions without absolute ends and pair eligible mouths', async () => {
  const { el, scene } = await import('../src/kit.js');
  const { relight } = await import('../src/light.js');
  const { bindActions, lessonSvg, resolveLesson } = await import('../src/lesson.js');
  const size = [320, 180], light = { from: [160, 90], at: 0.5, size };
  const flash = (id, end) => el('set', { id, attributeName: 'r', to: 12, begin: '0.2s', end });
  const draw = (outer) => relight((inner) => [
    el('circle', { r: 6 }, flash('pop', outer === 'day' && inner === 'night' && '1.9s'), flash('pop-spare')),
    el('g', { id: 'talk', display: 'none', transform: outer === 'day' && inner === 'night' && 'scale(2)' }),
    el('g', { id: 'smile', display: outer === 'dusk' && inner === 'lamp' && 'none' }),
  ], ['night', 'lamp'], { ...light, id: 'desk-sun.2' });
  const body = relight(draw, ['dusk', 'day'], { ...light, id: 'sun.2' });
  const lesson = {
    panel: false, speakers: [{ mouth: 'talk', rest: 'smile' }],
    lines: [{ ...simple, times: [0.1, 1.2], actions: [{ id: 'pop', word: 1, offset: -0.1 }] }],
  };
  const made = scene({ size, duration: 2, audio: [file], body, lesson });
  const { scene: parsed, art } = parseScene(JSON.stringify(made));
  const lines = resolveLesson(parsed, [], []);
  bindActions(art, lines, parsed.duration);
  const begin = (id) => art.animations.get(id).getAttribute('begin');
  for (const id of ['pop', 'pop-desk-sun.2', 'pop-desk-sun.2-sun.2']) assert.equal(begin(id), '1.100000s', id);
  for (const id of ['pop-sun.2', 'pop-spare', 'pop-spare-desk-sun.2-sun.2']) assert.equal(begin(id), '0.2s', id);
  const motion = await lessonSvg(null, lines, art, []);
  assert.deepEqual(Array.from(motion.matchAll(/<set href="#([^"]+)"/g), (m) => m[1]), [
    'smile', 'talk', 'talk-desk-sun.2', 'smile-desk-sun.2-sun.2', 'talk-desk-sun.2-sun.2',
  ]);
  lesson.lines[0].actions = [{ id: 'pop-sun.2' }];
  assert.throws(() => parseScene(JSON.stringify(made)), /absolute end/);
});

test('an action can turn into a static drawing in the next light', async () => {
  const { el, scene } = await import('../src/kit.js');
  const { relight } = await import('../src/light.js');
  const { actionTargets } = await import('../src/relight-copies.js');
  const size = [320, 180];
  const body = relight((light) => light === 'night'
    ? el('circle', { r: 6 }, el('set', { id: 'pop', attributeName: 'r', to: 12, begin: '0.2s' }))
    : el('g', { id: 'pop' }, el('circle', { r: 12 })),
  ['night', 'day'], { size, from: [160, 90], at: 0.5, id: 'light' });
  const { art } = parseScene(JSON.stringify(scene({ size, duration: 2, body })));
  assert.ok(art.groups.has('pop-light'));
  assert.deepEqual(actionTargets(art, 'pop'), [art.animations.get('pop')]);
});

async function litActors() {
  const { el, scene } = await import('../src/kit.js');
  const { relight } = await import('../src/light.js');
  const size = [320, 180];
  const lamp = (id, draw) => relight(draw, ['night', 'day'], { from: [160, 90], at: 0.5, dur: 0.25, size, id });
  const actor = (suffix = '') => [
    el('circle', { r: 6 }, el('set', { id: 'pop' + suffix, attributeName: 'r', to: 12, begin: '0.2s' })),
    el('g', { id: 'talk' + suffix, display: 'none' }),
    el('g', { id: 'smile' + suffix }),
  ];
  const plain = () => el('rect', { width: 10, height: 10 });
  const checkTiming = async (body, suffix, moved, still) => {
    const made = scene({
      size,
      duration: 2,
      audio: [file],
      body,
      lesson: {
        panel: false,
        speakers: [{ mouth: 'talk' + suffix, rest: 'smile' + suffix }],
        lines: [{ ...simple, times: [0.1, 1.2], actions: [{ id: 'pop' + suffix, word: 1, offset: -0.1 }] }],
      },
    });
    const { files } = await render(JSON.stringify(made), { mode: 'preview' });
    const svg = readFileSync(files.svg, 'utf8');
    const begins = Array.from(svg.matchAll(/<set id="pop([^"]*)"[^>]* begin="([^"]+)"/g), (m) => [m[1], m[2]]);
    assert.deepEqual(Object.fromEntries(begins),
      Object.fromEntries([...moved.map((name) => [name, '1.100000s']), ...still.map((name) => [name, '0.2s'])]));
    const driven = Array.from(svg.matchAll(/<set href="#([^"]+)"/g), (m) => m[1]);
    assert.deepEqual(driven.sort(), moved.flatMap((name) => ['talk' + name, 'smile' + name]).sort());
  };
  return { el, lamp, actor, plain, checkTiming };
}

test('a change of light moves only the actions and mouths it drew twice, not lookalikes', async () => {
  const { el, lamp, actor, plain, checkTiming } = await litActors();
  const nested = lamp('sun.2', () => lamp('desk', () => actor()));
  const separateActor = [lamp('spare', plain), actor('-spare')];
  const ownMask = [el('mask', { id: 'crop-mask' }, el('circle', { r: 2 })), actor('-crop')];
  const staticMask = [
    el('radialGradient', { id: 'iris-edge' }), el('mask', { id: 'iris-mask' }, el('circle', { r: 2 })),
    el('g', {}, plain()), el('g', { mask: 'url(#iris-mask)' }, actor('-iris')),
  ];
  const overlappingNames = [lamp('low-sun.3', plain), lamp('sun.3', () => actor('-low'))];
  const appearsLater = lamp('late', (light) => light === 'day' ? actor() : plain());
  const body = [nested, separateActor, ownMask, staticMask, overlappingNames, appearsLater];
  const lookalikes = ['-spare', '-crop', '-iris', '-low', '-low-sun.3', '-late'];
  await checkTiming(body, '', ['', '-desk', '-sun.2', '-desk-sun.2'], lookalikes);
  await checkTiming(body, '-sun.2', ['-sun.2', '-desk-sun.2'], ['', '-desk', ...lookalikes]);
  await checkTiming(body, '-desk', ['-desk', '-desk-sun.2'], ['', '-sun.2', ...lookalikes]);
});

test('an actor keeps its timing in the last light when both lights between leave it out', async () => {
  const { lamp, actor, plain, checkTiming } = await litActors();
  const twoLights = lamp('sun', (sun) => lamp('desk', (desk) => sun === desk ? actor() : plain()));
  await checkTiming(twoLights, '', ['', '-desk-sun'], []);
  const threeLights = lamp('sun', (sun) => lamp('hall', (hall) => lamp('desk', () => sun === hall ? actor() : plain())));
  await checkTiming(threeLights, '', ['', '-desk', '-hall-sun', '-desk-hall-sun'], []);
  await checkTiming(threeLights, '-desk', ['-desk', '-desk-hall-sun'], ['', '-hall-sun']);
});

test('an actor whose own ID ends like the name of an inner light is not its copy', async () => {
  const { lamp, actor, checkTiming } = await litActors();
  const lampLitLater = lamp('sun', (sun) => sun === 'night' ? [actor(), actor('-desk')] : lamp('desk', () => actor()));
  await checkTiming(lampLitLater, '-desk', ['-desk'], ['', '-sun', '-desk-sun']);
  await checkTiming(lampLitLater, '', ['', '-sun', '-desk-sun'], ['-desk']);
  const lampLitFirst = lamp('sun', (sun) => sun === 'night' ? lamp('desk', () => actor()) : [actor(), actor('-desk')]);
  await checkTiming(lampLitFirst, '-desk', ['-desk'], ['', '-sun', '-desk-sun']);
  await checkTiming(lampLitFirst, '', ['', '-desk', '-sun'], ['-desk-sun']);
});

test('a hidden panel keeps lesson validation and skips only the panel fit', async () => {
  for (const panel of ['false', 0, null])
    assert.throws(() => parseScene(source({ panel, lines: [simple] })), /lesson\.panel/);
  const hidden = (lesson, patch) => source({ panel: false, lines: [simple], ...lesson }, patch);
  for (const speaker of [{ mouth: 'speaker' }, { tail: 'missing' }, { tail: 'x" onload="' }])
    assert.throws(() => parseScene(hidden({ speakers: [speaker] }, { audio: [file] })));
  assert.throws(() => parseScene(hidden({ lines: [{ ...simple, actions: [{ id: 'missing' }] }] })), /animation id/);
  assert.throws(() => parseScene(hidden({}, { captions: [simple] })), /subtitles/);
  const narrow = { speakers: [{ width: 30, size: 36 }] };
  await assert.rejects(render(source({ ...narrow, lines: [simple] }), { mode: 'preview' }), /does not fit/);
  const { files } = await render(hidden(narrow), { mode: 'preview' });
  assert.match(readFileSync(files.srt, 'utf8'), /Two words/);
});

test('a name badge names the speaker, and a taught word shares its colour with its meaning', async () => {
  const line = {
    start: 0, end: 2, times: [0, 1], translation: 'My friend, hello!',
    words: [{ text: 'Ami', gloss: 'my friend', color: '#cc3300' }, { text: 'bonjour' }],
  };
  const input = (patch = {}, style = {}) =>
    source({ speakers: [{ name: 'Inès & Co', y: 200, accent: '#226655', ...style }], lines: [{ ...line, ...patch }] });
  const { files } = await render(input(), { mode: 'preview' });
  const engine = await browser();
  try {
    const { page } = await canvas(engine, readFileSync(files.svg, 'utf8'), 400, 500, true);
    const seen = await page.evaluate(() => {
      document.documentElement.pauseAnimations();
      document.documentElement.setCurrentTime(1.5);
      const texts = [...document.querySelectorAll('text')];
      const find = (t) => texts.find((x) => x.textContent === t);
      const badge = find('Inès & Co');
      const chip = badge.previousElementSibling.getBoundingClientRect(),
        name = badge.getBoundingClientRect();
      const meaning = find('My friend, hello!');
      return {
        inside: name.left >= chip.left && name.right <= chip.right && name.top >= chip.top - 2 && name.bottom <= chip.bottom + 2,
        onScreen: chip.top >= 0,
        painted: [...meaning.querySelectorAll('tspan')].map((t) => [t.textContent.trim(), getComputedStyle(t).fill]),
        word: getComputedStyle(find('Ami')).fill,
      };
    });
    assert.deepEqual(seen, {
      inside: true, onScreen: true, painted: [['My', 'rgb(204, 51, 0)'], ['friend,', 'rgb(204, 51, 0)']], word: 'rgb(204, 51, 0)',
    });
  } finally {
    await engine.close();
  }
  assert.throws(() => parseScene(input({ words: [{ text: 'Ami', gloss: 'enemy' }, { text: 'bonjour' }] })), /gloss is not in the translation: enemy/);
  await assert.rejects(render(input({}, { y: 2 }), { mode: 'preview' }), /does not fit/);
});
