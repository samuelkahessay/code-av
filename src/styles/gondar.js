// A style after Ethiopian painting: the murals and icons of the Gondar region and the canvases that grew out of them.
//
// Taken from the paintings: one unbroken line from brow to nostril, large almond eyes under a heavy lid, warm red
// shading that follows the edge of a form, flat mineral colours inside a dark contour, cloth drawn as rows of parallel
// folds, patterned hems, and bands of climbing vine.
// Changed for animation: brows and lids move further, the speaking mouth opens wide enough to read, volume is gentle,
// and the texture of the ground stays still. A mouth at rest is one dark line over a soft lower lip, as in the paintings.
// Never ring it in red or black. Halos, crosses and angels belong to worship, so none are here.
import { el, move } from '../kit.js';
import { boxed, fade, lit, materials, mix, sizes, soft } from '../light.js';
import { FORE, SHIN, UPPER, frames, moodOf, morph, placed, still, timed, variants } from '../cast.js';

const INK = '#1d1210';
// Colours close to the mineral and plant pigments of the paintings.
export const pigments = { yellow: '#d6a540', red: '#ad3a26', blue: '#2b4585', green: '#4a7247', white: '#efe4cd', ochre: '#c98a3a', rose: '#cf7a5c', ink: INK };

const round = (v) => Math.round(v * 100) / 100;
// Path coordinates keep one decimal, which is finer than a pixel at any size used here and keeps the markup short.
const px = (v) => Math.round(v * 10) / 10;
const line = (d, stroke, width, more) => el('path', { d, fill: 'none', stroke, 'stroke-width': width, 'stroke-linecap': 'round', ...more });
const cornered = { 'stroke-linejoin': 'round' };
const each = (n, f) => Array.from({ length: n }, (_, i) => f(i));

/* ---------- surfaces: how a material is painted ---------- */
const parse = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
// The colour an edge turns to. Flesh and clay redden, and cloth deepens.
const warm = new Set(['skin', 'clay', 'coat', 'fur', 'bread']);
// Substances the painters built from brush strokes.
const brushed = { fur: 1.5, wool: 1.1, straw: 1.2, wood: 1.2 };

function surface(id, material, size, flip, light) {
  const small = size === 's',
    weight = { s: 1.8, m: 2.4, l: 2.9, xl: 2.6 }[size],
    reach = sizes[size] * 0.95;
  const from = ((flip ? 180 - light.from : light.from) * Math.PI) / 180;
  const pad = { s: 40, m: 22, l: 12, xl: 8 }[size];
  const key = parse(mix(light.key, '#ffffff', 0.35)),
    edge = parse(mix(warm.has(material) ? '#a8452e' : '#93765f', light.shade, 0.3));
  // The blurred silhouette runs from about .3 on the dark edge to .7 on the bright one.
  const [low, high] = [0.3, 0.74];
  const tone = key.map((k, i) => {
    const rise = (k - edge[i]) / (high - low);
    return [0, 0, 0, round(rise), round(edge[i] - low * rise)];
  });
  const brush = brushed[material];
  return el(
    'filter',
    { id, x: -pad + '%', y: -pad + '%', width: 100 + 2 * pad + '%', height: 100 + 2 * pad + '%', 'color-interpolation-filters': 'sRGB' },
    el('feGaussianBlur', { in: 'SourceAlpha', stdDeviation: round(weight * 0.8), result: 'spread' }),
    el('feComponentTransfer', { in: 'spread', result: 'line' }, el('feFuncA', { type: 'linear', slope: 11, intercept: -0.7 })),
    el('feFlood', { 'flood-color': INK }),
    el('feComposite', { in2: 'line', operator: 'in', result: 'line' }),
    el('feGaussianBlur', { in: 'SourceAlpha', stdDeviation: round(reach), result: 'form' }),
    el('feOffset', { in: 'form', dx: round(Math.cos(from) * reach * 0.42), dy: round(Math.sin(from) * reach * 0.42), result: 'form' }),
    el('feColorMatrix', { in: 'form', type: 'matrix', values: [...tone.flat(), 0, 0, 0, 0, 1].join(' '), result: 'tone' }),
    el('feComposite', { in: 'SourceGraphic', in2: 'tone', operator: 'arithmetic', k1: 1, result: 'body' }),
    brush && !small && [
      el('feTurbulence', { type: 'fractalNoise', baseFrequency: materials[material].bump[0], numOctaves: 2, seed: 11 }),
      el('feColorMatrix', { type: 'matrix', values: [...each(3, () => [-brush, 0, 0, 0, round(1 + brush * 0.46)]).flat(), 0, 0, 0, 0, 1].join(' '), result: 'strokes' }),
      el('feComposite', { in: 'body', in2: 'strokes', operator: 'arithmetic', k1: 1, result: 'body' }),
    ],
    el('feComposite', { in: 'body', in2: 'SourceAlpha', operator: 'in', result: 'body' }),
    el('feMerge', {}, el('feMergeNode', { in: 'line' }), el('feMergeNode', { in: 'body' })),
  );
}

