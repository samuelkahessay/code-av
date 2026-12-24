// Expressive characters from keyed poses. Every function returns markup. Times are scene seconds.
import { animate, el, joint, move } from './kit.js';
import { dyed, fade, flipped, lit, mix, soft } from './light.js';
import { styleOf } from './style.js';

const INK = '#2a1a2b';
export const UPPER = 74,
  FORE = 68,
  THIGH = 66,
  SHIN = 66;
const SHOULDER = { L: [-56, -134], R: [56, -134] };
const HEAD = [0, -226];
const SKULL = 'M-79 -14Q-82 -84 0 -86Q82 -84 79 -14Q82 50 44 76Q0 98 -44 76Q-82 50 -79 -14Z';
export const HIP_HEIGHT = THIGH + SHIN + 14;

// brow: raise and inward tilt per side. open: how far each eye is uncovered. wide: eye size. pupil: pupil size.
// shut replaces the eyes with an arc of that depth, negative for a smile.
// mouth: half width, corner heights, then the upper and lower lip curves. Equal lip curves draw a closed line.
// teeth: how much of the upper row shows.
export const moods = {
  neutral: { brow: [0, 0, 0, 0], open: [0.86, 0.86], wide: 1, pupil: 1, mouth: [17, 0, 0, 5, 7] },
  happy: { brow: [7, -5, 7, -5], open: [0.95, 0.95], wide: 1.03, pupil: 1.08, mouth: [28, -5, -5, 6, 44], teeth: 9 },
  soft: { brow: [4, -8, 4, -8], open: [0.8, 0.8], wide: 1, pupil: 1.15, mouth: [20, -4, -4, 11, 15] },
  smug: { brow: [-4, 8, 13, -6], open: [0.52, 0.62], wide: 1, pupil: 1, mouth: [21, 4, -9, 9, 13], teeth: 0 },
  deadpan: { brow: [-5, 0, -5, 0], open: [0.5, 0.5], wide: 1, pupil: 0.95, mouth: [18, 0, 0, 0, 2] },
  worried: { brow: [8, -20, 8, -20], open: [1, 1], wide: 1.04, pupil: 0.82, mouth: [19, 5, 5, -9, -3] },
  sad: { brow: [2, -24, 2, -24], open: [0.62, 0.62], wide: 1, pupil: 1.12, mouth: [18, 8, 8, -10, -6] },
  shock: { brow: [24, -6, 24, -6], open: [1, 1], wide: 1.2, pupil: 0.6, mouth: [13, 0, 0, -30, 40] },
  angry: { brow: [-9, 23, -9, 23], open: [0.76, 0.76], wide: 1, pupil: 0.85, mouth: [21, 7, 7, -11, -2] },
  suspicious: { brow: [-8, 14, 11, 2], open: [0.42, 0.58], wide: 1, pupil: 0.9, mouth: [15, 3, -1, 0, 3] },
  sleepy: { brow: [-2, -8, -2, -8], open: [0.3, 0.3], wide: 1, pupil: 1, mouth: [12, 2, 2, 4, 10] },
  bliss: { shut: -17, brow: [10, -8, 10, -8], open: [0, 0], wide: 1, pupil: 1, mouth: [25, -6, -6, 9, 32], teeth: 7 },
  effort: { shut: 5, brow: [-7, 20, -7, 20], open: [0.2, 0.2], wide: 1, pupil: 0.8, mouth: [22, 3, 3, -6, 15], teeth: 13 },
};

const same = (a, b) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) < 1e-9);

// Pose-to-pose timing. Each key starts moving at t, arrives after dur and holds until a later key changes it.
export function frames(keys, pick, [start, end], { snap = 0 } = {}) {
  let last = pick(keys[0]);
  const out = [[start, last]];
  const changes = keys.slice(1).flatMap((key) => {
    const value = pick(key);
    return value === undefined ? [] : [{ t: key.t, dur: key.dur ?? 0.24, value }];
  });
  for (const [i, { t, dur, value }] of changes.entries()) {
    if (same(value, last)) continue;
    const stop = Math.min(end, changes[i + 1]?.t ?? end, t + dur);
    if (t >= end || stop <= t) continue;
    if (t > out.at(-1)[0]) out.push([t, last]);
    if (snap && stop - t >= dur - 1e-9)
      out.push([t + (stop - t) * 0.65, value.map((v, j) => v + (v - last[j]) * snap)]);
    out.push([stop, value]);
    last = value;
  }
  if (out.at(-1)[0] < end) out.push([end, last]);
  return out;
}

export const still = (list) => list.every(([, v]) => same(v, list[0][1]));

export function timed(list) {
  const start = list[0][0],
    dur = list.at(-1)[0] - start;
  return [dur, { begin: start, keyTimes: list.map(([t]) => (t - start) / dur), ease: 'inOut', repeat: 'freeze' }];
}
export const morph = (attr, list, format = (v) => v) =>
  still(list) ? '' : animate(attr, list.map(([, v]) => format(v)), ...timed(list));

export function placed(type, list, ...children) {
  const value = list[0][1].map((v) => Math.round(v * 1000) / 1000).join(' ');
  return el(
    'g',
    { transform: type + '(' + value + ')' },
    still(list) ? '' : move(type, list.map(([, v]) => v), ...timed(list)),
    ...children,
  );
}

