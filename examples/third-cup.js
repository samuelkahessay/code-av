// One story that any style can draw. A guest tries to leave after one cup of coffee. Coffee is poured three times, and
// the third round, baraka, is the blessing.
//   node examples/third-cup.js third-cup.json gondar
//   node examples/third-cup.js third-cup.json ligne
//   node examples/third-cup.js third-cup.json toy
import { fileURLToPath } from 'node:url';
import { el, many, rng, save } from '../src/kit.js';
import { nod, person, puppet } from '../src/cast.js';
import { fade, lit, soft, vapor } from '../src/light.js';
import { pigments } from '../src/styles/gondar.js';
import { story } from '../src/story.js';

const size = [720, 1280];
const DARK = '#1d1210';
const g = (x, y, ...art) => el('g', { transform: 'translate(' + x + ' ' + y + ')' }, ...art);
const made = (material, reach, ...art) => el('g', { filter: lit(material, reach) }, ...art);
const path = (d, fill, more) => el('path', { d, fill, ...more });
const line = (d, stroke, width, more) => el('path', { d, fill: 'none', stroke, 'stroke-width': width, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', ...more });
const oval = (cx, cy, rx, ry, fill, more) => el('ellipse', { cx, cy, rx, ry, fill, ...more });
const row = (n, draw) => many(n, draw);

/* ---------- people ---------- */
const cotton = '#efe4cd';
const wrap = {
  back: made('linen', 'l', path('M-90 30Q-114 -110 0 -118Q114 -110 90 30Q104 92 78 128Q0 150 -78 128Q-104 92 -90 30Z', '#e2d5ba')),
  front: made('linen', 'm', path('M-93 34Q-108 -108 0 -116Q108 -108 93 34Q92 -14 66 -44Q0 -78 -66 -44Q-92 -14 -93 34Z', cotton), line('M-85 6Q-74 -34 -52 -48Q0 -71 52 -48Q74 -34 85 6', pigments.red, 7)),
};
const host = { skin: '#9c5429', shade: '#74391d', top: cotton, trim: pigments.red, bottom: cotton, skirt: true, hair: 'none', hairColor: '#2a1a16', lash: true, shoes: '#6b3f34', headBack: wrap.back, headFront: wrap.front };
const guest = { skin: '#b0642f', shade: '#874321', top: pigments.blue, trim: pigments.yellow, bottom: cotton, hair: 'crop', hairColor: '#231613', beard: true, shoes: '#5a3527' };

/* ---------- coffee ---------- */
const clay = '#5c3123';
// A jebena: a round belly, a long neck, a spout, a handle and a straw stopper.
const jebena = [
  made('clay', 's', line('M30 -112Q92 -108 62 -46', clay, 13), path('M-40 -72L-84 -106L-74 -116L-26 -92Z', clay)),
  made('clay', 'm', path('M-20 -84L-14 -160H16L22 -84Z', clay)),
  made('clay', 'l', path('M0 -98C52 -98 72 -64 66 -34C60 -8 36 0 0 0C-36 0 -60 -8 -66 -34C-72 -64 -52 -98 0 -98Z', clay)),
  made('straw', 's', path('M-13 -158L-9 -184H11L15 -158Z', '#d9b25c')),
  line('M-52 -62L-42 -72L-32 -62L-22 -72L-12 -62L-2 -72L8 -62L18 -72L28 -62L38 -72L48 -62', '#a8683f', 4),
];
const stove = [made('clay', 'l', path('M-86 -58H86L66 8Q0 22 -66 8Z', '#9a5236')), row(3, (i) => oval(-38 + i * 38, -22, 12, 9, '#ef9a3a')), row(6, (i) => oval(-60 + i * 24, -60, 15, 9, i % 2 ? '#e2622c' : '#3a211c'))];
const cup = (x, y) => g(x, y, made('glaze', 's', path('M-19 -30H19Q19 -2 9 0H-9Q-19 -2 -19 -30Z', '#f3ead6')), line('M-16 -20Q0 -15 16 -20', pigments.red, 4), line('M-14 -12Q0 -7 14 -12', pigments.green, 3), oval(0, -29, 16, 4.5, '#3a1c12'));
const tray = (cups) => [made('wood', 'm', path('M-96 -16H96V4H-96Z', '#80502f'), path('M-84 4H-68V34H-84ZM68 4H84V34H68Z', '#80502f')), row(cups, (i) => cup(-60 + i * 40, -16))];
const stool = (x, y) => g(x, y, made('wood', 'm', path('M-62 0Q0 14 62 0V18Q0 32 -62 18Z', '#8a5733'), path('M-48 20H-30L-36 74H-54ZM30 20H48L54 74H36Z', '#8a5733')));

/* ---------- the yard ---------- */
const hill = (d, color) => made('cloth', 's', path(d, color));
const tree = (x, y, k) => el('g', { transform: 'translate(' + x + ' ' + y + ') scale(' + k + ')' },
  made('wood', 'm', path('M-20 0Q-10 -96 -14 -168L-74 -226L-60 -238L-4 -194L4 -262H20L22 -194L76 -240L90 -228L34 -164Q24 -90 36 0Z', '#70482f')),
  [[-86, -254, 66, 44], [92, -256, 66, 44], [0, -306, 84, 52], [-50, -286, 50, 40], [56, -290, 50, 40]].map(([cx, cy, rx, ry]) =>
    made('leaf', 'm', oval(cx, cy, rx, ry, pigments.green), row(3, (i) => line('M' + (cx - rx * (0.72 - i * 0.12)) + ' ' + (cy - ry * 0.42 + i * ry * 0.42) + 'q' + rx * (0.72 - i * 0.12) + ' ' + ry * 0.3 + ' ' + 2 * rx * (0.72 - i * 0.12) + ' 0', '#88a35a', 6, { 'stroke-dasharray': '5 13' })))));
// A tukul: a round wall under a cone of thatch.
const house = (x, y, k) => el('g', { transform: 'translate(' + x + ' ' + y + ') scale(' + k + ')' },
  made('plaster', 'l', path('M-104 0V-104Q0 -88 104 -104V0Q0 16 -104 0Z', '#c98a5a')), made('wood', 's', path('M-24 5V-72H24V5Q0 8 -24 5Z', '#4f3022')),
  line('M-102 -26Q0 -8 -26 -13M26 -13Q60 -16 102 -26', pigments.red, 6),
  made('straw', 'l', path('M-138 -92Q-52 -140 -8 -238H8Q52 -140 138 -92Q0 -62 -138 -92Z', '#cfa04c')), line('M-88 -108Q0 -88 88 -108M-56 -146Q0 -130 56 -146M-28 -188Q0 -180 28 -188', '#8c6428', 4));
const cloud = (x, y, k) => el('g', { transform: 'translate(' + x + ' ' + y + ') scale(' + k + ')' },
  made('cloth', 'm', path('M-92 14Q-108 -14 -74 -20Q-66 -52 -30 -42Q-4 -70 28 -44Q64 -52 70 -20Q106 -14 92 14Q0 24 -92 14Z', '#f3ead4')), line('M-52 -4Q-46 -22 -28 -16M2 -10Q14 -30 34 -18', '#a9b3ab', 4));
function yard({ evening }) {
  const random = rng(7);
  const [sky, low, far, near, earth] = evening ? ['#c4573b', pigments.yellow, '#4a4a7e', '#5f6b48', '#b98050'] : ['#7fa3b0', '#ecd9a4', '#5d7fa0', '#7d9455', '#d3a660'];
  return [
    el('rect', { x: -200, y: -200, width: 1120, height: 1700, fill: low }),
    fade(-200, -200, 1120, 760, sky, 1),
    evening ? [soft(580, 250, 130, 130, '#f2c45c', 0.55), oval(580, 250, 52, 52, '#f0b64a')] : [cloud(190, 250, 0.9), cloud(548, 214, 0.72)],
    hill('M-200 560Q-60 430 60 500Q170 380 300 486Q430 410 540 500Q680 420 920 560V700H-200Z', far),
    hill('M-200 630Q80 540 330 610Q560 550 920 620V760H-200Z', near),
    tree(98, 704, 0.96),
    house(372, 712, 1.32),
    el('rect', { x: -200, y: 684, width: 1120, height: 820, fill: earth }),
    fade(-200, 684, 1120, 130, near, 0.8),
    // Fresh grass is scattered on the ground for coffee.
    line(row(70, () => { const [x, y, a] = [random() * 760 - 20, 860 + random() * 330, random() * 3.1]; return 'M' + Math.round(x) + ' ' + Math.round(y) + 'l' + Math.round(Math.cos(a) * 26) + ' ' + Math.round(Math.sin(a) * 9); }), '#6f8a45', 4),
  ];
}

/* ---------- the goat ---------- */
const coat = '#ece0c8';
const goatLeg = (dark) => made('coat', 's', path('M-10 -10L-7 52H7L10 -10Z', dark ? '#8a5a38' : coat), path('M-8 46H8V60H-9Z', '#3f2a22'));
const hat = g(0, 0, made('straw', 'm', path('M-70 0Q0 22 70 0Q44 -14 36 -18Q32 -52 0 -52Q-32 -52 -36 -18Q-44 -14 -70 0Z', '#d2a24e')), line('M-36 -17Q0 -5 36 -17', pigments.red, 8));
const goat = {
  legs: [-52, -26, 34, 58].map((x, i) => ({ x, y: -58, phase: i % 2 ? -1 : 1, draw: goatLeg(i % 2) })),
  body: made('coat', 'l', path('M-78 -110Q-70 -138 -30 -132H44Q84 -134 82 -94Q78 -48 38 -50H-40Q-82 -48 -78 -110Z', coat), path('M-50 -134Q-10 -140 -16 -104Q-40 -84 -58 -104Z', '#8a5a38'), path('M30 -52Q26 -80 54 -82Q74 -76 60 -52Z', '#8a5a38')),
  dangle: [{ at: [-74, -122], gain: 1.6, draw: made('coat', 's', path('M6 6Q-18 -20 -26 -14Q-22 8 0 18Z', coat)) }],
  head: {
    at: [88, -168],
    pivot: [-14, 46],
    back: [
      made('glaze', 's', path('M-26 -52Q-42 -104 -62 -100Q-52 -76 -44 -44ZM26 -52Q42 -104 62 -100Q52 -76 44 -44Z', '#6d5038')),
      made('coat', 's', path('M-46 -22Q-96 -30 -92 4Q-66 12 -44 -2ZM46 -22Q96 -30 92 4Q66 12 44 -2Z', '#8a5a38')),
      made('coat', 'l', path('M-52 -26Q-50 -66 0 -66Q50 -66 52 -26Q50 30 34 62Q18 84 0 84Q-18 84 -34 62Q-50 30 -52 -26Z', coat)),
      made('coat', 's', path('M-8 78Q-10 108 2 116Q12 104 9 78Z', '#8a5a38')),
      oval(0, 44, 32, 33, '#f8f0dd'),
      path('M-15 13Q0 5 15 13Q12 25 0 27Q-12 25 -15 13Z', '#5a3a28'),
      line('M0 27V35', '#5a3a28', 3.5),
    ],
    face: { scale: 0.72, lid: '#c9b795', brow: '#6d4a30', skin: '#c08a68' },
    front: el('g', { transform: 'translate(0 -50) rotate(-8) scale(.86)' }, hat),
  },
};

/* ---------- the story ---------- */
const say = (who, text, voice, rate, more) => ({ who, text, audio: { type: 'speech', text, voice, rate, volume: 1 }, ...more });
const pluck = (at, hz, volume = 0.05) => ({ type: 'tone', at, hz, toHz: hz, duration: 0.8, volume, attack: 0.006, release: 0.7 });
// A slow line on five notes.
const music = (length) => Array.from({ length: Math.floor(length / 0.46) }, (_, i) => pluck(0.1 + i * 0.46, 196 * [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3, 3 / 2, 5 / 4, 9 / 8][(i * 3 + (i >> 2)) % 8], i % 4 ? 0.03 : 0.05)).filter((c) => c.at < length - 0.9);

export function build({ style = 'gondar', voices = ['Samantha', 'Daniel'] } = {}) {
  const [her, him] = voices;
  const coffee = (cups) => [el('g', { transform: 'translate(362 984) scale(.86)' }, soft(0, 6, 104, 20, DARK, 0.5), stove, g(0, -54, jebena), vapor(-4, -236, { height: 120, width: 30, opacity: 0.45 })), g(362, 1048, tray(cups))];
  const made = story({
    title: 'The third cup',
    size,
    style,
    fps: 30,
    background: DARK,
    speakers: { host: { accent: pigments.red, ink: DARK, border: DARK, y: 1062, width: 600, size: 38 }, guest: { accent: pigments.blue, ink: DARK, border: DARK, y: 1062, width: 600, size: 38 } },
    shots: [
      {
        light: 'day', lead: 0.7, gap: 0.3, hold: 0.7,
        turns: [say('guest', 'One small cup. Then I really must go.', him, 172), say('host', 'Of course. The first cup is only hello.', her, 172)],
        draw: (s) => ({
          body: [
            yard({ evening: false }),
            stool(180, 940), stool(544, 940),
            person(s.id('host'), host, { at: [180, 934], scale: 1.1, legs: 'sit', span: s.span, phase: 0.6, keys: [
              { mood: 'soft', look: [0.8, 0], turn: 0.4 }, { t: s.at(0, 3), mood: 'smug', tilt: 5 },
              { t: s.at(1), mood: 'happy', tilt: 0, R: [112, -104], gripR: 'open', palmR: -120 }, { t: s.at(1, 4), look: [0.2, 0], turn: 0 }, { t: s.lines[1].end, mood: 'smug', look: [0.8, 0], R: [78, -8], palmR: 0, gripR: 'mitt' }] }),
            person(s.id('guest'), guest, { at: [544, 934], scale: 1.1, legs: 'sit', span: s.span, phase: 1.7, keys: [
              { mood: 'happy', look: [-0.8, 0], turn: -0.4 }, { t: s.at(0) - 0.15, L: [-92, -150], gripL: 'point', palmL: 178 }, { t: s.at(0, 3), mood: 'neutral', L: [-78, -8], palmL: 0, gripL: 'mitt' }, ...nod(s.at(0, 5)),
              { t: s.at(1, 3), mood: 'soft', tilt: -4 }, { t: s.lines[1].end + 0.1, mood: 'suspicious', tilt: 0 }] }),
            coffee(3),
            g(622, 1046, hat),
          ],
          camera: [{ t: s.start, zoom: 1 }, { t: s.end, x: 360, y: 700, zoom: 1.04 }],
        }),
      },
      {
        light: 'dusk', lead: 0.8, gap: 0.45, hold: 1.7,
        turns: [say('guest', 'That was my third cup.', him, 160), say('host', 'The third is the blessing. Stay for supper.', her, 165)],
        draw: (s) => {
          const [mine, end] = [s.at(0) - 0.1, s.lines[1].end];
          return {
            body: [
              yard({ evening: true }),
              // The goat stays low behind the guest and then steps out beside him, so its horns never sit on his head.
              puppet(s.id('goat'), goat, { at: [880, 936], scale: 0.98, facing: -1, span: s.span, shadow: 96, phase: 0.4, keys: [{ mood: 'smug', look: [-0.6, 0] }, { t: end - 0.6, dur: 0.75, at: [556, 936], walk: true }, { t: end + 0.15, dur: 0.45, at: [458, 812], walk: true }, { t: end + 0.6, mood: 'bliss', tilt: 6 }] }),
              stool(180, 940), stool(544, 940),
              person(s.id('host'), host, { at: [180, 934], scale: 1.1, legs: 'sit', span: s.span, phase: 0.2, keys: [
                { mood: 'smug', look: [0.8, 0], turn: 0.4 }, { t: s.at(1), mood: 'soft', tilt: 6, R: [114, -98], gripR: 'open', palmR: -120 }, { t: s.at(1, 5), mood: 'happy', tilt: 0 }, { t: end + 0.5, look: [0.9, -0.2], R: [78, -8], palmR: 0, gripR: 'mitt' }] }),
              // His fingers go round the side of the cup. The cup turns back by the angle of the palm, so it stays level.
              person(s.id('guest'), guest, { at: [544, 934], scale: 1.1, legs: 'sit', span: s.span, phase: 1.1, hold: { R: el('g', { transform: 'rotate(-70) translate(-20 17) scale(1.1)' }, cup(0, 0)) }, keys: [
                { mood: 'bliss', look: [-0.6, 0], R: [22, -90], palmR: 70 }, { t: mine, mood: 'shock', look: [0.5, 0.8], R: [94, -16] }, { t: s.at(0, 3), look: [-0.8, 0], turn: -0.4, mood: 'worried' },
                { t: s.at(1, 4), mood: 'soft', tilt: -5 }, { t: end + 0.15, mood: 'happy', tilt: 0 }] }),
              coffee(2),
            ],
            camera: [{ t: s.start, x: 364, y: 700, zoom: 1.04 }, { t: end - 0.4, x: 362, y: 700, zoom: 1.04 }, { t: end + 0.6, zoom: 1 }, { t: s.end, zoom: 1 }],
          };
        },
      },
    ],
  });
  // The measured lines set the length, so the music is written last.
  return { ...made, audio: [...made.audio, ...music(made.duration)] };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [out, style] = process.argv.slice(2);
  if (out) save(out, build({ style }));
  else {
    console.error('Usage: node examples/third-cup.js <scene.json> [gondar|ligne|toy]');
    process.exitCode = 1;
  }
}