// Matt pigment on cotton. The weave belongs to the picture, so it holds still while the figures move.
function grade(id, light) {
  const [r, g, b] = parse(mix(light.key, '#ffffff', 0.7));
  return el(
    'filter',
    { id, filterUnits: 'userSpaceOnUse', x: 0, y: 0, width: '100%', height: '100%', 'color-interpolation-filters': 'sRGB' },
    el('feColorMatrix', { in: 'SourceGraphic', type: 'matrix', values: [1.02 * r, 0.02, 0, 0, 0.015, 0, 1 * g, 0, 0, 0.008, 0, 0.03, 0.9 * b, 0, 0, 0, 0, 0, 1, 0].map(round).join(' '), result: 'paint' }),
    el('feTurbulence', { type: 'fractalNoise', baseFrequency: [0.55, 0.7], numOctaves: 2, seed: 5 }),
    el('feColorMatrix', { type: 'matrix', values: [...each(3, () => [0.12, 0.12, 0, 0, 0.88]).flat(), 0, 0, 0, 0, 1].join(' '), result: 'weave' }),
    el('feComposite', { in: 'paint', in2: 'weave', operator: 'arithmetic', k1: 1 }),
  );
}
const plain = (id) => el('filter', { id }, el('feOffset', { dx: 0 }));
// Paintings hold every distance in focus. A little of the blur stays, so the eye still goes to the speaker.
// A wash is flat for most of its width and ends in a short edge, like thinned colour on a wall. A fade stays long.
function falloff(id, kind, color, held) {
  const steps = kind === 'soft' ? [[0, 1], [0.34, 0.94], [0.52, 0.76], [0.68, 0.42], [0.82, 0.12], [0.92, 0]] : each(8, (i) => [i / 7, (1 - i / 7) ** 2 * (1 + (2 * i) / 7)]);
  return el(
    kind === 'soft' ? 'radialGradient' : 'linearGradient',
    { id, ...(kind === 'fade' && { x2: 0, y1: held || null, y2: 1 }) },
    steps.map(([offset, v]) => el('stop', { offset: round(offset), 'stop-color': color, 'stop-opacity': round(v) })),
  );
}
// The flat colour a surface shows where light meets it squarely.
function dye(id, color, light) {
  const key = parse(mix(light.key, '#ffffff', 0.35));
  const seen = parse(color).map((v, i) => Math.round(255 * v * key[i]).toString(16).padStart(2, '0'));
  return el('linearGradient', { id }, el('stop', { offset: 0, 'stop-color': '#' + seen.join('') }));
}
const veil = (id, blur) => el('filter', { id, x: '-10%', y: '-10%', width: '120%', height: '120%' }, el('feGaussianBlur', { stdDeviation: round(blur * 0.35) }));

/* ---------- the face ---------- */
// About twice as wide as tall. The upper line is heavy and the lower one thin.
const eyeLine = (k) => 'M' + -k * 25 + ' 5C' + -k * 18 + ' -9 ' + -k * 8 + ' -16 ' + k * 3 + ' -16C' + k * 15 + ' -16 ' + k * 23 + ' -8 ' + k * 28 + ' 1';
const almond = (k) => eyeLine(k) + 'C' + k * 19 + ' 11 ' + k * 9 + ' 15 ' + -k * 2 + ' 15C' + -k * 13 + ' 15 ' + -k * 20 + ' 11 ' + -k * 25 + ' 5Z';
// How far the lid falls in a blink, and in a mood that would close the eye.
const BLINK = 32,
  DROP = 28;
const clamp = (v, low, high) => Math.min(high, Math.max(low, v));
// The same corners and depth as the shared lips, with a rounder curve.
const lips = ([w, l, r, top, bottom]) => {
  const bow = (from, a, b, y) => 'C' + px(-from * w * 0.62) + ' ' + px(a + (y - a) * 0.67) + ' ' + px(from * w * 0.62) + ' ' + px(b + (y - b) * 0.67) + ' ' + from * w + ' ' + b;
  return 'M' + -w + ' ' + l + bow(1, l, r, top) + bow(-1, r, l, bottom) + 'Z';
};