// Where a keyed value is at time t, on the same curve the renderer draws.
function valueAt(list, t) {
  let i = 1;
  while (i < list.length - 1 && list[i][0] < t) i++;
  const [[t0, a], [t1, b]] = [list[i - 1], list[i]];
  const u = t1 > t0 ? Math.min(1, Math.max(0, (t - t0) / (t1 - t0))) : 1;
  return a.map((v, j) => v + (b[j] - v) * u * u * (3 - 2 * u));
}

/**
 * Follow-through for anything that hangs or bounces, such as an earring, a scarf or hair. lists are keyed values from
 * frames() and mass(values) turns them into one position. A damped spring chases that position, and what it lags by is
 * the swing. Returns keyed values for one number, so the result animates like any other pose.
 */
export function trail(lists, mass, [start, end], { stiffness = 70, damping = 5, gain = 1, limit = 30 } = {}) {
  const step = 1 / 120,
    target = (t) => mass(...lists.map((list) => valueAt(list, t)));
  let at = target(start),
    speed = 0,
    last = 0;
  const out = [[start, [0]]];
  for (let i = 1; start + i * step < end - step; i++) {
    const t = start + i * step,
      goal = target(t);
    speed += (stiffness * (goal - at) - damping * speed) * step;
    at += speed * step;
    if (i % 8) continue;
    const lag = Math.round(Math.max(-limit, Math.min(limit, (at - goal) * gain)) * 10) / 10;
    // Rest needs no keys, only the moment it begins and the moment it ends.
    if (lag === last && out.at(-1)[1][0] === lag) {
      if (out.length > 1 && out.at(-2)[1][0] === lag) out.at(-1)[0] = t;
      else out.push([t, [lag]]);
    } else out.push([t, [(last = lag)]]);
  }
  out.push([end, [last]]);
  return out;
}

const near = (angle, previous) => angle + 360 * Math.round((previous - angle) / 360);

// Bends a two-part limb so its end lands on target. An angle of 0 hangs down, and the elbow falls low and outward.
export function reach([sx, sy], [tx, ty], [a, b], outward, previous = [0, 0]) {
  const dx = tx - sx,
    dy = ty - sy,
    far = Math.hypot(dx, dy);
  if (far > a + b + 4)
    throw Error('Hand target ' + [tx, ty].map(Math.round) + ' is ' + Math.round(far - a - b) + ' units out of reach.');
  const d = Math.min(a + b - 0.01, Math.max(Math.abs(a - b) + 0.01, far));
  const line = Math.atan2(-dx, dy),
    open = Math.acos((a * a + d * d - b * b) / (2 * a * d));
  const options = [line + open, line - open].map((upper) => {
    const elbow = [-Math.sin(upper) * a, Math.cos(upper) * a];
    const tip = [-Math.sin(line) * d, Math.cos(line) * d];
    const fore = Math.atan2(-(tip[0] - elbow[0]), tip[1] - elbow[1]);
    return { score: elbow[1] + 1.3 * outward * elbow[0], upper, fore };
  });
  const best = options[0].score >= options[1].score ? options[0] : options[1];
  const upper = near((best.upper * 180) / Math.PI, previous[0]);
  return [upper, near((best.fore * 180) / Math.PI - upper, previous[1])];
}

const lips = ([w, l, r, top, bottom]) => 'M' + -w + ' ' + l + 'Q0 ' + top + ' ' + w + ' ' + r + 'Q0 ' + bottom + ' ' + -w + ' ' + l + 'Z';

export function moodOf(key) {
  if (key.mood === undefined) return undefined;
  if (!Object.hasOwn(moods, key.mood)) throw Error('Unknown mood ' + key.mood + '. Use ' + Object.keys(moods).join(', '));
  return moods[key.mood];
}

/**
 * Eyes, brows and mouth for any head, mug or animal, drawn about 0 0 at about 110 units wide.
 * keys take mood, look [x,y] from -1 to 1 and turn from -1 to 1. Groups <id>-mouth and <id>-rest serve a lesson speaker.
 */
export const face = (id, { keys: given, ...options }) =>
  partsOf().face(id, { ...options, keys: inOrder(id, [{ mood: 'neutral', look: [0, 0], turn: 0, ...given[0] }, ...given.slice(1)]) });

