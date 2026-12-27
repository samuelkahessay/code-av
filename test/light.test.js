import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

// The output folder is read when the source loads, so it is set first.
const home = mkdtempSync(join(tmpdir(), 'reel-light-'));
process.env.CODE_AV_HOME = home;
const { parseScene } = await import('../src/scene.js');
const { animate, camera, el, move, plane, scene } = await import('../src/kit.js');
const { frames, person, puppet, trail } = await import('../src/cast.js');
const { story } = await import('../src/story.js');
const { bind, beams, dyed, fade, flipped, lights, lit, materials, motes, relight, sizes, soft, surfaces, vapor } = await import('../src/light.js');
const { render } = await import('../src/render.js');
const { build: firefly } = await import('../examples/firefly-inn.js');
after(() => rmSync(home, { recursive: true, force: true }));
const size = [320, 180];
const check = (made) => parseScene(JSON.stringify(made));
const ids = (svg) => Array.from(svg.matchAll(/ id="([^"]+)"/g), (m) => m[1]);
const refs = (svg) => new Set(Array.from(svg.matchAll(/url\(#([^)]+)\)/g), (m) => m[1]));
const complete = (svg) => {
  const held = ids(svg);
  assert.equal(new Set(held).size, held.length, 'ids repeat');
  for (const ref of refs(svg)) assert.ok(held.includes(ref), ref + ' is not defined');
};

test('a material reference holds no light until bind names one', () => {
  assert.equal(lit('clay'), 'url(#lit-clay-m)');
  const art = el('rect', { filter: lit('clay', 's'), fill: dyed('#A07050') });
  assert.equal(bind(art, 'night'), '<rect filter="url(#lit-clay-s-on-night)" fill="url(#dye-a07050-on-night)"/>');
  assert.equal(bind(bind(art, 'night'), 'day'), bind(art, 'night'), 'the first light stays');
  assert.equal(bind('<g filter="url(#mine)"/>', 'night'), '<g filter="url(#mine)"/>');
});

test('unknown materials, sizes, lights and colours are refused', () => {
  assert.throws(() => lit('velvet'), /Unknown material velvet\. Use skin/);
  assert.throws(() => lit('clay', 'xxl'), /Unknown size xxl/);
  assert.throws(() => lit('constructor'), /Unknown material/);
  assert.equal(dyed('#abc'), dyed('#aabbcc'));
  assert.throws(() => dyed('red'), /#rrggbb/);
  assert.throws(() => soft(0, 0, 9, 9, 'url(#x)'), /#rrggbb/);
  const rect = el('rect', { width: 9, height: 9, filter: lit('clay') });
  assert.throws(() => scene({ size, body: rect, light: 'disco' }), /Unknown light disco/);
  assert.throws(() => scene({ size, body: rect, light: 'dim', lights: { dim: { key: 'white' } } }), /#rrggbb/);
});

test('every material, size and light writes a definition that validates', () => {
  for (const light of Object.keys(lights)) {
    const body = Object.keys(materials).flatMap((name) => Object.keys(sizes).map((s) => el('rect', { width: 9, height: 9, filter: lit(name, s) })));
    const made = scene({ size, body: [body, flipped(body.slice(0, 4).join(''))], light });
    check(made);
    complete(made.svg);
  }
});

test('a scene writes only what it uses, once, and takes its own lights', () => {
  const body = [1, 2, 3].map(() => el('rect', { width: 9, height: 9, filter: lit('clay') }));
  const made = scene({ size, body, light: 'cave', lights: { cave: { key: '#88aaff' } } });
  check(made);
  assert.equal(ids(made.svg).filter((id) => id.startsWith('lit-')).join(), 'lit-clay-m-on-cave');
  assert.equal(surfaces('<rect fill="#fff"/>').join(''), '');
});

test('air, falloff and planes validate and repeat exactly', () => {
  const body = () => [
    fade(0, 0, 320, 90, '#ffd0a0', 0.5, { up: true, hold: 90 }),
    motes([0, 0, 320, 180], { count: 4 }),
    beams(0, 160, -40, [[20, 14], [90, 20]]),
    vapor(160, 120),
    soft(160, 160, 60, 9, '#1a0a1c'),
  ];
  const made = scene({ size, body: body(), light: 'golden', duration: 2 });
  assert.equal(check(made).art.animated, true);
  complete(made.svg);
  assert.equal(made.svg, scene({ size, body: body(), light: 'golden', duration: 2 }).svg);
  assert.match(made.svg, /id="fade-ffd0a0-500"[^>]* y1="0\.5"/);
});

test('camera moves far planes less, near planes more and other art as before', () => {
  const keys = [{ t: 0 }, { t: 1, x: 260, zoom: 1.4 }];
  assert.equal(camera(['<g/>'], keys, { size }), camera('<g/>', keys, { size }));
  assert.equal(camera([plane(1, '<g/>')], keys, { size }), camera('<g><g/></g>', keys, { size }));
  const shifts = (distance) => camera([plane(distance, '')], keys, { size }).match(/type="translate" values="-160 -90;(-[\d.]+)/)[1];
  assert.deepEqual([4, 1, 0.5].map(shifts), ['-185', '-260', '-360']);
  assert.throws(() => plane(0, ''), /distance above 0/);
  complete(scene({ size, body: camera([plane(3, el('rect'), { blur: 4 }), el('rect')], keys, { size }), duration: 1 }).svg);
});

test('a turn never rests at exactly 180 degrees, where Chromium drops the light', () => {
  assert.match(move('rotate', [0, 180, -180, 540, 90], 1), /values="0;179\.95;-179\.95;539\.95;90"/);
  assert.match(move('rotate', [[180, 5, 6], [0, 5, 6]], 1), /values="179\.95 5 6;0 5 6"/);
  assert.match(move('translate', [[180, 0], [0, 180]], 1), /values="180 0;0 180"/);
});

test('trail lags a moving anchor, settles at rest and stays inside its limit', () => {
  const at = frames([{ t: 0, x: 0 }, { t: 1, dur: 0.4, x: 200 }], (k) => (k.x === undefined ? undefined : [k.x]), [0, 6]);
  const swing = trail([at], ([x]) => x, [0, 6], { limit: 12 });
  const values = swing.map(([, [v]]) => v);
  assert.ok(Math.min(...values) < -8 && Math.max(...values) > 1, 'swings back, then past');
  assert.ok(values.every((v) => Math.abs(v) <= 12));
  assert.equal(values[0], 0);
  assert.ok(Math.abs(values.at(-1)) < 0.5);
  assert.ok(swing.every(([t], i) => !i || t >= swing[i - 1][0]), 'times keep order');
  const calm = frames([{ t: 0, x: 5 }], (k) => [k.x], [0, 6]);
  assert.deepEqual(trail([calm], ([x]) => x, [0, 6]).map(([, [v]]) => v).filter(Boolean), []);
});

const look = { skin: '#8a5636', shade: '#5a3322', top: '#d9bd8c', trim: '#b5452f', bottom: '#3a4a6a', hair: 'curls', hairColor: '#20140f' };
test('figures keep their mouth ids, draw a lap when seated and swing what hangs', () => {
  const earring = { at: [80, 24], draw: el('circle', { r: 6, fill: '#e0b040', filter: lit('metal', 's') }) };
  const draw = (legs, more = {}) => person('ada', { ...look, skirt: true, dangle: [earring], ...more }, { at: [160, 170], scale: 0.3, legs, span: [0, 2], keys: [{}, { t: 0.5, tilt: 12, mood: 'happy' }] });
  for (const legs of ['stand', 'sit', 'none']) {
    const made = scene({ size, body: draw(legs), duration: 2 });
    check(made);
    complete(made.svg);
    for (const id of ['ada-mouth', 'ada-rest']) assert.ok(ids(made.svg).includes(id), id);
  }
  assert.notEqual(draw('sit'), draw('sit', { skirt: false }));
  const cat = puppet('cat', { body: el('ellipse', { rx: 40, ry: 30, filter: lit('fur') }), head: { at: [0, -40], face: { scale: 0.6, lid: '#8a7a60' } } }, { at: [160, 170], facing: -1, span: [0, 1], keys: [{}] });
  assert.ok(cat.includes('lit-fur-m-flip'));
  assert.ok(ids(cat).includes('cat-mouth'));
});

test('story passes each shot its light and lets a shot leave the finish out', () => {
  const seen = [];
  const draw = ({ light }) => (seen.push(light), { body: el('rect', { width: 9, height: 9, filter: lit('clay') }) });
  const made = story({ size, light: 'lamp', shots: [{ draw, hold: 1 }, { draw, hold: 1, light: 'night', finish: false }] });
  assert.deepEqual(seen, ['lamp', 'night']);
  check(made);
  complete(made.svg);
  assert.deepEqual([...refs(made.svg)].sort(), ['grade-on-lamp', 'lit-clay-m-on-lamp', 'lit-clay-m-on-night']);
  assert.ok(!refs(story({ size, finish: false, shots: [{ draw, hold: 1 }] }).svg).has('grade-on-day'));
});

const pixels = async (made, time) => {
  const { files } = await render(JSON.stringify(made), { mode: 'preview', time });
  assert.ok(files.png.startsWith(home), 'renders stay in the test folder');
  const rgb = execFileSync('ffmpeg', ['-v', 'error', '-i', files.png, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-']);
  assert.equal(rgb.length, 320 * 180 * 3);
  return (x, y) => [...rgb.subarray((y * 320 + x) * 3, (y * 320 + x) * 3 + 3)];
};
const sum = (list) => list.reduce((a, b) => a + b, 0);

test('Chromium lights the key side, a mirror and a half turn alike', async () => {
  const ball = el('circle', { r: 34, fill: '#a07050', filter: lit('paint', 'm') });
  const at = (x, ...art) => el('g', { transform: 'translate(' + x + ' 90)' }, ...art);
  const made = scene({
    size,
    duration: 1,
    body: [el('rect', { width: 320, height: 180, fill: '#808080' }), at(60, ball), at(160, flipped(ball)), at(260, el('g', {}, move('rotate', [180, 180.1], 1, { repeat: 'freeze' }), ball))],
  });
  const color = await pixels(made, 0.5);
  const [bright, dark] = [sum(color(44, 74)), sum(color(76, 108))];
  assert.ok(bright > dark + 60, bright + ' against ' + dark);
  assert.ok(sum(color(144, 74)) > sum(color(176, 108)) + 60, 'the mirrored ball is lit from the same side');
  assert.ok(sum(color(260, 90)) > 150, 'the turned ball is not black');
});

test('relight keeps local references with their drawing and leaves shared definitions alone', () => {
  const draw = () => [
    el('circle', { id: 'dot.1', r: 4, fill: 'url(#ink)' }),
    el('clipPath', { id: 'frame' }, el('use', { href: '#dot.1' })),
    el('use', { href: '#badge', 'clip-path': 'url(#frame)' }),
  ];
  const defs = [el('linearGradient', { id: 'ink' }), el('rect', { id: 'badge', width: 8, height: 8 })];
  const body = relight(draw, ['night', 'lamp'], { from: [20, 90], at: 1, size, id: 'left-lamp' });
  const made = scene({ size, duration: 3, defs, body });
  check(made);
  complete(made.svg);
  assert.ok(body.includes('href="#dot.1-left-lamp"'));
  assert.ok(body.includes('clip-path="url(#frame-left-lamp)"'));
  assert.equal(body.match(/href="#badge"/g).length, 2);
  assert.equal(body.match(/fill="url\(#ink\)"/g).length, 2);
});

test('relight draws the second light from its point outward, then only that', async () => {
  const draw = (light) => [
    el('rect', { width: 320, height: 180, fill: light === 'night' ? '#101828' : '#d08040' }),
    el('g', { id: 'lid' }, el('circle', { cx: 160, cy: 90, r: 20, fill: '#a07050', filter: lit('clay') }, animate('r', [20, 22], 1))),
  ];
  const made = scene({ size, duration: 3, body: relight(draw, ['night', 'lamp'], { from: [20, 90], at: 1, dur: 1, size }) });
  check(made);
  complete(made.svg);
  assert.ok(['lid', 'lid-relight'].every((id) => ids(made.svg).includes(id)));
  assert.ok(['lit-clay-m-on-night', 'lit-clay-m-on-lamp', 'grade-on-night', 'grade-on-lamp'].every((id) => refs(made.svg).has(id)));
  const [before, during, done] = await Promise.all([0.5, 1.6, 2.5].map((t) => pixels(made, t)));
  assert.ok(sum(before(20, 90)) < 200 && sum(before(300, 20)) < 200);
  assert.ok(sum(during(20, 90)) > 300 && sum(during(300, 20)) < 200);
  assert.ok(sum(done(20, 90)) > 300 && sum(done(300, 20)) > 300);
});

test('the lit example validates inside the scene limits and repeats exactly', () => {
  const made = firefly();
  const { scene: parsed } = check(made);
  assert.ok(parsed.duration >= 8 && parsed.duration <= 15);
  assert.ok(made.audio.every((cue) => cue.type !== 'say' && cue.type !== 'speech' && cue.type !== 'file'), 'no voice');
  complete(made.svg);
  assert.equal(JSON.stringify(firefly()), JSON.stringify(made));
});
