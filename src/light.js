// Light, materials and air. Artwork names what each shape is made of. A light says how the whole shot is lit.
//
// The data model is two tables and one reference.
//   lights     one entry per time of day: where the key light sits and the colour of light, shade, rim and distance.
//   materials  one entry per substance: how light wraps round it, its surface, its shine and its fuzz.
//   lit(material, size) is the reference url(#lit-clay-m). It holds no light, so the same art works at noon and at night.
// bind() gives references their light and surfaces() writes the filters and gradients that markup refers to.
// scene() and story() call both, so a scene author only names materials and a light.
import { animate, el, many, move, rng } from './kit.js';
import { styles } from './style.js';

// from: compass angle of the key light, 225 is upper left and 315 upper right. height: degrees above the page.
// key, shade, rim: light, shadow and back-light colours. haze: what distance fades to. cast: how dark shadows are.
// glow: how far highlights bloom.
export const lights = {
  day: { from: 232, height: 52, key: '#fffaf0', shade: '#7d7fa6', rim: '#bfe4ff', haze: '#cfe8ee', cast: 0.42, glow: 0.22 },
  golden: { from: 214, height: 40, key: '#ffeac2', shade: '#7c5f8e', rim: '#ffc27a', haze: '#ffd9a0', cast: 0.5, glow: 0.42 },
  lamp: { from: 228, height: 46, key: '#ffe9c6', shade: '#6f5276', rim: '#8fb8ff', haze: '#c98a5c', cast: 0.55, glow: 0.34 },
  window: { from: 312, height: 44, key: '#fff3da', shade: '#66608c', rim: '#ffd7a0', haze: '#b9cfd4', cast: 0.5, glow: 0.34 },
  dusk: { from: 325, height: 32, key: '#ffdcb6', shade: '#5b4a86', rim: '#ff9a6a', haze: '#d9829a', cast: 0.55, glow: 0.45 },
  night: { from: 238, height: 44, key: '#b9ccff', shade: '#343a74', rim: '#ffb86a', haze: '#38447e', cast: 0.6, glow: 0.5 },
};

// wrap: how rounded the form is. bleed: warm light inside the shadow edge, as in skin. bump: [frequency, octaves, depth]
// of the surface. shine: [strength, tightness] of the highlight. fuzz: ragged edge in units. rim: share of the back light.
// gain: exposure, so a full light can stay close to the drawn colour. bounce: light that reaches the shadow side anyway,
// which keeps a mouth readable on a chin. swell: how high the form stands, 1 is a round toy and 0.3 a sheet of card.
export const materials = {
  skin: { wrap: 1.05, bleed: 0.09, bounce: 0.24, gain: 1.04, shine: [0.26, 9], rim: 0.5 },
  cloth: { wrap: 1, bleed: 0.03, bump: [[0.35, 0.9], 1, 0.75], rim: 0.4 },
  linen: { wrap: 1, bleed: 0.03, bump: [[0.9, 0.3], 1, 0.6], gain: 1.12, rim: 0.3 },
  wool: { wrap: 0.95, bleed: 0.08, bump: [0.085, 3, 5.5], fuzz: 7, rim: 0.5 },
  hair: { wrap: 0.9, bump: [0.16, 2, 4], shine: [0.24, 9], fuzz: 5, rim: 0.12 },
  bristle: { wrap: 0.9, bump: [0.16, 2, 3], fuzz: 4, rim: 0.08 },
  fur: { wrap: 1, bleed: 0.07, bump: [[0.34, 0.08], 2, 2.2], fuzz: 7, rim: 0.6 },
  coat: { wrap: 1.05, bleed: 0.06, bump: [[0.5, 0.16], 1, 0.7], gain: 1.12, rim: 0.5 },
  clay: { wrap: 1, bleed: 0.04, bump: [0.05, 3, 1.5], shine: [0.4, 14], rim: 0.5 },
  paint: { wrap: 1, bleed: 0.03, shine: [0.3, 12], gain: 1.1, rim: 0.4 },
  plaster: { wrap: 0.6, bump: [0.03, 3, 1.1], gain: 1.06, bounce: 0.15, rim: 0.12 },
  glaze: { wrap: 1, bleed: 0.03, shine: [0.8, 30], rim: 0.5 },
  metal: { wrap: 0.9, shine: [1.1, 20], rim: 0.9 },
  wood: { wrap: 0.7, bump: [[0.012, 0.22], 3, 2.4], shine: [0.14, 9], rim: 0.3 },
  straw: { wrap: 0.95, bump: [[0.06, 0.5], 2, 2.6], shine: [0.16, 10], rim: 0.4 },
  bread: { wrap: 0.6, bleed: 0.08, bump: [0.42, 1, 1], bounce: 0.15, rim: 0.2 },
  leaf: { wrap: 0.85, bleed: 0.05, bump: [0.12, 2, 1.2], shine: [0.3, 12], rim: 0.6 },
  stone: { wrap: 0.7, bump: [0.09, 4, 2.6], rim: 0.25 },
  paper: { wrap: 0.5, swell: 0.3, bounce: 0.2, rim: 0.15 },
};
// How far light wraps in from the edge, in units. Pick by the short side of the shape.
export const sizes = { s: 6, m: 12, l: 24, xl: 40 };
export const sizeFor = (short) => (short < 44 ? 's' : short < 100 ? 'm' : short < 240 ? 'l' : 'xl');