function toyFace(id, { keys, span, lid, brow = INK, iris = '#4a2b1d', eyes = 34, lash, blink = 3.7, phase = 0 }) {
  const mood = (pick) => (key) => {
    const m = moodOf(key);
    return m && pick(m);
  };
  const line = { fill: 'none', stroke: INK, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };
  const crease = mix(lid, INK, 0.62);
  const cover = (...motion) =>
    el('g', { transform: 'translate(0 ' + motion[0] + ')' }, motion[1], el('rect', { x: -26, y: 0, width: 52, height: 52, fill: dyed(lid) }), fade(-26, 20, 52, 32, '#ffffff', 0.12, { up: true }), el('rect', { x: -26, y: 49, width: 52, height: 4.5, fill: crease }));
  const eye = (side, i) => {
    const clip = id + '-eye' + i;
    const drop = frames(keys, mood((m) => [0, -78 + 52 * (1 - m.open[i])]), span);
    const open = placed(
        'scale',
        frames(keys, mood((m) => [m.wide]), span, { snap: 0.15 }),
        el('clipPath', { id: clip }, el('ellipse', { rx: 21, ry: 25 })),
        soft(0, 1, 33, 36, INK, 0.42),
        el(
          'g',
          { 'clip-path': 'url(#' + clip + ')' },
          el('rect', { x: -24, y: -28, width: 48, height: 56, fill: '#fffaf2' }),
          soft(side * 16, 20, 26, 22, '#8a7aa0', 0.45),
          placed(
            'translate',
            frames(keys, (k) => k.look && [k.look[0] * 9, k.look[1] * 10], span),
            placed(
              'scale',
              frames(keys, mood((m) => [m.pupil]), span),
              el('circle', { r: 14.5, fill: mix(iris, INK, 0.55) }),
              el('circle', { r: 12.5, fill: iris }),
              soft(1, 6, 12, 9, mix(iris, '#ffb45a', 0.62), 0.95),
              el('circle', { r: 8, fill: '#120a10' }),
              el('circle', { cx: -5, cy: -6, r: 5, fill: '#fff' }),
              el('circle', { cx: 5.5, cy: 6, r: 2.3, fill: '#fff', opacity: 0.6 }),
            ),
          ),
          fade(-26, -27, 52, 26, '#3a1f3a', 0.5),
          cover(drop[0][1][1], still(drop) ? '' : move('translate', drop.map(([, v]) => v), ...timed(drop))),
          cover(-78, move('translate', [[0, -78], [0, -78], [0, -25], [0, -78]], blink, { begin: -phase, keyTimes: [0, 0.93, 0.965, 1] })),
        ),
        el('path', { d: 'M-21.5 2C-21 -34 21 -34 21.5 2', ...line, stroke: crease, 'stroke-width': 4.5 }),
        el('path', { d: 'M-18 13Q0 32 18 13', ...line, stroke: crease, 'stroke-width': 2.5, opacity: 0.45 }),
        lash && el('path', { d: 'M' + side * 19 + ' -13q' + side * 7 + ' -2 ' + side * 11 + ' -10M' + side * 21 + ' -5q' + side * 8 + ' 0 ' + side * 13 + ' -6', ...line, 'stroke-width': 4 }),
      );
    return el(
      'g',
      { transform: 'translate(' + side * eyes + ' 0)' },
      variants(keys, mood((m) => m.shut ?? 0), span, (depth) =>
        depth ? [soft(0, 2 + depth * 0.4, 30, 20, INK, 0.3), el('path', { d: 'M-20 4Q0 ' + (4 + 2 * depth) + ' 20 4', ...line, 'stroke-width': 7 })] : open,
      ),
    );
  };
  const eyebrow = (side, i) =>
    placed(
      'translate',
      frames(keys, mood((m) => [side * eyes, -42 - m.brow[2 * i]]), span, { snap: 0.2 }),
      placed(
        'rotate',
        frames(keys, mood((m) => [-side * m.brow[2 * i + 1]]), span),
        el('path', { d: side < 0 ? 'M22 4Q23 -4 13 -6Q-6 -11 -23 5Q-6 -1 12 7Q21 10 22 4Z' : 'M-22 4Q-23 -4 -13 -6Q6 -11 23 5Q6 -1 -12 7Q-21 10 -22 4Z', fill: brow, stroke: brow, 'stroke-width': 3, 'stroke-linejoin': 'round' }),
      ),
    );
  const mouth = frames(keys, mood((m) => m.mouth), span);
  const shape = (attrs) => el('path', { d: lips(mouth[0][1]), ...attrs }, morph('d', mouth, lips));
  const lip = { stroke: '#3a1420', 'stroke-width': 4.5, 'stroke-linejoin': 'round' };
  return placed(
    'translate',
    frames(keys, (k) => (k.turn === undefined ? undefined : [k.turn * 17, 0]), span),
    [-1, 1].map(eye),
    el('g', { filter: lit('paint', 's') }, [-1, 1].map(eyebrow)),
    el(
      'g',
      { transform: 'translate(0 47)' },
      el(
        'g',
        { id: id + '-rest' },
        keys.some((k) => moodOf(k)?.teeth)
          ? [
              el('clipPath', { id: id + '-lips' }, shape({})),
              shape({ fill: '#fff6ea' }),
              el('g', { 'clip-path': 'url(#' + id + '-lips)' }, placed('translate', frames(keys, mood((m) => [0, m.teeth ?? 0]), span), shape({ fill: '#5c1624' })), el('ellipse', { cy: 21, rx: 15, ry: 9, fill: '#e0626a' })),
              shape({ fill: 'none', ...lip }),
            ]
          : shape({ fill: '#5c1624', ...lip }),
      ),
      el(
        'g',
        { id: id + '-mouth', display: 'none' },
        el('path', { d: 'M-22 -5Q0 -13 22 -5Q21 22 0 23Q-21 22 -22 -5Z', fill: '#5c1624', ...lip }),
        el('path', { d: 'M-18 -5Q0 -11 18 -5L15 2Q0 -2 -15 2Z', fill: '#fff6ea' }),
        el('path', { d: 'M-12 15Q0 7 12 15Q0 23 -12 15Z', fill: '#e0626a' }),
      ),
    ),
  );
}

// Keys timed to words can swap places when a line is spoken quickly, so the time decides the order.
function inOrder(id, [first, ...rest]) {
  for (const key of rest) if (!Number.isFinite(key.t)) throw Error(id + ' has a key without a time.');
  return [first, ...rest.toSorted((a, b) => a.t - b.t)];
}