// Points of a brow from its raise and inward tilt: outer end, crest, inner end.
const browAt = (k, raise, tilt) => {
  const t = tilt * 0.45;
  return [k * 64, -23 - raise * 0.55 - t * 0.7, k * 42, -51 - raise * 0.7 - t * 0.2, k * 13, -34 - raise * 0.62 + t].map(px);
};
// Thick at the nose and thin at the temple.
const browPath = ([a, b, c, d, e, f]) => 'M' + a + ' ' + b + 'Q' + c + ' ' + px(d - 3) + ' ' + e + ' ' + px(f - 2.6) + 'V' + px(f + 2.6) + 'Q' + c + ' ' + px(d + 7) + ' ' + a + ' ' + b + 'Z';
// The nose leaves the brow without lifting the brush.
const nosePath = ([, , , , e, f]) => 'M' + e + ' ' + f + 'C-3 ' + px(f + 5) + ' -2 ' + px(f + 14) + ' -2 -4C-2 8 -8 14 -9 20Q-9 27 -1.5 27.5Q6 28 9 21';

// The open mouth of speech keeps the corners of the mood, so a worried speaker does not grin. Its height never changes.
// Above zero the corners of a mouth lie higher than its middle.
const cheer = ([, l, r, top, bottom]) => (top + bottom - l - r) / 4;
const speech = (mouth) => {
  const w = mouth[0],
    corner = 1.5 - 0.65 * clamp(cheer(mouth), -10, 10);
  return [clamp(11 + w / 2, 17, 23), corner, corner, -20 - corner, 50 - corner].map(round);
};

function face(id, { keys, span, lid, skin = lid, brow = INK, nose, iris = '#4a2413', eyes = 35, lash, blink = 3.7, phase = 0 }) {
  const mood = (pick) => (key) => {
    const m = moodOf(key);
    return m && pick(m);
  };
  const dark = mix(lid, '#5a1c14', 0.55),
    lip = mix(skin, '#7d2a20', 0.5);
  // Both eyes and every blink draw the same lid, and the mouth is painted in layers, so each shape is written once.
  const cloak = [el('path', { d: 'M-40 -80H40V8C24 -9 14 -17 0 -17C-14 -17 -24 -9 -40 8Z', fill: lid }), line('M-40 8C-24 -9 -14 -17 0 -17C14 -17 24 -9 40 8', INK, 6)];
  // A low lid presses both irises down as it moves, so a drowsy eye keeps part of its pupil wherever it looks.
  const press = frames(keys, mood((m) => [0, clamp(DROP * (1 - Math.min(...m.open)) - 8, 0, 16)]), span);
  const eye = (k, i) => {
    const clip = id + '-eye' + i;
    const drop = frames(keys, mood((m) => [0, DROP * (1 - m.open[i])]), span);
    // The lid carries the heavy line down with it.
    const cover = (at, motion) => el('g', { transform: 'translate(0 ' + at + ')' }, motion, el('use', { href: '#' + id + '-lid' }));
    const open = placed(
      'scale',
      frames(keys, mood((m) => [1 + (m.wide - 1) * 0.2, 1 + (m.wide - 1) * 0.3]), span, { snap: 0.15 }),
      line('M' + -k * 23 + ' -12C' + -k * 13 + ' -25 ' + k * 13 + ' -26 ' + k * 29 + ' -8', dark, 2.2, { opacity: 0.6 }),
      el('clipPath', { id: clip }, el('path', { d: almond(k) })),
      el(
        'g',
        { 'clip-path': 'url(#' + clip + ')' },
        el('rect', { x: -32, y: -24, width: 64, height: 48, fill: '#fbf3e0' }),
        placed(
          'translate',
          press,
          placed(
            'translate',
            frames(keys, (key) => key.look && [key.look[0] * 11, key.look[1] * 5 - 2], span),
            placed(
              'scale',
              frames(keys, mood((m) => [Math.max(0.88, m.pupil)]), span),
              el('circle', { r: 13.5, fill: INK }),
              el('circle', { r: 11.5, fill: iris }),
              el('circle', { r: 7.8, fill: '#0d0706' }),
              el('circle', { cx: -4.5, cy: -4, r: 3.6, fill: '#fffaf0' }),
            ),
          ),
        ),
        fade(-32, -18, 64, 16, '#5a2a1c', 0.35),
        cover(drop[0][1][1], still(drop) ? '' : move('translate', drop.map(([, v]) => v), ...timed(drop))),
        cover(-6, move('translate', [[0, -6], [0, -6], [0, BLINK], [0, -6]], blink, { begin: -phase, keyTimes: [0, 0.93, 0.965, 1] })),
      ),
      line(almond(k), INK, 2.2, cornered),
      line(eyeLine(k), INK, 4.6),
      lash && line('M' + k * 28 + ' 1q' + k * 3 + ' -1 ' + k * 4.5 + ' -5', INK, 3.2),
    );
    return el(
      'g',
      { transform: 'translate(' + k * eyes + ' 0)' },
      variants(keys, mood((m) => m.shut ?? 0), span, (depth) =>
        depth ? line('M' + -k * 20 + ' 5Q' + k * 3 + ' ' + px(4 + 1.6 * depth) + ' ' + k * 26 + ' 3', INK, 5.2) : open,
      ),
    );
  };
  const brows = [-1, 1].map((k, i) => {
    const list = frames(keys, mood((m) => browAt(k, m.brow[2 * i], m.brow[2 * i + 1])), span, { snap: 0.12 });
    const drawn = (path, fill, width) => el('path', { d: path(list[0][1]), fill, stroke: INK, 'stroke-width': width, 'stroke-linecap': 'round', ...cornered }, morph('d', list, path));
    // The nose belongs to people. An animal or a pot has the muzzle its own art gives it.
    return [nose && k < 0 && drawn(nosePath, 'none', 3.6), drawn(browPath, brow, 2.6)];
  });
  const mouth = frames(keys, mood((m) => m.mouth), span),
    talk = frames(keys, mood((m) => speech(m.mouth)), span);
  const shape = (attrs) => el('use', { href: '#' + id + '-lips', ...attrs }),
    said = (attrs) => el('use', { href: '#' + id + '-talk', ...attrs });
  return placed(
    'translate',
    frames(keys, (key) => (key.turn === undefined ? undefined : [key.turn * 10, 0]), span),
    el('defs', {}, el('g', { id: id + '-lid' }, cloak), el('path', { id: id + '-lips', d: lips(mouth[0][1]) }, morph('d', mouth, lips)), el('path', { id: id + '-talk', d: lips(talk[0][1]) }, morph('d', talk, lips))),
    // Red sits in the corner between brow and nose, as it does in the paintings.
    nose && [soft(-15, -4, 9, 28, '#8f2a18', 0.32), soft(8, 14, 10, 18, '#8f2a18', 0.22)],
    [-1, 1].map(eye),
    brows,
    el(
      'g',
      { transform: 'translate(0 53)' },
      el(
        'g',
        { id: id + '-rest' },
        // The lower lip is a soft tint under one dark line, never a ring.
        shape({ y: 2.6, fill: lip, stroke: lip, 'stroke-width': 6, 'stroke-linejoin': 'round' }),
        keys.some((key) => moodOf(key)?.teeth)
          ? [
              el('clipPath', { id: id + '-inner' }, shape({})),
              shape({ fill: '#fbf3e0' }),
              el('g', { 'clip-path': 'url(#' + id + '-inner)' }, placed('translate', frames(keys, mood((m) => [0, m.teeth ?? 0]), span), shape({ fill: '#3d0d10' })), el('ellipse', { cy: 21, rx: 15, ry: 8, fill: '#c4483c' })),
            ]
          : shape({ fill: '#3d0d10' }),
        shape({ fill: 'none', stroke: INK, 'stroke-width': 3.2, 'stroke-linejoin': 'round' }),
      ),
      el(
        'g',
        { id: id + '-mouth', display: 'none' },
        said({ y: 2, fill: lip, stroke: lip, 'stroke-width': 7, 'stroke-linejoin': 'round' }),
        el('clipPath', { id: id + '-said' }, said({})),
        said({ fill: '#fbf3e0' }),
        el('g', { 'clip-path': 'url(#' + id + '-said)' }, placed('translate', frames(keys, mood((m) => [0, cheer(m.mouth) < 3 ? 2 : 6.5]), span), said({ fill: '#3d0d10' })), el('ellipse', { cy: 21, rx: 13, ry: 7, fill: '#c4483c' })),
        said({ fill: 'none', stroke: INK, 'stroke-width': 3.2, 'stroke-linejoin': 'round' }),
      ),
    ),
  );
}

