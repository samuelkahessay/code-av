// A style after the clear line of Franco-Belgian comic albums, ligne claire.
//
// Taken from the albums: one even line of dark ink round every form, flat clean colour inside it, shadow as one
// hard-edged step of a cooler tone, a small sharp highlight on glaze and metal, few folds in cloth, and white paper
// round the panel. Changed for animation: eyes are ovals with a coloured iris, so a look reads at video size, the lid
// closes as one clean line, and the speaking mouth keeps the mood. Nothing on a surface moves or crawls.
import { el, move } from '../kit.js';
import { dyed, lit, mix, sizes, soft } from '../light.js';
import { FORE, SHIN, UPPER, frames, moodOf, morph, placed, still, timed, tube, variants } from '../cast.js';
import { cheer, clamp, cornered, dye, each, falloff, line, lips, outline, parse, px, round, speech, veil } from './shared.js';

const INK = '#14171f';
// Flat inks of a printed album.
export const palette = { ink: INK, paper: '#faf7f0', white: '#fffdf8', red: '#c9382e', blue: '#2f6cb3', sky: '#8ec5e6', yellow: '#f1c232', green: '#4c9a52', brown: '#8a5a36', skin: '#f1c6a0' };

/* ---------- surfaces ---------- */
// The line is the same weight on every size, so a hand and a house are drawn with one pen.
const WEIGHT = { s: 2, m: 2.2, l: 2.4, xl: 2.4 };
// How far the lit side is taken toward white: the colour where light meets a surface squarely.
const KEY = 0.5;
const shiny = new Set(['glaze', 'metal']);

function surface(id, material, size, flip, light) {
  const reach = sizes[size] * 0.9,
    deg = flip ? 180 - light.from : light.from,
    from = (deg * Math.PI) / 180;
  const pad = { s: 40, m: 22, l: 12, xl: 8 }[size];
  const key = parse(mix(light.key, '#ffffff', KEY)),
    shade = parse(mix(light.shade, '#ffffff', 0.4));
  // The blurred silhouette, pushed toward the light and cut at one level: lit on one side of the cut, shade on the other.
  const tone = key.map((k, i) => [0, 0, 0, round(k - shade[i]), round(shade[i])]);
  return el(
    'filter',
    { id, x: -pad + '%', y: -pad + '%', width: 100 + 2 * pad + '%', height: 100 + 2 * pad + '%', 'color-interpolation-filters': 'sRGB' },
    outline(WEIGHT[size] * 0.85, INK, [16, -1.3]),
    el('feGaussianBlur', { in: 'SourceAlpha', stdDeviation: round(reach), result: 'dome' }),
    el('feOffset', { in: 'dome', dx: round(Math.cos(from) * reach), dy: round(Math.sin(from) * reach), result: 'form' }),
    el('feComponentTransfer', { in: 'form', result: 'cel' }, el('feFuncA', { type: 'linear', slope: 64, intercept: -32 })),
    el('feColorMatrix', { in: 'cel', type: 'matrix', values: [...tone.flat(), 0, 0, 0, 0, 1].join(' '), result: 'tone' }),
    el('feComposite', { in: 'SourceGraphic', in2: 'tone', operator: 'arithmetic', k1: 1, result: 'body' }),
    // A hard white spot where the surface turns to the light, cut from the same dome.
    shiny.has(material) && [
      el('feSpecularLighting', { in: 'dome', surfaceScale: round(reach * 1.6), specularConstant: 1, specularExponent: 24, 'lighting-color': '#ffffff', result: 'shine' }, el('feDistantLight', { azimuth: deg, elevation: Math.min(76, light.height + 10) })),
      // Eight-bit height steps make the raw highlight ragged, so it is smoothed before it is cut.
      el('feGaussianBlur', { in: 'shine', stdDeviation: round(Math.min(4, reach * 0.25)), result: 'shine' }),
      el('feComponentTransfer', { in: 'shine', result: 'spot' }, el('feFuncA', { type: 'linear', slope: 20, intercept: -10 })),
      el('feFlood', { 'flood-color': mix(light.key, '#ffffff', 0.6) }),
      el('feComposite', { in2: 'spot', operator: 'in', result: 'spot' }),
      el('feMerge', { result: 'body' }, el('feMergeNode', { in: 'body' }), el('feMergeNode', { in: 'spot' })),
    ],
    el('feComposite', { in: 'body', in2: 'SourceAlpha', operator: 'in', result: 'body' }),
    el('feMerge', {}, el('feMergeNode', { in: 'line' }), el('feMergeNode', { in: 'body' })),
  );
}

