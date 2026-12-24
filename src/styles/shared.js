// What the drawn styles share: rounding, ink lines, the contour round a lit shape, and the speaking mouth.
import { el } from '../kit.js';
import { mix } from '../light.js';

export const round = (v) => Math.round(v * 100) / 100;
// Path coordinates keep one decimal, which is finer than a pixel at any size used here and keeps the markup short.
export const px = (v) => Math.round(v * 10) / 10;
export const line = (d, stroke, width, more) => el('path', { d, fill: 'none', stroke, 'stroke-width': width, 'stroke-linecap': 'round', ...more });
export const cornered = { 'stroke-linejoin': 'round' };
export const each = (n, f) => Array.from({ length: n }, (_, i) => f(i));
export const clamp = (v, low, high) => Math.min(high, Math.max(low, v));
export const parse = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

// Filter steps that leave a solid line of ink, about blur units wide, round the outside of the shape, as result line.
export const outline = (blur, ink, [slope, intercept] = [11, -0.7]) => [
  el('feGaussianBlur', { in: 'SourceAlpha', stdDeviation: round(blur), result: 'spread' }),
  el('feComponentTransfer', { in: 'spread', result: 'line' }, el('feFuncA', { type: 'linear', slope, intercept })),
  el('feFlood', { 'flood-color': ink }),
  el('feComposite', { in2: 'line', operator: 'in', result: 'line' }),
];

// The flat colour a surface shows where light meets it squarely. whiten is how far the key light is taken toward white.
export function dye(whiten) {
  return (id, color, light) => {
    const key = parse(mix(light.key, '#ffffff', whiten));
    const seen = parse(color).map((v, i) => Math.round(255 * v * key[i]).toString(16).padStart(2, '0'));
    return el('linearGradient', { id }, el('stop', { offset: 0, 'stop-color': '#' + seen.join('') }));
  };
}
// Background planes lose share of the blur that toy gives them.
export function veil(share) {
  return (id, blur) => el('filter', { id, x: '-10%', y: '-10%', width: '120%', height: '120%' }, el('feGaussianBlur', { stdDeviation: round(blur * share) }));
}
// wash lists [offset, opacity] for soft. A fade stays long and smooth in every style.
export function falloff(wash) {
  return (id, kind, color, held) => {
    const steps = kind === 'soft' ? wash : each(8, (i) => [i / 7, (1 - i / 7) ** 2 * (1 + (2 * i) / 7)]);
    return el(
      kind === 'soft' ? 'radialGradient' : 'linearGradient',
      { id, ...(kind === 'fade' && { x2: 0, y1: held || null, y2: 1 }) },
      steps.map(([offset, v]) => el('stop', { offset: round(offset), 'stop-color': color, 'stop-opacity': round(v) })),
    );
  };
}

// The corners and depth of cast.js's lips, with a rounder curve.
export const lips = ([w, l, r, top, bottom]) => {
  const bow = (from, a, b, y) => 'C' + px(-from * w * 0.62) + ' ' + px(a + (y - a) * 0.67) + ' ' + px(from * w * 0.62) + ' ' + px(b + (y - b) * 0.67) + ' ' + from * w + ' ' + b;
  return 'M' + -w + ' ' + l + bow(1, l, r, top) + bow(-1, r, l, bottom) + 'Z';
};
// The open mouth of speech keeps the corners of the mood, so a worried speaker does not grin. Its height never changes.
// Above zero the corners of a mouth lie higher than its middle.
export const cheer = ([, l, r, top, bottom]) => (top + bottom - l - r) / 4;
export const speech = (mouth) => {
  const w = mouth[0],
    corner = 1.5 - 0.65 * clamp(cheer(mouth), -10, 10);
  return [clamp(11 + w / 2, 17, 23), corner, corner, -20 - corner, 50 - corner].map(round);
};
