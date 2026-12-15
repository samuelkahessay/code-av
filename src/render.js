import { chromium } from 'playwright-core';
import { existsSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { join, basename } from 'node:path';
import { tmpdir } from 'node:os';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { parseScene, subtitles } from './scene.js';
import { ffmpeg, paths, setup, score } from './media.js';
import { makeSvg } from './document.js';
import { wav, MASTER_RATE } from './audio.js';

export async function browser() {
  const args = { headless: true, chromiumSandbox: true, timeout: 15000 };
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
export async function canvas(engine, svg, w, h, interactive = false) {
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
              (interactive ? "'unsafe-inline'" : "'none'"),
          },
        })
      : route.abort(),
  );
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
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

export async function frame(page, time) {
  await page.evaluate((t) => {
    const svg = document.documentElement;
    svg.pauseAnimations();
    svg.setCurrentTime(t);
    svg.getBoundingClientRect();
  }, time);
  return page.screenshot({ type: 'png', omitBackground: true, timeout: 12000 });
}

async function movie(page, scene, files, progress) {
  // Capture each exact SVG time. Chromium's fast PNG setting avoids a second costly deflate pass.
  const session = await page.context().newCDPSession(page);
  await session.send('Emulation.setDefaultBackgroundColorOverride', {
    color: { r: 0, g: 0, b: 0, a: 1 },
  });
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
  if (files.wav)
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
  const child = spawn(ffmpeg, args, { stdio: ['pipe', 'ignore', 'pipe'], windowsHide: true });
  const done = once(child, 'close').catch((e) => [1, e]);
  let stderr = '',
    pipeError;
  child.stderr.on('data', (buf) => {
    if (stderr.length < 1200) stderr += buf;
  });
  child.stdin.on('error', (err) => {
    pipeError = err;
  });
  const count = Math.ceil(scene.duration * scene.fps - 1e-8);
  try {
    for (let i = 0; i < count; i++) {
      if (pipeError || child.exitCode !== null) throw Error(stderr || 'FFmpeg stopped early.');
      await page.evaluate((t) => document.documentElement.setCurrentTime(t), i / scene.fps);
      const { data } = await session.send('Page.captureScreenshot', {
        format: 'png',
        optimizeForSpeed: true,
      });
      const png = Buffer.from(data, 'base64');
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

export async function render(input, { mode = 'export', time = 0, progress } = {}) {
  const parsed = parseScene(input);
  const { scene, art } = parsed;
  if (!['check', 'preview', 'export'].includes(mode)) throw Error('Use check, preview or export.');
  if (!Number.isFinite(time) || time < 0 || (scene.duration ? time >= scene.duration : time !== 0))
    throw Error('Choose a frame time inside the timeline.');
  const summary = {
    title: scene.title,
    width: art.w,
    height: art.h,
    duration: scene.duration ?? 0,
    fps: scene.fps,
    audioCues: scene.audio.length,
    captions: scene.captions.length,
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
    const { master, track } = mode === 'export' ? score(scene, tmp) : {};
    engine = await browser();
    const { page, sizes, errors } = await canvas(engine, makeSvg(parsed, null, false), art.w, art.h);
    if (sizes.some((n) => n < Math.min(art.w * 0.033, art.h * 0.034)))
      throw Error('Caption too long to read. Split the line into shorter timed cues.');
    await page.evaluate(
      (sizes) =>
        document
          .querySelectorAll('[data-caption-width]')
          .forEach((el, i) => el.setAttribute('font-size', sizes[i])),
      sizes,
    );
    let index = 0;
    const svg = makeSvg(parsed, track).replace(
      /(data-caption-width="[^"]+"[^>]*font-size=")[^"]+"/g,
      (_, pre) => pre + sizes[index++] + '"',
    );
    writeFileSync(files.svg, svg);
    writeFileSync(files.source, JSON.stringify(scene, null, 2) + '\n');
    writeFileSync(files.png, await frame(page, time));
    if (scene.captions.length) {
      files.srt = join(dir, 'captions.srt');
      writeFileSync(files.srt, subtitles(scene.captions));
    }
    if (master) {
      files.wav = join(dir, 'sound.wav');
      writeFileSync(files.wav, wav(master, MASTER_RATE));
    }
    if (mode === 'export' && scene.duration) {
      files.mp4 = join(dir, 'movie.mp4');
      await movie(page, scene, files, progress);
    }
    if (errors.length) throw Error(errors.join('; ').slice(0, 800));
    return { ...summary, id: basename(dir), mode, time, files };
  } catch (e) {
    rmSync(dir, { recursive: true, force: true });
    throw e;
  } finally {
    rmSync(tmp, { recursive: true, force: true });
    await engine?.close();
  }
}