// Clean paper: colours lean a little toward the light and gain a little life. No bloom and no grain.
function grade(id, light) {
  const key = parse(mix(light.key, '#ffffff', 0.75)),
    luma = [0.2126, 0.7152, 0.0722],
    rich = 1.06;
  const rows = key.map((k, i) => [...luma.map((l, j) => round(k * (l * (1 - rich) + (i === j ? rich : 0)))), 0, [0.008, 0.004, 0][i]]);
  return el(
    'filter',
    { id, filterUnits: 'userSpaceOnUse', x: 0, y: 0, width: '100%', height: '100%', 'color-interpolation-filters': 'sRGB' },
    el('feColorMatrix', { in: 'SourceGraphic', type: 'matrix', values: [...rows.flat(), 0, 0, 0, 1, 0].join(' ') }),
  );
}

// A figure throws a shadow with a clear edge, as if drawn and filled in flat.
function castShadow(id, light) {
  const side = [Math.cos((light.from * Math.PI) / 180), Math.sin((light.from * Math.PI) / 180)];
  return el(
    'filter',
    { id, x: '-30%', y: '-12%', width: '160%', height: '130%', 'color-interpolation-filters': 'sRGB' },
    el('feGaussianBlur', { in: 'SourceAlpha', stdDeviation: 1.75 }),
    el('feOffset', { dx: round(-side[0] * 24), dy: round(-side[1] * 11), result: 'far' }),
    el('feFlood', { 'flood-color': mix(light.shade, INK, 0.45), 'flood-opacity': round(light.cast * 0.6) }),
    el('feComposite', { in2: 'far', operator: 'in', result: 'far' }),
    el('feMerge', {}, el('feMergeNode', { in: 'far' }), el('feMergeNode', { in: 'SourceGraphic' })),
  );
}

/* ---------- the face ---------- */
// An oval eye, taller than wide. The lid follows its upper edge, so a lid half down is the same clean arch, lower.
const [EW, EH] = [16.5, 21.5];
const arch = 'M' + -EW + ' 0C' + -EW + ' ' + -EH * 0.56 + ' ' + -EW * 0.55 + ' ' + -EH + ' 0 ' + -EH + 'C' + EW * 0.55 + ' ' + -EH + ' ' + EW + ' ' + -EH * 0.56 + ' ' + EW + ' 0';
// How far the lid falls at open 0, and in a blink. A mood never shuts an eye with the lid, so the drowsiest lid stops
// near the middle, where a look to the side still shows.
const DROP = 1.4 * EH,
  BLINK = 2 * EH + 4;
const PUPIL = '#0a0709',
  MOUTH = '#541422',
  TONGUE = '#e0646c';

// Points of a brow from its raise and inward tilt: outer end, crest, inner end.
const browAt = (k, raise, tilt) => {
  const t = tilt * 0.42;
  return [k * 55, -35 - raise * 0.55 - t * 0.55, k * 36, -46 - raise * 0.6 - t * 0.1, k * 17, -38 - raise * 0.55 + t].map(px);
};
const browPath = ([a, b, c, d, e, f]) => 'M' + a + ' ' + b + 'Q' + c + ' ' + d + ' ' + e + ' ' + f;

