import { DOMParser, XMLSerializer } from '@xmldom/xmldom';
import { z } from 'zod';
import { lessonSchema, checkLesson } from './lesson.js';
import { findCopies } from './relight-copies.js';

const sec = z.number().min(0).max(90);
const span = z.number().positive().max(90);
const line = z
  .string()
  .trim()
  .min(1)
  .max(180)
  .regex(/^[^\r\n]+$/);
const cue = { at: sec.default(0), volume: z.number().positive().max(2).default(0.75) };
const caption = (text) => z.strictObject({ text, translation: line.optional() }).optional();
const env = { ...cue, duration: span, attack: span.default(0.025), release: span.default(0.16) };
const frequency = z.number().min(25).max(7400);
const hex = z.string().regex(/^#[a-f\d]{6}$/i);
const schema = z.strictObject({
  title: z.string().trim().min(1).max(140).default('Untitled'),
  svg: z.string().max(600000),
  duration: span.optional(),
  fps: z.number().int().min(1).max(60).default(30),
  background: hex.optional(),
  audioProfile: z.enum(['q9', 'q31']).default('q31'),
  lesson: lessonSchema.optional(),
  mp4Audio: z.enum(['mix', 'copy']).optional(),
  captions: z
    .array(
      z.strictObject({
        start: sec,
        end: span,
        text: line,
        translation: line.optional(),
      }),
    )
    .max(160)
    .default([]),
  audio: z
    .array(
      z.discriminatedUnion('type', [
        z.strictObject({ type: z.literal('tone'), ...env, hz: frequency, toHz: frequency.optional() }),
        z.strictObject({
          type: z.literal('noise'),
          ...env,
          smooth: z.number().min(0).max(0.999).default(0.7),
        }),
        z.strictObject({
          type: z.literal('speech'),
          ...cue,
          text: z.string().trim().min(1).max(1200),
          voice: z
            .string()
            .regex(/^[\p{L}\d][\p{L}\d .()_-]{0,65}$/u)
            .default('Samantha'),
          rate: z.number().int().min(70).max(360).default(170),
          caption: caption(line.optional()),
        }),
        z.strictObject({
          type: z.literal('file'),
          ...cue,
          file: z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9 ._-]{0,124}\.(wav|mp3|m4a|flac|aiff?|ogg)$/i),
          offset: sec.default(0),
          duration: span.optional(),
          speed: z.number().min(0.5).max(1.5).optional(),
          caption: caption(line),
        }),
      ]),
    )
    .max(200)
    .default([]),
});
const SVG = 'http://www.w3.org/2000/svg';
const tags = new Set(
  (
    'svg title desc defs g path rect circle ellipse line polyline polygon text textPath tspan use symbol ' +
    'radialGradient linearGradient stop clipPath mask pattern marker filter feGaussianBlur feOffset feMerge feMergeNode ' +
    'feDropShadow feColorMatrix feFlood feBlend feComposite feTurbulence feDisplacementMap feDiffuseLighting feSpecularLighting ' +
    'feDistantLight fePointLight feSpotLight feMorphology feComponentTransfer feFuncR feFuncG feFuncB feFuncA feTile ' +
    'animate animateTransform animateMotion mpath set'
  ).split(' '),
);
const attrs = new Set(
  (
    'id x y z x1 x2 y1 y2 dx dy cx cy r rx ry d path points width height viewBox preserveAspectRatio ' +
    'fill fill-rule fill-opacity stroke stroke-width stroke-linecap stroke-linejoin stroke-opacity stroke-dasharray stroke-dashoffset stroke-miterlimit ' +
    'paint-order vector-effect transform opacity color display visibility font-family font-weight font-style font-size text-anchor textLength lengthAdjust ' +
    'dominant-baseline alignment-baseline baseline-shift letter-spacing word-spacing direction unicode-bidi lang writing-mode ' +
    'offset stop-color stop-opacity gradientUnits gradientTransform spreadMethod fx fy fr clip-path clip-rule clipPathUnits ' +
    'patternUnits patternContentUnits patternTransform mask maskUnits maskContentUnits mask-type filter filterUnits primitiveUnits ' +
    'stdDeviation in in2 result mode flood-color flood-opacity operator k1 k2 k3 k4 color-interpolation-filters ' +
    'baseFrequency numOctaves seed stitchTiles scale xChannelSelector yChannelSelector surfaceScale diffuseConstant ' +
    'specularConstant specularExponent lighting-color azimuth elevation pointsAtX pointsAtY pointsAtZ limitingConeAngle ' +
    'radius tableValues slope intercept amplitude exponent ' +
    'href pathLength startOffset marker-start marker-mid marker-end markerWidth markerHeight orient refX refY markerUnits ' +
    'attributeName type values from to by begin dur end repeatCount repeatDur calcMode keyTimes keyPoints keySplines rotate accumulate additive restart'
  ).split(' '),
);
const animatable = new Set(
  (
    'x y x1 x2 y1 y2 dx dy cx cy r rx ry d points width height viewBox fill fill-opacity stroke stroke-width stroke-opacity ' +
    'stroke-dasharray stroke-dashoffset opacity color display visibility transform font-size letter-spacing offset stop-color stop-opacity fx fy fr stdDeviation ' +
    'baseFrequency seed scale azimuth elevation z surfaceScale'
  ).split(' '),
);
export const esc = (s) =>
  String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
