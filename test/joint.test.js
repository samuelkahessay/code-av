import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { wav, MASTER_RATE } from '../src/audio.js';
import { parseScene } from '../src/scene.js';

const home = mkdtempSync(join(tmpdir(), 'code-av-joint-'));
process.env.CODE_AV_HOME = home;
const { render, canvas, browser } = await import('../src/render.js');
const { setup } = await import('../src/media.js');
const { el, joint, move, animate, scene } = await import('../src/kit.js');
const { build, robot, poses } = await import('../examples/signal-crew.js');
setup();
after(() => rmSync(home, { recursive: true, force: true }));

const arm = scene({
  size: [240, 240],
  duration: 2,
  fps: 8,
  background: '#000000',
  body: el(
    'g',
    { transform: 'translate(20 10) scale(2)' },
    joint(
      [40, 30],
      10,
      move('rotate', [30, 120], 1, { id: 'swing', repeat: 'freeze' }),
      el(
        'circle',
        { r: 4, fill: '#ff0000' },
        animate('fill', ['#ff0000', '#ffff00'], 0.25, { id: 'light', repeat: 'freeze' }),
      ),
      joint(
        [0, 30],
        -90,
        joint(
          [0, 20],
          0,
          el('rect', { x: -2, y: 0, width: 4, height: 10, fill: '#0099ff' }),
          el('circle', { r: 3, fill: '#00ff00' }),
        ),
      ),
    ),
  ),
  audio: [{ type: 'tone', at: 0.5, duration: 1, hz: 400, volume: 0.4, attack: 0.01, release: 0.01 }],
  lesson: {
    panel: false,
    lines: [{
      text: 'Swing light', start: 0.5, end: 1.9, times: [0.5, 1.25],
      actions: [{ id: 'swing', word: 0 }, { id: 'light', word: 1 }],
    }],
  },
});

test('word actions turn the arm and light its shoulder while the hand carries the prop', async () => {
  const { files } = await render(JSON.stringify(arm));
  const decode = (...options) =>
    execFileSync('ffmpeg', ['-v', 'error', '-i', files.mp4, ...options, '-'], { maxBuffer: 4 << 20 });
  const movie = decode('-an', '-pix_fmt', 'rgb24', '-f', 'rawvideo');
  const pcm = decode('-vn', '-f', 's16le');
  assert.equal(movie.length, 16 * 240 * 240 * 3);
  for (let frame = 0; frame < 16; frame++) {
    const time = frame / arm.fps;
    const pixel = (x, y) => {
      const i = ((frame * 240 + Math.round(y)) * 240 + Math.round(x)) * 3;
      return movie.subarray(i, i + 3);
    };
    const angle = time < 0.5 ? 10 : 30 + 90 * Math.min(1, time - 0.5);
    const a = (angle * Math.PI) / 180;
    const elbowX = 100 - 60 * Math.sin(a), elbowY = 70 + 60 * Math.cos(a);
    const alongForearm = (d) => pixel(elbowX + d * Math.cos(a), elbowY + d * Math.sin(a));
    const [red, green] = pixel(100, 70);
    assert.ok(red > 180, 'shoulder stays attached at ' + time);
    if (time <= 1.25) assert.ok(green < 80, 'light off at ' + time);
    if (time >= 1.5) assert.ok(green > 180, 'light on at ' + time);
    assert.ok(alongForearm(40)[1] > 180, 'hand at ' + time);
    assert.ok(alongForearm(54)[2] > 180, 'prop at ' + time);

    const start = time * MASTER_RATE;
    let peak = 0;
    for (let i = start; i < start + MASTER_RATE / arm.fps; i++)
      peak = Math.max(peak, Math.abs(pcm.readInt16LE(i * 2)));
    assert.equal(peak > 1000, time >= 0.5 && time < 1.5, 'sound during swing at ' + time);
  }
});

