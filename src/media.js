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
function source(cue, dir, i, installed, file) {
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
  } else input = file;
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
      // Trim before atempo, because -t would count stretched seconds. atempo keeps the pitch but drops its last
      // window, so pad the clip and trim the pad.
      ...(cue.speed
        ? ['-af', `atrim=${cue.offset || 0}:${(cue.offset || 0) + (cue.duration ?? 91)},asetpts=PTS-STARTPTS,apad=pad_dur=0.2,atempo=${cue.speed}` +
            (cue.duration ? `,atrim=0:${cue.duration / cue.speed}` : '')]
        : ['-ss', String(cue.offset || 0), '-t', String(cue.duration ?? 91)]),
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
export function sources(scene, dir) {
  let samples = 0,
    list;
  const installed = () => (list ??= voices());
  return scene.audio.map((cue, i) => {
    const file = cue.type === 'file' ? localFile(paths.audio, cue.file, 24 * 1024 * 1024) : null;
    const copy = scene.mp4Audio === 'copy' ? copyable(file, scene.duration) : null;
    const data = source(cue, dir, i, installed, file);
    if ((samples += data.length) > MASTER_RATE * 360)
      throw Error('More than 360 seconds of overlapping audio.');
    if (copy) return { cue, data: data.subarray(0, Math.round(scene.duration * MASTER_RATE)), copy };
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

function boxes(buf, from = 0) {
  const list = [];
  for (let at = from; at < buf.length; ) {
    if (list.length >= 4096) throw Error('Too many M4A boxes.');
    let size = buf.readUInt32BE(at),
      head = 8;
    if (size === 1) {
      size = Number(buf.readBigUInt64BE(at + 8));
      head = 16;
    } else if (size === 0) size = buf.length - at;
    if (size < head || size > buf.length - at) throw Error('Malformed M4A box at byte ' + at + '.');
    list.push({ type: buf.toString('latin1', at + 4, at + 8), body: buf.subarray(at + head, at + size) });
    at += size;
  }
  return list;
}
function one(list, type) {
  const found = list.filter((b) => b.type === type);
  if (found.length !== 1) throw Error('mp4Audio copy needs an M4A with one ' + type + ' box.');
  return found[0].body;
}
// Full boxes start with a version byte and flags. A table follows a 32-bit entry count.
function table(body, type) {
  const entries = boxes(body, 8);
  if (entries.length !== body.readUInt32BE(4)) throw Error('Malformed M4A ' + type + ' box.');
  return entries;
}
function clock(body) {
  return body[0] === 1
    ? [body.readUInt32BE(20), Number(body.readBigUInt64BE(24))]
    : [body.readUInt32BE(12), body.readUInt32BE(16)];
}
// Encoders prime AAC with up to a few frames and pad the last one, in samples at the track rate.
const PRIMING = 8192,
  PADDING = 2048,
  SLACK = 0.03;

function plain(input) {
  if (input.toString('latin1', 4, 8) !== 'ftyp') throw Error('mp4Audio copy needs an M4A file.');
  const top = boxes(input);
  const moov = top.findIndex((b) => b.type === 'moov'),
    mdat = top.findIndex((b) => b.type === 'mdat');
  if (moov < 0 || mdat < moov || top.some((b) => b.type === 'moof'))
    throw Error('mp4Audio copy needs an unfragmented M4A with its moov before its media data.');
  const movie = boxes(one(top, 'moov'));
  const traks = movie.filter((b) => b.type === 'trak');
  if (traks.length !== 1) throw Error('mp4Audio copy needs an M4A with one track.');
  const track = boxes(traks[0].body),
    media = boxes(one(track, 'mdia')),
    info = boxes(one(media, 'minf'));
  if (one(media, 'hdlr').toString('latin1', 8, 12) !== 'soun')
    throw Error('mp4Audio copy needs an audio track.');
  const refs = table(one(boxes(one(info, 'dinf')), 'dref'), 'dref');
  if (!refs.length || refs.some((e) => e.type !== 'url ' || !(e.body.readUInt32BE(0) & 1)))
    throw Error('mp4Audio copy needs a self-contained M4A without external data references.');
  const codecs = table(one(boxes(one(info, 'stbl')), 'stsd'), 'stsd');
  if (codecs.length !== 1 || codecs[0].type !== 'mp4a') throw Error('mp4Audio copy needs AAC audio.');
  const [rate, samples] = clock(one(media, 'mdhd'));
  if (!track.some((b) => b.type === 'edts')) return samples / rate;
  const [scale] = clock(one(movie, 'mvhd'));
  const elst = one(boxes(one(track, 'edts')), 'elst');
  const v1 = elst[0] === 1,
    size = v1 ? 20 : 12;
  if (elst.readUInt32BE(4) !== 1 || elst.length !== 8 + size)
    throw Error('mp4Audio copy needs an M4A without edits. Export the recording without cuts.');
  const span = v1 ? Number(elst.readBigUInt64BE(8)) : elst.readUInt32BE(8),
    lead = v1 ? Number(elst.readBigInt64BE(16)) : elst.readInt32BE(12),
    play = (span / scale) * rate,
    tail = samples - lead - play;
  if (elst.readInt32BE(8 + size - 4) !== 0x10000 || lead < 0 || lead > PRIMING || tail < -1 || tail >= PADDING)
    throw Error('mp4Audio copy needs an M4A without edits. Export the recording without cuts.');
  return span / scale;
}

// mp4Audio copy muxes these exact bytes, so it trusts what they contain, never the file name.
export function copyable(input, duration) {
  let seconds;
  try {
    seconds = plain(input);
  } catch (e) {
    throw e instanceof RangeError ? Error('Malformed M4A: ' + e.message) : e;
  }
  if (!Number.isFinite(seconds) || Math.abs(seconds - duration) > SLACK + 1e-9)
    throw Error(
      'mp4Audio copy needs a duration within 30 ms of the recording, ' + seconds.toFixed(3) + 's.',
    );
  const head = command(
    ffmpeg,
    [
      '-v',
      'error',
      '-protocol_whitelist',
      'pipe',
      '-format_whitelist',
      'mov',
      '-i',
      'pipe:0',
      '-map',
      '0',
      '-c',
      'copy',
      '-f',
      'framecrc',
      'pipe:1',
    ],
    input,
  ).toString();
  if (head.match(/^#codec_id \d+: .*$/gm)?.join() !== '#codec_id 0: aac' || !/^0,/m.test(head))
    throw Error('mp4Audio copy needs AAC audio.');
  return input;
}

export function spoken(tracks) {
  return tracks.flatMap(({ cue, data }, i) => {
    if (cue.type !== 'speech' && cue.type !== 'file') return [];
    const span = voiced(data, MASTER_RATE);
    if (!span)
      throw Error('Audio cue ' + i + ' at ' + cue.at + 's is silent. Check the offset, voice or file.');
    return [{ cue: i, start: cue.at + span[0], end: cue.at + span[1] }];
  });
}

// Captions keep the measured times. Results report them to the millisecond.
export const report = (spans) =>
  spans.map(({ cue, start, end }) => ({ cue, start: +start.toFixed(3), end: +end.toFixed(3) }));