/* ---------- the rest of the figure ---------- */
const SKULL = 'M-75 -20C-77 -66 -48 -90 0 -90C48 -90 77 -66 75 -20C74 22 56 61 28 81Q0 98 -28 81C-56 61 -74 22 -75 -20Z';

// Hair is one dark mass with a soft, coiled edge. Its marks are nearly as dark as the hair.
const coils = (d, color, width) => line(d, color, width, { 'stroke-dasharray': '0 ' + px(width * 0.68) });
const grain = (d) => line(d, '#9a7355', 2.4, { 'stroke-dasharray': '8 9', opacity: 0.19 });
const hair = {
  crop: (color = INK) => [
    el('path', { d: 'M-78 0C-90 -56 -62 -100 0 -102C62 -100 90 -56 78 0C76 -28 62 -50 38 -57Q0 -66 -38 -57C-62 -50 -76 -28 -78 0Z', fill: color }),
    coils('M-78 -12C-86 -60 -58 -98 0 -100C58 -98 86 -60 78 -12', color, 16),
    grain('M-76 -34C-68 -62 -42 -78 0 -79C42 -78 68 -62 76 -34M-62 -66C-46 -84 -24 -92 0 -93C24 -92 46 -84 62 -66'),
  ],
  curls: (color = INK) => [
    el('path', { d: 'M-80 18C-108 10 -112 -22 -106 -48C-110 -82 -84 -106 -56 -110C-36 -130 36 -130 56 -110C84 -106 110 -82 106 -48C112 -22 108 10 80 18C84 -20 66 -48 40 -57Q0 -66 -40 -57C-66 -48 -84 -20 -80 18Z', fill: color }),
    coils('M-88 14C-110 -2 -108 -26 -104 -48C-106 -80 -80 -102 -54 -108C-32 -126 32 -126 54 -108C80 -102 106 -80 104 -48C108 -26 110 -2 88 14', color, 25),
    grain('M-92 -4C-92 -50 -56 -78 0 -79C56 -78 92 -50 92 -4M-98 -36C-88 -74 -52 -98 0 -99C52 -98 88 -74 98 -36M-70 -92C-46 -110 -24 -116 0 -116C24 -116 46 -110 70 -92'),
  ],
  // Shuruba: fine braids drawn back from a parting. Each side ends in a point that turns out over the shoulder.
  long: (color = INK) => [
    el('path', { d: 'M-77 -6C-82 22 -72 48 -78 74C-83 94 -96 108 -114 110C-105 94 -106 72 -105 46C-107 0 -105 -36 -88 -70C-70 -102 -36 -108 0 -108C36 -108 70 -102 88 -70C105 -36 107 0 105 46C106 72 105 94 114 110C96 108 83 94 78 74C72 48 82 22 77 -6C70 -38 48 -54 0 -70C-48 -54 -70 -38 -77 -6Z', fill: color }),
    line('M0 -106Q-3 -90 0 -73' + each(4, (i) => [-1, 1].map((k) => 'M' + k * (5 + i * 5) + ' ' + (-76 - i * 9) + 'C' + k * (52 + i * 7) + ' ' + (-64 - i * 9) + ' ' + k * (80 + i * 4) + ' ' + (-40 - i * 6) + ' ' + k * (82 + i * 5) + ' ' + (44 + i * 3) + 'Q' + k * (80 + i * 6) + ' ' + (72 + i * 3) + ' ' + k * (88 + i * 6) + ' ' + (90 + i * 3)).join('')).join(''), '#9a7355', 2.2, { opacity: 0.24 }),
  ],
};