function face(id, { keys, span, lid, brow = INK, nose, iris = '#6a4426', eyes = 35, lash, blink = 3.7, phase = 0 }) {
  const mood = (pick) => (key) => {
    const m = moodOf(key);
    return m && pick(m);
  };
  // Both eyes and every blink draw the same lid.
  const cloak = [el('path', { d: arch + 'L' + (EW + 8) + ' 8V-70H' + (-EW - 8) + 'V8Z', fill: dyed(lid) }), line(arch, INK, 2.6)];
  // A low lid presses both irises down as it moves, so a drowsy eye keeps its pupil wherever it looks.
  const press = frames(keys, mood((m) => [0, clamp(DROP * (1 - Math.min(...m.open)) - 12, 0, 12)]), span);
  const eye = (k, i) => {
    const clip = id + '-eye' + i;
    const drop = frames(keys, mood((m) => [0, DROP * (1 - m.open[i])]), span);
    const cover = (at, motion) => el('g', { transform: 'translate(0 ' + at + ')' }, motion, el('use', { href: '#' + id + '-lid' }));
    const open = placed(
      'scale',
      frames(keys, mood((m) => [1 + (m.wide - 1) * 0.5, 1 + (m.wide - 1) * 0.6]), span, { snap: 0.15 }),
      line('M' + -EW * 0.8 + ' ' + -(EH + 6) + 'Q0 ' + -(EH + 12) + ' ' + EW * 0.8 + ' ' + -(EH + 6), mix(lid, INK, 0.5), 1.6),
      el('clipPath', { id: clip }, el('ellipse', { rx: EW, ry: EH })),
      el(
        'g',
        { 'clip-path': 'url(#' + clip + ')' },
        el('rect', { x: -EW - 2, y: -EH - 2, width: 2 * EW + 4, height: 2 * EH + 4, fill: palette.white }),
        placed(
          'translate',
          press,
          placed(
            'translate',
            frames(keys, (key) => key.look && [key.look[0] * 8, key.look[1] * 6 - 1], span),
            placed(
              'scale',
              frames(keys, mood((m) => [Math.max(0.88, m.pupil)]), span),
              el('circle', { r: 10.5, fill: iris, stroke: INK, 'stroke-width': 1.4 }),
              el('circle', { r: 5.4, fill: PUPIL }),
              el('circle', { cx: -3.4, cy: -3.6, r: 2.2, fill: '#ffffff' }),
            ),
          ),
        ),
        cover(drop[0][1][1], still(drop) ? '' : move('translate', drop.map(([, v]) => v), ...timed(drop))),
        cover(-5, move('translate', [[0, -5], [0, -5], [0, BLINK], [0, -5]], blink, { begin: -phase, keyTimes: [0, 0.93, 0.965, 1] })),
      ),
      el('ellipse', { rx: EW, ry: EH, fill: 'none', stroke: INK, 'stroke-width': 2.6 }),
      lash && line('M' + k * (EW - 2) + ' ' + -EH * 0.62 + 'q' + k * 5 + ' -2 ' + k * 8 + ' -8', INK, 2.6),
    );
    return el(
      'g',
      { transform: 'translate(' + k * eyes + ' 0)' },
      variants(keys, mood((m) => m.shut ?? 0), span, (depth) => (depth ? line('M-15 2Q0 ' + px(2 + 1.6 * depth) + ' 15 2', INK, 3.2) : open)),
    );
  };
  const brows = [-1, 1].map((k, i) => {
    const list = frames(keys, mood((m) => browAt(k, m.brow[2 * i], m.brow[2 * i + 1])), span, { snap: 0.12 });
    return el('path', { d: browPath(list[0][1]), fill: 'none', stroke: brow, 'stroke-width': 5.2, 'stroke-linecap': 'round' }, morph('d', list, browPath));
  });
  const mouth = frames(keys, mood((m) => m.mouth), span),
    talk = frames(keys, mood((m) => speech(m.mouth)), span);
  const shape = (attrs) => el('use', { href: '#' + id + '-lips', ...attrs }),
    said = (attrs) => el('use', { href: '#' + id + '-talk', ...attrs });
  const inked = { fill: 'none', stroke: INK, 'stroke-width': 2.8, ...cornered };
  const turn = (amount) => frames(keys, (key) => (key.turn === undefined ? undefined : [key.turn * amount, 0]), span);
  return placed(
    'translate',
    turn(10),
    el('defs', {}, el('g', { id: id + '-lid' }, cloak), el('path', { id: id + '-lips', d: lips(mouth[0][1]) }, morph('d', mouth, lips)), el('path', { id: id + '-talk', d: lips(talk[0][1]) }, morph('d', talk, lips))),
    [-1, 1].map(eye),
    brows,
    // The nose belongs to people. An animal or a pot has the muzzle its own art gives it.
    nose && placed('translate', turn(6), line('M2 3C-2 11 -9 17 -7 22C-5 26 2 26 6 22', INK, 2.6, cornered)),
    el(
      'g',
      { transform: 'translate(0 50)' },
      el(
        'g',
        { id: id + '-rest' },
        keys.some((key) => moodOf(key)?.teeth)
          ? [
              el('clipPath', { id: id + '-inner' }, shape({})),
              shape({ fill: palette.white }),
              el('g', { 'clip-path': 'url(#' + id + '-inner)' }, placed('translate', frames(keys, mood((m) => [0, m.teeth ?? 0]), span), shape({ fill: MOUTH })), el('ellipse', { cy: 21, rx: 14, ry: 7, fill: TONGUE })),
            ]
          : shape({ fill: MOUTH }),
        shape(inked),
      ),
      el(
        'g',
        { id: id + '-mouth', display: 'none' },
        el('clipPath', { id: id + '-said' }, said({})),
        said({ fill: palette.white }),
        el('g', { 'clip-path': 'url(#' + id + '-said)' }, placed('translate', frames(keys, mood((m) => [0, cheer(m.mouth) < 3 ? 2 : 6.5]), span), said({ fill: MOUTH })), el('ellipse', { cy: 22, rx: 12, ry: 7, fill: TONGUE })),
        said(inked),
      ),
    ),
  );
}

