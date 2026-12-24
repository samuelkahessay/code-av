import { chromium } from 'playwright-core';
import { existsSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { join, basename } from 'node:path';
import { tmpdir } from 'node:os';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { esc, parseScene, resolveCaptions, subtitles } from './scene.js';
import { ffmpeg, paths, report, setup, sources, spoken as measure } from './media.js';
import { bindActions, lessonSvg, resolveLesson } from './lesson.js';
import { makeSvg } from './document.js';
import { mix, wav, MASTER_RATE } from './audio.js';

export async function browser() {
  // Chromium paints a page in tiles and runs a filter again for every tile it crosses. One tile per frame avoids that.
  // Partial raster paints over parts of an earlier frame, which ties a frame more closely to what the page showed before.
  const paint = ['--default-tile-width=2048', '--default-tile-height=2048', '--disable-partial-raster'];
  const args = { headless: true, chromiumSandbox: true, timeout: 15000, args: paint };
  const executable = process.env.CODE_AV_CHROMIUM || process.env.VECTOR_REEL_CHROMIUM;
  if (executable) args.executablePath = executable;
  try {
    return await chromium.launch(args);
  } catch (err) {
    const brave = '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser';
    if (args.executablePath || !existsSync(brave)) throw err;
    return chromium.launch({ ...args, executablePath: brave });
  }
}

export async function doctor() {
  const result = spawnSync(ffmpeg, ['-hide_banner', '-encoders'], { encoding: 'utf8', timeout: 6000 });
  if (result.error || !result.stdout?.includes('libx264') || !result.stdout.includes(' aac '))
    throw Error('Install FFmpeg with libx264 and AAC support.');
  const engine = await browser();
  try {
    return {
      node: process.version,
      chromium: engine.version(),
      ffmpeg: 'H.264, AAC',
      speech: process.platform === 'darwin' ? 'macOS say' : 'use a file cue',
      ...paths,
    };
  } finally {
    await engine.close();
  }
}

// No HTTP server. The browser is isolated and receives one in-memory XML response.
export async function canvas(engine, svg, w, h, interactive = false, policy = '') {
  const page = await engine.newPage({
    viewport: { width: w, height: h },
    offline: true,
    serviceWorkers: 'block',
  });
  const url = 'https://reel.invalid/scene.svg';
  await page.route('**/*', (route) =>
    route.request().url() === url
      ? route.fulfill({
          contentType: 'image/svg+xml; charset=utf-8',
          body: svg,
          headers: {
            'Content-Security-Policy':
              "default-src 'none'; style-src 'unsafe-inline'; script-src " +
              (interactive ? "'unsafe-inline'" : "'none'") +
              policy,
          },
        })
      : route.abort(),
  );
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  // The clock of an SVG starts at the load event and runs until it is paused, for longer on a busy computer. Frames before
  // that point are then drawn after a seek backwards and come out a shade different. Paused here, it never runs.
  await page.addInitScript(() =>
    addEventListener('DOMContentLoaded', () => {
      const root = document.documentElement;
      if (root.localName === 'svg' && !root.querySelector('script')) root.pauseAnimations();
    }),
  );
  await page.goto(url, { waitUntil: 'load', timeout: 10000 });
  const sizes = await page.evaluate(async () => {
    const root = document.documentElement;
    if (root.localName !== 'svg' || document.querySelector('parsererror'))
      throw Error('Invalid SVG document.');
    if (!root.querySelector('script')) {
      root.pauseAnimations();
      root.setCurrentTime(0);
    }
    await document.fonts.ready;
    return Array.from(root.querySelectorAll('[data-caption-width]'), (el) => {
      const max = +el.getAttribute('data-caption-width'),
        size = +el.getAttribute('font-size');
      return Math.min(size, Math.floor((size * max) / Math.max(1, el.getComputedTextLength())));
    });
  });
  if (errors.length) throw Error(errors.join('; ').slice(0, 800));
  return { page, sizes, errors };
}

// setCurrentTime takes a 32-bit float. One that rounds below the time lands before anything that begins on it.
const float = new Float32Array(1),
  bits = new Uint32Array(float.buffer);
function seekable(time) {
  float[0] = time;
  if (float[0] < time) bits[0]++;
  return float[0];
}

// Shows one moment and waits until it is painted. The second callback runs after the paint that follows the first. A
// capture that comes sooner races the page and sometimes gets edges that a repaint would change.
const seek = (page, time) =>
  page.evaluate(
    (t) =>
      new Promise((painted) => {
        document.documentElement.setCurrentTime(t);
        requestAnimationFrame(() => requestAnimationFrame(painted));
      }),
    seekable(time),
  );

export async function frame(page, time) {
  await seek(page, time);
  return page.screenshot({ type: 'png', omitBackground: true, timeout: 12000 });
}

// An export draws frames on several pages at once. The number is fixed, because a page can draw a frame a shade
// differently after other frames. Another number gives another MP4, though just as repeatable.
const pagesPerMovie = 4;

export const inlineBytes = 3e6;
const gap = 6;

function grid(n, w, h) {
  let best;
  for (let cols = 1; cols <= n; cols++) {
    const rows = Math.ceil(n / cols);
    if (Math.ceil(n / rows) !== cols) continue;
    const miss = Math.abs(Math.log((cols * w) / (rows * h) / (4 / 3)));
    if (!best || miss < best.miss) best = { cols, rows, miss };
  }
  return best;
}

// The sheet is its own document: tiles are images and labels sit in sheet coordinates,
// so nothing in the scene can move, hide or restyle a label.
function sheetSvg(shots, times, cols, rows, w, h) {
  const size = 0.06 * Math.min(w, h);
  const tiles = shots.map((data, i) => {
    const x = gap + (i % cols) * (w + gap),
      y = gap + Math.floor(i / cols) * (h + gap);
    return (
      `<svg x="${x}" y="${y}" width="${w}" height="${h}">` +
      `<image width="${w}" height="${h}" preserveAspectRatio="none" href="data:image/png;base64,${data}"/>` +
      `<rect x="${size * 0.4}" y="${size * 0.4}" height="${size * 1.5}" rx="${size * 0.3}" fill="#0b0b10" fill-opacity=".78"/>` +
      `<text x="${size * 0.9}" y="${size * 1.15}" font-size="${size}" font-family="system-ui, sans-serif" font-weight="600" dominant-baseline="central" fill="#f4f4f6">${+times[i].toFixed(6)} s</text>` +
      '</svg>'
    );
  });
  const W = cols * w + (cols + 1) * gap,
    H = rows * h + (rows + 1) * gap;
  return {
    W,
    H,
    svg:
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">` +
      `<rect width="${W}" height="${H}" fill="#16161c"/>` +
      tiles.join('') +
      '</svg>',
  };
}

// Frames are composited over black, as in the MP4.
async function sheet(engine, page, art, times) {
  const { cols, rows } = grid(times.length, art.w, art.h);
  let w = Math.min(art.w, Math.floor((1920 - gap * (cols + 1)) / cols));
  const session = await page.context().newCDPSession(page);
  await session.send('Emulation.setDefaultBackgroundColorOverride', {
    color: { r: 0, g: 0, b: 0, a: 1 },
  });
  const captured = new Map();
  for (const t of times) {
    if (captured.has(t)) continue;
    await seek(page, t);
    const { data } = await session.send('Page.captureScreenshot', {
      format: 'png',
      clip: { x: 0, y: 0, width: art.w, height: art.h, scale: w / art.w },
    });
    captured.set(t, data);
  }
  const shots = times.map((t) => captured.get(t));
  await session.send('Emulation.setDefaultBackgroundColorOverride', {});
  await session.detach();
  for (;;) {
    const { W, H, svg } = sheetSvg(shots, times, cols, rows, w, Math.round((w * art.h) / art.w));
    const { page: board } = await canvas(engine, svg, W, H, false, '; img-src data:');
    try {
      await board.evaluate(async () => {
        await Promise.all(Array.from(document.querySelectorAll('image'), (image) => image.decode()));
        for (const text of document.querySelectorAll('text'))
          text.previousElementSibling.setAttribute(
            'width',
            text.getComputedTextLength() + +text.getAttribute('font-size'),
          );
      });
      const png = await board.screenshot({ type: 'png', timeout: 12000 });
      if (png.length < inlineBytes) return png;
    } finally {
      await board.close();
    }
    w = Math.floor(w * 0.8);
    if (w < 32) throw Error('Contact sheet too detailed to inline. Use fewer frames.');
  }
}

async function movie(pages, scene, files, progress, copy) {
  // Capture each exact SVG time. Chromium's fast PNG setting avoids a second costly deflate pass.
  const sessions = await Promise.all(pages.map((page) => page.context().newCDPSession(page)));
  for (const session of sessions)
    await session.send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 1 } });
  const shoot = async (i) => {
    const at = i % pages.length;
    await seek(pages[at], i / scene.fps);
    const { data } = await sessions[at].send('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true });
    return Buffer.from(data, 'base64');
  };
  const args = [
    '-y',
    '-v',
    'error',
    '-f',
    'image2pipe',
    '-framerate',
    String(scene.fps),
    '-c:v',
    'png',
    '-i',
    'pipe:0',
  ];
  // The copied recording arrives on its own pipe, so FFmpeg reads the checked bytes and nothing else.
  if (copy)
    args.push(
      '-protocol_whitelist',
      'pipe',
      '-format_whitelist',
      'mov',
      '-i',
      'pipe:3',
      '-map',
      '0:v',
      '-map',
      '1:a:0',
      '-map_chapters',
      '-1',
      '-c:a',
      'copy',
    );
  else if (files.wav)
    args.push(
      '-i',
      files.wav,
      '-map',
      '0:v',
      '-map',
      '1:a',
      '-c:a',
      'aac',
      '-b:a',
      '128k',
      '-ar',
      '48000',
    );
  args.push(
    '-vf',
    'scale=out_color_matrix=bt709,format=yuv420p',
    '-c:v',
    'libx264',
    '-threads',
    '4',
    '-preset',
    'fast',
    '-crf',
    '16',
    '-color_primaries',
    'bt709',
    '-colorspace',
    'bt709',
    '-color_trc',
    'bt709',
    '-movflags',
    '+faststart',
    '-metadata',
    'title=' + scene.title,
    files.mp4,
  );
  const child = spawn(ffmpeg, args, {
    stdio: ['pipe', 'ignore', 'pipe', ...(copy ? ['pipe'] : [])],
    windowsHide: true,
  });
  const done = once(child, 'close').catch((e) => [1, e]);
  let stderr = '',
    pipeError;
  child.stderr.on('data', (buf) => {
    if (stderr.length < 1200) stderr += buf;
  });
  for (const pipe of [child.stdin, child.stdio[3]])
    pipe?.on('error', (err) => {
      pipeError = err;
    });
  child.stdio[3]?.end(copy);
  const count = Math.ceil(scene.duration * scene.fps - 1e-8);
  // Every page works on its own next frame while the frames are written in order.
  const next = [];
  const start = (i) => {
    if (i >= count) return;
    next[i % pages.length] = shoot(i);
    next[i % pages.length].catch(() => {});
  };
  try {
    pages.forEach((_, i) => start(i));
    for (let i = 0; i < count; i++) {
      if (pipeError || child.exitCode !== null) throw Error(stderr || 'FFmpeg stopped early.');
      const png = await next[i % pages.length];
      start(i + pages.length);
      if (!child.stdin.write(png)) await once(child.stdin, 'drain');
      if (progress && i % scene.fps === 0) await progress(i, count);
    }
    child.stdin.end();
    const [code, error] = await done;
    if (code !== 0) throw Error(stderr || error?.message || 'FFmpeg failed.');
  } finally {
    if (child.exitCode === null) child.kill();
  }
}