// Fingers are long and lie side by side, with a line between each.
const digit = (skin, width, ...lines) => el('path', { d: lines.map(([a, b, c]) => 'M' + a + 'Q' + b + ' ' + c).join(''), fill: 'none', stroke: skin, 'stroke-width': width, 'stroke-linecap': 'round' });
const between = (d) => line(d, INK, 1.7, { opacity: 0.6 });
const grips = {
  mitt: (skin, k) => [
    digit(skin, 8, [-k * 8 + ' 0', -k * 16 + ' 7', -k * 14 + ' 18']),
    el('path', { d: 'M-11 -8C-13 3 -12.5 12 -11 20C-10 27 -8 31 -5 31Q-2.5 35 1 34.5Q5 35.5 7 31Q10.5 28 11 21C13 11 13 3 11 -8Z', fill: skin }),
    between('M-3.5 23Q-4 27 -3 31M4 22Q4.5 27 3.5 32'),
  ],
  open: (skin, k) => [
    digit(skin, 8.4, [-10 * k + ' 6', -17 * k + ' 18', -21 * k + ' 31'], [-4 * k + ' 8', -7 * k + ' 24', -9 * k + ' 41'], [4 * k + ' 8', 5 * k + ' 24', 6 * k + ' 43'], [10 * k + ' 6', 15 * k + ' 20', 19 * k + ' 36']),
    digit(skin, 8.6, [10 * k + ' -4', 22 * k + ' 0', 30 * k + ' 13']),
    el('path', { d: 'M-12 -8Q-18 10 -11 17Q0 22 12 16Q18 6 12 -8Z', fill: skin }),
    between('M' + -8 * k + ' 9Q0 14 ' + 9 * k + ' 6'),
  ],
  point: (skin, k) => [
    digit(skin, 9, [9 * k + ' 4', 12 * k + ' 26', 12 * k + ' 52']),
    el('path', { d: 'M-12 -8C-17 4 -17 18 -10 24Q2 29 12 21C17 14 17 2 12 -8Z', fill: skin }),
    between('M' + -9 * k + ' 14L' + -6 * k + ' 24M' + -2 * k + ' 14V26M' + 5 * k + ' 13V24'),
    digit(skin, 8.4, [13 * k + ' 0', 10 * k + ' 13', -4 * k + ' 11']),
    between('M' + 9 * k + ' 15Q' + 2 * k + ' 18 ' + -6 * k + ' 15'),
  ],
};

