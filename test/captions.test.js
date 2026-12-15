import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { voiced, wav, MASTER_RATE } from '../src/audio.js';

const dir = mkdtempSync(join(tmpdir(), 'code-av-captions-'));
process.env.CODE_AV_HOME = dir;
const { render } = await import('../src/render.js');
const { setup } = await import('../src/media.js');
after(() => rmSync(dir, { recursive: true, force: true }));

// Silence, then a tone from `from` to `to` seconds, then silence, over a seeded noise floor.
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
    ...patch,
  });
// The take is voiced from 0.5 to 1.1 s, so at 0.3 s the scene hears it from 0.8 to 1.4 s.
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