function previewTimes(mode, duration, frames, times) {
  if (frames !== undefined && times !== undefined) throw Error('Choose sheet frames or times, not both.');
  if (frames !== undefined && (!Number.isInteger(frames) || frames < 1 || frames > 16))
    throw Error('Choose a whole number of sheet frames from 1 to 16.');
  if (times === undefined && (frames === undefined || frames === 1)) return;
  if (mode !== 'preview') throw Error('Contact sheets need preview mode.');
  if (!duration)
    throw Error('A still has one frame. Add a duration for a contact sheet, or omit frames and times.');
  if (times === undefined)
    return Array.from({ length: frames }, (_, i) => +(((i + 0.5) * duration) / frames).toFixed(3));
  const message = 'Choose 2 to 16 sheet times in seconds, from 0 to before the duration.';
  if (!Array.isArray(times) || times.length < 2 || times.length > 16) throw Error(message);
  const selected = [...times];
  if (selected.some((t) => !Number.isFinite(t) || t < 0 || t >= duration)) throw Error(message);
  return selected;
}

export async function render(input, { mode = 'export', time = 0, frames, times, progress } = {}) {
  const { scene, art } = parseScene(input);
  if (!['check', 'preview', 'export'].includes(mode)) throw Error('Use check, preview or export.');
  if (!Number.isFinite(time) || time < 0 || (scene.duration ? time >= scene.duration : time !== 0))
    throw Error('Choose a frame time inside the timeline.');
  const sheetTimes = previewTimes(mode, scene.duration, frames, times);
  const summary = {
    title: scene.title,
    width: art.w,
    height: art.h,
    duration: scene.duration ?? 0,
    fps: scene.fps,
    audioCues: scene.audio.length,
    captions: scene.lesson?.lines.length ?? scene.captions.length + scene.audio.filter((a) => a.caption).length,
  };
  if (mode === 'check') return summary;
  setup();
  const tmp = mkdtempSync(join(tmpdir(), 'code-av-'));
  const slug =
    scene.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .slice(0, 42)
      .replace(/^-|-$/g, '') || 'scene';
  const dir = mkdtempSync(join(paths.renders, slug + '-'));
  let engine;
  try {
    const files = {
      source: join(dir, 'scene.json'),
      svg: join(dir, 'scene.svg'),
      png: join(dir, 'frame.png'),
    };
    const tracks = sources(scene, tmp),
      spoken = measure(tracks);
    const captions = resolveCaptions(scene, spoken),
      shown = { scene: { ...scene, captions }, art };
    const { master, track } =
      mode === 'export' && tracks.length ? mix(scene.duration, tracks, scene.audioProfile) : {};
    engine = await browser();
    const lines = scene.lesson && resolveLesson(scene, tracks, spoken);
    if (lines) {
      bindActions(art, lines, scene.duration);
      const probe =
        scene.lesson.panel === false ? null : await canvas(engine, makeSvg(shown, null, false), art.w, art.h);
      art.body += await lessonSvg(probe?.page, lines, art, tracks, esc);
      await probe?.page.close();
      files.timings = join(dir, 'timings.json');
      const timings = lines.map(({ start, end, words, times }) => ({
        start, end, words: words.map((w) => w.text), times,
      }));
      writeFileSync(files.timings, JSON.stringify(timings, null, 2) + '\n');
    }
    const stage = async () => {
      const made = await canvas(engine, makeSvg(shown, null, false), art.w, art.h);
      if (made.sizes.some((n) => n < Math.min(art.w * 0.033, art.h * 0.034)))
        throw Error('Caption too long to read. Split the line into shorter timed cues.');
      await made.page.evaluate(
        (sizes) =>
          document
            .querySelectorAll('[data-caption-width]')
            .forEach((el, i) => el.setAttribute('font-size', sizes[i])),
        made.sizes,
      );
      return made;
    };
    const { page, sizes, errors } = await stage();
    let index = 0;
    const svg = makeSvg(shown, track).replace(
      /(data-caption-width="[^"]+"[^>]*font-size=")[^"]+"/g,
      (_, pre) => pre + sizes[index++] + '"',
    );
    writeFileSync(files.svg, svg);
    writeFileSync(files.source, JSON.stringify(scene, null, 2) + '\n');
    writeFileSync(files.png, await frame(page, time));
    if (sheetTimes) {
      files.sheet = join(dir, 'sheet.png');
      writeFileSync(files.sheet, await sheet(engine, page, art, sheetTimes));
    }
    if (lines || captions.length) {
      files.srt = join(dir, 'captions.srt');
      writeFileSync(files.srt, subtitles(lines ?? captions));
    }
    if (master) {
      files.wav = join(dir, 'sound.wav');
      writeFileSync(files.wav, wav(master, MASTER_RATE));
    }
    if (mode === 'export' && scene.duration) {
      files.mp4 = join(dir, 'movie.mp4');
      const others = await Promise.all(Array.from({ length: pagesPerMovie - 1 }, stage));
      await movie([page, ...others.map((made) => made.page)], scene, files, progress, tracks[0]?.copy);
      errors.push(...others.flatMap((made) => made.errors));
    }
    if (errors.length) throw Error(errors.join('; ').slice(0, 800));
    return { ...summary, id: basename(dir), mode, time, files, sheetTimes, spoken: report(spoken) };
  } catch (e) {
    rmSync(dir, { recursive: true, force: true });
    throw e;
  } finally {
    rmSync(tmp, { recursive: true, force: true });
    await engine?.close();
  }
}