/* ---------- the rest of the figure ---------- */
const SKULL = 'M-77 -16C-79 -66 -45 -90 0 -90C45 -90 79 -66 77 -16C76 28 56 66 28 82Q0 97 -28 82C-56 66 -76 28 -77 -16Z';

// Lines inside a shape are the same ink as its contour, only thinner.
const inner = (d, width = 2.2) => line(d, INK, width, cornered);
// Bumps along an ellipse about cx cy, from angle a to angle b in degrees. Each bulges to the left of the way it runs.
const at = (cx, cy, rx, ry, a) => px(cx + rx * Math.cos((a * Math.PI) / 180)) + ' ' + px(cy + ry * Math.sin((a * Math.PI) / 180));
const scallops = (cx, cy, rx, ry, a, b, n, r) => each(n, (i) => 'A' + r + ' ' + r + ' 0 0 1 ' + at(cx, cy, rx, ry, a + ((b - a) * (i + 1)) / n)).join('');
const hair = {
  // Short, parted on one side, with a clean notch where the parting meets the brow.
  crop: (color = INK) => [
    el('path', { d: 'M-80 -4C-90 -58 -60 -105 0 -105C60 -105 90 -58 80 -4C78 -32 66 -52 44 -60C22 -68 -6 -68 -24 -64L-31 -76L-36 -61C-56 -54 -76 -34 -80 -4Z', fill: color }),
    inner('M-31 -76Q-31 -88 -22 -98M-10 -72Q22 -86 56 -72'),
  ],
  curls: (color = INK) => [
    el('path', { d: 'M' + at(0, -30, 92, 80, 165) + scallops(0, -30, 92, 80, 165, 375, 10, 19) + 'L' + at(0, -4, 84, 54, 345) + scallops(0, -4, 84, 54, 345, 195, 7, 15) + 'Z', fill: color }),
    inner('M-52 -78a9 9 0 1 1 13 7M10 -92a9 9 0 1 1 13 7M44 -66a8 8 0 1 1 12 6M-74 -38a8 8 0 1 1 11 6', 2),
  ],
  // To the shoulders from a middle parting, in long locks.
  long: (color = INK) => [
    el('path', { d: 'M-6 -66C-42 -58 -70 -38 -76 -4C-80 30 -74 64 -80 96Q-92 108 -108 104C-100 80 -104 40 -102 4C-104 -60 -64 -106 0 -106C64 -106 104 -60 102 4C104 40 100 80 108 104Q92 108 80 96C74 64 80 30 76 -4C70 -38 42 -58 6 -66L0 -76Z', fill: color }),
    inner('M0 -76Q-2 -92 0 -104M-26 -94Q-82 -76 -90 0Q-92 56 -96 98M26 -94Q82 -76 90 0Q92 56 96 98'),
  ],
};