// Leg swings for each walking key, about two steps a second.
function strides(keys, reach) {
  const swing = [{ a: 0 }];
  for (const key of keys.slice(1)) {
    if (!key.walk) continue;
    const dur = key.dur ?? 0.24,
      steps = Math.max(2, 2 * Math.round(dur / 0.5));
    for (let s = 0; s < steps; s++)
      swing.push({ t: key.t + (dur * s) / steps, dur: dur / steps, a: s === steps - 1 ? 0 : s % 2 ? -reach : reach });
  }
  return swing;
}

// Hands, drawn from the wrist down. The arm's light gives the fingers their form. k is 1 on the right of the picture and
// -1 on the left, so a raised hand has its thumb and index finger on the side of the head.
const grips = {
  mitt: (skin) => [
    el('path', { d: 'M-12 -6C-19 4 -18 20 -9 26Q2 32 12 25C20 18 18 4 12 -6Z', fill: skin }),
    el('path', { d: 'M-12 2Q-22 10 -13 20', fill: 'none', stroke: skin, 'stroke-width': 10, 'stroke-linecap': 'round' }),
    crease('M-1 17V27M7 16V25'),
  ],
  open: (skin, k) => [
    finger(skin, 9.5, [[-10 * k, 4], [-17 * k, 26]], [[-3 * k, 8], [-6 * k, 35]], [[5 * k, 8], [7 * k, 34]], [[10 * k, 4], [17 * k, 28]]),
    el('path', { d: 'M' + 10 * k + ' -2Q' + 23 * k + ' 3 ' + 27 * k + ' 12', fill: 'none', stroke: skin, 'stroke-width': 9, 'stroke-linecap': 'round' }),
    el('path', { d: 'M-13 -6Q-19 14 -8 19Q6 22 14 16Q19 4 13 -6Z', fill: skin }),
  ],
  // Three fingers fold into the palm under the thumb, and the index finger leaves from the edge of the hand.
  point: (skin, k) => [
    finger(skin, 10.5, [[9 * k, 4], [11 * k, 46]]),
    el('path', { d: 'M-12 -6C-19 4 -18 16 -11 21Q2 26 12 20C19 14 18 4 12 -6Z', fill: skin }),
    finger(skin, 9.5, [[-11 * k, 12], [-11 * k, 21]], [[-3 * k, 12], [-3 * k, 23]]),
    crease('M' + -7 * k + ' 12V24M' + 2.5 * k + ' 13V24'),
    el('path', { d: 'M' + 14 * k + ' 2Q' + 10 * k + ' 12 ' + -4 * k + ' 11', fill: 'none', stroke: skin, 'stroke-width': 9, 'stroke-linecap': 'round' }),
    crease('M' + 9 * k + ' 15Q' + 2 * k + ' 18 ' + -6 * k + ' 16'),
  ],
};
const finger = (skin, width, ...lines) =>
  el('path', { d: lines.map(([a, b]) => 'M' + a.join(' ') + 'L' + b.join(' ')).join(''), fill: 'none', stroke: skin, 'stroke-width': width, 'stroke-linecap': 'round' });
const crease = (d) => el('path', { d, fill: 'none', stroke: INK, 'stroke-width': 2, 'stroke-linecap': 'round', opacity: 0.32 });

// Shows each variant only while a key asks for it.
export function variants(keys, pick, [start, end], draw) {
  let now = pick(keys[0]);
  const list = [[start, now]];
  for (const key of keys.slice(1)) {
    const value = pick(key);
    if (value === undefined || value === now || key.t >= end) continue;
    list.push([key.t, (now = value)]);
  }
  return [...new Set(list.map(([, v]) => v))].map((name) => {
    const shown = list.map(([, v]) => (v === name ? 'inline' : 'none'));
    return el(
      'g',
      { display: shown[0] },
      list.length > 1 &&
        el('animate', {
          attributeName: 'display',
          calcMode: 'discrete',
          values: shown.join(';'),
          keyTimes: list.map(([t]) => +((t - start) / (end - start)).toFixed(6)).join(';'),
          begin: start + 's',
          dur: end - start + 's',
          fill: 'freeze',
        }),
      draw(name),
    );
  });
}

// Fills hand angles from hand targets, so the arm bends to reach each one.
function armKeys(keys, side) {
  let angles = [0, 0],
    palm = 0;
  return keys.map((key) => {
    const target = key[side],
      turned = key['palm' + side];
    if (target === undefined && turned === undefined) return key;
    if (target) angles = reach(SHOULDER[side], target, [UPPER, FORE], side === 'L' ? -1 : 1, angles);
    palm = turned ?? palm;
    return { ...key, arm: [...angles, palm - angles[0] - angles[1]] };
  });
}

// A limb that narrows from one end to the other, hanging from 0 0.
export const tube = (length, top, bottom, fill) =>
  el('path', { d: 'M' + -top / 2 + ' 0A' + top / 2 + ' ' + top / 2 + ' 0 0 1 ' + top / 2 + ' 0L' + bottom / 2 + ' ' + length + 'A' + bottom / 2 + ' ' + bottom / 2 + ' 0 0 1 ' + -bottom / 2 + ' ' + length + 'Z', fill });