// Folds and threads are thin ink over the cloth, so cloth can have any colour that SVG knows.
const folds = (list) => line(list.join(''), INK, 2.3, { opacity: 0.36 });
// A woven border: two rules with a row of diamonds between them, along any path.
const border = (d, color, width) =>
  color && [line(d, INK, width + 4, { 'stroke-linecap': 'butt' }), line(d, color, width, { 'stroke-linecap': 'butt' }), line(d, INK, width * 0.42, { 'stroke-dasharray': '4 6', 'stroke-linecap': 'butt', opacity: 0.7 })];
// A sleeve is set into the shirt. It leaves the shoulder narrow and fills out along the upper arm.
const sleeve = (length, top, bottom, fill, cap = 10) => {
  const [a, b] = [top / 2, bottom / 2];
  return el('path', { d: 'M' + -b + ' ' + length + 'C' + px(-b - 3) + ' ' + length * 0.55 + ' ' + -a + ' ' + length * 0.3 + ' ' + -a + ' 0C' + -a + ' ' + -cap + ' ' + a + ' ' + -cap + ' ' + a + ' 0C' + a + ' ' + length * 0.3 + ' ' + px(b + 3) + ' ' + length * 0.55 + ' ' + b + ' ' + length + 'A' + b + ' ' + b + ' 0 0 1 ' + -b + ' ' + length + 'Z', fill });
};
const along = (from, to, half) => [-0.52, 0, 0.5].map((x, i) => 'M' + px(x * half * 0.7) + ' ' + (from + (i % 2) * 7) + 'Q' + px(x * half * 1.5 + 3) + ' ' + px((from + to) / 2) + ' ' + px(x * half) + ' ' + (to - (i % 2) * 5));
const gather = (y, half) => ['M' + -half + ' ' + y + 'Q-2 ' + (y + 5) + ' ' + px(half * 0.4) + ' ' + (y - 2)];

