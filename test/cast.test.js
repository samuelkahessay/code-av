import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { wav, MASTER_RATE } from '../src/audio.js';

const home = mkdtempSync(join(tmpdir(), 'code-av-cast-'));
process.env.CODE_AV_HOME = home;
const { render, canvas, browser } = await import('../src/render.js');
const { setup } = await import('../src/media.js');
const { el, scene } = await import('../src/kit.js');
const { person, puppet, face, reach, moods, shake, nod, HIP_HEIGHT } = await import('../src/cast.js');
const { parseScene } = await import('../src/scene.js');
setup();
after(() => rmSync(home, { recursive: true, force: true }));

const look = { skin: '#8d5a3a', shade: '#74452b', top: '#3c7a5b', trim: '#e6b94a', bottom: '#33415e', hairColor: '#20151a' };
const span = [0, 3];
const stand = { at: [200, 520], span };
const stage = (body, more) => scene({ size: [400, 600], title: 'Cast', duration: 3, fps: 10, body, ...more });

// Opens a built scene and reads it at chosen times. read runs in the page.
async function open(built, use) {
  const { files } = await render(JSON.stringify(built), { mode: 'preview' });
  const engine = await browser();
  try {
    const { page } = await canvas(engine, readFileSync(files.svg, 'utf8'), 400, 600, true);
    await use((t, read, arg) =>
      page.evaluate(([t, read, arg]) => {
        const root = document.documentElement;
        root.pauseAnimations();
        root.setCurrentTime(t);
        return new Function('arg', 'const box = (id) => { const r = document.getElementById(id).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }; ' + read)(arg);
      }, [t, read, arg]),
    );
  } finally {
    await engine.close();
  }
}
const near = (a, b, by, what) => assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) <= by, what + ': ' + a + ' is not near ' + b);

test('reach puts the hand on its target, bends the elbow outward and refuses a target too far away', () => {
  const [a, b] = [74, 68];
  for (const [target, side] of [[[90, 40], 1], [[-90, -30], -1], [[10, 120], 1], [[0, 142], -1], [[-20, -100], -1]]) {
    const [upper, fore] = reach([0, 0], target, [a, b], side).map((d) => (d * Math.PI) / 180);
    const hand = [-a * Math.sin(upper) - b * Math.sin(upper + fore), a * Math.cos(upper) + b * Math.cos(upper + fore)];
    near(hand, target, 0.2, 'hand');
  }
  // Both elbows are possible for a hand straight below. Each arm bends away from the body.
  assert.ok(-Math.sin((reach([0, 0], [0, 100], [a, b], 1)[0] * Math.PI) / 180) > 0);
  assert.ok(-Math.sin((reach([0, 0], [0, 100], [a, b], -1)[0] * Math.PI) / 180) < 0);
  assert.throws(() => reach([0, 0], [200, 0], [a, b], 1), /units out of reach/);
});

test('a held prop follows the hand to each target while the body walks, hops and leans back', async () => {
  const prop = el('circle', { id: 'cup', r: 6, fill: '#00ff00' });
  const actor = person('ann', look, {
    ...stand,
    hold: { R: prop },
    keys: [
      { R: [90, -60] },
      { t: 0.5, dur: 0.3, R: [60, -190] },
      { t: 1, dur: 0.5, at: [260, 520], walk: true },
      { t: 2, dur: 0.2, hop: 30 },
    ],
  });
  await open(stage(actor), async (at) => {
    // Hand targets are measured from the hip. Breathing moves the hand by up to 2.5 units.
    const hip = [200, 520 - HIP_HEIGHT];
    near(await at(0.2, 'return box("cup")'), [hip[0] + 90, hip[1] - 60], 4, 'start');
    near(await at(0.9, 'return box("cup")'), [hip[0] + 60, hip[1] - 190], 4, 'raised');
    near(await at(1.7, 'return box("cup")'), [hip[0] + 120, hip[1] - 190], 4, 'after walking');
    near(await at(2.6, 'return box("cup")'), [hip[0] + 120, hip[1] - 220], 4, 'after hopping');
  });
});

test('keys act in time order however they are listed, and a key without a time is an error', async () => {
  const keys = [{ L: [-80, 0] }, { t: 1.6, dur: 0.2, at: [300, 520] }, { t: 0.4, dur: 0.2, at: [100, 520] }];
  const shuffled = person('ann', look, { ...stand, keys });
  assert.equal(shuffled, person('ann', look, { ...stand, keys: [keys[0], keys[2], keys[1]] }));
  assert.throws(() => person('ann', look, { ...stand, keys: [{}, { mood: 'sad' }] }), /ann has a key without a time/);
  assert.throws(() => person('ann', look, { ...stand, keys: [{ mood: 'grumpy' }] }), /Unknown mood grumpy/);
  assert.throws(() => person('ann', look, { ...stand, keys: [{ gripR: 'claw' }] }), /Unknown grip claw/);
  assert.throws(() => person('ann', look, { ...stand, keys: [{ R: [400, 0] }] }), /out of reach/);
});