// The arm is drawn as up to three passes over one pose: sleeve, held prop, hand. Each pass takes its light outside the
// joints, so the arm keeps one light however it turns, and the hand still closes over the prop.
function arm(side, look, { keys, span, hold, parts }) {
  const posed = armKeys(keys, side);
  const part = (i) => frames(posed, (k) => k.arm && [k.arm[i]], span, { snap: 0.1 });
  const [upper, fore, wrist] = [part(0), part(1), part(2)];
  const long = look.sleeve !== 'short';
  const pass = (material, { shoulder, elbow, hand }) =>
    el(
      'g',
      { filter: material && lit(...material) },
      placed(
        'rotate',
        upper,
        shoulder,
        el('g', { transform: 'translate(0 ' + UPPER + ')' }, placed('rotate', fore, elbow, hand && el('g', { transform: 'translate(0 ' + FORE + ')' }, placed('rotate', wrist, hand)))),
      ),
    );
  const palm = variants(keys, (k) => k['grip' + side] ?? (k === keys[0] ? 'mitt' : undefined), span, (name) => {
    if (!Object.hasOwn(grips, name)) throw Error('Unknown grip ' + name + '. Use ' + Object.keys(grips).join(', '));
    return parts.grips[name](look.skin, side === 'L' ? -1 : 1);
  });
  return el(
    'g',
    { transform: 'translate(' + SHOULDER[side].join(' ') + ')' },
    long
      ? [
          pass(['cloth', 'm'], { shoulder: parts.sleeve(look), elbow: parts.cuff(look) }),
          hold && pass(null, { hand: hold }),
          pass(['skin', 's'], { hand: palm }),
        ]
      : [
          // A bare arm and its hand are one surface, unless a prop has to sit between them.
          pass(['skin', 'm'], { shoulder: tube(UPPER, 27, 24, look.skin), elbow: tube(FORE, 24, 18, look.skin), hand: hold ? '' : palm }),
          hold && pass(null, { hand: hold }),
          hold && pass(['skin', 's'], { hand: palm }),
          pass(['cloth', 'm'], { shoulder: parts.sleeve(look, 0.44) }),
        ],
  );
}

// Curls sit in rows along the skull, each with its own light. Fixed places keep the hair the same in every shot.
const curl = [[-84, -18, 17], [-92, -44, 18], [-80, -70, 19], [-60, -90, 19], [-36, -104, 20], [-10, -110, 20], [18, -109, 20], [44, -100, 20], [66, -84, 19], [84, -62, 19], [93, -36, 18], [84, -12, 16],
  [-66, -56, 17], [-48, -74, 18], [-24, -84, 19], [4, -88, 19], [30, -82, 18], [54, -68, 17], [70, -48, 16], [-70, -34, 13], [-56, -48, 12], [-36, -60, 13], [-12, -66, 13], [12, -67, 13], [36, -61, 13], [56, -48, 12], [71, -30, 12]];
const locks = (color, list) => {
  const [glint, deep] = [mix(color, '#c9a6a0', 0.34), mix(color, '#0c0610', 0.6)];
  return list.map(([x, y, r]) => [el('circle', { cx: x, cy: y, r, fill: color }), el('circle', { cx: x + 1, cy: y + 1, r: r - 1.5, fill: 'none', stroke: deep, 'stroke-width': 2.5, opacity: 0.5 }), soft(x - r * 0.3, y - r * 0.35, r * 0.62, r * 0.55, glint, 0.85)]);
};
const hair = {
  crop: (color) => el('path', { d: 'M-81 -8Q-92 -58 -64 -84Q-32 -108 6 -104Q56 -102 76 -66Q90 -40 81 -8Q78 -36 58 -50Q36 -62 0 -61Q-36 -62 -58 -50Q-78 -36 -81 -8Z', fill: color }),
  curls: (color) => [el('path', { d: 'M-86 0Q-100 -46 -78 -76Q-40 -112 8 -108Q60 -104 82 -70Q98 -40 86 0Q82 -34 50 -52Q0 -64 -50 -52Q-82 -34 -86 0Z', fill: color }), locks(color, curl)],
  long: (color) => el('path', { d: 'M-82 60Q-104 -40 -70 -82Q-34 -112 6 -106Q62 -104 80 -66Q98 -20 82 60Q76 -20 46 -52Q4 -76 -30 -58Q-72 -34 -82 60Z', fill: color }),
  none: () => '',
};