const figure = {
  face,
  skull: SKULL,
  grips,
  hair,
  cheeks: () => [-1, 1].map((k) => soft(k * 53, 26, 23, 27, '#b23a20', 0.32)),
  // Long hair covers them.
  ears: (look) => look.hair !== 'long' && [-1, 1].map((k) => [el('ellipse', { cx: k * 76, cy: 8, rx: 11, ry: 18, fill: look.skin }), line('M' + k * 80 + ' -1Q' + k * 85 + ' 8 ' + k * 78 + ' 17', mix(look.shade, INK, 0.4), 2.6)]),
  nose: () => '', // The face draws it as one line with the brow.
  beard: (look) => [
    el('g', { filter: lit('hair', 'm') }, el('path', { d: 'M-75 0C-73 26 -62 40 -46 40C-38 40 -37 44 -37 52C-37 76 -21 88 0 88C21 88 37 76 37 52C37 44 38 40 46 40C62 40 73 26 75 0C77 44 56 84 22 105Q0 117 -22 105C-56 84 -77 44 -75 0Z', fill: look.hairColor })),
    el('path', { d: 'M-36 46Q-26 35 -12 35Q-4 34 0 37Q4 34 12 35Q26 35 36 46Q22 45 10 43Q0 41 -10 43Q-22 45 -36 46Z', fill: look.hairColor }),
  ],
  neck: (look) => el('path', { d: 'M-18 -178V-146Q0 -122 18 -146V-178Z', fill: mix(look.skin, look.shade, 0.6) }),
  shirt: (look) => [
    el('path', { d: 'M-32 -154C-60 -150 -76 -132 -74 -104C-71 -62 -62 -34 -62 8Q-60 16 -48 18Q0 27 48 18Q60 16 62 8C62 -34 71 -62 74 -104C76 -132 60 -150 32 -154Q18 -132 0 -132Q-18 -132 -32 -154Z', fill: look.top }),
    // Long folds fall from the shoulders, draw in at the chest and run on to the hem.
    folds([-1, 1].flatMap((k) => each(4, (i) => 'M' + k * (28 + i * 8) + ' ' + (-145 + i * 7) + 'C' + k * (27 + i * 8) + ' ' + (-112 + i * 8) + ' ' + k * (8 + i * 12) + ' ' + (-84 + i * 10) + ' ' + k * (7 + i * 13) + ' ' + (-52 + i * 8) + 'Q' + k * (6 + i * 13.5) + ' ' + (-24 + i * 4) + ' ' + k * (8 + i * 13) + ' ' + (3 - i * 2)))),
    !look.print && border('M-33 -151Q0 -108 33 -151', look.trim, 8),
    border('M-60 9Q0 25 60 9', look.trim, 9),
  ],
  sleeve: (look, share = 1) =>
    share === 1
      ? [sleeve(UPPER, 21, 32, look.top), folds([...along(12, UPPER - 12, 13), ...gather(UPPER - 6, 14)])]
      : [sleeve(UPPER * share, 32, 38, look.top, 24), folds(along(2, UPPER * share, 15)), border('M-18 ' + (UPPER * share + 9) + 'H18', look.trim, 7)],
  cuff: (look) => [sleeve(FORE - 9, 32, 29, look.top, 20), folds(along(12, FORE - 18, 12)), border('M-16 ' + (FORE - 9) + 'Q0 ' + (FORE - 4) + ' 16 ' + (FORE - 9), look.trim, 8)],
  pants: (look, length) => [
    el('path', { d: 'M-20 -14Q-24 ' + length * 0.4 + ' -16 ' + length + 'Q0 ' + (length + 7) + ' 16 ' + length + 'Q24 ' + length * 0.4 + ' 20 -14Z', fill: look.bottom }),
    folds(['M-9 0Q-12 ' + length * 0.5 + ' -7 ' + (length - 4), 'M5 4Q9 ' + length * 0.5 + ' 5 ' + (length - 4)]),
  ],
  knee: (look) => [
    el('path', { d: 'M-24 8C-25 -12 25 -12 24 8C23 38 18 58 16 ' + (SHIN + 20) + 'H-16C-18 58 -23 38 -24 8Z', fill: look.bottom }),
    folds(['M-16 12Q-5 28 -7 ' + (SHIN + 10), 'M15 14Q6 30 7 ' + (SHIN + 14), 'M1 22Q-1 40 0 ' + SHIN]),
  ],
  boot: (look, side) => {
    const x = (v) => side * v,
      y = SHIN - 6;
    return el('g', { filter: lit('paint', 's') }, el('path', { d: 'M' + x(-13) + ' ' + y + 'H' + x(11) + 'Q' + x(15) + ' ' + (y + 9) + ' ' + x(29) + ' ' + (y + 13) + 'Q' + x(41) + ' ' + (y + 16) + ' ' + x(40) + ' ' + (y + 21) + 'H' + x(-15) + 'Q' + x(-18) + ' ' + (y + 8) + ' ' + x(-13) + ' ' + y + 'Z', fill: look.shoes ?? '#4a2d2a' }));
  },
  skirt: (look) => [
    el('path', { d: 'M-53 -8C-58 40 -70 82 -77 114Q-40 128 0 126Q40 128 77 114C70 82 58 40 53 -8Z', fill: look.bottom }),
    folds(each(9, (i) => { const x = -56 + i * 14; return 'M' + px(x * 0.78) + ' ' + (4 + (i % 2) * 8) + 'Q' + px(x * 0.92) + ' 60 ' + px(x * 1.14) + ' 100'; })),
    border('M-74 103Q-36 117 0 115Q36 117 74 103', look.trim, 11),
  ],
  lap: (look) => el('g', { filter: lit('linen', 'l') },
    el('path', { d: 'M-56 -8C-63 10 -64 44 -69 90Q-34 100 0 98Q34 100 69 90C64 44 63 10 56 -8Q0 8 -56 -8Z', fill: look.bottom }),
    folds([-1, 1].flatMap((k) => each(3, (i) => 'M' + k * (8 + i * 4) + ' ' + (10 + i * 8) + 'Q' + k * 32 + ' ' + (34 + i * 11) + ' ' + k * 58 + ' ' + (14 + i * 11))).concat(each(7, (i) => 'M' + (-48 + i * 16) + ' 52Q' + (-49 + i * 16) + ' 66 ' + (-52 + i * 17.3) + ' 80'))),
    border('M-67 82Q-33 92 0 90Q33 92 67 82', look.trim, 9)),
};

export const gondar = { paint: { surface, dye, grade, castShadow: plain, veil, falloff }, figure, frame: (size) => frame(size) };

/* ---------- ornament ---------- */
// Draws along x, turns the strip when the box is tall, and cuts it off at the ends between two dark rules.
function band([x, y, width, height], draw) {
  const tall = height > width,
    [long, wide] = tall ? [height, width] : [width, height];
  return el(
    'g',
    { transform: 'translate(' + (tall ? x + width : x) + ' ' + y + ')' + (tall ? ' rotate(90)' : '') },
    el('g', { 'clip-path': boxed(long, wide) }, draw(long, wide)),
    line('M0 0H' + long + 'M0 ' + wide + 'H' + long, INK, 3, { 'stroke-linecap': 'butt' }),
  );
}

