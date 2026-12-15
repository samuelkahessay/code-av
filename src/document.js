import { basis, decode } from './audio.js';
import { esc } from './scene.js';

function player(duration) {
  const root = document.documentElement;
  const ns = 'urn:code-av:v1';
  const audio = root.getElementsByTagNameNS(ns, 'audio')[0];
  let ctx,
    buffer,
    active,
    origin = 0,
    offset = 0,
    playing = false,
    started = false;
  const end = Math.max(0, duration - 0.0001);
  function prepare() {
    if (!audio || ctx) return;
    ctx = new AudioContext();
    const bands = Array.from(audio.getElementsByTagNameNS(ns, 'band'), (b) => ({
      from: +b.getAttribute('from'),
      end: +b.getAttribute('end'),
      knots: b
        .getAttribute('knots')
        .split(' ')
        .map((v) => v.split(':').map(Number)),
    }));
    const groups = Array.from(audio.getElementsByTagNameNS(ns, 'group'), (g) => ({
      gainDb: +g.getAttribute('gainDb'),
      frames: Array.from(g.children, (f) => ({
        at: +f.getAttribute('at'),
        gainOffsetDb: +f.getAttribute('gainOffsetDb'),
        bins: f.getAttribute('bins'),
      })),
    }));
    const samples = +audio.getAttribute('samples'),
      profile = audio.getAttribute('profile');
    buffer = ctx.createBuffer(1, samples, 16000);
    buffer.copyToChannel(decode({ samples, profile, groups, bands }, basis()), 0);
  }
  function time() {
    return ctx ? ctx.currentTime : performance.now() / 1000;
  }
  function stop() {
    playing = false;
    if (active) {
      active.stop();
      active.disconnect();
      active = null;
    }
    root.pauseAnimations();
  }
  function seek(t, play) {
    stop();
    offset = Math.min(end, Math.max(0, t));
    root.setCurrentTime(offset);
    if (!play) return;
    if (ctx) {
      ctx.resume();
      active = ctx.createBufferSource();
      active.buffer = buffer;
      active.connect(ctx.destination);
      active.start(0, offset);
    }
    playing = true;
    origin = time();
  }
  function toggle() {
    prepare();
    const t = root.getCurrentTime();
    seek(!started || t >= end - 0.001 ? 0 : t, !playing);
    started = true;
  }
  root.addEventListener('click', toggle);
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space' || e.code === 'Enter') {
      e.preventDefault();
      toggle();
    }
    if (e.code === 'KeyR') {
      prepare();
      started = true;
      seek(0, true);
    }
    if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
      e.preventDefault();
      prepare();
      started = true;
      seek(root.getCurrentTime() + (e.code === 'ArrowLeft' ? -1 : 1), playing);
    }
  });
  // Before the first gesture the SVG plays visually, muted. On click, restart with sound.
  function tick() {
    if (playing) {
      const pos = offset + time() - origin;
      root.setCurrentTime(Math.min(end, pos));
      if (pos >= end) stop();
    } else if (!started && root.getCurrentTime() >= duration) {
      root.pauseAnimations();
      root.setCurrentTime(end);
    }
    if (!root.animationsPaused() || playing) requestAnimationFrame(tick);
    else frame = null;
  }
  let frame = requestAnimationFrame(tick);
  function wake() {
    if (frame === null) frame = requestAnimationFrame(tick);
  }
  root.addEventListener('click', wake);
  window.addEventListener('keydown', wake);
}

function metadata(track) {
  const bands = track.bands.map(
    (b) =>
      '<vr:band from="' +
      b.from +
      '" end="' +
      b.end +
      '" knots="' +
      b.knots.map((p) => p.join(':')).join(' ') +
      '"/>',
  );
  const groups = track.groups.map((g) => {
    const rows = g.frames.map(
      (f) =>
        '<vr:cosine at="' + f.at + '" gainOffsetDb="' + f.gainOffsetDb + '" bins="' + f.bins + '"/>',
    );
    return '<vr:group gainDb="' + g.gainDb + '">\n' + rows.join('\n') + '\n</vr:group>';
  });
  return (
    '<metadata><vr:audio xmlns:vr="urn:code-av:v1" sampleRate="16000" hop="512" profile="' +
    track.profile +
    '" samples="' +
    track.samples +
    '">\n' +
    bands.concat(groups).join('\n') +
    '\n</vr:audio></metadata>'
  );
}

function caption(c, w, h) {
  const size = Math.min(w * 0.066, h * 0.068),
    height = size * (c.translation ? 3 : 1.95);
  const top = h * 0.91 - height;
  const line = (text, y, s, color, weight) =>
    '<text data-caption-width="' +
    w * 0.84 +
    '" x="' +
    w / 2 +
    '" y="' +
    y +
    '" font-size="' +
    s +
    '" font-weight="' +
    weight +
    '" fill="' +
    color +
    '">' +
    esc(text) +
    '</text>';
  return (
    '<g opacity="0" text-anchor="middle" font-family="Avenir Next,Segoe UI,Arial,sans-serif">' +
    '<set attributeName="opacity" to="1" begin="' +
    c.start +
    's" dur="' +
    (c.end - c.start).toFixed(5) +
    's"/>' +
    '<rect x="' +
    w * 0.05 +
    '" y="' +
    top +
    '" width="' +
    w * 0.9 +
    '" height="' +
    height +
    '" rx="' +
    size * 0.45 +
    '" fill="#080e1c" fill-opacity=".84"/>' +
    line(c.text, top + size * 1.29, size, '#fff9eb', 650) +
    (c.translation ? line(c.translation, top + size * 2.43, size * 0.73, '#ffda90', 500) : '') +
    '</g>'
  );
}

export function makeSvg({ scene, art }, track, interactive = true) {
  const { w, h } = art;
  const lines = ['<svg ' + art.head + '>', '<title>' + esc(scene.title) + '</title>'];
  if (scene.background) lines.push('<rect width="100%" height="100%" fill="' + scene.background + '"/>');
  lines.push(art.body, ...scene.captions.map((c) => caption(c, w, h)));
  if (interactive && scene.duration) {
    lines.push(
      '<desc>Click to play from the start with sound, then click to pause or resume. R restarts. Arrows seek.</desc>',
    );
    if (track) lines.push(metadata(track));
    lines.push(
      '<script><![CDATA[(()=>{' +
        (track ? basis.toString() + '\n' + decode.toString() : '') +
        '\n(' +
        player.toString() +
        ')(' +
        scene.duration +
        ');})();]]></script>',
    );
  }
  lines.push('</svg>');
  return lines.join('\n');
}