// What a figure is made of, as the default style draws it. A style in style.js can replace any part. Every part returns
// markup about the joint it hangs from. Poses, timing and the ids a lesson needs stay with the rig.
const fold = (look, d) => el('path', { d, fill: 'none', stroke: mix(look.top, INK, 0.75), 'stroke-width': 5, 'stroke-linecap': 'round', opacity: 0.17 });
const toy = {
  face: toyFace,
  skull: SKULL,
  grips,
  hair,
  cheeks: () => [-1, 1].map((side) => soft(side * 50, 32, 25, 19, '#ff5a3a', 0.36)),
  ears: (look) => [-1, 1].map((side) => [el('ellipse', { cx: side * 80, cy: 6, rx: 14, ry: 19, fill: look.skin }), soft(side * 81, 8, 9, 13, mix(look.shade, '#2a0c1a', 0.6), 0.7)]),
  nose: (look) => {
    const [glow, dark] = [mix(look.skin, '#ffd9b0', 0.6), mix(look.shade, '#2a0c1a', 0.6)];
    return [soft(1, 29, 19, 8, dark, 0.75), soft(0, 17, 16, 14, mix(look.skin, look.shade, 0.25), 0.85), soft(-3, 13, 10, 9, glow, 0.8), [-1, 1].map((side) => el('ellipse', { cx: side * 6.5, cy: 24, rx: 3, ry: 2, fill: dark, opacity: 0.7 }))];
  },
  beard: (look) => [
    el('g', { filter: lit('hair', 'm') }, el('path', { d: 'M-80 2Q-73 32 -54 33Q-38 26 -30 34Q-36 52 -27 62Q-14 71 0 71Q14 71 27 62Q36 52 30 34Q38 26 54 33Q73 32 80 2Q83 52 45 80Q0 104 -45 80Q-83 52 -80 2Z', fill: look.hairColor })),
    el('path', { d: 'M-34 37Q-26 27 -12 26Q-5 25 0 29Q5 25 12 26Q26 27 34 37Q24 42 12 38Q5 36 0 37Q-5 36 -12 38Q-24 42 -34 37Z', fill: look.hairColor, filter: lit('bristle', 's') }),
  ],
  neck: (look) => el('path', { d: 'M-19 -178V-146Q0 -120 19 -146V-178Z', fill: look.shade }),
  shirt: (look) => [
    el('path', { d: 'M-34 -153C-62 -150 -75 -132 -73 -104C-71 -62 -62 -34 -60 6Q-59 15 -48 18Q0 29 48 18Q59 15 60 6C62 -34 71 -62 73 -104C75 -132 62 -150 34 -153Q18 -134 0 -134Q-18 -134 -34 -153Z', fill: look.top }),
    fold(look, 'M-40 -40Q-26 -16 -32 12M44 -52Q28 -20 34 8M-60 -92Q-44 -84 -38 -64M60 -92Q46 -82 41 -60'),
  ],
  // The upper sleeve, or the share of it that a short sleeve covers, then the forearm with its cuff.
  sleeve: (look, share = 1) => (share === 1 ? tube(UPPER, 37, 30, look.top) : tube(UPPER * share, 38, 37, look.top)),
  cuff: (look) => [tube(FORE - 9, 30, 30, look.top), el('path', { d: 'M-15 ' + (FORE - 8) + 'Q0 ' + (FORE - 3) + ' 15 ' + (FORE - 8), fill: 'none', stroke: look.trim, 'stroke-width': 9 })],
  pants: (look, length) => el('path', { d: 'M-20 -14Q-23 ' + length * 0.4 + ' -17 ' + length + 'Q0 ' + (length + 7) + ' 17 ' + length + 'Q23 ' + length * 0.4 + ' 20 -14Z', fill: look.bottom }),
  knee: (look) => [el('path', { d: 'M-21 14Q-21 50 -16 ' + (SHIN + 20) + 'H16Q21 50 21 14Z', fill: look.bottom }), el('ellipse', { cy: 12, rx: 26, ry: 22, fill: look.bottom })],
  boot: (look, side) => {
    const x = (v) => side * v,
      y = SHIN - 6;
    return el('g', { filter: lit('glaze', 's') },
      el('path', { d: 'M' + x(-15) + ' ' + y + 'H' + x(12) + 'Q' + x(16) + ' ' + (y + 8) + ' ' + x(26) + ' ' + (y + 10) + 'Q' + x(37) + ' ' + (y + 14) + ' ' + x(35) + ' ' + (y + 21) + 'H' + x(-17) + 'Q' + x(-20) + ' ' + (y + 8) + ' ' + x(-15) + ' ' + y + 'Z', fill: look.shoes ?? '#4a2d2a' }),
      el('path', { d: 'M' + x(-17) + ' ' + (y + 19) + 'H' + x(35), stroke: mix(look.shoes ?? '#4a2d2a', INK, 0.55), 'stroke-width': 5, 'stroke-linecap': 'round', fill: 'none' }));
  },
  skirt: (look) => [
    el('path', { d: 'M-53 -8C-58 40 -70 82 -77 112Q-40 128 0 126Q40 128 77 112C70 82 58 40 53 -8Z', fill: look.bottom }),
    el('path', { d: 'M-30 14Q-38 70 -46 118M2 20Q0 70 -4 122M32 14Q38 66 44 118', fill: 'none', stroke: mix(look.bottom, INK, 0.7), 'stroke-width': 6, 'stroke-linecap': 'round', opacity: 0.14 }),
    el('path', { d: 'M-74 100Q-36 116 0 114Q36 116 74 100', fill: 'none', stroke: look.trim, 'stroke-width': 9 }),
  ],
  // Seated, the skirt falls over the knees.
  lap: (look) => [
    el('g', { filter: lit('linen', 'l') },
      el('path', { d: 'M-56 -8C-68 4 -66 20 -61 40Q-66 70 -69 88Q-34 100 0 98Q34 100 69 88Q66 70 61 40C66 20 68 4 56 -8Q0 8 -56 -8Z', fill: look.bottom }),
      el('path', { d: 'M-67 78Q-33 90 0 88Q33 90 67 78', fill: 'none', stroke: look.trim, 'stroke-width': 8 })),
    [-1, 1].map((side) => soft(side * 30, 16, 26, 20, mix(look.bottom, '#ffffff', 0.5), 0.6)),
    fold(look, 'M-6 26Q-2 60 -5 92M-52 34Q-50 64 -56 88M52 34Q50 64 56 88'),
  ],
};
const partsOf = () => {
  const { figure } = styleOf();
  return { ...toy, ...figure, hair: { ...hair, ...figure?.hair }, grips: { ...grips, ...figure?.grips } };
};

