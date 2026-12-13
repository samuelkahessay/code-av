// Original miniature. Run this file to regenerate the editable JSON.
import { writeFileSync } from 'node:fs';
let seed = 73047;
const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 2 ** 32;
const n = (a, b) => Math.round(a + random() * (b - a));
const many = (count, fn) => Array.from({ length: count }, (_, i) => fn(i)).join('\n');
const p = (d, c, more = '') => '<path d="' + d + '" fill="' + c + '" ' + more + '/>';
const animation = (what, values, dur, more = '') =>
  '<animate attributeName="' +
  what +
  '" values="' +
  values +
  '" dur="' +
  dur +
  's" repeatCount="indefinite" ' +
  more +
  '/>';
const move = (kind, values, dur, more = '') =>
  '<animateTransform attributeName="transform" type="' +
  kind +
  '" values="' +
  values +
  '" dur="' +
  dur +
  's" repeatCount="indefinite" ' +
  more +
  '/>';
const grad = (id, colors, radial = false) =>
  '<' +
  (radial ? 'radialGradient' : 'linearGradient') +
  ' id="' +
  id +
  '" ' +
  (radial ? '' : 'x2="0" y2="1"') +
  '>' +
  colors
    .map(
      ([offset, color, opacity = 1]) =>
        '<stop offset="' + offset + '" stop-color="' + color + '" stop-opacity="' + opacity + '"/>',
    )
    .join('') +
  '</' +
  (radial ? 'radialGradient' : 'linearGradient') +
  '>';
const dark = '#0a1831',
  ink = '#101c3a',
  light = '#ffdb96';
