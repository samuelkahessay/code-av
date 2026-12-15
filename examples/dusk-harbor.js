// Original harbour at sunset built with src/kit.js. Run this file to regenerate the editable JSON.
import { rng, many, el, animate, move, gradient, looks, camera, scene, save } from '../src/kit.js';

const size = [1280, 720];
const random = rng(2417);
const between = (a, b) => a + random() * (b - a);
const path = (d, fill, more = {}, ...children) => el('path', { d, fill, ...more }, ...children);

const defs = [
  gradient('sky', [
    [0, '#161c47'],
    [0.5, '#7b4478'],
    [0.85, '#e98c6a'],
    [1, '#ffc98a'],
  ]),
  gradient('sea', [
    [0, '#d98a68'],
    [0.18, '#6a4a78'],
    [0.6, '#232652'],
    [1, '#0d1029'],
  ]),
  gradient(
    'halo',
    [
      [0, '#fff2c4'],
      [0.22, '#ffd28a', 0.75],
      [1, '#ffb070', 0],
    ],
    { radial: true },
  ),
  gradient(
    'vignette',
    [
      [0.55, '#05060f', 0],
      [1, '#05060f', 0.62],
    ],
    { radial: true, r: 0.75 },
  ),
  gradient('fade', [
    [0, '#fff', 0],
    [0.35, '#fff'],
    [1, '#fff', 0.25],
  ]),
  gradient(
    'column',
    [
      [0, '#fff'],
      [1, '#fff', 0],
    ],
    {
      radial: true,
      cx: 0.5,
      cy: 0,
      r: 1,
      gradientTransform: 'translate(.5 0) scale(.32 1) translate(-.5 0)',
    },
  ),
  looks.clouds('clouds', { color: '#ffbca6', density: 3.1, cover: 0.5 }),
  looks.clouds('glint', {
    color: '#ffe6b8',
    frequency: [0.018, 0.32],
    octaves: 2,
    seed: 9,
    density: 8,
    cover: 0.58,
  }),
  looks.relief('relief'),
  looks.ripple('ripple', { scale: 34, drift: 4 }),
  looks.glow('glow', { blur: 18, strength: 1.2 }),
  looks.grain('grain', { amount: 0.55 }),
  el('clipPath', { id: 'water' }, el('rect', { y: 430, width: 1280, height: 340 })),
  el(
    'g',
    { id: 'land' },
    path('M0 430V318L120 286 240 330 360 250 470 300 560 268 640 352 720 398 800 430Z', '#4a3566'),
    path('M1280 430V300L1180 262 1090 320 1000 300 930 372 870 430Z', '#553a68'),
    path('M0 430V372L160 344 300 392 430 362 520 430Z', '#2b2550'),
  ),
  el(
    'g',
    { id: 'lighthouse' },
    path('M1068 430V404H1150V430Z', '#2b2550'),
    path('M1096 404L1101 318H1117L1122 404Z', '#f1dcc6'),
    path('M1098 376H1120L1121 390H1097ZM1100 344H1118L1119 356H1099Z', '#c8504a'),
    path('M1095 318H1123V310H1095ZM1099 310V298H1119V310Z', '#2b2550'),
    el('circle', { cx: 1109, cy: 304, r: 5, fill: '#fff3c4' }),
  ),
  el(
    'g',
    { id: 'boat' },
    el(
      'g',
      {},
      move('rotate', ['-2.2 626 470', '2.2 626 470', '-2.2 626 470'], 3.2, { ease: 'inOut' }),
      move('translate', ['0 0', '0 3', '0 0'], 1.6, { ease: 'inOut', additive: true }),
      path('M560 452h132l-22 30h-88z', '#1a1634'),
      path('M628 452V336l62 104z', '#f4dcc0'),
      path('M620 452V352l-46 92z', '#d9b89c'),
      el('rect', { x: 620, y: 330, width: 6, height: 124, fill: '#1a1634' }),
      path('M626 332l18 6-18 5z', '#e5605a'),
    ),
  ),
];

const wing = ['M-17-7Q-6-7 0 0Q5-8 18-7Q5-5 0 3Q-9-4-17-7', 'M-17 5Q-6-3 0 0Q5-3 18 4Q5 0 0 3Q-9 0-17 5'];
const gull = (x, y, s, i) =>
  el(
    'g',
    { transform: 'translate(' + x + ' ' + y + ') scale(' + s + ')' },
    move('translate', ['0 0', '46 -8', '0 0'], 8, { ease: 'inOut', begin: -i * 1.3, additive: true }),
    path(wing[0], '#2c2040', {}, animate('d', [...wing, wing[0]], 1.4 + i * 0.2, { begin: -i * 0.4 })),
  );

