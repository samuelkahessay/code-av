import { fileURLToPath } from 'node:url';
import { el, animate, move, gradient, looks, camera, joint, many, rng, scene, save } from '../src/kit.js';

const size = [1280, 720];
const ground = 586;
const [thigh, shin, foot] = [46, 44, 12];

// Degrees. 0 hangs a limb straight down and negative swings it forward. lift is the hip height.
export const poses = {
  seated: { lift: shin + foot, hip: -90, knee: 90, shoulder: -50, elbow: -55, wrist: -75 },
  standing: { lift: thigh + shin + foot, hip: 0, knee: 0, shoulder: -40, elbow: -80, wrist: -60 },
};

const rect = (x, y, width, height, fill, rx = Math.min(width, height) / 2) =>
  el('rect', { x, y, width, height, rx, fill });
const cloth = [
  'M0 44C-22 34-48 56-78 42V84C-48 98-22 76 0 92Z',
  'M0 44C-22 56-48 34-78 50V92C-48 78-22 98 0 92Z',
];

// One drawing for every robot. Its ids are <prefix>-tip (bubble tail), <prefix>-mouth and <prefix>-wave.
export function robot(prefix, { x, pose, facing = 1, body, deep, trim, flag, delay = 0 }) {
  const { lift, hip, knee, shoulder, elbow, wrist } = poses[pose];
  const leg = (dx, tone) =>
    joint(
      [dx, 0],
      hip,
      rect(-9, -6, 18, thigh + 12, tone),
      joint(
        [0, thigh],
        knee,
        rect(-8, -4, 16, shin + 4, tone),
        rect(-10, shin - 2, 30, foot + 2, '#241f42', 6),
      ),
    );
  const head = joint(
    [0, -116],
    0,
    move('rotate', [-3, 3, -3], 3.4, { ease: 'inOut', begin: -delay }),
    rect(-7, -8, 14, 14, deep, 3),
    el('path', { d: 'M0-84V-102', stroke: deep, 'stroke-width': 4 }),
    el('circle', { cy: -106, r: 7, fill: flag }, animate('opacity', [1, 0.35, 1], 1.6, { begin: -delay })),
    rect(-46, -84, 92, 80, body, 26),
    el('circle', { cx: -46, cy: -44, r: 7, fill: deep }),
    rect(-26, -70, 68, 44, '#1c1a38', 18),
    [0, 22].map((cx) =>
      el(
        'ellipse',
        { cx, cy: -54, rx: 6, ry: 7, fill: trim },
        animate('ry', [7, 7, 0.8, 7], 3.8, { keyTimes: [0, 0.9, 0.95, 1], begin: -delay * 2 }),
      ),
    ),
    el('g', { id: prefix + '-tip', transform: 'translate(16 -92)' }),
    el(
      'g',
      { transform: 'translate(11 -38)' },
      rect(-9, -1.5, 18, 3, trim),
      el('g', { id: prefix + '-mouth', display: 'none' }, el('ellipse', { rx: 10, ry: 7, fill: trim })),
    ),
  );
  const hand = joint(
    [0, 40],
    wrist,
    el('path', { d: 'M0-8V92', stroke: '#f3ead6', 'stroke-width': 5, 'stroke-linecap': 'round' }),
    el(
      'path',
      { d: cloth[0], fill: flag },
      animate('d', [...cloth, cloth[0]], 0.9, { ease: 'inOut', begin: -delay }),
    ),
    el('circle', { cy: 94, r: 5, fill: trim }),
    el('circle', { r: 11, fill: deep }),
  );
  const wave = move('rotate', [elbow, elbow + 35, elbow - 12, elbow + 35, elbow], 1.4, {
    id: prefix + '-wave',
    ease: 'inOut',
    repeat: 'freeze',
  });
  return el(
    'g',
    { transform: 'translate(' + x + ' ' + (ground - lift) + ') scale(' + facing + ' 1)' },
    leg(-12, deep),
    joint([-12, -92], 8, rect(-8, -8, 16, 50, deep), joint([0, 42], -14, rect(-7, -6, 14, 44, deep))),
    rect(-28, -16, 56, 26, deep, 12),
    rect(-38, -120, 76, 108, body, 24),
    rect(-22, -98, 44, 32, '#fff4de', 9),
    [flag, trim, deep].map((fill, i) => el('circle', { cx: i * 10 - 10, cy: -82, r: 4, fill })),
    head,
    leg(12, body),
    joint(
      [12, -92],
      shoulder,
      rect(-8, -8, 16, 52, body),
      el('circle', { r: 9, fill: deep }),
      el('circle', { r: 4, fill: trim }),
      joint([0, 42], elbow, wave, rect(-7, -6, 14, 46, body), hand),
    ),
  );
}

