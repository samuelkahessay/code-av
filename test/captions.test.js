import { test } from 'node:test';
import assert from 'node:assert/strict';
import { voiced, MASTER_RATE } from '../src/audio.js';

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
