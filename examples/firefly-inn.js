import { fileURLToPath } from 'node:url';
import { animate, camera, el, gradient, joint, looks, many, move, plane, rng, save } from '../src/kit.js';
import { puppet } from '../src/cast.js';
import { beams, bind, fade, lit, mix, motes, relight, soft, vapor } from '../src/light.js';
import { story } from '../src/story.js';

const size = [720, 1280];
const DARK = '#140c1e';
const each = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const g = (x, y, ...art) => el('g', { transform: 'translate(' + x + ' ' + y + ')' }, ...art);
const scaled = (x, y, k, ...art) => el('g', { transform: 'translate(' + x + ' ' + y + ') scale(' + k + ')' }, ...art);
const made = (material, reach, ...art) => el('g', { filter: lit(material, reach) }, ...art);
const path = (d, fill, more) => el('path', { d, fill, ...more });
const line = (d, stroke, width, more) => el('path', { d, fill: 'none', stroke, 'stroke-width': width, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', ...more });
const oval = (cx, cy, rx, ry, fill, more) => el('ellipse', { cx, cy, rx, ry, fill, ...more });
const box = (x, y, width, height, fill, rx = 0, more) => el('rect', { x, y, width, height, rx, fill, ...more });
const sway = (angle, dur, begin, ...art) => el('g', {}, move('rotate', [-angle, angle, -angle], dur, { ease: 'inOut', begin }), ...art);
const from = (t, ...art) => el('g', { display: 'none' }, el('set', { attributeName: 'display', to: 'inline', begin: t + 's', fill: 'freeze' }), ...art);

const custom = {
  moonlit: { from: 312, height: 38, key: '#93a8d6', shade: '#1b2148', rim: '#86aef0', haze: '#38447e', cast: 0.6, glow: 0.4 },
  lantern: { from: 352, height: 36, key: '#ffe0a4', shade: '#5d3a5c', rim: '#7fa8ff', haze: '#c98a5c', cast: 0.6, glow: 0.5 },
};

/* ---------- a flight path that anything can follow ---------- */
// stops are [t, x, y]. The path is a smooth curve through them, with a small hover on top.
function flight(stops, wobble = 6) {
  const at = (t) => {
    let i = 0;
    while (i < stops.length - 2 && stops[i + 1][0] < t) i++;
    const [a, b] = [stops[i], stops[i + 1]];
    const [before, after] = [stops[i - 1] ?? a, stops[i + 2] ?? b];
    const u = Math.min(1, Math.max(0, (t - a[0]) / (b[0] - a[0])));
    const edge = Math.min(1, (t - stops[0][0]) * 2, (stops.at(-1)[0] - t) * 2);
    return [1, 2].map((k) => {
      const [m0, m1] = [(b[k] - before[k]) / (b[0] - before[0] || 1), (after[k] - a[k]) / (after[0] - a[0] || 1)].map((v) => v * (b[0] - a[0]));
      const curve = (2 * u ** 3 - 3 * u ** 2 + 1) * a[k] + (u ** 3 - 2 * u ** 2 + u) * m0 + (3 * u ** 2 - 2 * u ** 3) * b[k] + (u ** 3 - u ** 2) * m1;
      return curve + Math.max(0, edge) * wobble * Math.sin(t * (k === 1 ? 7.3 : 9.1) + k);
    });
  };
  const [start, end] = [stops[0][0], stops.at(-1)[0]];
  const follow = (...art) => {
    const n = Math.ceil((end - start) * 15);
    return el('g', { transform: 'translate(' + stops[0].slice(1).join(' ') + ')' },
      move('translate', each(n + 1, (i) => at(start + ((end - start) * i) / n)), end - start, { begin: start, repeat: 'freeze' }), ...art);
  };
  return { at, start, end, follow };
}

function firefly(k = 1, phase = 0, aura = 1) {
  const wing = (side) => el('g', { transform: 'translate(' + side * 4 + ' -10) rotate(' + side * 32 + ')' },
    el('g', {}, move('scale', [[1, 1], [0.35, 1], [1, 1]], 0.13, { begin: -phase }), oval(side * 13, -5, 15, 7, '#e6f2ff', { opacity: 0.62 })));
  return scaled(0, 0, k,
    el('g', {}, animate('opacity', [0.8, 1, 0.8], 0.9, { ease: 'inOut', begin: -phase }), soft(0, 6, 120, 120, '#ffc85a', 0.42 * aura), soft(0, 7, 46, 46, '#ffe89a', 0.9 * aura)),
    [-1, 1].map(wing),
    oval(0, 9, 10, 14, '#ffe27a'), soft(0, 11, 11, 13, '#fffbe0'),
    oval(0, -6, 9, 9, '#4a3040'), [-1, 1].map((s) => [oval(s * 4, -7, 3.6, 4.2, '#fffaf0'), oval(s * 3.6, -6.4, 1.9, 2.3, DARK), line('M' + s * 3 + ' -14q' + s * 2 + ' -8 ' + s * 8 + ' -9', '#4a3040', 1.8)]));
}

/* ---------- the lamp ---------- */
// Hangs from 0 0 and is 228 units tall. inside holds whatever lives behind the glass.
const LAMP = 228;
const lamp = (color, inside) => [
  path('M-37 78Q-56 128 -37 178H37Q56 128 37 78Z', '#a9d4dc', { opacity: 0.2 }),
  line('M-30 176H30M0 176V158', mix(color, DARK, 0.55), 6),
  inside,
  path('M-37 78Q-56 128 -37 178H37Q56 128 37 78Z', '#dff4ff', { opacity: 0.12 }),
  line('M-33 92Q-45 128 -33 164', '#ffffff', 6, { opacity: 0.6 }), line('M30 96Q38 118 35 140', '#ffffff', 3.5, { opacity: 0.4 }),
  made('metal', 's',
    box(-55, 68, 6, 122, color, 3), box(49, 68, 6, 122, color, 3),
    path('M-58 76Q-54 58 -30 52Q-20 48 -18 36H18Q20 48 30 52Q54 58 58 76Q0 88 -58 76Z', color),
    path('M-14 38Q-20 22 0 20Q20 22 14 38Z', color),
    el('circle', { cy: 9, r: 11, fill: 'none', stroke: color, 'stroke-width': 5 }),
    path('M-50 178H50L62 212Q66 228 50 228H-50Q-66 228 -62 212Z', color),
    path('M-58 184Q0 196 58 184V174Q0 186 -58 174Z', mix(color, '#ffffff', 0.18))),
  oval(0, 212, 9, 5, mix(color, DARK, 0.5)),
];
// The glow of a lit lamp, seen through and around the glass.
const shining = (k = 1, opacity = 1) => el('g', {}, animate('opacity', [opacity, opacity * 0.86, opacity], 1.7, { ease: 'inOut' }), soft(0, 128, 330 * k, 330 * k, '#ffb648', 0.42), soft(0, 128, 120 * k, 130 * k, '#ffd98a', 0.75), path('M-37 78Q-56 128 -37 178H37Q56 128 37 78Z', '#ffedb0', { opacity: 0.75 }));

/* ---------- the innkeeper ---------- */
const [rust, cream, soot] = ['#cd6632', '#ecd9ba', '#4a2c30'];
const ear = (side, motion) => g(side * 74, -62, el('g', { transform: 'rotate(' + side * 8 + ')' }, motion,
  path('M' + side * -44 + ' 22Q' + side * -26 + ' -66 ' + side * 32 + ' -112Q' + side * 56 + ' -40 ' + side * 34 + ' 40Z', rust),
  path('M' + side * 14 + ' -84Q' + side * 24 + ' -108 ' + side * 32 + ' -112Q' + side * 48 + ' -70 ' + side * 47 + ' -30Q' + side * 34 + ' -62 ' + side * 14 + ' -84Z', soot),
  path('M' + side * -20 + ' 16Q' + side * -10 + ' -42 ' + side * 24 + ' -74Q' + side * 34 + ' -26 ' + side * 18 + ' 24Z', '#c98d7c'),
  line('M' + side * -16 + ' 20Q' + side * -6 + ' -14 ' + side * 6 + ' -30M' + side * -2 + ' 24Q' + side * 6 + ' -4 ' + side * 14 + ' -14', cream, 7)));

const goggles = g(0, -84,
  made('cloth', 's', path('M-112 30Q0 -32 112 30L108 48Q0 -10 -108 48Z', '#5a3b34')),
  [-1, 1].map((s) => g(s * 38, 6, made('metal', 's', el('circle', { r: 30, fill: 'none', stroke: '#c8923e', 'stroke-width': 11 })), oval(0, 0, 25, 25, '#1f3a4a', { opacity: 0.85 }), soft(-7, -9, 13, 11, '#cfeaff', 0.85), soft(8, 10, 12, 9, '#7fb6d0', 0.6))),
  made('metal', 's', box(-10, 1, 20, 9, '#c8923e', 4)));

const skull = made('fur', 'l',
  path('M-86 -58Q-56 -98 0 -98Q56 -98 86 -58Q114 -14 130 34L104 40L110 66L78 66Q48 102 0 108Q-48 102 -78 66L-110 66L-104 40L-130 34Q-114 -14 -86 -58Z', rust),
  path('M0 16Q-20 20 -34 34Q-72 22 -128 36L-104 42L-110 66L-78 66Q-48 102 0 108Q48 102 78 66L110 66L104 42L128 36Q72 22 34 34Q20 20 0 16Z', cream),
  soft(-52, -40, 26, 13, cream, 0.75), soft(52, -40, 26, 13, cream, 0.75), soft(0, -46, 26, 44, '#8f3a18', 0.55));

function foxArt(ears) {
  return {
    back: g(-96, -70, sway(7, 2.6, -0.4,
      made('fur', 'l', path('M20 60Q-60 70 -104 10Q-140 -50 -110 -120Q-84 -170 -44 -152Q-10 -136 -34 -92Q-56 -40 30 -10Z', rust),
        path('M-110 -120Q-84 -170 -44 -152Q-22 -142 -26 -118Q-48 -128 -66 -104Q-84 -112 -116 -92Q-116 -106 -110 -120Z', cream)))),
    body: [
      made('fur', 'l', path('M-84 10Q-112 -100 -70 -170Q0 -206 70 -170Q112 -100 84 10Q0 34 -84 10Z', rust), path('M-46 -176Q-54 -84 0 -60Q54 -84 46 -176Q0 -196 -46 -176Z', cream)),
      made('cloth', 'm', path('M-88 14Q-102 -70 -66 -112L-46 -96Q-28 -62 0 -62Q28 -62 46 -96L66 -112Q102 -70 88 14Z', '#3f6b63'), box(-34, -40, 68, 48, '#365d57', 8), line('M-34 -32H34', '#d6a44e', 4)),
      line('M-60 -106L-46 -96M60 -106L46 -96', '#d6a44e', 5),
      made('glaze', 's', oval(-46, -92, 8, 8, '#e0b04e'), oval(46, -92, 8, 8, '#e0b04e')),
    ],
    dangle: [{ at: [48, -160], gain: 1.8, limit: 24, draw: made('wool', 's', path('M-18 -6Q-26 50 -14 86Q4 94 20 84Q22 40 16 -6Z', '#b03a3a'), line('M-17 62Q2 70 19 62', '#ecd9ba', 7), line(each(5, (i) => 'M' + (-12 + i * 7) + ' 86v12').join(''), '#b03a3a', 5)) }],
    front: made('wool', 'm', path('M-74 -186Q0 -140 74 -186Q90 -160 74 -140Q0 -104 -74 -140Q-90 -160 -74 -186Z', '#b03a3a')),
    head: {
      at: [0, -252],
      pivot: [0, 90],
      back: [made('fur', 'm', ears.map(([side, motion]) => ear(side, motion))), skull],
      face: { scale: 1.12, eyes: 47, lid: '#b5521f', brow: '#6b2c1c', iris: '#8a5a1e' },
      front: [
        made('glaze', 's', path('M-20 24Q0 14 20 24Q22 36 0 46Q-22 36 -20 24Z', '#3a2028')), soft(-6, 26, 8, 5, '#ffffff', 0.7),
        line('M-62 50q-44 -10 -84 -4M-62 58q-42 2 -78 18M62 50q44 -10 84 -4M62 58q42 2 78 18', '#fff3dc', 2.4, { opacity: 0.6 }),
        goggles,
      ],
    },
  };
}
const paw = (side) => [oval(0, 0, 33, 24, soot), line('M' + side * -10 + ' 8v13M' + side * 8 + ' 9v12', mix(soot, DARK, 0.6), 3.5)];

/* ---------- the workshop ---------- */
const T = { cough: 1.25, enter: 2.0, nose: 3.35, dive: 4.35, light: 4.95, knock: 6.75, cut: 7.9 };
const BENCH = 950;
const hero = [508, BENCH - LAMP + 8];
const guest = flight([[1.75, 700, 250], [2.35, 560, 420], [2.8, 420, 350], [3.35, 284, 752], [3.9, 296, 742], [4.2, 420, 560], [4.45, 508, 640], [4.75, 508, hero[1] + 118]]);

const jar = (x, y, w, h, color, cork = '#b98a5a') => g(x, y, soft(4, 0, w * 0.7, 7, DARK, 0.6),
  made('glaze', 's', path('M' + -w / 2 + ' ' + -h * 0.72 + 'Q' + -w / 2 + ' ' + -h * 0.86 + ' ' + -w * 0.24 + ' ' + -h * 0.9 + 'V' + -h + 'H' + w * 0.24 + 'V' + -h * 0.9 + 'Q' + w / 2 + ' ' + -h * 0.86 + ' ' + w / 2 + ' ' + -h * 0.72 + 'V-6Q' + w / 2 + ' 0 ' + (w / 2 - 6) + ' 0H' + (6 - w / 2) + 'Q' + -w / 2 + ' 0 ' + -w / 2 + ' -6Z', color)),
  made('wood', 's', box(-w * 0.2, -h - 12, w * 0.4, 16, cork, 4)), line('M' + -w * 0.34 + ' ' + -h * 0.66 + 'V' + -h * 0.2, '#ffffff', 4, { opacity: 0.45 }));
const gear = (r, teeth, color) => made('metal', 's', path(each(teeth * 4, (i) => {
  const a = (i * Math.PI) / (teeth * 2) + 0.2, q = i % 4 < 2 ? r : r * 0.8;
  return (i ? 'L' : 'M') + (Math.cos(a) * q).toFixed(1) + ' ' + (Math.sin(a) * q).toFixed(1);
}).join('') + 'ZM' + r * 0.28 + ' 0A' + r * 0.28 + ' ' + r * 0.28 + ' 0 1 0 ' + -r * 0.28 + ' 0A' + r * 0.28 + ' ' + r * 0.28 + ' 0 1 0 ' + r * 0.28 + ' 0Z', color, { 'fill-rule': 'evenodd' }));
const leafy = (seed, n, length, color) => {
  const random = rng(seed);
  return many(n, (i) => {
    const x = -34 + (68 * i) / (n - 1), drop = length * (0.55 + random() * 0.45), bend = (random() - 0.5) * 40;
    return el('g', { transform: 'translate(' + x + ' 0)' }, sway(2.4, 3.4 + random() * 1.6, -random() * 3,
      line('M0 0Q' + bend + ' ' + drop / 2 + ' ' + bend * 0.6 + ' ' + drop, mix(color, DARK, 0.4), 3),
      each(Math.round(drop / 20), (k) => { const u = (k + 1) / Math.round(drop / 20), side = k % 2 ? 1 : -1; return el('g', { transform: 'translate(' + (bend * u * (2 - u * 1.4)).toFixed(1) + ' ' + (drop * u).toFixed(1) + ') rotate(' + side * (40 + random() * 30) + ')' }, path('M0 0Q14 -10 26 0Q14 10 0 0Z', mix(color, '#d9e88a', random() * 0.35), { transform: side < 0 ? 'rotate(180)' : null })); })));
  });
};
const cuckoo = g(120, 330,
  g(0, 96, sway(9, 1, 0, made('metal', 's', box(-2.5, 0, 5, 92, '#c8923e', 2), oval(0, 100, 19, 19, '#d6a44e')))),
  made('wood', 'm', path('M-74 -34L0 -92L74 -34L62 -22V84Q0 104 -62 84V-22Z', '#8a5232')), made('wood', 's', path('M-84 -30L0 -98L84 -30L74 -16L0 -76L-74 -16Z', '#6b3d2a')),
  made('paper', 's', oval(0, 26, 42, 42, '#ecdcb8')), line(each(12, (i) => { const [c, s] = [Math.cos((i * Math.PI) / 6), Math.sin((i * Math.PI) / 6)]; return 'M' + (c * 33).toFixed(1) + ' ' + (26 + s * 33).toFixed(1) + 'L' + (c * 37).toFixed(1) + ' ' + (26 + s * 37).toFixed(1); }).join(''), '#5a3b34', 3.5),
  line('M0 26L14 4', '#3a2028', 6), g(0, 26, el('g', {}, move('rotate', [-60, -30], 8, { repeat: 'freeze' }), line('M0 0V-30', '#3a2028', 4))), oval(0, 26, 5, 5, '#3a2028'));

const pines = (seed, n, base, tall, color, reach) => {
  const random = rng(seed);
  return path('M-320 ' + (base - tall * 0.3) + each(8, (i) => 'q100 ' + (i % 2 ? 26 : -26) + ' 200 0').join('') + 'V' + (base + reach) + 'H-320Z', mix(color, DARK, 0.12)) + many(n, (i) => {
    const x = -260 + (1240 * i) / n + random() * 40, h = tall * (0.6 + random() * 0.5), w = h * 0.24;
    return path('M' + x + ' ' + (base - h) + each(5, (k) => { const u = (k + 1) / 5; return 'L' + (x + w * u).toFixed(1) + ' ' + (base - h + h * u).toFixed(1) + 'L' + (x + w * u * 0.56).toFixed(1) + ' ' + (base - h + h * u - 3).toFixed(1); }).join('') + 'V' + (base + reach) + 'H' + (x - w * 0.56).toFixed(1) + each(5, (k) => { const u = (5 - k) / 5; return 'L' + (x - w * u * 0.56).toFixed(1) + ' ' + (base - h + h * u - 3).toFixed(1) + 'L' + (x - w * u).toFixed(1) + ' ' + (base - h + h * u).toFixed(1); }).join('') + 'Z', mix(color, DARK, random() * 0.25));
  });
};
// Reeds in front of the lens. side is the way they lean.
const reeds = (seed, x, side) => {
  const random = rng(seed);
  return g(x, 1480, many(7, (i) => {
    const [at, tall, lean, w] = [side * i * 26, 470 - i * 46 + random() * 60, side * (20 + i * 16 + random() * 30), 15 + random() * 7];
    return g(at, 0, sway(1.2 + random(), 3 + random(), -random() * 3, path('M' + -w + ' 0Q' + -w * 0.7 + ' ' + -tall * 0.6 + ' ' + lean + ' ' + -tall + 'Q' + w * 1.3 + ' ' + -tall * 0.5 + ' ' + w + ' 0Z', '#0a0f28')));
  }));
};
const stars = (seed, n, [x, y, w, h]) => {
  const random = rng(seed);
  return many(n, (i) => {
    const r = 0.8 + random() ** 3 * 2.6, a = 0.4 + random() * 0.6;
    return el('circle', { cx: (x + random() * w).toFixed(1), cy: (y + random() * h).toFixed(1), r: r.toFixed(2), fill: random() < 0.3 ? '#ffe9c4' : '#dfe8ff', opacity: a.toFixed(2) }, i % 5 ? '' : animate('opacity', [a, a * 0.3, a], 2 + random() * 3, { ease: 'inOut', begin: -random() * 4 }));
  });
};
const moon = (x, y, r) => [soft(x, y, r * 7, r * 7, '#7f9cff', 0.5), soft(x, y, r * 2.6, r * 2.6, '#dfe6ff', 0.65), oval(x, y, r, r, '#ffffff'), soft(x + r * 0.3, y - r * 0.2, r * 0.36, r * 0.3, '#a8a6b0', 0.6), soft(x - r * 0.35, y + r * 0.3, r * 0.26, r * 0.22, '#a8a6b0', 0.6)];

const hole = 'M446 190Q446 96 560 96Q674 96 674 190V548H446Z';
function workshop(light) {
  const warm = light === 'lantern';
  const wall = warm ? '#5f8580' : '#4e6a78';
  const track = each(26, (i) => 1.9 + i * 0.12).filter((t) => t < T.dive + 0.35);
  const gaze = (t) => { const [x, y] = guest.at(t); return [Math.max(-1, Math.min(1, (x - 262) / 170)), Math.max(-1, Math.min(1, (y - 728) / 190))]; };
  const droop = (side) => move('rotate', [0, 0, side * 10, side * 34, side * 34, side * -4, 0, side * 6, side * 6, side * -12, side * -2, side * 5, side * -8, side * -8], T.cut, {
    keyTimes: [0, 0.8, 1.35, 1.75, 2.0, 2.4, 3.2, 3.5, 4.8, 5.15, 5.5, 6.6, 6.95, T.cut].map((t) => t / T.cut), ease: 'inOut', repeat: 'freeze' });
  const fox = puppet('fox', foxArt([[-1, droop(-1)], [1, droop(1)]]), {
    at: [262, 1010], scale: 1.12, span: [0, T.cut], phase: 1.2,
    keys: [
      { mood: 'deadpan', look: [0.9, 0.75], turn: 0.5, tilt: 3 },
      { t: 0.62, dur: 0.2, lean: 3 }, { t: 0.98, dur: 0.2, lean: 5 },
      { t: T.cough, dur: 0.14, mood: 'shock', lean: -4, hop: 8 }, { t: T.cough + 0.22, dur: 0.2, hop: 0 },
      { t: 1.72, dur: 0.3, mood: 'sad', tilt: -5, lean: 0, look: [0.6, 1] },
      { t: 2.05, dur: 0.2, mood: 'neutral', tilt: 2 },
      ...track.map((t) => ({ t, dur: 0.12, look: gaze(t + 0.1), turn: gaze(t + 0.1)[0] * 0.8 })),
      { t: 3.1, dur: 0.2, mood: 'shock', lean: -3 },
      { t: 3.6, dur: 0.25, mood: 'suspicious', lean: 0, tilt: -4 },
      { t: 4.4, dur: 0.2, mood: 'worried', lean: 5, tilt: 4 },
      { t: T.light + 0.12, dur: 0.16, mood: 'shock', lean: -3, hop: 12, tilt: 0 },
      { t: T.light + 0.45, dur: 0.22, mood: 'happy', hop: 0, lean: 3, look: [0.8, 0.5], turn: 0.4, tilt: 5 },
      { t: 6.05, dur: 0.3, mood: 'bliss', tilt: -4, lean: -2, turn: 0 },
      { t: T.knock, dur: 0.16, mood: 'shock', look: [1, -0.9], turn: 0.9, tilt: 7, lean: -3 },
      { t: T.knock + 0.5, dur: 0.3, mood: 'happy' },
    ],
  });
  const tap = (...art) => el('g', { transform: 'translate(362 ' + (BENCH - 100) + ')' }, el('g', { transform: 'rotate(0)' },
    move('rotate', [0, 0, -24, 4, -20, 5, 0, 0, -34, -26, -34, -8, 0], T.cut, { keyTimes: [0, 0.45, 0.62, 0.78, 0.98, 1.16, 1.5, 5.05, 5.35, 5.6, 5.85, 6.3, T.cut].map((t) => t / T.cut), ease: 'inOut', repeat: 'freeze' }), ...art));
  const shaken = el('g', {}, move('rotate', [0, 0, 5, -4, 0, 6, -5, 3, 0, 0, -6, 5, -2, 0], 5.2, { keyTimes: [0, 0.77, 0.84, 0.93, 1.05, 1.16, 1.26, 1.36, 1.5, 4.66, 4.76, 4.88, 5.02, 5.2].map((t) => t / 5.2), ease: 'inOut', repeat: 'freeze' }),
    lamp('#c8923e', [
      warm && from(T.light, shining()),
      from(guest.end, g(0, 118, el('g', {}, move('translate', [[0, 0], [0, -5], [0, 0]], 1.3, { ease: 'inOut' }), firefly(1.15)))),
    ]));
  const layers = [
    plane(5, [box(-300, -200, 1400, 1300, 'url(#dusk)'), stars(5, 46, [430, 60, 260, 330]), moon(618, 214, 30)]),
    plane(3, [pines(8, 26, 520, 170, '#1d2c58', 200), fade(300, 420, 500, 140, '#7f98d8', 0.35, { up: true }), pines(3, 15, 590, 250, '#121a3a', 200),
      each(4, (i) => { const late = flight([[T.knock - 0.75 + i * 0.12, 760, 330 + i * 40], [T.knock - 0.1 + i * 0.1, 500 + i * 40, 280 + i * 45], [T.cut + 0.1, 488 + i * 44, 260 + i * 52]], 8); return from(late.start, late.follow(firefly(0.8, i))); })]),
    plane(1.7, [
      made('wood', 'm', path('M-60 -60H790V1000H-60Z' + hole, wall, { 'fill-rule': 'evenodd' })),
      [[DARK, 0, 4, 0.45], [mix(wall, '#ffffff', 0.5), 4, 2, 0.28]].map(([color, dy, width, opacity]) => line(each(16, (i) => { const y = -60 + i * 84 + dy; const arch = 114 * Math.sqrt(1 - (Math.max(0, 190 - y) / 94) ** 2); return y > 96 && y < 548 ? 'M-420 ' + y + 'H' + (554 - arch).toFixed(1) + 'M' + (566 + arch).toFixed(1) + ' ' + y + 'H1200' : 'M-420 ' + y + 'H1200'; }).join('') + each(9, (i) => 'M' + (-250 + ((i * 257) % 660)) + ' ' + (-60 + i * 84 + dy) + 'v84').join(''), color, width, { opacity })),
      warm && [soft(500, 760, 720, 700, '#ffb450', 0.5), el('g', { transform: 'translate(0 0)' }, soft(60, 560, 260, 400, '#1c0f20', 0.55), soft(-30, 360, 90, 200, '#1c0f20', 0.4), soft(150, 360, 90, 180, '#1c0f20', 0.35))],
      made('wood', 's', path(hole + 'M464 190V530H656V190Q656 114 560 114Q464 114 464 190Z', '#7a4a30', { 'fill-rule': 'evenodd' }), box(556, 112, 9, 420, '#7a4a30'), box(462, 322, 196, 9, '#7a4a30'), box(424, 542, 272, 26, '#8a5636', 6)),
      path('M470 180L540 126V300L470 330Z', '#cfe0ff', { opacity: 0.1 }),
      cuckoo,
      soft(130, 640, 170, 26, DARK, 0.5), made('wood', 's', box(-60, 606, 330, 20, '#8a5636', 4)),
      jar(18, 606, 52, 84, '#3f8f8a'), jar(76, 606, 40, 62, '#c8742e'), jar(126, 606, 46, 98, '#8a3f5c'), jar(222, 606, 58, 74, '#6f8f3e'),
      g(604, 540, made('clay', 'm', path('M-44 -62H44L34 0H-34Z', '#b5603a')), made('leaf', 's', leafy(4, 7, 210, '#4f8a4a'))),
    ]),
    !warm && beams(150, 900, -420, [[470, 70], [566, 80]], { color: '#a9c0ff', opacity: 0.3 }),
    motes([0, 250, 720, 700], { count: 26, color: warm ? '#ffe2a0' : '#bcd0ff', size: 4.5, seed: 9 }),
    fox,
    soft(hero[0], BENCH + 12, 150, 22, DARK, 0.65),
    made('wood', 'm', path('M-60 ' + (BENCH - 14) + 'H790V' + (BENCH + 62) + 'H-60Z', '#9a6038')),
    path('M-300 ' + (BENCH - 14) + 'H1020V' + (BENCH + 14) + 'H-300Z', '#ffd9a0', { opacity: 0.14 }),
    made('wood', 'm', path('M-60 ' + (BENCH + 60) + 'H790V1320H-60Z', '#6e4029')), fade(-300, BENCH + 60, 1320, 90, DARK, 0.7),
    line('M-300 1130H1020M160 ' + (BENCH + 64) + 'V1130M560 ' + (BENCH + 64) + 'V1130', DARK, 5, { opacity: 0.5 }),
    [[60, 1075], [360, 1075], [660, 1075]].map(([x, y]) => [soft(x + 3, y + 12, 34, 14, DARK, 0.6), made('metal', 's', oval(x, y, 17, 17, '#c8923e'))]),
    warm && soft(hero[0], BENCH + 20, 330, 46, '#ffc65e', 0.7),
    soft(hero[0] + 4, BENCH + 8, 84, 14, DARK, 0.75),
    [[-1, 128], [1, 0]].map(([s, x]) => s < 0 && [soft(x + 4, BENCH + 6, 52, 13, DARK, 0.6), made('fur', 'm', path('M' + (x + 70) + ' ' + (BENCH - 84) + 'Q' + (x + 70) + ' ' + (BENCH - 142) + ' ' + (x + 20) + ' ' + (BENCH - 124) + 'Q' + (x - 54) + ' ' + (BENCH - 84) + ' ' + (x - 30) + ' ' + (BENCH - 8) + 'L' + (x + 34) + ' ' + (BENCH - 12) + 'Q' + (x + 20) + ' ' + (BENCH - 70) + ' ' + (x + 70) + ' ' + (BENCH - 84) + 'Z', rust), g(x, BENCH - 8, paw(-1)))]),
    g(hero[0], hero[1] + LAMP, el('g', { transform: 'translate(0 ' + -LAMP + ')' }, joint([0, LAMP], 0, g(0, -LAMP, shaken)))),
    made('fur', 'm', tap(path('M-34 -6Q-42 38 6 54L56 60Q72 40 56 22L28 14Q26 4 26 -8Q18 -36 -8 -36Q-34 -32 -34 -6Z', rust), g(68, 42, paw(1)))),
    from(T.cough, el('g', { opacity: 1 }, animate('opacity', [1, 0], 1.6, { begin: T.cough + 0.5, repeat: 'freeze' }), vapor(hero[0], hero[1] + 46, { height: 150, width: 70, count: 6, color: '#8a90a8', opacity: 0.6, dur: 1.3, seed: 8 }))),
    g(640, BENCH + 26, soft(2, 6, 58, 12, DARK, 0.6), made('glaze', 'm', line('M34 -66Q70 -62 58 -34Q48 -16 30 -20', '#3a7f86', 12), path('M-38 -84H38L32 -6Q30 2 20 2H-20Q-30 2 -32 -6Z', '#3a7f86')), oval(0, -83, 35, 7, '#3a1c18'), line('M-34 -60Q0 -50 34 -60', '#ecd9ba', 6), vapor(0, -90, { height: 150, width: 36, opacity: 0.4, seed: 4 })),
    g(392, BENCH + 34, soft(2, 6, 34, 9, DARK, 0.6), el('g', { transform: 'scale(1 .5)' }, gear(28, 9, '#b98a4a'))), g(334, BENCH + 44, soft(2, 5, 24, 7, DARK, 0.6), el('g', { transform: 'scale(1 .5)' }, gear(19, 7, '#9aa4ac'))),
    from(guest.start, el('g', {}, el('set', { attributeName: 'display', to: 'none', begin: guest.end + 's', fill: 'freeze' }), guest.follow(soft(0, 0, 210, 210, '#ffc060', 0.3), firefly(1.15)))),
    plane(0.62, [[96, -30, 1.25, '#4f8f8a', 3.8], [604, -86, 1.5, '#a8503a', 4.4]].map(([x, y, k, color, dur]) => scaled(x, y, k, sway(2.6, dur, -x / 90, line('M0 0V-300', DARK, 5), lamp(color)))), { blur: 3.5 }),
    plane(0.55, [[24, 1290, 130, 250, '#8a3f5c'], [166, 1300, 100, 180, '#c8742e'], [704, 1300, 130, 270, '#3f8f8a']].map(([x, y, w, h, color]) => jar(x, y, w, h, color)), { blur: 6 }),
  ];
  return [
    camera(layers, [{ t: 0, x: 372, y: 652, zoom: 1.12 }, { t: 3.4, x: 350, y: 690, zoom: 1.3 }, { t: 4.7, x: 396, y: 730, zoom: 1.42 }, { t: 5.3, x: 390, y: 716, zoom: 1.36 }, { t: 6.6, x: 364, y: 622, zoom: 1.08 }, { t: T.cut, x: 374, y: 610, zoom: 1.05 }], { size }),
    box(0, 0, 720, 1280, 'url(#vignette)'),
  ];
}

/* ---------- the inn at night ---------- */
const ROPES = [[[262, 404], [470, 600], [820, 330]], [[266, 580], [470, 740], [830, 540]], [[84, 520], [30, 640], [-60, 560]]];
const along = ([a, b, c], u) => [0, 1].map((k) => (1 - u) ** 2 * a[k] + 2 * u * (1 - u) * b[k] + u * u * c[k]);
const LAKE = 960;

function inn(shot) {
  const T0 = shot.start;
  const places = [[0, 0.15], [1, 0.17], [0, 0.34], [2, 0.36], [1, 0.36], [0, 0.52], [1, 0.54], [0, 0.69], [2, 0.7], [1, 0.71]];
  const colors = ['#c8923e', '#4f8f8a', '#a8503a', '#8a7a3e'];
  const lamps = places.map(([rope, u], i) => ({ at: along(ROPES[rope], u), on: T0 + 0.62 + 2.35 * (1 - (1 - (i + 1) / places.length) ** 1.5), k: 0.4 + (i % 3) * 0.05, color: colors[i % 4] }));
  const full = T0 + 3.45;
  const arrive = lamps.map(({ at: [x, y], on, k }, i) => flight([[on - 1.25 - (i % 3) * 0.1, 800, 300 + ((i * 97) % 420)], [on - 0.55, x + 110, y - 40 + ((i * 53) % 90)], [on - 0.12, x + 6, y + 20], [on, x, y + 128 * k]], 9));
  const late = flight([[T0 + 3.0, 790, 700], [T0 + 3.7, 560, 800], [T0 + 4.15, 470, 846], [T0 + 4.45, 462, 838], [T0 + 4.8, 404, 800], [shot.end, 402, 799]], 5);
  const reflection = (x, y, k, on) => from(on, el('g', {}, animate('opacity', [0, 1], 0.3, { begin: on, repeat: 'freeze' }), soft(x, LAKE + (LAKE - y) * 0.42 + 30, 26 * k * 2.2, 150, '#ffb648', 0.75), soft(x, LAKE + (LAKE - y) * 0.42 + 10, 9 * k * 2.2, 90, '#fff0b8', 0.9)));
  const roof = 'M34 372Q90 300 128 214Q152 172 196 214Q236 300 306 356Q318 372 296 380Q170 420 46 392Q28 386 34 372Z';
  const shingles = each(6, (r) => each(9, (i) => { const y = 250 + r * 25, w = 34 + r * 23; const x = 164 - w + ((i + (r % 2) / 2) * w) / 4.2; return x > 164 + w ? '' : 'M' + x.toFixed(1) + ' ' + y + 'q' + (w / 8.4).toFixed(1) + ' 15 ' + (w / 4.2).toFixed(1) + ' 0'; }).join('')).join('');
  const greeter = puppet('host', { ...foxArt([[-1, sway(4, 1.4, 0)], [1, sway(4, 1.4, -0.7)]]), back: '' }, {
    at: [168, 642], scale: 0.37, span: shot.span, phase: 0.3,
    keys: [{ mood: 'happy', look: [0.7, 0], turn: 0.4, tilt: 4 }, ...lamps.map(({ at: [x, y], on }, i) => ({ t: on, dur: 0.14, look: [Math.max(-1, (x - 168) / 420), (y - 500) / 260], turn: Math.max(-0.6, (x - 168) / 600), tilt: i % 2 ? 6 : -6, hop: i % 2 ? 0 : 10 })), { t: full - 0.3, dur: 0.2, mood: 'bliss', hop: 14, tilt: 0 }, { t: full, dur: 0.2, hop: 0 }, { t: full + 0.6, dur: 0.2, mood: 'happy', look: [0.7, 1], turn: 0.4, tilt: 7 }],
  });
  const window_ = 'M108 604V500Q108 446 166 446Q224 446 224 500V604Z';
  const board = (text) => [made('wood', 's', box(-104, -36, 208, 72, '#a8703e', 10)), line('M-96 -26H96M-96 26H96', '#5a3322', 3, { opacity: 0.45 }), from(late.end - 0.75, el('g', {}, animate('opacity', [0, 1], 0.4, { begin: late.end - 0.75, repeat: 'freeze' }), soft(0, -24, 130, 60, '#ffcf6e', 0.75))), el('text', { x: 0, y: 15, 'text-anchor': 'middle', 'font-family': 'Georgia, serif', 'font-weight': 700, 'font-size': 42, 'letter-spacing': text === 'FULL' ? 8 : 1, fill: '#1e0e16' }, text)];
  const layers = [
    plane(6, [box(-400, -400, 1600, 1500, 'url(#dusk)'), el('rect', { x: -200, y: -100, width: 1200, height: 900, fill: '#8f9cff', filter: 'url(#milk)', opacity: 0.4, transform: 'rotate(-24 360 400)' }), stars(21, 150, [-60, -60, 860, 760]), moon(560, 170, 40)]),
    plane(4, [path('M-300 760Q-120 600 40 690Q180 560 330 668Q470 560 620 660Q760 590 1020 720V1500H-300Z', '#33458c'), fade(-300, 700, 1400, 270, '#8ea6ec', 0.55, { up: true })]),
    plane(2.4, [pines(12, 34, LAKE - 30, 220, '#1f2f66', 400), fade(-300, 820, 1400, 150, '#7f98e0', 0.5, { up: true })]),
    plane(1.7, [pines(31, 17, LAKE - 6, 330, '#141d44', 400), soft(180, LAKE - 20, 420, 40, '#9db2f0', 0.35)]),
    box(-400, LAKE, 1600, 700, 'url(#water)'),
    el('g', { filter: 'url(#ripple)' }, el('g', { transform: 'translate(0 ' + 2 * LAKE + ') scale(1 -1)', opacity: 0.4 }, path('M-100 ' + LAKE + 'Q60 830 300 ' + (LAKE - 30) + 'L330 ' + LAKE + 'Z', '#0c1230'), path('M60 900L110 620L230 620L270 900Z', '#0c1230')),
      soft(560, LAKE + 170, 46, 190, '#cfdcff', 0.6), soft(166, LAKE + 190, 60, 200, '#ffb648', 0.7), lamps.map(({ at: [x, y], k, on }) => reflection(x, y, k, on))),
    many(16, (i) => line('M' + ((i * 173) % 760) + ' ' + (LAKE + 22 + i * 19) + 'h' + (40 + ((i * 37) % 70)), '#cfe0ff', 2.5, { opacity: 0.22 })),
    // The rock, the trunk and the crooked house share one light.
    made('stone', 'l', path('M-160 ' + (LAKE + 26) + 'Q-100 850 60 846Q200 820 300 880Q352 910 372 ' + (LAKE + 26) + 'Q120 ' + (LAKE + 54) + ' -160 ' + (LAKE + 26) + 'Z', '#5a6478')),
    made('leaf', 's', path('M-160 880Q-60 826 60 838Q190 812 292 868Q240 866 210 884Q150 862 90 886Q0 868 -160 920Z', '#4a7a52')),
    made('wood', 'l', path('M92 870Q126 760 104 640H236Q214 760 262 878Q214 858 196 884Q160 856 134 886Q118 862 92 870Z', '#6e4a36')),
    line('M150 660Q160 760 140 860M196 660Q184 770 214 862', DARK, 6, { opacity: 0.35 }),
    made('wood', 'm', path('M62 392H278L262 640H82Z', '#9a6a48')), line('M66 440H274M70 500H270M74 560H266M78 612H264', DARK, 4, { opacity: 0.35 }),
    fade(60, 392, 220, 90, DARK, 0.6),
    made('wood', 's', box(44, 632, 260, 22, '#7a4a30', 5)),
    soft(166, 530, 170, 170, '#ffb648', 0.5), path(window_, '#ffcf7a'), soft(166, 500, 70, 80, '#fff2c0', 0.9),
    el('clipPath', { id: 'pane' }, path(window_)), el('g', { 'clip-path': 'url(#pane)' }, bind(greeter, 'lantern')),
    made('wood', 's', path('M96 616V500Q96 434 166 434Q236 434 236 500V616H222V500Q222 448 166 448Q110 448 110 500V616Z', '#7a4a30'), box(86, 602, 160, 18, '#8a5636', 5)),
    g(166, 616, scaled(0, 0, 0.55, made('leaf', 's', leafy(14, 12, 110, '#5f9a52'))), each(5, (i) => made('paint', 's', oval(-56 + i * 28, 6 + (i % 2) * 14, 7, 7, ['#e8788a', '#f0c25a'][i % 2])))),
    made('stone', 's', box(226, 196, 40, 170, '#6b6f86', 5), box(218, 188, 56, 18, '#7d8198', 4)), vapor(246, 188, { height: 210, width: 60, count: 8, color: '#a8b4dc', opacity: 0.4, dur: 4 }),
    made('leaf', 'm', path(roof, '#8a3f4c')), line(shingles, DARK, 4, { opacity: 0.38 }),
    ROPES.map(([a, b, c]) => line('M' + a.join(' ') + 'Q' + b.join(' ') + ' ' + c.join(' '), '#2a1c2a', 5)),
    lamps.map(({ at: [x, y], on, k }) => from(on, soft(x, y + 128 * k, 190, 190, '#ffb040', 0.42))),
    lamps.map(({ at: [x, y], on, k, color }, i) => [
      scaled(x, y - 4, k, el('g', {}, move('rotate', [-2, 2, -2], 3 + (i % 4) * 0.4, { ease: 'inOut', begin: -i }), el('g', {}, move('rotate', [0, 11, -8, 5, -2, 0], 1.3, { begin: on, repeat: 1, ease: 'inOut' }), lamp(color, from(on, el('g', {}, animate('opacity', [0, 1, 0.75, 1], 0.4, { begin: on, repeat: 'freeze' }), shining(1.15)), g(0, 122, firefly(1.5, i))))))),
    ]),
    arrive.map((trip, i) => from(trip.start, el('g', {}, el('set', { attributeName: 'display', to: 'none', begin: trip.end + 's', fill: 'freeze' }), trip.follow(firefly(0.75, i))))),
    // The landing stage and its sign.
    made('wood', 's', box(300, LAKE - 24, 250, 20, '#8a5636', 3), each(3, (i) => box(330 + i * 86, LAKE - 8, 14, 90, '#6e4029', 3))),
    from(late.end - 0.6, soft(402, 790, 150, 120, '#ffc65e', 0.4)),
    made('wood', 's', box(394, 806, 16, 136, '#7a4a30', 4)),
    g(402, 846, el('g', { display: 'inline' }, el('set', { attributeName: 'display', to: 'none', begin: full + 0.11 + 's', fill: 'freeze' }), move('scale', [[1, 1], [1, 0.05]], 0.11, { begin: full, repeat: 'freeze', ease: 'in' }), board('ROOMS')),
      from(full + 0.11, el('g', {}, move('scale', [[1, 0.05], [1, 1]], 0.2, { begin: full + 0.11, repeat: 'freeze', ease: 'overshoot' }), board('FULL')))),
    from(late.start, late.follow(firefly(1.1, 2, 0.45))),
    soft(360, LAKE - 6, 760, 46, '#a9baf0', 0.42),
    el('g', {}, move('translate', [[-60, 0], [60, 0]], 6, { begin: T0, repeat: 'freeze' }), el('g', { filter: 'url(#veil-120)' }, oval(120, LAKE + 8, 330, 12, '#b9c8ff', { opacity: 0.3 }), oval(640, LAKE + 26, 260, 14, '#b9c8ff', { opacity: 0.26 }))),
    motes([0, 300, 720, 700], { count: 18, color: '#ffe2a0', size: 4, seed: 17, opacity: 0.6 }),
    plane(0.55, [reeds(3, -40, 1), reeds(7, 760, -1)], { blur: 5 }),
  ];
  return {
    body: layers,
    camera: [{ t: T0, x: 210, y: 520, zoom: 1.7 }, { t: T0 + 0.5, x: 220, y: 530, zoom: 1.6 }, { t: T0 + 3.1, x: 360, y: 640, zoom: 1 }, { t: T0 + 3.7, x: 362, y: 660, zoom: 1.03 }, { t: shot.end, x: 318, y: 716, zoom: 1.45 }],
    audio: lamps.map(({ on }, i) => chime(on, [0, 2, 4, 7, 9, 12, 14, 16, 19, 24][i])).flat().concat([
      { type: 'noise', at: full, duration: 0.09, attack: 0.002, volume: 0.16, smooth: 0.55 },
      { type: 'noise', at: full + 0.12, duration: 0.12, attack: 0.002, volume: 0.2, smooth: 0.8 },
      ...chime(T0 + 4.6, 12, 0.05),
    ]),
  };
}

/* ---------- sound, all of it synthesised ---------- */
const note = (step, root = 293.66) => +(root * 2 ** (step / 12)).toFixed(2);
const chime = (at, step, volume = 0.07) => [[1, 1], [2, 0.4], [3.01, 0.18]].map(([k, v]) => ({ type: 'tone', at: +at.toFixed(3), duration: 1.1 / k ** 0.5, attack: 0.004, hz: note(step) * k, volume: volume * v }));
const score = (end) => [
  ...[0, 1].flatMap((i) => [note(-24), note(-17), note(-12 + 3 - i * 0.02)].map((hz) => ({ type: 'tone', at: 0, duration: T.light, attack: 1.2, hz: hz + i * 0.6, volume: 0.022 }))),
  ...[-24, -12, -8, -5, 2].flatMap((step) => [{ type: 'tone', at: T.light, duration: end - T.light - 0.05, attack: 0.5, hz: note(step), volume: 0.026 }]),
  { type: 'noise', at: 0, duration: end - 0.05, attack: 0.6, volume: 0.012, smooth: 0.96 },
  ...[0.78, 1.16].flatMap((at) => [{ type: 'tone', at, duration: 0.3, attack: 0.002, hz: 1870, toHz: 1790, volume: 0.05 }, { type: 'noise', at, duration: 0.05, attack: 0.001, volume: 0.14, smooth: 0.3 }]),
  { type: 'noise', at: T.cough, duration: 0.45, attack: 0.02, volume: 0.2, smooth: 0.9 },
  ...each(9, (i) => ({ type: 'tone', at: +(guest.start + i * 0.33).toFixed(2), duration: 0.3, attack: 0.1, hz: 520 + 60 * Math.sin(i * 1.9), toHz: 560 + 80 * Math.cos(i * 1.3), volume: 0.014 })),
  { type: 'tone', at: T.dive + 0.33, duration: 0.5, attack: 0.003, hz: 2100, volume: 0.05 },
  { type: 'noise', at: T.light, duration: 1.1, attack: 0.5, volume: 0.05, smooth: 0.93 },
  ...[0, 4, 7, 12, 16].flatMap((step, i) => chime(T.light + i * 0.07, step, 0.06)),
  ...[0, 0.17, 0.34].map((d) => ({ type: 'noise', at: T.knock - 0.12 + d, duration: 0.06, attack: 0.001, volume: 0.22, smooth: 0.75 })),
];

export function build() {
  const length = T.cut + 5.8;
  return story({
    title: 'Firefly Inn',
    size,
    fps: 30,
    background: '#0c1024',
    light: 'moonlit',
    lights: custom,
    defs: [
      gradient('dusk', [[0, '#0d1440'], [0.45, '#2a3a86'], [0.75, '#6a78c0'], [1, '#c79ab8']]),
      gradient('water', [[0, '#4a5aa0'], [0.25, '#1f2c66'], [1, '#080c22']]),
      gradient('vignette', [[0.55, DARK, 0], [1, DARK, 0.62]], { radial: true, r: 0.75 }),
      looks.clouds('milk', { color: '#c8d0ff', frequency: [0.002, 0.009], density: 3.4, cover: 0.52, seed: 12 }),
      looks.ripple('ripple', { frequency: [0.004, 0.07], scale: 34, drift: 7 }),
    ],
    shots: [
      { lead: 0, hold: T.cut, finish: false, draw: () => ({ body: relight(workshop, ['moonlit', 'lantern'], { from: [470, 770], at: T.light, dur: 0.9, size }) }) },
      { lead: 0, hold: length - T.cut, draw: inn },
    ],
    over: box(0, 0, 720, 1280, 'url(#vignette)'),
    audio: score(length),
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [out] = process.argv.slice(2);
  if (out) save(out, build());
  else {
    console.error('Usage: node examples/firefly-inn.js <scene.json>');
    process.exitCode = 1;
  }
}