const crew = [
  {
    prefix: 'pip',
    look: { x: 330, pose: 'seated', body: '#36b5a6', deep: '#1d6f73', trim: '#c9fff3', flag: '#ffd23f' },
    bubble: { x: 56, align: 'left', accent: '#b0570c' },
  },
  {
    prefix: 'odo',
    look: {
      x: 950,
      pose: 'standing',
      facing: -1,
      body: '#f4a259',
      deep: '#a9553a',
      trim: '#fff1c9',
      flag: '#ff3d7f',
      delay: 0.7,
    },
    bubble: { x: 1224, align: 'right', accent: '#c8245e' },
  },
];

const lines = [
  {
    speaker: 0,
    start: 0.4,
    end: 2.6,
    text: 'Night train, right on time!',
    actions: [{ id: 'pip-wave', word: 1 }],
  },
  {
    speaker: 1,
    start: 3,
    end: 5.4,
    text: 'Flags up, signal clear!',
    actions: [
      { id: 'odo-wave', word: 1 },
      { id: 'signal-go', word: 3 },
    ],
  },
  { speaker: 0, start: 5.8, end: 7.6, text: 'Safe travels, everyone.' },
];

const tones = [
  { type: 'tone', hz: 110, duration: 8, volume: 0.06, attack: 1.5, release: 2.5 },
  { type: 'noise', duration: 8, smooth: 0.97, volume: 0.04, attack: 1, release: 2 },
  { type: 'tone', hz: 659.25, at: 0.05, duration: 0.5, volume: 0.07, attack: 0.01, release: 0.45 },
  { type: 'tone', hz: 523.25, at: 0.4, duration: 0.8, volume: 0.07, attack: 0.01, release: 0.7 },
  { type: 'tone', hz: 523.25, toHz: 783.99, at: 7.1, duration: 0.9, volume: 0.06, attack: 0.02, release: 0.8 },
];

const random = rng(52);
const defs = [
  gradient('sky', [
    [0, '#1b1a4a'],
    [0.45, '#5b2f7a'],
    [0.78, '#d9667a'],
    [1, '#ffb56b'],
  ]),
  gradient('sun', [[0, '#fff0c2'], [0.3, '#ffc97a', 0.7], [1, '#ff9a6a', 0]], { radial: true }),
  gradient('pool', [[0, '#ffd9a0', 0.45], [1, '#ffd9a0', 0]], { radial: true }),
  gradient('vignette', [[0.6, '#07061a', 0], [1, '#07061a', 0.55]], { radial: true, r: 0.75 }),
  looks.glow('glow', { blur: 12, strength: 1.3 }),
  looks.relief('relief', { light: '#ffb98f', depth: 4 }),
  looks.grain('grain', { amount: 0.45 }),
];

const skyline = [
  el('path', {
    d:
      'M0 480V420H60V392H110V430H170V370H220V410H300V386H350V440H430V400H470V350H520V420H600V430H700V396' +
      'H760V360H800V418H880V384H950V430H1020V376H1080V410H1160V390H1220V428H1280V480Z',
    fill: '#3b2c66',
  }),
  many(40, () => {
    const [x, y, opacity] = [random() * 1260, 400 + random() * 60, 0.25 + random() * 0.5];
    return el('rect', { x, y, width: 4, height: 5, fill: '#ffcf8a', opacity });
  }),
];

const train = el(
  'g',
  {},
  move('translate', [[1400, 0], [-420, 0]], 8, { repeat: 'freeze' }),
  rect(0, 446, 330, 26, '#56478f', 8),
  many(10, (i) => rect(18 + i * 31, 452, 20, 9, '#ffd98a', 2)),
  el('circle', { cx: 4, cy: 462, r: 5, fill: '#fff6d8', filter: 'url(#glow)' }),
);