/**
 * One frontal character. at is the ground point, or the seat when legs is 'sit' or 'none'. look sets skin, shade, top,
 * trim, bottom, hair, hairColor, sleeve, beard and skirt, plus markup slots back, front, headBack and headFront.
 * print is markup worn on the garment, so it takes the cloth's light. dangle [{ at, draw, soft }] hangs from the head
 * and swings after it. cast throws the figure's shadow on what is behind it.
 * keys are poses. The first is the starting pose and needs no time. Any later key may change
 *   mood, look, turn, tilt, lean, hop, flush (0 to 1, a face going red), at, walk, L and R (hand targets from the hip), palmL, palmR, gripL and gripR.
 */
export function person(id, look, { at, scale = 1, legs = 'stand', span, keys: given, hold = {}, phase = 0, cast = false }) {
  const parts = partsOf(),
    nose = parts.nose(look);
  const keys = inOrder(id, [
    { mood: 'neutral', look: [0, 0], turn: 0, tilt: 0, lean: 0, hop: 0, flush: 0, at, L: [-78, -8], R: [78, -8], palmL: 0, palmR: 0, ...given[0] },
    ...given.slice(1),
  ]);
  const number = (name) => (k) => (k[name] === undefined ? undefined : [k[name]]);
  const [ground, rise] = legs === 'stand' ? [HIP_HEIGHT, 0] : [0, 0];
  const swing = strides(keys, 26);
  const pose = { at: frames(keys, (k) => k.at, span), lean: frames(keys, number('lean'), span, { snap: 0.1 }), tilt: frames(keys, number('tilt'), span, { snap: 0.12 }), hop: frames(keys, number('hop'), span), turn: frames(keys, number('turn'), span) };
  // What hangs from a figure lags behind where the figure goes.
  const swingOf = (height, options) => trail([pose.at, pose.lean, pose.tilt, pose.hop], ([x], [lean], [tilt], [hop]) => x / scale + (lean * height) / 57 + (tilt * (height - 160)) / 57 + hop * 0.35, span, options);
  const leg = (side) => {
    if (legs === 'sit')
      return el(
        'g',
        { transform: 'translate(' + side * 30 + ' 4)' },
        el('g', { transform: 'translate(0 18)' }, parts.boot(look, side)),
        el('g', { filter: lit('cloth', 'm') }, parts.knee(look)),
      );
    const angle = frames(swing, (k) => [k.a * side], span);
    return el(
      'g',
      { transform: 'translate(' + side * 25 + ' 0)' },
      placed('rotate', angle, el('g', { transform: 'translate(0 ' + THIGH + ')' }, parts.boot(look, side)), el('g', { filter: lit('cloth', 'm') }, parts.pants(look, THIGH + SHIN - 6))),
    );
  };
  const breath = move('translate', [[0, 0], [0, -2.5], [0, 0]], 3.1, { ease: 'inOut', begin: -phase });
  const sway = (still) => move('rotate', [-still, still, -still], 5.3 + (phase % 1), { ease: 'inOut', begin: -phase * 1.7 });
  const slide = (amount) => (pose.turn.map(([t, [v]]) => [t, [v * amount, 0]]));
  const head = el(
    'g',
    { transform: 'translate(' + HEAD.join(' ') + ')' },
    joint(
      [0, 66],
      0,
      placed(
        'rotate',
        pose.tilt,
        el(
          'g',
          { transform: 'translate(0 -66)' },
          el(
            'g',
            {},
            sway(0.7),
            look.headBack,
            placed('translate', slide(-7), el('g', { filter: lit('skin', 's') }, parts.ears(look))),
            el(
              'g',
              { filter: lit('skin', 'l') },
              el('path', { d: parts.skull, fill: look.skin }),
              parts.cheeks(look),
              keys.some((k) => k.flush) &&
                el('path', { d: parts.skull, fill: '#f0301c', opacity: keys[0].flush }, morph('opacity', frames(keys, number('flush'), span), ([v]) => v)),
            ),
            look.beard && parts.beard(look),
            nose && placed('translate', slide(23), nose),
            parts.face(id, { keys, span, lid: mix(look.shade, look.skin, 0.55), skin: look.skin, brow: look.brow ?? look.hairColor, nose: true, lash: look.lash, phase, blink: 3.4 + (phase % 1) }),
            (look.hair ?? 'crop') !== 'none' && placed('translate', slide(-3), el('g', { filter: lit('hair', 'l') }, parts.hair[look.hair ?? 'crop'](look.hairColor))),
            look.headFront,
            look.dangle?.map(({ at: [x, y], draw, ...spring }) => el('g', { transform: 'translate(' + x + ' ' + y + ')' }, placed('rotate', swingOf(226 - y, { gain: 1.5, ...spring }), draw))),
          ),
        ),
      ),
    ),
  );
  const torso = [
    el('g', { filter: lit('skin', 's') }, parts.neck(look)),
    el('g', { filter: lit('cloth', 'l') }, parts.shirt(look), look.print),
    look.front,
  ];
  const skirt = look.skirt && legs === 'stand' && placed('rotate', swingOf(0, { gain: 0.22, limit: 7, stiffness: 46, damping: 4 }), el('g', { filter: lit('linen', 'l') }, parts.skirt(look)));
  return placed(
    'translate',
    pose.at,
    el(
      'g',
      { transform: 'scale(' + scale + ') translate(0 ' + (rise - ground) + ')' },
      legs !== 'none' && soft(0, legs === 'sit' ? SHIN + 36 : ground - 2, 96, 17, '#1a0a1c', 0.6),
      placed(
        'translate',
        pose.hop.map(([t, [v]]) => [t, [0, -v]]),
        el(
          'g',
          { filter: cast ? 'url(#cast)' : null },
          look.back,
          legs !== 'none' && legs !== 'sit' && [-1, 1].map(leg),
          // A long skirt covers the legs, so only the shoes show under the hem.
          skirt,
          placed(
            'rotate',
            pose.lean,
            el('g', {}, breath, torso, head, arm('L', look, { keys, span, hold: hold.L, parts }), arm('R', look, { keys, span, hold: hold.R, parts })),
          ),
          legs === 'sit' && [-1, 1].map(leg),
          legs === 'sit' && look.skirt && parts.lap(look),
        ),
      ),
    ),
  );
}