function pine(x, y, s, c) {
  return (
    '<g transform="translate(' +
    x +
    ' ' +
    y +
    ') scale(' +
    s +
    ')">' +
    p(
      'M-2 0L0-100 2 0M0-106L-9-78 -4-80 -15-62 -8-64 -21-43 -12-46 -28-21 -13-24 -31-9 0-15 29-8 14-25 25-22 10-47 19-43 7-65 14-62 4-81 9-77Z',
      c,
    ) +
    '</g>'
  );
}
function cottage(x, y, s) {
  return (
    '<g transform="translate(' +
    x +
    ' ' +
    y +
    ') scale(' +
    s +
    ')">' +
    p('M0 0V-42L32-72 64-42V0Z', '#f3aa7a') +
    p('M64 0V-42H150V0Z', '#59415a') +
    p('M31-75H117L159-40H62Z', '#a14452') +
    p('M-8-39L31-77 69-40H60L31-66 1-39Z', '#562e48') +
    p('M90-65V-91H104V-63Z', '#50304a') +
    p('M11 0V-33H30V0M39-16V-31H53V-16M78-15V-31H94V-15M117-15V-31H133V-15', '#382c49') +
    p('M41-18V-29H51V-18M80-17V-29H92V-17M119-17V-29H131V-17', '#ffdf86') +
    p('M85-30V-17M124-30V-17', 'none', 'stroke="#77424c" stroke-width="2"') +
    '</g>'
  );
}
const stars = many(118, (i) => {
  const x = n(0, 1440),
    y = n(0, 330),
    r = (random() * 1.35 + 0.45).toFixed(1);
  return (
    '<circle cx="' +
    x +
    '" cy="' +
    y +
    '" r="' +
    r +
    '" fill="#fff6df" opacity=".55">' +
    (i % 3 ? '' : animation('opacity', '.18;.9;.18', 4, 'begin="-' + n(0, 39) / 10 + 's"')) +
    '</circle>'
  );
});
const waves = many(315, () => {
  const x = n(0, 1440),
    y = n(548, 820),
    s = (y - 510) / 280,
    l = n(6, 58) * s;
  const warm = Math.abs(x - 465) < n(30, 95);
  return (
    '<g opacity="' +
    (warm ? 0.7 : random() * 0.43 + 0.09).toFixed(2) +
    '">' +
    p(
      'M' + x + ' ' + y + 'l' + l.toFixed(1) + ' -1 9 1 -11 ' + Math.ceil(s * 2) + 'z',
      warm ? '#ffb979' : random() < 0.47 ? '#ab95a4' : '#081933',
    ) +
    move('translate', '-7 0;8 -1;-7 0', random() > 0.5 ? 8 : 4, 'begin="-' + n(0, 39) / 10 + 's"') +
    '</g>'
  );
});
const ray = many(57, (i) => {
  const w = n(6, 75),
    x = n(415, 503),
    y = 544 + i * 4;
  return (
    '<g>' +
    p('M' + x + ' ' + y + 'l' + w + ' -1 8 1 -11 2 -' + w + ' -1Z', '#ffe4aa') +
    animation('opacity', '.08;.89;.08', 2, 'begin="-' + n(0, 20) / 10 + 's"') +
    '</g>'
  );
});
const gulls = [
  [0, 0, 1.2],
  [65, -14, 0.75],
  [105, 15, 0.97],
  [142, -4, 0.58],
  [80, 40, 0.55],
]
  .map(
    ([x, y, s], i) =>
      '<g transform="translate(' +
      x +
      ' ' +
      y +
      ') scale(' +
      s +
      ')"><path d="M-17-7Q-6-7 0 0Q5-8 18-7Q5-5 0 3Q-9-4-17-7" fill="#322742">' +
      animation(
        'd',
        'M-17-7Q-6-7 0 0Q5-8 18-7Q5-5 0 3Q-9-4-17-7;M-17 5Q-6-3 0 0Q5-3 18 4Q5 0 0 3Q-9 0-17 5;M-17-7Q-6-7 0 0Q5-8 18-7Q5-5 0 3Q-9-4-17-7',
        i % 2 ? 1.6 : 2,
        'begin="-' + i * 0.26 + 's"',
      ) +
      '</path></g>',
  )
  .join('');
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1440 810">
<defs>
${grad('sky', [
  [0, '#101c42'],
  [0.34, '#374d79'],
  [0.59, '#89648a'],
  [0.815, '#ed8581'],
  [1, '#ffce8e'],
])}
${grad('sea', [
  [0, '#ed9690'],
  [0.1, '#956080'],
  [0.34, '#485586'],
  [0.64, '#233e69'],
  [1, '#0d2342'],
])}
${grad('sun', [
  [0, '#ffffde'],
  [1, '#ffcea0'],
])}
${grad(
  'halo',
  [
    [0, '#ffb88b', 0.88],
    [0.47, '#ff9c82', 0.34],
    [1, '#ff8686', 0],
  ],
  true,
)}
${grad(
  'glow',
  [
    [0, '#fff7b5', 1],
    [0.18, '#ffe798', 0.76],
    [0.55, '#ffc665', 0.18],
    [1, '#ffbe62', 0],
  ],
  true,
)}
<linearGradient id="beam"><stop offset="0" stop-color="#ffe8a3" stop-opacity="0"/><stop offset=".7" stop-color="#ffeeb8" stop-opacity=".19"/><stop offset="1" stop-color="#fff7cb" stop-opacity=".92"/></linearGradient>
<clipPath id="tower"><path d="M1085 455L1107 241H1156L1182 455Z"/></clipPath>
</defs>
<rect width="1440" height="558" fill="url(#sky)"/>
${stars}
<g transform="rotate(-21 720 110)"><path d="M0 0h130l-16 2z" fill="#fff9bf">${move('translate', '920 340;670 341;670 341', 8, 'keyTimes="0;.13;1"')}${animation('opacity', '0;1;0;0', 8, 'keyTimes="0;.04;.13;1"')}</path></g>
<circle cx="467" cy="353" r="331" fill="url(#halo)"/>
<circle cx="467" cy="353" r="106" fill="url(#sun)"/>
<g fill="#ffbe9c" opacity=".63">
<path d="M-50 336Q58 315 148 319L203 311 259 315 314 319 383 331 273 333 244 340 -50 340Z"/>
<path d="M315 375L409 368 452 370 507 376 384 377ZM500 404Q570 391 645 396L625 391 725 389 836 400 950 406 724 405 622 410Z"/>
${move('translate', '-12 0;16 0;-12 0', 8)}</g>
<path d="M0 430L100 392 160 402 198 383 254 414 306 404 403 462 457 478 512 466 611 425 655 436 735 384 771 401 803 399 821 412 917 344 998 387 1081 333 1228 397 1440 274V558H0Z" fill="#a56279"/>
<path d="M0 371L75 389 120 424 157 420 207 434 226 456 269 452 317 471 375 482 455 510 550 499 585 488 617 487 740 454 812 466 939 419 1002 452 1125 416 1338 381 1440 392V554H0Z" fill="#6b5175"/>
<path d="M0 409L72 423 132 463 196 475 231 498 321 502 391 527 493 535 528 526 563 529 677 506 769 516 881 488 1029 502 1440 445V560H0Z" fill="#42446b"/>
<path d="M0 465L164 508 224 511 280 528 361 539 444 540 530 545 610 537 703 535 748 521 876 529 962 535 1155 480 1440 497V552H0Z" fill="#282f53"/>
${many(55, () => '<rect width="3" height="2" x="' + n(100, 292) + '" y="' + n(534, 541) + '" fill="#ffc17f"/>')}
<g>${move('translate', '-180 365;366 309;770 215;1460 150', 8, 'keyTimes="0;.345;.6;1"')}${gulls}</g>
<rect y="545" width="1440" height="265" fill="url(#sea)"/>
${waves}${ray}
<path d="M0 545H870" stroke="#ffc198" stroke-width="3"/>
<g>${move('translate', '-30 0;22 0;-30 0', 8)}
<g transform="translate(594 648)"><g>${move('rotate', '-3;3;-3', 4)}
<path d="M-61-13L50-13 33 4H-39Z" fill="#111e3c"/>
<path d="M-57-11L49-11 44-8H-51Z" fill="#eb9471"/>
<path d="M1-15V-134" stroke="#1a2744" stroke-width="3"/>
<path d="M-3-125Q-45-77-48-24L-3-32Z" fill="#fff1c2"/>
<path d="M-3-32L-48-24Q-45-70-3-125Q-32-73-28-36Z" fill="#f3a478"/>
<path d="M6-111L44-25 6-29Z" fill="#f3bc93"/>
<path d="M0-132L-20-129 -1-122Z" fill="#f65950"/>
<rect x="-20" y="-23" width="39" height="11" rx="3" fill="#362b48"/>
<rect x="-15" y="-20" width="8" height="4" fill="#ffce78"/>
<circle cx="-10" cy="-18" r="18" fill="url(#glow)" opacity=".65"/>
</g><path d="M-72 5H77L11 8 -19 6ZM-28 10H31L-5 13Z" fill="#dec6be" opacity=".68"/></g></g>
<path d="M680 630L703 608 785 586 815 537 921 484 987 467 1120 440 1326 454 1440 412V810H1069L1001 736 948 716 944 673 871 659 794 625Z" fill="#111d3b"/>
<path d="M690 625L769 592 828 538 889 508 995 472 1082 462 1220 452 1298 477 1440 424V495L1243 502 1129 487 1061 506 974 502 882 553 812 563 776 607Z" fill="#673950"/>
<path d="M739 608L785 580 827 534 928 482 998 462 1082 451 1216 445 1324 458 1440 413V450L1321 471 1220 456 1063 463 1001 480 904 505 824 548Z" fill="#c36b62"/>
<path d="M813 563L928 517 907 547 847 578 829 602 778 620ZM867 633L904 582 991 544 942 596 949 629 988 647 919 643ZM1069 512L1165 496 1223 532 1140 528 1089 591 1037 620Z" fill="#263358"/>
${many(19, (i) => pine(1209 + i * 15, n(418, 457), n(42, 133) / 100, i % 3 ? '#1f2443' : '#372c49'))}
${many(7, (i) => pine(945 + i * 17, n(456, 481), n(22, 50) / 100, '#292341'))}
<g clip-path="url(#tower)">
<rect x="1083" y="238" width="105" height="250" fill="#ffdfac"/>
<path d="M1087 308L1171 298 1175 358 1084 371Z" fill="#dc5444"/>
<path d="M1128 240L1128 469H1194V240Z" fill="#472944" opacity=".38"/>
<path d="M1146 240L1156 470H1194V240Z" fill="#283252" opacity=".72"/>
<path d="M1081 243H1180L1095 267Z" fill="#3a2443" opacity=".42"/>
${many(49, () => '<rect x="' + n(1098, 1168) + '" y="' + n(270, 441) + '" width="' + n(3, 10) + '" height="3" fill="#632943" opacity=".24"/>')}
</g>
<path d="M1118 453V421Q1127 406 1136 421V453M1124 397V379H1133V397M1125 340V322H1133V340M1126 292V274H1133V292Z" fill="#352643"/>
<path d="M1127 289V276H1131V289M1126 336V324H1130V336" fill="#ffd67b"/>
<path d="M1089 233H1173L1157 250H1105Z" fill="#221f3a"/>
<path d="M1090 233V218H1173V233M1102 218V233M1160 218V233" fill="none" stroke="#231d37" stroke-width="3"/>
<path d="M1110 185H1152V231H1110Z" fill="#27243d"/>
<path d="M1114 191H1148V222H1114Z" fill="#ffc469"/>
<path d="M1102 185L1131 163 1160 185V189H1102Z" fill="#ed6351"/>
<path d="M1131 163L1159 184 1137 184ZM1102 185H1160V189H1102Z" fill="#482741"/>
<path d="M1131 170V142" stroke="#161c35" stroke-width="3"/>
<circle cx="1131" cy="159" r="5" fill="#f89252"/>
<g>${move('rotate', '-5 1131 205;6 1131 205;-5 1131 205', 8, 'calcMode="spline" keyTimes="0;.5;1" keySplines=".4 0 .6 1;.4 0 .6 1"')}
<path d="M1131 198L-100 45V388L1131 212Z" fill="url(#beam)"/>
<path d="M1131 201L50 165 1128 205Z" fill="url(#beam)"/>
</g>
<circle cx="1131" cy="205" r="92" fill="url(#glow)">${animation('opacity', '.8;1;.8', 4)}</circle>
<circle cx="1131" cy="205" r="12" fill="#fffbd3"/>
<path d="M1112 190V230M1150 190V230" stroke="#39253d" stroke-width="3"/>
${cottage(1009, 470, 0.66)}${cottage(1156, 458, 0.79)}
<path d="M928 494Q1060 438 1210 451L1300 442 1440 393V474L1233 481 1139 462 1040 471Z" fill="#1b223f"/>
${many(12, (i) => pine(1256 + i * 18, 479 + n(0, 51), n(67, 172) / 100, dark))}
<path d="M0 630L110 662 182 707 287 725 368 770 479 797 580 810H0ZM850 810L981 751 1131 727 1235 657 1289 597 1440 553V810Z" fill="#09172e"/>
${many(15, (i) => pine(i * 18, 678 + i * 7, ((1 - i / 21) * n(90, 221)) / 100, '#09172e'))}
${many(17, (i) => pine(1110 + i * 22, 762 - i * 9, ((1 + i / 8) * n(40, 100)) / 100, '#09172e'))}
</svg>`;
// Slowly pulsing dyads, distant wash and a glissando. All sound is synthesized.
const audio = [{ type: 'noise', duration: 8, smooth: 0.982, volume: 0.3, attack: 1.1, release: 1.4 }];
for (const [i, hz] of [146.83, 220, 293.66, 329.63, 440, 587.33, 493.88, 369.99, 293.66].entries()) {
  const at = i * 0.78;
  audio.push({
    type: 'tone',
    hz,
    at,
    volume: i < 2 ? 0.085 : 0.105,
    attack: 0.08,
    release: 1.55,
    duration: Math.min(2.6, 8 - at),
  });
  audio.push({
    type: 'tone',
    hz: hz * 2.004,
    at,
    volume: 0.022,
    attack: 0.03,
    release: 0.75,
    duration: 1.02,
  });
}
writeFileSync(
  new URL('./blue-hour.json', import.meta.url),
  JSON.stringify({ title: 'Blue Hour', duration: 8, fps: 24, svg, audio }, null, 2) + '\n',
);