const bench = [
  rect(242, 470, 236, 12, '#6b3f34', 5),
  rect(242, 490, 236, 12, '#6b3f34', 5),
  [262, 450].map((x) => rect(x, 470, 10, ground - 470, '#2a2148', 3)),
  rect(236, ground - poses.seated.lift, 248, 14, '#8c5541', 6),
];

const lamp = [
  rect(633, 300, 14, ground - 300, '#2a2148', 4),
  el('ellipse', { cx: 640, cy: ground + 10, rx: 220, ry: 26, fill: 'url(#pool)' }),
  rect(610, 290, 60, 16, '#2a2148', 6),
  el('circle', { cx: 640, cy: 312, r: 11, fill: '#ffe2a8', filter: 'url(#glow)' }),
  rect(596, 352, 88, 52, '#f6efe0', 10),
  el(
    'text',
    { x: 640, y: 392, fill: '#2a2148', 'text-anchor': 'middle', 'font-family': 'Arial', 'font-size': 40 },
    '2',
  ),
];

const signal = [
  rect(1124, 340, 10, ground - 340, '#2a2148', 3),
  rect(1106, 330, 46, 106, '#191632', 12),
  el('circle', { cx: 1129, cy: 352, r: 11, fill: '#ff4b4b', filter: 'url(#glow)' }),
  el('circle', { cx: 1129, cy: 383, r: 11, fill: '#5a4320' }),
  el('circle', { cx: 1129, cy: 414, r: 11, fill: '#1f4a37' }),
  el(
    'g',
    { opacity: 0 },
    el('set', { id: 'signal-go', attributeName: 'opacity', to: 1, fill: 'freeze' }),
    el('circle', { cx: 1129, cy: 352, r: 11, fill: '#4a1c26' }),
    el('circle', { cx: 1129, cy: 414, r: 11, fill: '#5dffa6', filter: 'url(#glow)' }),
  ),
];

const platform = [
  rect(-40, ground, 1360, 24, '#5a4a86', 0),
  el('path', {
    d: 'M-40 ' + (ground + 17) + 'H1320',
    stroke: '#ffcf4a',
    'stroke-width': 4,
    'stroke-dasharray': '18 10',
  }),
  el('rect', { x: -40, y: ground + 24, width: 1360, height: 160, fill: '#241d46', filter: 'url(#relief)' }),
];

const world = [
  el('rect', { x: -40, y: -40, width: 1360, height: 540, fill: 'url(#sky)' }),
  el('circle', { cx: 760, cy: 450, r: 210, fill: 'url(#sun)' }),
  skyline,
  train,
  el('path', { d: 'M-40 474H1320', stroke: '#2a2148', 'stroke-width': 5 }),
  rect(-40, 480, 1360, ground - 480, '#2e2656', 0),
  bench,
  lamp,
  signal,
  platform,
  crew.map(({ prefix, look }) => robot(prefix, look)),
];

// Supply one speech or file cue per speaker, placed on the eight-second timeline.
export function build({ voices, panel } = {}) {
  const dialogue = structuredClone(lines);
  if (voices) {
    if (voices.length !== crew.length) throw Error('Provide one voice cue per robot.');
    for (const line of dialogue) line.cue = tones.length + line.speaker;
  }
  return scene({
    title: 'Signal Crew',
    duration: 8,
    fps: 24,
    size,
    background: '#1b1a4a',
    defs,
    body: el(
      'g',
      { filter: 'url(#grain)' },
      camera(
        world,
        [
          { t: 0, x: 640, y: 405, zoom: 1.16 },
          { t: 8, zoom: 1 },
        ],
        { size },
      ),
      el('rect', { width: 1280, height: 720, fill: 'url(#vignette)' }),
    ),
    audio: structuredClone([...tones, ...(voices ?? [])]),
    lesson: {
      panel,
      speakers: crew.map(({ prefix, bubble }) => ({
        ...bubble,
        y: 100,
        width: 520,
        size: 40,
        tail: prefix + '-tip',
        mouth: voices && prefix + '-mouth',
      })),
      lines: dialogue,
    },
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [out] = process.argv.slice(2);
  if (out) save(out, build());
  else {
    console.error('Usage: node examples/signal-crew.js <scene.json>');
    process.exitCode = 1;
  }
}