/**
 * Any other body with the same acting: an animal, a pot, a tree. at is the ground point. art holds markup drawn
 * about it: back, body and front, legs [{ x, y, draw, phase }] that swing from x y while walking, and
 * head { at, pivot, back, front, face } where face holds a scale and face() options, or is left out.
 * dangle [{ at, draw, ...trail options }] hangs from the body, and head.dangle from the head. Both swing after the pose.
 * keys take mood, look, turn, tilt, lean, hop, at, walk and size [x, y] for squash and stretch.
 * shadow is the half width of the shadow on the ground, or 0.
 */
export function puppet(id, art, { at, scale = 1, facing = 1, span, keys: given, phase = 0, shadow = 0 }) {
  const keys = inOrder(id, [
    { mood: 'neutral', look: [0, 0], turn: 0, tilt: 0, lean: 0, hop: 0, size: [1, 1], at, ...given[0] },
    ...given.slice(1),
  ]);
  const number = (name) => (k) => (k[name] === undefined ? undefined : [k[name]]);
  const swing = strides(keys, 24);
  const { head } = art;
  const [px, py] = head?.pivot ?? [0, 0];
  const mirror = facing < 0 ? flipped : (...markup) => markup;
  const pose = { at: frames(keys, (k) => k.at, span), hop: frames(keys, (k) => (k.hop === undefined ? undefined : [0, -k.hop]), span), lean: frames(keys, number('lean'), span, { snap: 0.1 }), tilt: frames(keys, number('tilt'), span, { snap: 0.12 }) };
  const hang = (list, high) =>
    list?.map(({ at: [x, y], draw, ...spring }) =>
      el('g', { transform: 'translate(' + x + ' ' + y + ')' },
        placed('rotate', trail([pose.at, pose.lean, pose.tilt, pose.hop], ([ax], [lean], [tilt], [, hop]) => (ax * facing) / scale - (lean * y) / 57 + (high ? tilt * 1.1 : 0) - hop * 0.35, span, spring), draw)));
  return placed(
    'translate',
    pose.at,
    shadow > 0 && soft(0, 0, shadow * scale, shadow * scale * 0.17, '#1a0a1c', 0.6),
    el(
      'g',
      { transform: 'scale(' + scale + ')' },
      mirror(
        placed(
          'translate',
          pose.hop,
          placed(
            'rotate',
            pose.lean,
            placed(
              'scale',
              frames(keys, (k) => k.size, span, { snap: 0.15 }),
              art.back,
              (art.legs ?? []).map(({ x, y, draw, phase: side = 1 }) =>
                el('g', { transform: 'translate(' + x + ' ' + y + ')' }, placed('rotate', frames(swing, (k) => [k.a * side], span), draw)),
              ),
              art.body,
              hang(art.dangle),
              head &&
                el(
                  'g',
                  { transform: 'translate(' + head.at.join(' ') + ')' },
                  move('translate', [[0, 0], [0, -2.5], [0, 0]], 2.9, { ease: 'inOut', begin: -phase, additive: true }),
                  joint(
                    [px, py],
                    0,
                    placed(
                      'rotate',
                      pose.tilt,
                      el(
                        'g',
                        { transform: 'translate(' + -px + ' ' + -py + ')' },
                        head.back,
                        // The body mirrors to face left. The face mirrors back, so gaze keeps its screen direction.
                        head.face &&
                          el('g', { transform: 'scale(' + (head.face.scale ?? 1) + ')' }, mirror(face(id, { phase, ...head.face, keys, span }))),
                        head.front,
                        hang(head.dangle, true),
                      ),
                    ),
                  ),
                ),
              art.front,
            ),
          ),
        ),
      ),
    ),
  );
}

// Quick repeated tilts. nod dips the gaze and head, shake turns the face from side to side.
export const shake = (t, { times = 3, beat = 0.16 } = {}) =>
  Array.from({ length: times * 2 + 1 }, (_, i) => ({ t: t + i * beat, dur: beat, turn: i === times * 2 ? 0 : i % 2 ? -0.8 : 0.8 }));
export const nod = (t, { times = 2, beat = 0.17 } = {}) =>
  Array.from({ length: times * 2 }, (_, i) => ({ t: t + i * beat, dur: beat, tilt: i % 2 ? 0 : 9, hop: i % 2 ? 0 : -5 }));