// Harag, the climbing vine that frames a page or a wall. It runs along x, or down y when the box is tall.
export function harag(x, y, width, height, { ground = pigments.yellow, vine = pigments.green, flower = pigments.white, heart = pigments.blue } = {}) {
  const tall = height > width,
    [long, wide] = tall ? [height, width] : [width, height];
  const n = Math.max(2, Math.round(long / (wide * 1.15))),
    step = long / n,
    r = wide * 0.27;
  const mid = wide / 2;
  const stem = each(n, (i) => { const up = i % 2 ? 1 : -1; return (i ? '' : 'M0 ' + px(mid)) + 'C' + px((i + 0.3) * step) + ' ' + px(mid + up * wide * 0.52) + ' ' + px((i + 0.7) * step) + ' ' + px(mid + up * wide * 0.52) + ' ' + px((i + 1) * step) + ' ' + px(mid); }).join('');
  const curl = each(n, (i) => { const up = i % 2 ? 1 : -1, cx = (i + 0.93) * step, cy = mid + up * wide * 0.12; return 'M' + px(cx - step * 0.06) + ' ' + px(cy) + 'q' + px(step * 0.2) + ' ' + px(up * wide * 0.3) + ' ' + px(step * 0.3) + ' ' + px(up * wide * 0.12) + 'q0 ' + px(-up * wide * 0.12) + ' ' + px(-step * 0.13) + ' ' + px(-up * wide * 0.05); }).join('');
  const petals = (cx, cy, k, up) => 'M' + px(cx) + ' ' + px(cy - up * r * 1.15 * k) + 'q' + px(r * 0.62 * k) + ' ' + px(up * r * 0.9 * k) + ' 0 ' + px(up * r * 1.75 * k) + 'q' + px(-r * 0.62 * k) + ' ' + px(-up * r * 0.85 * k) + ' 0 ' + px(-up * r * 1.75 * k) + 'Z';
  const bloom = each(n, (i) => {
    const up = i % 2 ? -1 : 1, cx = (i + 0.5) * step, cy = mid + up * wide * 0.1;
    const side = (k) => 'M' + px(cx) + ' ' + px(cy + up * r * 0.62) + 'C' + px(cx + k * r * 1.3) + ' ' + px(cy + up * r * 0.5) + ' ' + px(cx + k * r * 1.35) + ' ' + px(cy - up * r * 0.5) + ' ' + px(cx + k * r * 0.9) + ' ' + px(cy - up * r * 0.9) + 'C' + px(cx + k * r * 0.75) + ' ' + px(cy - up * r * 0.2) + ' ' + px(cx + k * r * 0.3) + ' ' + px(cy + up * r * 0.1) + ' ' + px(cx) + ' ' + px(cy + up * r * 0.62) + 'Z';
    return { side: side(1) + side(-1), centre: petals(cx, cy, 0.95, up) };
  });
  return band([x, y, width, height], (long, wide) => [
    el('rect', { width: long, height: wide, fill: ground }),
    line(stem + curl, INK, wide * 0.13, cornered),
    line(stem + curl, vine, wide * 0.085, cornered),
    el('path', { d: bloom.map((b) => b.side).join(''), fill: flower, stroke: INK, 'stroke-width': wide * 0.032, 'stroke-linejoin': 'round' }),
    el('path', { d: bloom.map((b) => b.centre).join(''), fill: heart, stroke: INK, 'stroke-width': wide * 0.032, 'stroke-linejoin': 'round' }),
  ]);
}

// A row of slanted bars that meet in the middle, red and yellow in the icons.
export function chevrons(x, y, width, height, { colors = [pigments.red, pigments.yellow] } = {}) {
  const tall = height > width,
    [long, wide] = tall ? [height, width] : [width, height];
  const n = 2 * Math.max(1, Math.round(long / wide / 1.6)),
    step = long / n,
    lean = wide * 0.45;
  const bar = (i) => 'M' + px(i * step) + ' 0h' + px(step) + 'l' + px(lean) + ' ' + wide / 2 + 'l' + px(-lean) + ' ' + wide / 2 + 'h' + px(-step) + 'l' + px(lean) + ' ' + -wide / 2 + 'Z';
  return band([x, y, width, height], () => colors.map((fill, c) => el('path', { d: each(n + 1, (i) => (i % colors.length === c ? bar(i - 1) : '')).join(''), fill, stroke: INK, 'stroke-width': 1.6 })));
}

// The painted frame round a picture: vine above and below, and plain bands of colour at the sides, where the figures are.
export function frame([w, h], { band = Math.round(Math.min(w, h) * 0.066), edge = Math.round(band * 0.36), color = pigments.red, ...vine } = {}) {
  const slim = Math.round(band * 0.16);
  const rect = (x, y, width, height, fill, stroke, thick) => el('rect', { x, y, width, height, fill, stroke, 'stroke-width': thick });
  return el(
    'g',
    {},
    rect(edge / 2, edge / 2, w - edge, h - edge, 'none', color, edge),
    [edge, w - edge - slim].map((x) => rect(x, edge, slim, h - 2 * edge, pigments.yellow)),
    harag(edge, edge, w - 2 * edge, band, vine),
    harag(edge, h - edge - band, w - 2 * edge, band, vine),
    rect(edge + slim, edge + band, w - 2 * edge - 2 * slim, h - 2 * edge - 2 * band, 'none', INK, 2.6),
    rect(edge, edge, w - 2 * edge, h - 2 * edge, 'none', INK, 2.6),
  );
}