const ident = /^[A-Za-z_][\w.-]*$/;

// Parse into a positive subset. Never interpolate untrusted markup or run model JS.
function artwork(source) {
  const xml = source.trim().replace(/^<\?xml\s+[^?]*\?>/, '');
  if (/<!DOCTYPE|<!ENTITY|<\?/i.test(xml))
    throw Error('No entities, doctypes or processing instructions.');
  const doc = new DOMParser({
    onError: (_, m) => {
      throw Error(m);
    },
  }).parseFromString(xml, 'image/svg+xml');
  const root = doc.documentElement;
  if (root.tagName !== 'svg') throw Error('Expected a complete <svg viewBox="0 0 1080 1920">…</svg>.');
  const vb = (root.getAttribute('viewBox') || '').trim().split(/[ ,]+/).map(Number);
  if (
    vb.length !== 4 ||
    vb[0] !== 0 ||
    vb[1] !== 0 ||
    !vb.slice(2).every((n) => Number.isInteger(n) && n >= 16 && n <= 3840)
  )
    throw Error('Use viewBox="0 0 W H" with integer dimensions from 16 to 3840.');
  const [, , w, h] = vb;
  if (w * h > 8294400) throw Error('Artboard exceeds 8.29 megapixels.');
  const animations = new Map(),
    groups = new Map(),
    ids = new Set(),
    refs = [],
    uses = new Map();
  let animated = false,
    count = 0;
  function visit(el, depth, parentIds) {
    if (depth > 36 || ++count > 8000) throw Error('SVG exceeds depth or node limit.');
    const tag = el.tagName;
    if (!tags.has(tag) || (tag === 'svg' && depth))
      throw Error(
        'Unsupported element <' + tag + '>. Use SVG shapes, presentation attributes and SMIL.',
      );
    const id = el.getAttribute('id');
    if (id) {
      if (!ident.test(id) || ids.has(id)) throw Error('Invalid or duplicate SVG id ' + id);
      ids.add(id);
      if (tag === 'g') groups.set(id, {
        hidden: el.getAttribute('display') === 'none',
        transformed: el.hasAttribute('transform'),
      });
      parentIds = [...parentIds, id];
    }
    if (tag.startsWith('animate') || tag === 'set') {
      animated = true;
      if (id) animations.set(id, el);
      const key = el.getAttribute('attributeName');
      if (tag !== 'animateMotion' && !animatable.has(key))
        throw Error('Disallowed animation target ' + key);
      if (
        tag === 'animateTransform' &&
        (key !== 'transform' ||
          !['translate', 'rotate', 'scale', 'skewX', 'skewY'].includes(el.getAttribute('type')))
      )
        throw Error('animateTransform needs a transform type.');
      if (tag !== 'set' && !el.hasAttribute('dur')) throw Error(tag + ' requires dur, e.g. dur="2s"');
    }
    for (const a of Array.from(el.attributes)) {
      const v = a.value;
      let key = a.name;
      if (key === 'xmlns' && v === SVG && !depth) continue;
      if (key === 'xmlns:xlink' && v === 'http://www.w3.org/1999/xlink' && !depth) continue;
      if (key === 'xlink:href') key = 'href';
      if (!attrs.has(key))
        throw Error(
          'Unsupported ' + tag + ' attribute ' + key + '. No style, events or embedded scripts.',
        );
      if (key === 'href') {
        if (
          !['use', 'textPath', 'mpath', 'linearGradient', 'radialGradient'].includes(tag) ||
          !v.startsWith('#') ||
          !ident.test(v.slice(1))
        )
          throw Error('Only local #id references are supported.');
        refs.push(v.slice(1));
        if (tag === 'use')
          for (const parent of parentIds) {
            if (!uses.has(parent)) uses.set(parent, []);
            uses.get(parent).push(v.slice(1));
          }
      }
      if (key === 'begin' || key === 'end') {
        if (!/^-?(?:\d+\.?\d*|\.\d+)(ms|s)?$/.test(v))
          throw Error('Use numeric begin/end in seconds or milliseconds.');
      }
      if (key === 'numOctaves' && !/^[1-6]$/.test(v)) throw Error('numOctaves must be an integer from 1 to 6.');
      if (key === 'dur' && (!/^(?:\d+\.?\d*|\.\d+)(ms|s)?$/.test(v) || parseFloat(v) <= 0))
        throw Error('dur must be a positive time.');
      if (/url\s*\(/i.test(v)) {
        const match = v.match(/^url\(#([a-zA-Z_][\w.-]*)\)$/);
        if (
          !match ||
          ![
            'fill',
            'stroke',
            'filter',
            'mask',
            'clip-path',
            'marker-start',
            'marker-end',
            'marker-mid',
          ].includes(key)
        )
          throw Error('Only local paint references allowed.');
        refs.push(match[1]);
      }
      if (/[\\<>\x00-\x08]|\/\*|(?:javascript|data|file|https?):/i.test(v))
        throw Error('Unsafe attribute ' + key);
    }
    for (const c of Array.from(el.childNodes)) {
      if (c.nodeType === 1) visit(c, depth + 1, parentIds);
      else if (c.nodeType !== 3 && c.nodeType !== 8) throw Error('Use plain XML text inside artwork.');
    }
  }
  visit(root, 0, []);
  for (const ref of refs) if (!ids.has(ref)) throw Error('Missing SVG reference #' + ref);
  let steps = 0;
  function walk(id, path) {
    if (++steps > 32000 || path.length > 32 || path.includes(id))
      throw Error('Recursive or excessive <use> references.');
    for (const child of uses.get(id) || []) walk(child, [...path, id]);
  }
  for (const id of uses.keys()) walk(id, []);
  root.setAttribute('xmlns', SVG);
  root.setAttribute('width', String(w));
  root.setAttribute('height', String(h));
  const serializer = new XMLSerializer();
  // Rebuild the outer element so injected metadata is always outside model markup.
  const head = Array.from(root.attributes)
    .map((a) => a.name + '="' + esc(a.value) + '"')
    .join(' ');
  const serialize = () => Array.from(root.childNodes)
    .map((n) => serializer.serializeToString(n))
    .join('');
  let copies;
  return {
    w, h, head, body: serialize(), animated, groups, animations, ids, serialize,
    get copies() { return copies ??= findCopies(root); },
  };
}

export function parseScene(raw) {
  if (typeof raw !== 'string' || Buffer.byteLength(raw) > 1_000_000)
    throw Error('Pass up to 1 MB of UTF-8 JSON or SVG.');
  const input = raw
    .trim()
    .replace(/^```(?:json|svg|xml)?\s*\n([\s\S]*?)\n```$/i, '$1')
    .trim();
  const obj = input.startsWith('<') ? { svg: input } : JSON.parse(input);
  const parsed = schema.safeParse(obj);
  if (!parsed.success)
    throw Error(
      parsed.error.issues
        .map((i) => i.path.join('.') + ' ' + i.message)
        .join('\n')
        .slice(0, 2000),
    );
  const scene = parsed.data,
    art = artwork(scene.svg);
  if (!scene.duration && (scene.audio.length || scene.captions.length || scene.lesson || art.animated))
    throw Error('Animated art, sound and captions need a JSON scene with duration in seconds.');
  if (scene.duration && (art.w % 2 || art.h % 2)) throw Error('MP4 needs even width and height.');
  if (scene.duration && scene.duration * scene.fps * art.w * art.h > 6e9)
    throw Error('Reduce fps, duration or resolution to stay under 6 billion exported pixels.');
  if (scene.duration && scene.duration * scene.fps < 1) throw Error('Duration is shorter than a frame.');
  checkCaptionOrder(scene.captions, scene.duration);
  checkLesson(scene, art);
  scene.audio.forEach((a, i) => {
    if (a.caption && !a.caption.text && !line.safeParse(a.text).success)
      throw Error(
        'Audio cue ' + i + ' text is not one caption line of up to 180 characters. Give caption.text.',
      );
  });
  if (scene.audio.filter((c) => ['speech', 'file'].includes(c.type)).length > 32)
    throw Error('Limit 32 recorded or spoken cues.');
  // The MP4 carries the recording untouched, so its cue cannot move, cut or scale it.
  if (scene.mp4Audio === 'copy') {
    const [a, ...more] = scene.audio;
    if (more.length || a?.type !== 'file' || !/\.m4a$/i.test(a.file))
      throw Error('mp4Audio copy takes exactly one file cue with an .m4a recording.');
    if (a.volume !== 1 || a.at || a.offset || a.duration || a.speed)
      throw Error('mp4Audio copy plays the whole recording: set volume 1, at 0, offset 0 and no duration or speed.');
  }
  for (const a of scene.audio)
    if (a.at >= scene.duration || a.at + (a.duration ?? 0) / (a.speed ?? 1) > scene.duration + 1e-6)
      throw Error('Audio cue is outside duration at ' + a.at + 's.');
  return { scene, art };
}

const describe = (c) =>
  (c.cue == null ? 'the caption' : 'the caption of audio cue ' + c.cue) + ' at ' + c.start + 's';

function checkCaptionOrder(captions, duration) {
  captions.forEach((c, i) => {
    const prev = captions[i - 1];
    if (c.end <= c.start || c.end > duration)
      throw Error('Caption at ' + c.start + 's must end after it starts and by the duration.');
    if (prev && c.start < prev.end)
      throw Error(
        'Captions overlap: ' + describe(prev) + ' ends at ' + prev.end + 's, after ' + describe(c) + ' starts.',
      );
  });
}

const HOLD_SECONDS = 0.25,
  SNAP_SECONDS = 0.001;
export function resolveCaptions(scene, spoken) {
  const all = [...scene.captions];
  for (const { cue, start, end } of spoken) {
    const { caption, text } = scene.audio[cue];
    if (caption) all.push({ ...caption, start, end, text: caption.text ?? text, cue });
  }
  all.sort((a, b) => a.start - b.start);
  // Results report measured times to the millisecond, so a caption authored to meet a cue can miss it by less.
  all.forEach((c, i) => {
    const next = all[i + 1];
    if (!next || Math.abs(c.end - next.start) >= SNAP_SECONDS) return;
    if (c.cue != null) c.end = next.start;
    else if (next.cue != null) next.start = c.end;
  });
  all.forEach((c, i) => {
    if (c.cue == null) return;
    const hold = Math.min(c.end + HOLD_SECONDS, scene.duration, all[i + 1]?.start ?? Infinity);
    c.end = Math.min(scene.duration, Math.max(c.end, hold));
  });
  checkCaptionOrder(all, scene.duration);
  return all.map(({ cue, ...c }) => c);
}

function stamp(t) {
  const ms = Math.round(t * 1000);
  return (
    '00:' +
    String(Math.floor(ms / 60000)).padStart(2, '0') +
    ':' +
    String(Math.floor(ms / 1000) % 60).padStart(2, '0') +
    ',' +
    String(ms % 1000).padStart(3, '0')
  );
}
export function subtitles(captions) {
  return captions
    .map(
      (c, i) =>
        [i + 1, stamp(c.start) + ' --> ' + stamp(c.end), c.text, c.translation || ''].join('\n').trim() +
        '\n',
    )
    .join('\n');
}