export const lit = (material, size = 'm') => {
  if (!Object.hasOwn(materials, material)) throw Error('Unknown material ' + material + '. Use ' + Object.keys(materials).join(', '));
  if (!Object.hasOwn(sizes, size)) throw Error('Unknown size ' + size + '. Use ' + Object.keys(sizes).join(', '));
  return 'url(#lit-' + material + '-' + size + ')';
};

const full = (hex) => (/^#[\da-f]{3}$/i.test(hex) ? hex.replace(/[^#]/g, '$&$&') : hex);
const channels = (color) => {
  const hex = full(color);
  if (!/^#[\da-f]{6}$/i.test(hex)) throw Error('Light colours must be #rgb or #rrggbb, got ' + color);
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
};
const round = (v) => Math.round(v * 1000) / 1000;
export const mix = (a, b, t) => {
  const [x, y] = [channels(a), channels(b)];
  return '#' + x.map((v, i) => Math.round((v + (y[i] - v) * t) * 255).toString(16).padStart(2, '0')).join('');
};

// Chromium lights a shape in the shape's own space, and an exact mirror turns the light off. flipped() mirrors art
// about x 0 with its light corrected. The small turn keeps Chromium off the path that goes dark.
export const flipped = (...art) =>
  el('g', { transform: 'scale(-1 1) rotate(.05)' }, ...art).replace(
    /url\(#lit-(\w+-\w+?)(-flip)?((?:-on-[\w-]+)?(?:\.\.\w+)?)\)/g,
    (_, name, flip, rest) => 'url(#lit-' + name + (flip ? '' : '-flip') + rest + ')',
  );

const paint = (kind, color, held) => {
  channels(color);
  return 'url(#' + kind + '-' + full(color).slice(1).toLowerCase() + (held || '') + ')';
};
// Cuts art to a box of this size at 0 0. Art of the same size shares one shape, so it can repeat.
export const boxed = (w, h) => 'url(#box..' + Math.round(w * 10) + '-' + Math.round(h * 10) + ')';

// A flat colour that still belongs to the light, for small shapes that need no form, such as an eyelid.
export const dyed = (color) => paint('dye', color);

// Gives each reference the light and the style it does not have yet, so art keeps what it was given first. The style is
// written after two dots, a form kept for generated names, so a name that an author picks is not taken for one. Toy
// writes none, so art lit without a style takes the style of the scene that holds it.
export function bind(markup, light = 'day', style = 'toy') {
  const lighted = markup.replace(/url\(#(lit-\w+-(?:s|m|l|xl)(?:-flip)?|dye-[\da-f]{6}|grade|cast)\)/g, 'url(#$1-on-' + light + ')');
  return style === 'toy' ? lighted : lighted.replace(/url\(#((?:lit-\w+-(?:s|m|l|xl)(?:-flip)?|dye-[\da-f]{6}|grade|cast)-on-[\w-]+|veil-\d+|(?:soft|fade)-[\da-fA-F]{6}(?:-\d+)?)\)/g, 'url(#$1..' + style + ')');
}

const primitive = {
  noise: ([frequency, octaves], seed, result) =>
    el('feTurbulence', { type: 'fractalNoise', baseFrequency: frequency, numOctaves: octaves, seed, result }),
  sun: (from, height) => el('feDistantLight', { azimuth: from, elevation: height }),
  over: (...names) => el('feMerge', {}, names.map((name) => el('feMergeNode', { in: name }))),
};

// Shadow to light in five steps. Each channel can turn at its own point, which gives skin its warm shadow edge.
function ramp({ key, shade }, bleed, bounce) {
  const [k, s] = [channels(key), channels(shade)];
  const rise = (v) => bounce + (1 - bounce) * Math.min(1, Math.max(0, v)) ** 1.25;
  return ['R', 'G', 'B'].map((c, i) =>
    el('feFunc' + c, {
      type: 'table',
      tableValues: [0, 0.2, 0.4, 0.6, 0.8, 1].map((v) => {
        const at = rise((v + [bleed, 0, -bleed * 0.35][i]) * 1.18);
        return round(s[i] * 0.86 * (1 - at) + k[i] * at);
      }),
    }),
  );
}

function surface(id, material, size, flip, light) {
  const { wrap, swell = 1, bleed = 0, bounce = 0, bump, shine, fuzz, gain = 1.18, rim = 0.5 } = materials[material];
  const reach = sizes[size] * wrap,
    small = size === 's';
  const from = flip ? 180 - light.from : light.from,
    side = [Math.cos((from * Math.PI) / 180), Math.sin((from * Math.PI) / 180)];
  const pad = { s: 70, m: 34, l: 18, xl: 12 }[size];
  const lift = Math.min(9, 2 + reach * 0.32);
  const art = fuzz ? 'art' : 'SourceGraphic',
    shape = fuzz ? 'art' : 'SourceAlpha';
  const depth = reach * 2.3 * swell;
  return el(
    'filter',
    { id, x: -pad + '%', y: -pad + '%', width: 100 + 2 * pad + '%', height: 100 + 2 * pad + '%', 'color-interpolation-filters': 'sRGB' },
    bump && primitive.noise(bump, 11, 'bump'),
    fuzz && el('feDisplacementMap', { in: 'SourceGraphic', in2: 'bump', scale: small ? fuzz * 0.6 : fuzz * 1.6, xChannelSelector: 'R', yChannelSelector: 'G', result: 'art' }),
    // The form. A blurred silhouette is a rounded height map, and light falls across it.
    el('feGaussianBlur', { in: shape, stdDeviation: round(reach), result: 'dome' }),
    el('feDiffuseLighting', { in: 'dome', surfaceScale: round(depth), diffuseConstant: 1.16, 'lighting-color': '#fff', result: 'form' }, primitive.sun(from, light.height)),
    // Eight-bit height steps show as rings on large forms, so the light is smoothed, not the shape.
    el('feGaussianBlur', { in: 'form', stdDeviation: round(Math.min(7, reach * 0.24)), result: 'form' }),
    el('feComponentTransfer', { in: 'form', result: 'tone' }, ramp(light, bleed, bounce)),
    el('feComposite', { in: art, in2: 'tone', operator: 'arithmetic', k1: gain, result: 'body' }),
    bump && [
      el('feDiffuseLighting', { in: 'bump', surfaceScale: bump[2], diffuseConstant: 1.22, 'lighting-color': '#fff', result: 'grain' }, primitive.sun(from, 55)),
      el('feComposite', { in: 'body', in2: 'grain', operator: 'arithmetic', k1: 1, result: 'body' }),
    ],
    shine && [
      el('feSpecularLighting', { in: 'dome', surfaceScale: round(depth * 0.8), specularConstant: shine[0], specularExponent: shine[1], 'lighting-color': light.key, result: 'shine' }, primitive.sun(from, light.height + 12)),
      !small && el('feGaussianBlur', { in: 'shine', stdDeviation: round(Math.min(5, reach * 0.18)), result: 'shine' }),
      el('feComposite', { in: 'body', in2: 'shine', operator: 'arithmetic', k2: 1, k3: 1, result: 'body' }),
    ],
    // One softened silhouette serves twice. Pushed toward the key it uncovers the edge that catches the back light,
    // and pushed away it is the shadow on whatever is behind.
    el('feGaussianBlur', { in: shape, stdDeviation: round(lift * 0.62), result: 'haze' }),
    el('feOffset', { in: 'haze', dx: round(side[0] * lift * 0.55), dy: round(side[1] * lift * 0.3), result: 'behind' }),
    el('feFlood', { 'flood-color': light.rim, 'flood-opacity': rim, result: 'back' }),
    el('feComposite', { in: 'back', in2: 'behind', operator: 'out', result: 'rim' }),
    el('feComposite', { in: 'rim', in2: 'body', operator: 'arithmetic', k2: 0.8, k3: 1, result: 'body' }),
    el('feComposite', { in: 'body', in2: shape, operator: 'in', result: 'body' }),
    el('feOffset', { in: 'haze', dx: round(-side[0] * lift * 0.8), dy: round(-side[1] * lift), result: 'under' }),
    el('feFlood', { 'flood-color': mix(light.shade, '#1a0a1c', 0.72), 'flood-opacity': light.cast }),
    el('feComposite', { in2: 'under', operator: 'in', result: 'under' }),
    primitive.over('under', 'body'),
  );
}

// A gradient of one colour is the only paint a light can choose without a filter.
function dye(id, color, { key, shade }) {
  const [k, s] = [channels(key), channels(shade)];
  const seen = channels(color).map((v, i) => Math.round(255 * Math.min(1, v * 1.04 * (s[i] * 0.86 * 0.14 + k[i] * 0.86))));
  return el('linearGradient', { id }, el('stop', { offset: 0, 'stop-color': '#' + seen.map((v) => v.toString(16).padStart(2, '0')).join('') }));
}

// The finish on a whole frame: highlights bloom, blacks settle and colours lean toward the light.
function grade(id, light) {
  const [r, g, b] = channels(mix(light.key, '#ffffff', 0.55));
  const [sr, sg, sb] = channels(light.shade).map((v) => v * 0.05);
  return el(
    'filter',
    { id, filterUnits: 'userSpaceOnUse', x: 0, y: 0, width: '100%', height: '100%', 'color-interpolation-filters': 'sRGB' },
    el('feColorMatrix', { in: 'SourceGraphic', type: 'matrix', values: [2.2, 0, 0, 0, -1.35, 0, 2.2, 0, 0, -1.4, 0, 0, 2.2, 0, -1.5, 0, 0, 0, 1, 0].join(' ') }),
    el('feGaussianBlur', { stdDeviation: 16, result: 'bloom' }),
    el('feColorMatrix', { in: 'SourceGraphic', type: 'matrix', values: [1.12 * r, -0.03, -0.03, 0, sr - 0.03, -0.03, 1.12 * g, -0.03, 0, sg - 0.03, -0.03, -0.03, 1.12 * b, 0, sb - 0.02, 0, 0, 0, 1, 0].map(round).join(' '), result: 'film' }),
    el('feComposite', { in: 'film', in2: 'bloom', operator: 'arithmetic', k1: -light.glow, k2: 1, k3: light.glow }),
  );
}

// The shadow a whole figure throws on what stands behind it.
function castShadow(id, light) {
  const side = [Math.cos((light.from * Math.PI) / 180), Math.sin((light.from * Math.PI) / 180)];
  return el(
    'filter',
    { id, x: '-30%', y: '-12%', width: '160%', height: '130%', 'color-interpolation-filters': 'sRGB' },
    el('feGaussianBlur', { in: 'SourceAlpha', stdDeviation: 11 }),
    el('feOffset', { dx: round(-side[0] * 34), dy: round(-side[1] * 16), result: 'far' }),
    el('feFlood', { 'flood-color': mix(light.shade, '#1a0a1c', 0.7), 'flood-opacity': round(light.cast * 0.62) }),
    el('feComposite', { in2: 'far', operator: 'in', result: 'far' }),
    primitive.over('far', 'SourceGraphic'),
  );
}

// Writes every definition that markup refers to and does not hold itself. extra adds or replaces lights by name.
export function surfaces(markup, extra = {}) {
  const table = { ...lights, ...extra };
  const lightOf = (name) => {
    if (!Object.hasOwn(table, name)) throw Error('Unknown light ' + name + '. Use ' + Object.keys(table).join(', '));
    return { ...lights.day, ...table[name] };
  };
  const ids = new Set(Array.from(markup.matchAll(/url\(#((?:lit|dye|grade|cast|soft|fade|veil)-[\w-]+(?:\.\.\w+)?|box\.\.\d+-\d+)\)/g), (m) => m[1]));
  const veil = (id, blur) => el('filter', { id, x: '-10%', y: '-10%', width: '120%', height: '120%' }, el('feGaussianBlur', { stdDeviation: blur }));
  return [...ids].sort().map((id) => {
    const [name, style = 'toy'] = id.split('..');
    if (name !== 'box' && !Object.hasOwn(styles, style)) return '';
    const paint = (part, ...more) => ({ surface, dye, grade, castShadow, veil, falloff, ...styles[style].paint })[part](id, ...more);
    let m;
    if ((m = id.match(/^box\.\.(\d+)-(\d+)$/))) return el('clipPath', { id }, el('rect', { width: m[1] / 10, height: m[2] / 10 }));
    if ((m = name.match(/^lit-(\w+)-(s|m|l|xl)(-flip)?-on-([\w-]+)$/))) return paint('surface', m[1], m[2], m[3], lightOf(m[4]));
    if ((m = name.match(/^dye-([\da-f]{6})-on-([\w-]+)$/))) return paint('dye', '#' + m[1], lightOf(m[2]));
    if ((m = name.match(/^grade-on-([\w-]+)$/))) return paint('grade', lightOf(m[1]));
    if ((m = name.match(/^cast-on-([\w-]+)$/))) return paint('castShadow', lightOf(m[1]));
    if ((m = name.match(/^(soft|fade)-([\da-f]{6})(?:-(\d+))?$/i))) return paint('falloff', m[1], '#' + m[2], (m[3] ?? 0) / 1000);
    if ((m = name.match(/^veil-(\d+)$/))) return paint('veil', m[1] / 10);
    return '';
  });
}

// soft fades out from the middle and fade from top to bottom. The steps follow a smooth curve, so no edge shows.
function falloff(id, kind, color, held) {
  const steps = [0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.9, 1];
  return el(
    kind === 'soft' ? 'radialGradient' : 'linearGradient',
    { id, ...(kind === 'fade' && { x2: 0, y1: held || null, y2: 1 }) },
    steps.map((t) => el('stop', { offset: t, 'stop-color': color, 'stop-opacity': round((1 - t) ** 2 * (1 + 2 * t)) })),
  );
}

/**
 * One picture that changes light while it plays, as when a lamp is lit. draw(light) returns the same picture for each
 * of the two lights, and the second spreads out from a point in the frame. Each side gets the finish of its own light,
 * so set finish to false on a story shot that uses it. at and dur are scene seconds. id keeps two uses apart.
 */
export function relight(draw, [before, after], { from: [x, y], at, dur = 1.2, size: [w, h], id = 'relight' }) {
  const far = Math.hypot(Math.max(x, w - x), Math.max(y, h - y));
  const side = (light) => el('g', { filter: 'url(#grade)' }, draw(light));
  const second = side(after);
  const own = new Set(Array.from(second.matchAll(/ id="([^"]+)"/g), (m) => m[1]));
  const renamed = second.replace(/( id="|url\(#|href="#)([\w.-]+)/g, (all, lead, name) => (own.has(name) ? lead + name + '-' + id : all));
  return [
    el('radialGradient', { id: id + '-edge' }, [[0, 1], [0.55, 1], [0.78, 0.45], [1, 0]].map(([offset, v]) => el('stop', { offset, 'stop-color': '#ffffff', 'stop-opacity': v }))),
    el('mask', { id: id + '-mask', maskUnits: 'userSpaceOnUse', x: 0, y: 0, width: w, height: h },
      el('circle', { cx: x, cy: y, r: 1, fill: 'url(#' + id + '-edge)' }, animate('r', [1, Math.ceil(far / 0.55)], dur, { begin: at, repeat: 'freeze', ease: 'in' }))),
    el('g', {}, el('set', { attributeName: 'display', to: 'none', begin: at + dur + 's', fill: 'freeze' }), bind(side(before), before)),
    el('g', { display: 'none', mask: 'url(#' + id + '-mask)' }, el('set', { attributeName: 'display', to: 'inline', begin: at + 's', fill: 'freeze' }), bind(renamed, after)),
  ].join('');
}

/* ---------- airbrush and air, all without filters so they cost little ---------- */
// A soft-edged spot: blush, a pool of light, a glow, a shadow on the ground.
export const soft = (cx, cy, rx, ry, color, opacity = 1, more = {}) => el('ellipse', { cx, cy, rx, ry, fill: paint('soft', color), opacity, ...more });
// A block of colour that fades out downward, or upward with up. hold adds that much solid colour before the fade starts.
export function fade(x, y, width, height, color, opacity = 1, { up, hold = 0 } = {}) {
  const tall = height + hold,
    top = up ? y : y - hold,
    held = Math.round((1000 * hold) / tall);
  return el('rect', { x, y: top, width, height: tall, fill: paint('fade', color, held && '-' + held), opacity, transform: up ? 'rotate(180 ' + (x + width / 2) + ' ' + (top + tall / 2) + ')' : null });
}

// Dust that hangs in the light and drifts.
export function motes([x, y, w, h], { count = 26, color = '#fff3cf', size = 5, seed = 4, opacity = 0.75 } = {}) {
  const random = rng(seed);
  return many(count, () => {
    const [px, py, r, t, dx] = [x + random() * w, y + random() * h, size * (0.35 + random() * 0.9), 6 + random() * 7, (random() - 0.5) * 70];
    return el(
      'g',
      { transform: 'translate(' + round(px) + ' ' + round(py) + ')' },
      el('g', { opacity: 0 }, move('translate', [[0, 0], [round(dx), round(-40 - random() * 60)]], round(t), { begin: round(-random() * t) }),
        animate('opacity', [0, opacity, opacity * 0.5, opacity, 0], round(t), { begin: round(-random() * t) }), soft(0, 0, round(r * 1.8), round(r * 1.8), color)),
    );
  });
}

// Beams from a window or a gap in the trees. Each beam is [x, width] at the top and slants by lean over length.
export const beams = (y, length, lean, list, { color = '#fff0c8', opacity = 0.3 } = {}) =>
  list.map(([x, width], i) =>
    el('g', { opacity }, animate('opacity', [opacity, opacity * 0.62, opacity], 5 + i * 1.3, { ease: 'inOut', begin: -i }),
      el('path', { d: 'M' + x + ' ' + y + 'h' + width + 'l' + (lean + width * 0.5) + ' ' + length + 'h' + -width * 2 + 'Z', fill: paint('fade', color), filter: 'url(#veil-60)' })),
  );

// Steam or smoke that rises, spreads and thins.
export function vapor(x, y, { height = 120, width = 34, count = 7, color = '#fff8ec', opacity = 0.5, dur = 2.6, seed = 3 } = {}) {
  const random = rng(seed);
  return el('g', { transform: 'translate(' + x + ' ' + y + ')' }, many(count, (i) => {
    const begin = round((-i * dur) / count),
      sway = (random() - 0.5) * width;
    return el('g', { opacity: 0 }, move('translate', [[0, 0], [sway, -height * 0.45], [-sway * 0.7, -height]], dur, { begin }), animate('opacity', [0, opacity, opacity * 0.6, 0], dur, { begin }),
      el('g', {}, move('scale', [0.45, 1, 1.9], dur, { begin }), soft(0, 0, width * 0.55, width * 0.75, color)));
  }));
}
