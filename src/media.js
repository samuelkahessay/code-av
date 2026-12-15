import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, realpathSync, statSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, dirname } from 'node:path';
import { signal, voiced, MASTER_RATE } from './audio.js';

const defaultHome = join(homedir(), 'Movies', 'CodeAV');
const oldHome = join(homedir(), 'Movies', 'VectorReel');
export const home = process.env.CODE_AV_HOME || process.env.VECTOR_REEL_HOME ||
  (!existsSync(defaultHome) && existsSync(oldHome) ? oldHome : defaultHome);
export const paths = Object.fromEntries(['audio', 'scenes', 'renders'].map((p) => [p, join(home, p)]));
export function setup() {
  for (const dir of Object.values(paths)) mkdirSync(dir, { recursive: true });
}
export const ffmpeg = process.env.CODE_AV_FFMPEG || process.env.VECTOR_REEL_FFMPEG || 'ffmpeg';
export function localFile(dir, name, limit) {
  if (!/^[\w][\w. -]{0,160}$/.test(name)) throw Error('Use a plain file name without directories.');
  const file = realpathSync(join(dir, name));
  if (dirname(file) !== realpathSync(dir)) throw Error('Cannot follow links outside ' + dir);
  const stat = statSync(file);
  if (!stat.isFile() || stat.size > limit)
    throw Error('Not a regular file or over ' + limit + ' bytes.');
  return readFileSync(file);
}
function command(bin, args, input) {
  const p = spawnSync(bin, args, {
    input,
    timeout: 30000,
    maxBuffer: 32 * 1024 * 1024,
    windowsHide: true,
  });
  if (p.error) throw p.error;
  if (p.status !== 0) throw Error(bin + ' failed: ' + p.stderr.toString().slice(0, 500));
  return p.stdout;
}
export function voices() {
  if (process.platform !== 'darwin') return [];
  return [
    ...new Set(
      command('/usr/bin/say', ['-v', '?'])
        .toString()
        .split('\n')
        .map((s) => s.split(/\s+[a-z]{2,3}_[A-Z]{2,3}\s+/)[0].trim())
        .filter(Boolean),
    ),
  ];
}
function source(cue, dir, i, installed) {
  if (cue.type === 'tone' || cue.type === 'noise') return signal(cue);
  let input;
  if (cue.type === 'speech') {
    if (process.platform !== 'darwin')
      throw Error('Built-in speech needs macOS. Use type file with a recording on this system.');
    const matches = installed().filter((v) => v.startsWith(cue.voice + ' ('));
    const voice = installed().includes(cue.voice) ? cue.voice : matches.length === 1 ? matches[0] : null;
    if (!voice)
      throw Error('Voice not installed or ambiguous. Check the voices command or use a file cue.');
    if (/\[\[|\]\]/.test(cue.text)) throw Error('Use plain speech without voice control commands.');
    const target = join(dir, 'voice-' + i + '.aiff');
    command(
      '/usr/bin/say',
      ['-v', voice, '-r', String(cue.rate), '-o', target, '-f', '-'],
      Buffer.from(cue.text + '\n'),
    );
    input = readFileSync(target);
  } else input = localFile(paths.audio, cue.file, 24 * 1024 * 1024);
  const pcm = command(
    ffmpeg,
    [
      '-v',
      'error',
      '-protocol_whitelist',
      'pipe',
      '-format_whitelist',
      'wav,aiff,flac,mp3,mov,ogg',
      '-i',
      'pipe:0',
      '-ss',
      String(cue.offset || 0),
      '-t',
      String(cue.duration ?? 91),
      '-map',
      '0:a:0',
      '-ac',
      '1',
      '-ar',
      String(MASTER_RATE),
      '-f',
      'f32le',
      'pipe:1',
    ],
    input,
  );
  if (!pcm.length) throw Error('Empty sound at ' + cue.at + 's. Check the offset or voice.');
  return new Float32Array(pcm.buffer, pcm.byteOffset, pcm.length / 4);
}
// Decode every cue at the master rate. Preview and export both run this; only export mixes.
export function sources(scene, dir) {
  let samples = 0,
    list;
  const installed = () => (list ??= voices());
  return scene.audio.map((cue, i) => {
    const data = source(cue, dir, i, installed);
    if ((samples += data.length) > MASTER_RATE * 360)
      throw Error('More than 360 seconds of overlapping audio.');
    const end = Math.round(cue.at * MASTER_RATE) + data.length;
    if (end > Math.round(scene.duration * MASTER_RATE) + 1)
      throw Error(
        'Audio cue ' +
          i +
          ' at ' +
          cue.at +
          's ends at ' +
          (end / MASTER_RATE).toFixed(3) +
          's. Increase duration or shorten the cue.',
      );
    return { cue, data };
  });
}

// The voiced span of each speech and file cue in scene seconds. cue is the index in audio.
export function spoken(tracks) {
  return tracks.flatMap(({ cue, data }, i) => {
    if (cue.type !== 'speech' && cue.type !== 'file') return [];
    const span = voiced(data, MASTER_RATE);
    if (!span)
      throw Error('Audio cue ' + i + ' at ' + cue.at + 's is silent. Check the offset, voice or file.');
    return [{ cue: i, start: +(cue.at + span[0]).toFixed(3), end: +(cue.at + span[1]).toFixed(3) }];
  });
}