const sparkles = many(26, () =>
  el(
    'rect',
    {
      x: between(780, 900),
      y: between(440, 700),
      width: between(10, 34),
      height: 2,
      fill: '#fff4d2',
      opacity: 0,
    },
    animate('opacity', [0, 0.85, 0], between(1.2, 2.4), { begin: -between(0, 2.4) }),
  ),
);

const jetty = [
  many(8, (i) => el('rect', { x: 18 + i * 50, y: 596, width: 9, height: 180, fill: '#120f26' })),
  path('M-20 584H418L410 600H-20Z', '#1c1836'),
  path('M-20 584H418', 'none', { stroke: '#e3926c', 'stroke-width': 2, opacity: 0.6 }),
  path('M366 584V512H372V584ZM360 512H378V506H360Z', '#120f26'),
  el('circle', { cx: 369, cy: 516, r: 6, fill: '#ffe0a0', filter: 'url(#glow)' }),
];

const world = [
  el('rect', { y: -40, width: 1280, height: 472, fill: 'url(#sky)' }),
  el('circle', { cx: 840, cy: 388, r: 290, fill: 'url(#halo)' }),
  el('circle', { cx: 840, cy: 396, r: 58, fill: '#fff1c6', filter: 'url(#glow)' }),
  el(
    'g',
    {},
    move('translate', ['0 0', '-90 0'], 8, { repeat: 'freeze' }),
    el('rect', { x: -40, y: 30, width: 1460, height: 360, fill: 'url(#fade)', filter: 'url(#clouds)' }),
  ),
  [gull(300, 170, 1, 0), gull(372, 150, 0.7, 1), gull(410, 196, 0.55, 2)],
  el('g', { filter: 'url(#relief)' }, el('use', { href: '#land' }), el('use', { href: '#lighthouse' })),
  el('rect', { y: 430, width: 1280, height: 340, fill: 'url(#sea)' }),
  el(
    'g',
    { 'clip-path': 'url(#water)' },
    el(
      'g',
      { filter: 'url(#ripple)' },
      el(
        'g',
        { transform: 'translate(0 860) scale(1 -1)', opacity: 0.5 },
        el('use', { href: '#land' }),
        el('use', { href: '#lighthouse' }),
      ),
      el('use', { href: '#boat', transform: 'translate(0 964) scale(1 -1)', opacity: 0.45 }),
      el('rect', { x: 786, y: 430, width: 108, height: 290, fill: '#ffd9a0', opacity: 0.5 }),
      el('rect', { x: 812, y: 430, width: 56, height: 240, fill: '#fff1c6', opacity: 0.6 }),
      sparkles,
    ),
    el('rect', { x: 380, y: 432, width: 920, height: 288, fill: 'url(#column)', filter: 'url(#glint)' }),
  ),
  el('use', { href: '#boat' }),
  jetty,
  el(
    'circle',
    { cx: 1109, cy: 304, r: 7, fill: '#fff3c4', filter: 'url(#glow)' },
    animate('opacity', [0.4, 1, 0.4], 2.4),
  ),
];

const audio = [
  { type: 'tone', hz: 110, duration: 8, volume: 0.07, attack: 2, release: 2.5 },
  { type: 'tone', hz: 329.63, toHz: 392, at: 1.5, duration: 3, volume: 0.05, attack: 0.6, release: 1.8 },
  { type: 'tone', hz: 659.26, at: 4.8, duration: 2.6, volume: 0.04, attack: 0.02, release: 2.2 },
];

save(
  process.argv[2] ?? new URL('./dusk-harbor.json', import.meta.url),
  scene({
    title: 'Dusk Harbor',
    duration: 8,
    fps: 24,
    size,
    background: '#0d1029',
    defs,
    body: el(
      'g',
      { filter: 'url(#grain)' },
      camera(
        world,
        [
          { t: 0, zoom: 1 },
          { t: 8, x: 700, y: 400, zoom: 1.14 },
        ],
        { size },
      ),
      el('rect', { width: 1280, height: 720, fill: 'url(#vignette)' }),
    ),
    audio,
  }),
);
