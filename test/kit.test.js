import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { parseScene } from '../src/scene.js';
import {
  rng,
  many,
  el,
  esc,
  ease,
  animate,
  move,
  gradient,
  looks,
  camera,
  parallax,
  scene,
} from '../src/kit.js';

const dir = mkdtempSync(join(tmpdir(), 'reel-kit-'));
after(() => rmSync(dir, { recursive: true, force: true }));
const size = [320, 180];
const check = (s) => parseScene(JSON.stringify(s));

test('rng is the seeded LCG and many joins markup', () => {
  const random = rng(1);
  assert.equal(random(), (1664525 + 1013904223) / 2 ** 32);
  const a = rng(9),
    b = rng(9);
  for (let i = 0; i < 100; i++) {
    const x = a();
    assert.equal(x, b());
    assert.ok(x >= 0 && x < 1);
  }
  assert.equal(
    many(2, (i) => el('rect', { x: i })),
    '<rect x="0"/><rect x="1"/>',
  );
});

test('el escapes values, skips null and false, and nests children', () => {
  assert.equal(
    el('rect', { fill: 'a"<&', x: null, y: false, width: 0, height: 1 / 3 }),
    '<rect fill="a&quot;&lt;&amp;" width="0" height="0.333"/>',
  );
  assert.equal(
    el('text', { x: [1, 2] }, esc('A & B'), null, [el('tspan')]),
    '<text x="1 2">A &amp; B<tspan/></text>',
  );
});

test('ease names timing and overshoot adds a keyframe past each target', () => {
  assert.deepEqual(ease('inOut', 2), {
    calcMode: 'spline',
    keyTimes: '0;0.5;1',
    keySplines: '.42 0 .58 1;.42 0 .58 1',
  });
  assert.equal(ease('linear', 4).keySplines, null);
  assert.throws(() => ease('bounce'), /Unknown ease/);
  assert.match(
    animate('x', [0, 100], 1, { ease: 'overshoot', repeat: 'freeze' }),
    /values="0;112;100" dur="1s" calcMode="spline" keyTimes="0;0.7;1" keySplines="[^";]+;[^";]+" fill="freeze"/,
  );
  assert.match(
    move(
      'translate',
      [
        [0, 0],
        [10, 5],
      ],
      2,
      { begin: 1 },
    ),
    /type="translate" values="0 0;10 5" dur="2s" begin="1s" repeatCount="indefinite"/,
  );
  assert.throws(() => animate('fill', ['#000', '#fff'], 1, { ease: 'overshoot' }), /numeric/);
});

function sample() {
  const point = el('circle', { id: 'p', cx: 80, cy: 40, r: 4, fill: '#fff' });
  return scene({
    title: 'Kit',
    duration: 2,
    fps: 12,
    size,
    background: '#101020',
    defs: [
      gradient('sky', [
        [0, '#202040'],
        [1, '#ff9966', 0.8],
      ]),
      gradient(
        'sun',
        [
          [0, '#ffffff'],
          [1, '#ffcc88', 0],
        ],
        { radial: true },
      ),
      Object.entries(looks).map(([name, look]) => look(name)),
    ],
    body: [
      camera(
        [
          el('rect', { width: 320, height: 180, fill: 'url(#sky)', filter: 'url(#relief)' }),
          parallax(
            [
              {
                depth: 0.2,
                body: el('rect', { width: 320, height: 60, fill: '#fff', filter: 'url(#clouds)' }),
              },
              {
                depth: 1,
                body: el('circle', { cx: 160, cy: 90, r: 30, fill: 'url(#sun)', filter: 'url(#glow)' }),
              },
            ],
            { shift: [20, 4], dur: 2, ease: 'overshoot' },
          ),
          el('rect', { y: 120, width: 320, height: 60, fill: '#335', filter: 'url(#ripple)' }),
          point,
        ],
        [
          { t: 0, zoom: 1 },
          { t: 1.5, x: 80, y: 40, zoom: 2 },
        ],
        { size },
      ),
      el('rect', { width: 320, height: 180, fill: '#888', opacity: 0.2, filter: 'url(#grain)' }),
    ],
    audio: [{ type: 'tone', hz: 220, duration: 1 }],
  });
}

test('each look and a kit-built scene validate', () => {
  for (const [name, look] of Object.entries(looks)) {
    const rect = el('rect', { width: 320, height: 180, fill: '#fff', filter: 'url(#' + name + ')' });
    assert.ok(check(scene({ size, defs: look(name), body: rect })), name);
  }
  assert.equal(check(scene({ size, duration: 1, defs: looks.ripple('r', { drift: 4 }) })).art.animated, true);
  const { art } = check(sample());
  assert.equal(art.w, 320);
  assert.equal(art.animated, true);
});

test('Chromium accepts kit timing and the camera centres its target', async () => {
  const { browser, canvas } = await import('../src/render.js');
  const { art } = check(sample());
  const engine = await browser();
  try {
    const svg = '<svg ' + art.head + '>' + art.body + '</svg>';
    const { page, errors } = await canvas(engine, svg, 320, 180);
    const at = (t) =>
      page.evaluate((t) => {
        document.documentElement.setCurrentTime(t);
        const r = document.getElementById('p').getBoundingClientRect();
        return [r.x + r.width / 2, r.y + r.height / 2, r.width];
      }, t);
    assert.deepEqual(await at(0), [80, 40, 8]);
    const [x, y, width] = await at(1.9);
    assert.ok(
      Math.abs(x - 160) < 0.5 && Math.abs(y - 90) < 0.5 && Math.abs(width - 16) < 0.5,
      [x, y, width].join(),
    );
    assert.deepEqual(errors, []);
  } finally {
    await engine.close();
  }
});

test('scene passes every scene field through', () => {
  const made = scene({ size: [480, 270], duration: 2, audioProfile: 'q9', body: '' });
  assert.equal(made.audioProfile, 'q9');
  assert.equal(parseScene(JSON.stringify(made)).scene.audioProfile, 'q9');
});
test('examples/dusk-harbor.json is what its generator writes', () => {
  const out = join(dir, 'dusk-harbor.json');
  execFileSync(process.execPath, ['examples/dusk-harbor.js', out]);
  assert.equal(readFileSync(out, 'utf8'), readFileSync('examples/dusk-harbor.json', 'utf8'));
  assert.equal(check(JSON.parse(readFileSync(out, 'utf8'))).scene.duration, 8);
});

test('a cue late in a long track keeps its frame', () => {
  const at = 73.21;
  const moved = animate('x', [0, 0, 9], 90, { keyTimes: [0, at / 90, 1], repeat: 'freeze' });
  const [, middle] = moved.match(/keyTimes="([^"]+)"/)[1].split(';').map(Number);
  assert.ok(Math.abs(middle * 90 - at) < 0.001);
});