// Fingers are strokes of skin. The contour of the surface goes round them, and ink marks where they part.
const digit = (skin, width, ...lines) => el('path', { d: lines.map(([a, b, c]) => 'M' + a + 'Q' + b + ' ' + c).join(''), fill: 'none', stroke: skin, 'stroke-width': width, 'stroke-linecap': 'round' });
const between = (d) => inner(d, 1.8);
const grips = {
  mitt: (skin, k) => [
    digit(skin, 9, [-k * 9 + ' 2', -k * 17 + ' 10', -k * 14 + ' 20']),
    el('path', { d: 'M-12 -8C-14 4 -14 16 -10 24Q-4 32 2 31Q9 31 11 24C14 16 14 4 12 -8Z', fill: skin }),
    between('M-3 21Q-3.5 26 -2.5 30M4.5 20Q5 25 4 29'),
  ],
  open: (skin, k) => [
    digit(skin, 8.6, [-10 * k + ' 6', -16 * k + ' 18', -20 * k + ' 30'], [-4 * k + ' 8', -6 * k + ' 23', -8 * k + ' 38'], [3 * k + ' 8', 4 * k + ' 23', 5 * k + ' 39'], [9 * k + ' 6', 13 * k + ' 19', 16 * k + ' 32']),
    digit(skin, 9, [10 * k + ' -4', 21 * k + ' 0', 28 * k + ' 12']),
    el('path', { d: 'M-12 -8Q-17 9 -11 16Q0 21 12 15Q17 6 12 -8Z', fill: skin }),
    between('M' + -7 * k + ' 12Q' + -6 * k + ' 16 ' + -7 * k + ' 19M0 13V19M' + 6 * k + ' 12Q' + 6 * k + ' 16 ' + 7 * k + ' 19'),
  ],
  point: (skin, k) => [
    digit(skin, 9, [9 * k + ' 4', 11 * k + ' 26', 11 * k + ' 50']),
    el('path', { d: 'M-12 -8C-17 4 -17 18 -10 24Q2 29 12 21C17 14 17 2 12 -8Z', fill: skin }),
    between('M' + -8 * k + ' 14Q' + -9 * k + ' 20 ' + -6 * k + ' 25M' + -1 * k + ' 15V26M' + 5 * k + ' 14V24'),
    digit(skin, 8.4, [13 * k + ' 0', 9 * k + ' 13', -4 * k + ' 11']),
    between('M' + 9 * k + ' 16Q' + 2 * k + ' 19 ' + -6 * k + ' 16'),
  ],
};

// Cloth has two or three folds where it bends, and a hem in the trim colour between two ink rules.
const folds = (list) => inner(list.join(''));
const hem = (d, color, width) => (color ? [line(d, INK, width + 3.6, { 'stroke-linecap': 'butt' }), line(d, color, width, { 'stroke-linecap': 'butt' })] : inner(d));