function voice(file, spans) {
  const samples = Float32Array.from({ length: 8 * MASTER_RATE }, (_, i) => {
    const t = i / MASTER_RATE;
    return spans.some(([a, b]) => t > a && t < b) ? 0.5 * Math.sin(2 * Math.PI * 240 * t) : 0;
  });
  writeFileSync(join(home, 'audio', file), wav(samples, MASTER_RATE));
  return { type: 'file', file };
}

test('two copies of one robot bind their own mouth and word-triggered gesture', async () => {
  const voices = [
    voice('pip.wav', [
      [0.5, 2.5],
      [5.9, 7.5],
    ]),
    voice('odo.wav', [[3.1, 5.3]]),
  ];
  assert.throws(() => build({ voices: voices.slice(1) }), /one voice cue per robot/);
  const { files } = await render(JSON.stringify(build({ voices, panel: false })), { mode: 'preview' });
  assert.equal(JSON.parse(readFileSync(files.source)).lesson.panel, false);
  const [first, second] = JSON.parse(readFileSync(files.timings, 'utf8'));
  const pipWord = first.times[1],
    odoWord = second.times[1];
  const engine = await browser();
  try {
    const { page } = await canvas(engine, readFileSync(files.svg, 'utf8'), 1280, 720, true);
    const state = (t) =>
      page.evaluate((t) => {
        const root = document.documentElement;
        root.pauseAnimations();
        root.setCurrentTime(t);
        const elbow = (name) =>
          document.getElementById(name + '-wave').parentNode.transform.animVal.getItem(0).angle;
        const mouth = (name) => getComputedStyle(document.getElementById(name + '-mouth')).display;
        return { pip: elbow('pip'), odo: elbow('odo'), pipMouth: mouth('pip'), odoMouth: mouth('odo') };
      }, t);
    const pipRest = poses.seated.elbow,
      odoRest = poses.standing.elbow;
    const before = await state(pipWord - 0.05);
    assert.equal(before.pip, pipRest);
    const pipWaves = await state(pipWord + 0.35);
    assert.ok(Math.abs(pipWaves.pip - pipRest) > 10, 'pip waves on its word');
    assert.equal(pipWaves.odo, odoRest);
    assert.deepEqual([pipWaves.pipMouth, pipWaves.odoMouth], ['inline', 'none']);
    const odoWaves = await state(odoWord + 0.35);
    assert.ok(Math.abs(odoWaves.odo - odoRest) > 10, 'odo waves on its word');
    assert.equal(odoWaves.pip, pipRest);
    assert.deepEqual([odoWaves.pipMouth, odoWaves.odoMouth], ['none', 'inline']);
  } finally {
    await engine.close();
  }
});

test('editing one draft leaves the next dialogue, gestures and sounds unchanged', () => {
  const original = structuredClone(build());
  const draft = build();
  draft.lesson.lines[0].text = 'Later!';
  draft.lesson.lines[0].actions[0].word = 0;
  draft.audio[0].hz = 480;
  assert.deepEqual(build(), original);
});

test('the example writes a portable scene, and a reused prefix is a duplicate id', () => {
  const out = join(home, 'signal-crew.json');
  execFileSync(process.execPath, ['examples/signal-crew.js', out]);
  const { scene: made } = parseScene(readFileSync(out, 'utf8'));
  assert.deepEqual(new Set(made.audio.map((a) => a.type)), new Set(['tone', 'noise']));
  const look = { x: 300, pose: 'standing', body: '#36b5a6', deep: '#1d6f73', trim: '#c9fff3', flag: '#ffd23f' };
  const pair = (a, b) =>
    JSON.stringify(scene({ size: [640, 360], duration: 1, body: [robot(a, look), robot(b, look)] }));
  assert.ok(parseScene(pair('pip', 'kim')));
  assert.throws(() => parseScene(pair('pip', 'pip')), /duplicate SVG id pip-/);
});