test('every mood, pose option and animal builds a valid scene', () => {
  const cast = Object.keys(moods).map((mood, i) => person('p' + i, look, { ...stand, scale: 0.3, keys: [{ mood }, { t: 1, mood: 'neutral' }] }));
  const legs = ['stand', 'sit', 'none'].map((legs, i) => person('l' + i, { ...look, skirt: i === 0, beard: i === 1, lash: true, sleeve: 'short', hair: 'long' }, { ...stand, legs, keys: [{ flush: 0.4 }, ...shake(0.5), ...nod(2)] }));
  const egg = puppet('egg', { body: el('ellipse', { rx: 40, ry: 50, fill: '#fff' }), head: { at: [0, -20], face: { lid: '#eee' } } }, { at: [200, 300], span, keys: [{ mood: 'happy' }, { t: 1, hop: 20, tilt: 8 }] });
  parseScene(JSON.stringify(stage([cast, legs, egg])));
});

test('a face leaves its expression to talk and returns to it when the voice stops, not when the caption ends', async () => {
  // Two syllables with a pause between them, from 0.1 to 0.4 and 0.6 to 0.9 seconds.
  const take = Float32Array.from({ length: 1.5 * MASTER_RATE }, (_, i) => {
    const t = i / MASTER_RATE;
    return (t > 0.1 && t < 0.4) || (t > 0.6 && t < 0.9) ? 0.5 * Math.sin(i / 20) : 0;
  });
  writeFileSync(join(home, 'audio', 'take.wav'), wav(take, MASTER_RATE));
  const lid = '#74452b';
  const lesson = (speaker) => ({ panel: false, speakers: [speaker], lines: [{ text: 'Hello there', start: 0.5, end: 2.8, cue: 0 }] });
  const built = (speaker) =>
    stage(el('g', { transform: 'translate(200 300)' }, face('ann', { span, lid, keys: [{ mood: 'smug' }] })), {
      audio: [{ type: 'file', file: 'take.wav', at: 0.5 }],
      lesson: lesson(speaker),
    });
  await open(built({ mouth: 'ann-mouth', rest: 'ann-rest' }), async (at) => {
    const mouths = 'return ["ann-rest", "ann-mouth"].map((id) => getComputedStyle(document.getElementById(id)).display !== "none")';
    assert.deepEqual(await at(0.2, mouths), [true, false]);
    assert.deepEqual(await at(1, mouths), [false, true]);
    assert.deepEqual(await at(2, mouths), [true, false], 'the caption is still up');
    // The mouth never closes so far that it disappears.
    for (let t = 0.65; t < 1.35; t += 0.05)
      assert.ok((await at(t, 'return document.getElementById("ann-mouth").getBoundingClientRect().height')) > 3, 'mouth at ' + t);
  });
  assert.throws(() => parseScene(JSON.stringify(built({ rest: 'ann-rest' }))), /resting mouth/);
  assert.throws(() => parseScene(JSON.stringify(built({ mouth: 'ann-mouth', rest: 'nobody' }))), /resting mouth/);
});

test('flush reddens the skin and leaves the eyes clear', async () => {
  const actor = person('ann', look, { at: [200, 560], scale: 1.4, legs: 'none', span, keys: [{ mood: 'shock' }, { t: 1, dur: 0.3, flush: 0.7 }] });
  const source = JSON.stringify(stage(actor));
  const shot = async (time) => {
    const { files } = await render(source, { mode: 'preview', time });
    const data = execFileSync('ffmpeg', ['-v', 'error', '-i', files.png, '-vf', 'crop=200:300:100:100', '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-'], { maxBuffer: 1 << 22 });
    let red = 0,
      white = 0;
    for (let i = 0; i < data.length; i += 3) {
      if (data[i] > 170 && data[i + 1] < 90 && data[i + 2] < 90) red++;
      if (data[i] > 240 && data[i + 1] > 235 && data[i + 2] > 215) white++;
    }
    return { red, white };
  };
  const [calm, hot] = await Promise.all([shot(0.5), shot(2)]);
  assert.ok(hot.red > calm.red + 2000, JSON.stringify([calm, hot]));
  assert.ok(calm.white > 300 && hot.white > calm.white * 0.9, JSON.stringify([calm, hot]));
});