const figure = {
  face,
  skull: SKULL,
  grips,
  hair,
  cheeks: () => [-1, 1].map((k) => soft(k * 48, 30, 15, 10, '#d8503c', 0.26)),
  // Long hair covers them.
  ears: (look) => look.hair !== 'long' && [-1, 1].map((k) => [el('ellipse', { cx: k * 77, cy: 6, rx: 11, ry: 17, fill: look.skin }), inner('M' + k * 78 + ' -5Q' + k * 86 + ' 6 ' + k * 78 + ' 16', 2)]),
  nose: () => '', // The face draws it, so a puppet keeps its own muzzle.
  beard: (look) => el('g', { filter: lit('hair', 'm') },
    el('path', { d: 'M-76 -6C-74 30 -60 46 -42 46C-34 46 -33 52 -32 60C-30 80 -16 90 0 90C16 90 30 80 32 60C33 52 34 46 42 46C60 46 74 30 76 -6C78 44 58 84 26 102Q0 114 -26 102C-58 84 -78 44 -76 -6Z', fill: look.hairColor }),
    el('path', { d: 'M-30 44Q-20 32 -6 34Q0 36 6 34Q20 32 30 44Q16 42 6 44Q0 45 -6 44Q-16 42 -30 44Z', fill: look.hairColor })),
  neck: (look) => el('path', { d: 'M-18 -178V-146Q0 -124 18 -146V-178Z', fill: mix(look.skin, look.shade, 0.45) }),
  shirt: (look) => [
    el('path', { d: 'M-33 -154C-61 -150 -75 -132 -73 -104C-71 -62 -62 -34 -61 6Q-60 15 -48 18Q0 27 48 18Q60 15 61 6C62 -34 71 -62 73 -104C75 -132 61 -150 33 -154Q18 -133 0 -133Q-18 -133 -33 -154Z', fill: look.top }),
    folds(['M-56 -98Q-48 -90 -46 -78', 'M54 -96Q47 -88 45 -77', 'M-28 -12Q-24 -2 -27 8']),
    hem('M-33 -151Q0 -108 33 -151', look.trim, 7),
    hem('M-60 8Q0 24 60 8', look.trim, 7),
  ],
  sleeve: (look, share = 1) =>
    share === 1
      ? [tube(UPPER, 36, 30, look.top), folds(['M-9 ' + (UPPER - 12) + 'Q0 ' + (UPPER - 6) + ' 9 ' + (UPPER - 12)])]
      : [tube(UPPER * share, 40, 38, look.top), hem('M-19 ' + UPPER * share + 'H19', look.trim, 6)],
  cuff: (look) => [tube(FORE - 9, 30, 28, look.top), folds(['M-8 18Q-2 24 -4 32']), hem('M-14 ' + (FORE - 9) + 'H14', look.trim, 6)],
  pants: (look, length) => [
    el('path', { d: 'M-20 -14Q-24 ' + length * 0.4 + ' -17 ' + length + 'Q0 ' + (length + 7) + ' 17 ' + length + 'Q24 ' + length * 0.4 + ' 20 -14Z', fill: look.bottom }),
    folds(['M-10 ' + px(length * 0.5) + 'Q-3 ' + px(length * 0.5 + 5) + ' 4 ' + px(length * 0.5 + 1), 'M6 ' + (length - 18) + 'Q8 ' + (length - 10) + ' 6 ' + (length - 3)]),
  ],
  knee: (look) => [
    el('path', { d: 'M-24 8C-25 -12 25 -12 24 8C23 38 18 58 16 ' + (SHIN + 20) + 'H-16C-18 58 -23 38 -24 8Z', fill: look.bottom }),
    folds(['M-12 16Q0 23 12 16', 'M-6 ' + (SHIN - 4) + 'Q-4 ' + (SHIN + 4) + ' -6 ' + (SHIN + 12)]),
  ],
  // A round-toed shoe with the sole drawn off in one line.
  boot: (look, side) => {
    const x = (v) => side * v,
      y = SHIN - 6;
    return el('g', { filter: lit('paint', 's') },
      el('path', { d: 'M' + x(-14) + ' ' + y + 'H' + x(10) + 'Q' + x(14) + ' ' + (y + 7) + ' ' + x(26) + ' ' + (y + 9) + 'Q' + x(40) + ' ' + (y + 11) + ' ' + x(40) + ' ' + (y + 18) + 'Q' + x(40) + ' ' + (y + 22) + ' ' + x(35) + ' ' + (y + 22) + 'H' + x(-15) + 'Q' + x(-18) + ' ' + (y + 10) + ' ' + x(-14) + ' ' + y + 'Z', fill: look.shoes ?? '#4a2d2a' }),
      inner('M' + x(-15) + ' ' + (y + 17) + 'H' + x(39), 2));
  },
  skirt: (look) => [
    el('path', { d: 'M-52 -8C-57 40 -68 82 -75 112Q-38 126 0 124Q38 126 75 112C68 82 57 40 52 -8Z', fill: look.bottom }),
    folds(['M-34 86Q-38 98 -40 108', 'M2 92V114', 'M36 86Q40 98 42 108']),
    hem('M-73 102Q-36 115 0 113Q36 115 73 102', look.trim, 8),
  ],
  lap: (look) => el('g', { filter: lit('linen', 'l') },
    el('path', { d: 'M-56 -8C-63 10 -64 44 -69 90Q-34 100 0 98Q34 100 69 90C64 44 63 10 56 -8Q0 8 -56 -8Z', fill: look.bottom }),
    folds(['M-6 20Q-2 46 -5 74', 'M-40 48Q-44 62 -48 76', 'M40 48Q44 62 48 76']),
    hem('M-67 82Q-33 92 0 90Q33 92 67 82', look.trim, 8)),
};

// The page of an album: a clean paper margin and one ink rule round the panel.
export function frame([w, h], { margin = Math.round(Math.min(w, h) / 30), paper = palette.paper, rule = 3 } = {}) {
  return el(
    'g',
    {},
    el('path', { d: 'M0 0H' + w + 'V' + h + 'H0ZM' + margin + ' ' + margin + 'V' + (h - margin) + 'H' + (w - margin) + 'V' + margin + 'Z', fill: paper }),
    el('rect', { x: margin, y: margin, width: w - 2 * margin, height: h - 2 * margin, fill: 'none', stroke: INK, 'stroke-width': rule }),
  );
}

const paint = { surface, dye: dye(KEY), grade, castShadow, veil: veil(0.45), falloff: falloff([[0, 1], [0.6, 1], [0.76, 0.88], [0.86, 0.45], [0.94, 0.1], [1, 0]]) };
export const ligne = { paint, figure, frame: (size) => frame(size), panel: { accent: palette.red, ink: INK, border: INK } };
