import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

// The output folder and the starting style are read when the source loads, so both are set first.
const home = mkdtempSync(join(tmpdir(), 'reel-style-'));
process.env.CODE_AV_HOME = home;
delete process.env.CODE_AV_STYLE;
const { parseScene } = await import('../src/scene.js');
const { el, rng, scene } = await import('../src/kit.js');
const { face, moods, person, puppet } = await import('../src/cast.js');
const { story } = await import('../src/story.js');
const { MASTER_RATE, wav } = await import('../src/audio.js');
const { bind, fade, flipped, lights, lit, materials, relight, sizes, soft } = await import('../src/light.js');
const { styleName, styles, within } = await import('../src/style.js');
const { chevrons, frame, harag } = await import('../src/styles/gondar.js');
const { render } = await import('../src/render.js');
after(() => rmSync(home, { recursive: true, force: true }));

const size = [320, 180];
const named = Object.keys(styles);
// The styles that draw their own face and mouth.
const drawnFaces = named.filter((style) => styles[style].figure?.face);
const check = (made) => parseScene(JSON.stringify(made));
const ids = (svg) => Array.from(svg.matchAll(/ id="([^"]+)"/g), (m) => m[1]);
const complete = (svg) => {
  const held = ids(svg);
  assert.equal(new Set(held).size, held.length, 'ids repeat');
  for (const [, ref] of svg.matchAll(/(?:url\(#|href="#)([^)"]+)/g)) assert.ok(held.includes(ref), ref + ' is not defined');
};
const look = { skin: '#8a5636', shade: '#5a3322', top: '#d9bd8c', trim: '#b5452f', bottom: '#3a4a6a', hair: 'crop', hairColor: '#20140f' };
const ada = (id, { more, ...options } = {}) => person(id, { ...look, ...more }, { at: [160, 170], scale: 0.3, span: [0, 2], keys: [{ mood: 'happy' }, { t: 0.5, tilt: 12, mood: 'smug', look: [1, 0] }], ...options });

// Two shots with no spoken line, so the test needs no voice.
const film = (style, more = {}) => story({ size, ...(style && { style }), shots: [1, 2].map((n) => ({ hold: 1, draw: (s) => ({ body: [ada(s.id('ada')), soft(9, 9, 9, 9, '#203040')], audio: [{ type: 'tone', at: s.start, hz: 200 * n, duration: 0.2 }], camera: [{ t: s.start }, { t: s.end, zoom: 1.2 }] }) })), ...more });

test('an unknown style is refused and names the ones there are', () => {
  for (const make of [() => film('cubism'), () => scene({ size, body: '', style: 'cubism' }), () => within('constructor', () => '')]) assert.throws(make, /Unknown style (cubism|constructor)\. Use toy, gondar, ligne$/);
});

test('a style ends with the drawing it was asked for, also after an error', () => {
  assert.equal(styleName(), 'toy');
  assert.equal(within('gondar', () => within('toy', styleName) + styleName()), 'toygondar');
  assert.throws(() => within('gondar', () => { throw Error('ink ran out'); }), /ink ran out/);
  assert.equal(styleName(), 'toy');
  film('gondar');
  assert.ok(!film().svg.includes('gondar'));
});

test('one word changes the drawing and nothing else', () => {
  const [plain, toy, painted] = [film(), film('toy'), film('gondar')];
  assert.equal(plain.svg, toy.svg, 'toy is the default');
  assert.ok(!plain.svg.includes('gondar') && painted.svg.includes('.gondar'));
  const { svg: a, ...rest } = plain;
  const { svg: b, ...same } = painted;
  assert.notEqual(a, b);
  assert.deepEqual(same, rest, 'length, sound and captions stay');
  for (const made of [plain, painted]) {
    check(made);
    complete(made.svg);
    for (const id of ['s0-ada-mouth', 's0-ada-rest', 's1-ada-mouth']) assert.ok(ids(made.svg).includes(id), id);
  }
  assert.equal(film('gondar').svg, b, 'a second drawing is the same');
  assert.ok(paints(b).some((id) => id.startsWith('soft-')) && paints(b).every((id) => id.endsWith('..gondar')), 'every surface and wash is painted in the style');
});

test('a shot can have its own style, and the frame can be left off', () => {
  const seen = [];
  const draw = ({ style }) => (seen.push(style), { body: ada('a' + seen.length) });
  const made = story({ size, shots: [{ draw, hold: 1 }, { draw, hold: 1, style: 'gondar' }] });
  assert.deepEqual(seen, ['toy', 'gondar']);
  check(made);
  complete(made.svg);
  assert.ok(ids(made.svg).includes('grade-on-day') && ids(made.svg).includes('grade-on-day..gondar'));
  const framed = (more) => ids(film('gondar', more).svg).some((id) => id.startsWith('box..'));
  assert.deepEqual([framed(), framed({ frame: false })], [true, false]);
});

const paints = (svg) => Array.from(svg.matchAll(/url\(#((?:lit|dye|grade|cast|soft|fade|veil)-[^)]+)\)/g), (m) => m[1]);
test('naming toy turns another style off, whatever style is being drawn', () => {
  const art = () => [ada('ada'), soft(9, 9, 9, 9, '#203040'), fade(0, 0, 9, 9, '#ffd0a0')];
  const still = () => scene({ size, style: 'toy', duration: 2, body: art }).svg;
  assert.equal(within('gondar', still), still());
  assert.equal(within('gondar', () => film('toy').svg), film('toy').svg);
});

test('each shot, the overlay and the defs keep the style they were given', () => {
  const wash = (color) => [soft(9, 9, 9, 9, color), fade(0, 0, 9, 9, color)];
  const made = story({
    size,
    style: 'gondar',
    defs: () => el('g', { id: 'spare' }, ada('spare-ada')),
    over: () => [ada('over'), wash('#c0c0c0')],
    shots: [{ hold: 1, style: 'toy', draw: () => ({ body: [ada('plain'), wash('#a0a0a0')] }) }, { hold: 1, draw: () => ({ body: [ada('painted'), wash('#b0b0b0')] }) }],
  });
  check(made);
  complete(made.svg);
  const styled = (color) => paints(made.svg).filter((id) => id.includes(color)).map((id) => id.endsWith('..gondar'));
  assert.deepEqual(['a0a0a0', 'b0b0b0', 'c0c0c0'].map(styled), [[false, false], [true, true], [true, true]]);
  // Only the painted face keeps its lid in one place, so that id tells which hand drew it.
  assert.deepEqual(['plain', 'painted', 'over', 'spare-ada'].filter((id) => ids(made.svg).includes(id + '-lid')), ['painted', 'over', 'spare-ada']);
});

test('every material, size and light validates in every style', () => {
  for (const style of named)
    for (const light of Object.keys(lights)) {
      const body = Object.keys(materials).flatMap((name) => Object.keys(sizes).map((s) => el('rect', { width: 9, height: 9, filter: lit(name, s) })));
      const made = scene({ size, style, light, body: [body, flipped(body.slice(0, 4).join('')), fade(0, 0, 9, 9, '#ffd0a0', 1, { hold: 4 }), soft(9, 9, 9, 9, '#102030')] });
      check(made);
      complete(made.svg);
    }
});

test('every mood, grip, haircut and way to stand validates in every style', () => {
  const figures = () => [
    ...Object.keys(moods).map((mood) => ada('mood-' + mood, { keys: [{ mood }, { t: 1, mood: 'neutral' }] })),
    ...['mitt', 'open', 'point'].map((grip) => ada('grip-' + grip, { keys: [{ gripL: grip, gripR: grip, R: [70, -90] }], hold: { R: el('circle', { r: 5 }) } })),
    ...['crop', 'curls', 'long', 'none'].map((hair) => ada('hair-' + hair, { more: { hair, beard: hair === 'crop', brow: '#d8d0c4' } })),
    ...['stand', 'sit', 'none'].flatMap((legs) => [true, false].map((skirt) => ada('legs-' + legs + skirt, { legs, more: { skirt, sleeve: skirt ? 'short' : 'long' } }))),
    puppet('cat', { body: el('ellipse', { rx: 40, ry: 30, filter: lit('fur') }), head: { at: [0, -40], face: { scale: 0.6, lid: '#8a7a60' } } }, { at: [160, 170], facing: -1, span: [0, 1], keys: [{}] }),
  ];
  for (const style of named) {
    const made = scene({ size, style, duration: 2, body: figures });
    check(made);
    complete(made.svg);
    assert.equal(ids(made.svg).filter((id) => id.endsWith('-mouth')).length, within(style, figures).length);
  }
});

test('a change of light keeps the style', () => {
  const made = scene({ size, style: 'gondar', duration: 2, body: () => relight(() => ada('ada'), ['night', 'lamp'], { from: [20, 90], at: 0.5, size }) });
  check(made);
  complete(made.svg);
  assert.ok(ids(made.svg).includes('grade-on-night..gondar') && ids(made.svg).includes('grade-on-lamp..gondar'));
});

test('art that is lit before the scene exists still takes the style of the scene', () => {
  const ball = el('circle', { r: 40, filter: lit('clay') });
  const lamp = () => relight(() => [ball, soft(9, 9, 8, 8, '#002244')], ['day', 'night'], { from: [20, 90], at: 0.5, size });
  const refs = (style, body) => scene({ size, style, duration: 2, body }).svg.match(/url\(#(?:lit|soft|grade)-[^)]+/g);
  for (const style of named) {
    const made = refs(style, lamp);
    for (const other of named) assert.deepEqual(refs(style, within(other, lamp)), made, 'prepared in ' + other + ', drawn in ' + style);
    assert.ok(made.length > 5 && made.every((ref) => ref.endsWith('..' + style) === (style !== 'toy')));
  }
});

test('a mirror corrects the light whether or not the art already has one', () => {
  const ball = el('circle', { r: 40, filter: lit('clay') });
  for (const style of named) {
    const wanted = bind(flipped(ball), 'window', style);
    assert.ok(wanted.includes('-flip-on-window'));
    assert.equal(flipped(bind(ball, 'window', style)), wanted, style);
    assert.equal(flipped(flipped(bind(ball, 'window', style))).includes('-flip'), false);
  }
});

test("an author's own ids stay the author's", () => {
  const paint = (id, color) => "<linearGradient\n  id = '" + id + "'><stop offset='0' stop-color='" + color + "'/></linearGradient>";
  const box = (id) => el('rect', { width: 80, height: 90, fill: 'url(#' + id + ')' });
  for (const style of [undefined, ...named]) {
    const chosen = { size, ...(style && { style }) };
    for (const id of ['soft-cloud.blue', 'box-320-180', 'lit-pot-m.mine', 'lit-pot-m.gondar', 'soft-aabbcc.gondar', 'Soft-aabbcc', 'Fade-aabbcc-120', 'Veil-12', 'Grade-on-day', 'Cast-on-day', 'Dye-aabbcc-on-day', 'Lit-skin-m-on-day']) {
      const parts = { defs: paint(id, '#aabbcc'), body: flipped(box(id)) };
      for (const made of [scene({ ...chosen, ...parts }), story({ ...chosen, frame: false, finish: false, defs: parts.defs, shots: [{ hold: 1, draw: () => ({ body: parts.body }) }] })]) {
        check(made);
        assert.equal(made.svg.split(id).length, 3, id + ' is defined once and used once in ' + style);
      }
    }
    // Words that look like code are only words.
    for (const words of ["<text>Find id='soft-aabbcc'</text>", '<!-- id="soft-aabbcc" -->', '<text>url(#logo.gondar) url(#soft-aabbcc..x)</text><g id="logo"/>']) {
      const made = scene({ ...chosen, body: [words, soft(9, 9, 9, 9, '#aabbcc')] });
      check(made);
      assert.ok(made.svg.includes(words));
    }
  }
});

test('a person who can be drawn in one style can be drawn in all of them', () => {
  const { trim, hairColor, ...bare } = look;
  const plain = { ...bare, bottom: 'navy' };
  for (const more of [{}, { trim: 'red' }, { hairColor: 'black' }, { hairColor: '#111', trim: '#bfe' }, { beard: true, sleeve: 'short', hair: 'long' }])
    for (const style of named) check(scene({ size, style, duration: 2, body: () => person('ada', { ...plain, ...more }, { at: [160, 170], span: [0, 2], keys: [{}] }) }));
});

test('a drawn speaker keeps the mood in the open mouth', () => {
  // The height of the corners against the middle of the opening: above it is a smile, below it a frown.
  const smile = (style, mood) => {
    const made = scene({ size, style, body: () => ada('ada', { keys: [{ mood }] }) });
    const [corner, , top] = made.svg.match(/id="ada-talk" d="([^"]+)"/)[1].match(/-?[\d.]+/g).map(Number).slice(1);
    return top - corner;
  };
  assert.deepEqual(drawnFaces, ['gondar', 'ligne']);
  for (const style of drawnFaces)
    for (const mood of ['worried', 'sad', 'angry', 'shock']) assert.ok(smile(style, mood) < smile(style, 'happy') - 5, style + ' ' + mood + ' ' + smile(style, mood) + ' against ' + smile(style, 'happy'));
});

test("speakers take the panel colours of their shot's style, and their own colours win", () => {
  const turn = (who) => ({ who, text: 'Hello there', seconds: 1 });
  const made = (style, shots) => story({ size, style, speakers: { ann: { y: 120, accent: undefined }, bob: { accent: '#00aa55', y: 120 } }, shots: shots.map((own) => ({ ...own, turns: [turn('ann'), turn('bob')], draw: () => ({ body: '' }) })) });
  const colours = ({ lesson }) => lesson.speakers.map(({ accent, ink, border, y }) => ({ accent, ink, border, y }));
  const { panel } = styles.ligne;
  assert.deepEqual(panel, { accent: '#c9382e', ink: '#14171f', border: '#14171f' });
  assert.deepEqual(colours(made('ligne', [{}, { style: 'toy' }])), [
    { ...panel, y: 120 },
    { ...panel, accent: '#00aa55', y: 120 },
    { accent: undefined, ink: undefined, border: undefined, y: 120 },
    { accent: '#00aa55', ink: undefined, border: undefined, y: 120 },
  ]);
  assert.deepEqual(colours(made('toy', [{ style: 'gondar' }])).map((s) => s.ink), [styles.gondar.panel.ink, styles.gondar.panel.ink]);
});

test('ornament fits a flat or a tall box in any style, and can repeat', () => {
  const made = scene({ size, body: [harag(0, 0, 320, 20), harag(0, 20, 20, 160), chevrons(300, 20, 10, 160), chevrons(20, 170, 280, 10, { colors: ['#102030', '#405060', '#708090'] }), frame([200, 100]), frame([200, 100]), harag(0, 0, 320, 20), harag(0.4, 0.4, 320.4, 20.4)] });
  check(made);
  complete(made.svg);
});

test('CODE_AV_STYLE sets the style of a script that names none', () => {
  const run = (style) => execFileSync(process.execPath, ['--input-type=module', '-e', "import { story } from './src/story.js'; import { person } from './src/cast.js'; const made = story({ size: [320, 180], shots: [{ hold: 1, draw: (s) => ({ body: person('a', " + JSON.stringify(look) + ', { at: [160, 170], span: s.span, keys: [{}] }) }) }] }); process.stdout.write(made.svg);'], { env: { ...process.env, CODE_AV_STYLE: style }, encoding: 'utf8' });
  const [toy, painted] = [run(''), run('gondar')];
  assert.ok(!toy.includes('gondar') && painted.includes('grade-on-day..gondar') && painted.includes('id="box..'));
});

const pixels = async (made, time) => {
  const { files } = await render(JSON.stringify(made), { mode: 'preview', time });
  assert.ok(files.png.startsWith(home), 'renders stay in the test folder');
  return execFileSync('ffmpeg', ['-v', 'error', '-i', files.png, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1 << 26 });
};
const count = (rgb, wanted) => { let n = 0; for (let i = 0; i < rgb.length; i += 3) if (wanted(rgb[i], rgb[i + 1], rgb[i + 2])) n++; return n; };
test('Chromium draws each drawn face, moves its lids and lips, and repeats a frame exactly', async () => {
  for (const style of drawnFaces) {
    const from = (before, after) => scene({ size, style, duration: 2, body: () => [el('rect', { width: 320, height: 180, fill: '#d6a540' }), ada('ada', { scale: 0.7, at: [160, 330], keys: [{ mood: before }, { t: 0.4, dur: 0.3, mood: after }] })] });
    const [drowsy, startled] = [from('worried', 'sleepy'), from('neutral', 'shock')];
    const [open, again, closed, quiet, gasp] = await Promise.all([pixels(drowsy, 0.2), pixels(drowsy, 0.2), pixels(drowsy, 1), pixels(startled, 0.2), pixels(startled, 1)]);
    assert.ok(open.equals(again), style + ': the same moment gives the same picture');
    const [wide, low] = [open, closed].map((rgb) => count(rgb, (r, g, b) => r > 215 && g > 200 && b > 170));
    assert.ok(wide > 150 && low < wide / 2, style + ': white of the eye ' + wide + ' then ' + low);
    const [shut, agape] = [quiet, gasp].map((rgb) => count(rgb, (r, g) => r > 45 && r < 90 && g < 26));
    assert.ok(agape > shut + 150, style + ': inside of the mouth ' + shut + ' then ' + agape);
  }
});

test('every material is painted, not only accepted, has a dark contour and differs in every style', async () => {
  const names = Object.keys(materials);
  const swatches = (style) => scene({ size: [names.length * 60, 80], style, body: [el('rect', { width: names.length * 60, height: 80, fill: '#d6a540' }), names.map((name, i) => el('circle', { cx: i * 60 + 30, cy: 40, r: 20, fill: '#b08060', filter: lit(name) }))] });
  const shots = Object.fromEntries(await Promise.all(named.map(async (style) => [style, await pixels(swatches(style), 0)])));
  const wide = names.length * 60;
  const scale = Math.sqrt(shots.toy.length / 3 / wide / 80);
  // The mean change over the middle of the ball, and the darkest point along a line across its left edge.
  const rgbAt = (rgb, i, x) => { const at = (Math.round(40 * scale) * Math.round(wide * scale) + Math.round((i * 60 + x) * scale)) * 3; return [...rgb.subarray(at, at + 3)]; };
  const tone = (...place) => rgbAt(...place).reduce((a, b) => a + b);
  const edge = (rgb, i) => Math.min(...Array.from({ length: 8 }, (_, x) => tone(rgb, i, x + 5)));
  for (const style of named.filter((s) => s !== 'toy')) {
    const painted = shots[style];
    names.forEach((name, i) => {
      const middle = tone(painted, i, 30);
      const [red, green, blue] = rgbAt(painted, i, 30);
      assert.ok(middle > 200 && red > green + 15 && green > blue + 10, style + ' ' + name + ' loses its colour: ' + [red, green, blue]);
      for (const other of named.filter((s) => s !== style)) {
        const change = Array.from({ length: 30 }, (_, x) => Math.abs(tone(shots[other], i, x + 15) - tone(painted, i, x + 15))).reduce((a, b) => a + b) / 30;
        assert.ok(change > 8, name + ' looks the same in ' + style + ' and ' + other + ': ' + change);
      }
      const [soft, dark] = [edge(shots.toy, i), edge(painted, i)];
      assert.ok(dark < 100 && soft > dark + 60, style + ' ' + name + ' has no contour: ' + dark + ' against ' + soft);
    });
  }
});

// Draws a grid of faces and measures each eye: how much iris and pupil shows, in square units, how far both are to the
// side of the middle of the eye, and how low they are on the page.
const watch = async (style, rows, time) => {
  const [w, h, columns] = [150, 100, rows[0].length];
  const made = scene({ size: [columns * w, rows.length * h], style, duration: 2, body: () => [el('rect', { width: columns * w, height: rows.length * h, fill: '#8a5636' }), rows.map((row, r) => row.map((keys, c) => el('g', { transform: 'translate(' + (c + 0.5) * w + ' ' + (r + 0.5) * h + ')' }, face('f' + r + '-' + c, { keys, span: [0, 2], lid: '#8a5636', iris: '#00c040' }))))] });
  const rgb = await pixels(made, time);
  const wide = Math.round(Math.sqrt((rgb.length / 3) * ((columns * w) / (rows.length * h)))),
    unit = (columns * w) / wide;
  const eyes = Array.from({ length: rows.length * columns * 2 }, () => ({ iris: 0, pupil: 0, side: 0, low: 0 }));
  for (let i = 0; i < rgb.length; i += 3) {
    const [r, g, b] = rgb.subarray(i, i + 3),
      green = g > 80 && g > 1.5 * r && g > 1.5 * b;
    if (!green && !(r < 21 && g < 12 && b < 12)) continue;
    const [x, y] = [((i / 3) % wide) * unit, Math.floor(i / 3 / wide) * unit],
      right = x % w > w / 2 ? 1 : 0,
      eye = eyes[2 * (Math.floor(y / h) * columns + Math.floor(x / w)) + right];
    eye[green ? 'iris' : 'pupil'] += unit ** 2;
    eye.side += ((x % w) - w / 2 - (right ? 35 : -35)) * unit ** 2;
    eye.low += (y % h) * unit ** 2;
  }
  return eyes.map(({ iris, pupil, side, low }) => ({ iris, pupil, side: side / (iris + pupil), low: low / (iris + pupil) }));
};
const awake = Object.keys(moods).filter((mood) => !moods[mood].shut);
test('each eye shows its iris and pupil in every mood, wherever the figure looks', async () => {
  const looks = [-1, 0, 1].flatMap((y) => [-1, 0, 1].map((x) => [x, y]));
  for (const style of drawnFaces) {
    const eyes = await watch(style, awake.map((mood) => looks.map((look) => [{ mood, look, turn: 0 }])), 0);
    const seen = (i) => style + ' ' + awake[Math.floor(i / 18)] + ' looking ' + looks[(i >> 1) % 9] + (i % 2 ? ' right' : ' left');
    eyes.forEach(({ side }, i) => { const [x] = looks[(i >> 1) % 9]; assert.ok(x ? side * x > 3 : Math.abs(side) < 2.5, seen(i) + ' but the pupil is at ' + side.toFixed(1)); });
    // Twelve places on in the list is the same eye looking down, not up. A low lid hides most of that move.
    eyes.forEach(({ low }, i) => { const mood = awake[Math.floor(i / 18)]; if (i % 18 < 6 && Math.min(...moods[mood].open) > 0.7) assert.ok(eyes[i + 12].low - low > 2.5, seen(i) + ' and down but the pupil moves ' + (eyes[i + 12].low - low).toFixed(1)); });
    eyes.forEach(({ iris, pupil }, i) => assert.ok(iris > 15 && pupil > 8, seen(i) + ' eye shows iris ' + iris.toFixed(1) + ' and pupil ' + pupil.toFixed(1)));
  }
});

test('eyes stay open to view and move together while mood and gaze change at their own pace', async () => {
  const random = rng(3),
    any = (list) => list[Math.floor(random() * list.length)],
    look = () => [any([-1, 0, 1]), any([-1, 0, 1])];
  const cases = [
    [{ mood: 'sleepy', look: [0, 0], turn: 0 }, { t: 0.2, dur: 1.5, mood: 'neutral' }, { t: 0.4, dur: 0.2, look: [1, -1] }],
    [{ mood: 'neutral', look: [-1, 0.2], turn: 0 }, { t: 0.2, dur: 1.5, look: [1, 0.2] }, { t: 0.4, mood: 'smug' }],
    ...Array.from({ length: 34 }, () => [{ mood: any(awake), look: look(), turn: 0 }, { t: 0.1 + random() * 0.4, dur: 0.2 + random(), mood: any(awake) }, { t: 0.1 + random() * 0.4, dur: 0.2 + random(), look: look() }].sort((a, b) => (a.t ?? 0) - (b.t ?? 0))),
  ];
  const rows = Array.from({ length: 6 }, (_, r) => cases.slice(r * 6, r * 6 + 6));
  for (const style of drawnFaces)
    for (const time of [0.45, 0.6, 0.9]) {
      const eyes = await watch(style, rows, time);
      cases.forEach((keys, n) => {
        const [left, right] = eyes.slice(2 * n, 2 * n + 2),
          seen = style + ' ' + JSON.stringify(keys) + ' at ' + time + ' ' + JSON.stringify([left, right]);
        assert.ok(Math.min(left.iris, right.iris, left.pupil, right.pupil) > 8, 'an eye went blank: ' + seen);
        assert.ok(Math.abs(left.side - right.side) < 5, 'the eyes parted: ' + seen);
      });
    }
});

test('a voice opens the mouth in every style, and silence closes it', async () => {
  const voice = Float32Array.from({ length: 1.5 * MASTER_RATE }, (_, i) => { const t = i / MASTER_RATE; return (t > 0.1 && t < 0.5) || (t > 0.95 && t < 1.35) ? 0.6 * Math.sin(2 * Math.PI * 320 * t) : 0; });
  mkdirSync(join(home, 'audio'), { recursive: true });
  writeFileSync(join(home, 'audio', 'voice.wav'), wav(voice, MASTER_RATE));
  const speaker = (style) => scene({ size, style, duration: 2, body: () => [el('rect', { width: 320, height: 180, fill: '#d6a540' }), ada('ada', { scale: 0.9, at: [160, 360], keys: [{ mood: 'neutral' }] })], audio: [{ type: 'file', file: 'voice.wav', at: 0.2 }], lesson: { panel: false, speakers: [{ mouth: 'ada-mouth', rest: 'ada-rest' }], lines: [{ text: 'Two words' }] } });
  const inside = (rgb) => count(rgb, (r, g, b) => r > 45 && r < 110 && g < 30 && b < 45);
  for (const style of named) {
    const [before, ...later] = (await Promise.all([0.1, 0.5, 0.95, 1.4, 1.9].map((time) => pixels(speaker(style), time)))).map(inside);
    // How much more of the inside shows than in the silence before the first word.
    const [first, pause, second, done] = later.map((n) => n - before);
    const seen = style + ' ' + [first, pause, second, done];
    assert.ok(Math.min(first, second) > 200, 'speech opens the mouth: ' + seen);
    assert.ok(pause < Math.min(first, second) / 3, 'a pause closes it: ' + seen);
    assert.ok(Math.abs(done) < 20, 'the mouth at rest comes back: ' + seen);
  }
});
