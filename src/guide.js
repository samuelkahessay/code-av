import { fileURLToPath } from 'node:url';
import { paths } from './media.js';

const local = (file) => fileURLToPath(new URL(file, import.meta.url));

export const sample = {
  title: 'Signal',
  duration: 3,
  fps: 24,
  background: '#151b35',
  svg: '<svg viewBox="0 0 720 720"><circle cx="360" cy="300" r="120" fill="#ffbc78"><animate attributeName="r" values="100;164;100" dur="3s" repeatCount="indefinite"/></circle></svg>',
  captions: [{ start: 0.25, end: 2.75, text: 'A new day', translation: 'A short example' }],
  audio: [{ type: 'tone', hz: 440, toHz: 660, duration: 1.2, at: 0.25, volume: 0.12, release: 0.6 }],
};

export const guide = `code-av • local SVG animation for any model
You are the scene author. Interpret the user's brief, draw original art and write the timed scene yourself. This renderer takes code, not a prose prompt. It never calls another provider. Keep the user's subject, language and aspect ratio.
Use reel_render with source as a string containing either a full SVG for a still or JSON for a movie. You may also write a .json or .svg to ${paths.scenes} and pass its bare filename. Pass a previous result id to re-render its source. Review before you export. First use mode preview with frames 9. It returns one contact sheet of the whole timeline, each frame labeled with its time. Fix pacing, clipping and stretches where nothing moves. Then preview single times to check detail, and then use export to deliver. Link the absolute files in the response. Each run has a new folder.
Example JSON:
${JSON.stringify(sample, null, 2)}

SVG rules
• Start with <svg viewBox="0 0 W H">. Even integers up to 3840 for video. Try 1080×1920 portrait, 1280×720 wide. Include a background for MP4 or it will be black. For a still omit duration. Seconds are numbers, max 90s, 1–60 fps, up to 6 billion pixels per clip.
• Use layered groups, paths, polygons, basic shapes, text, gradients, local definitions/use, masks, clipPath, patterns, Gaussian blur and drop shadows. Filters also accept feTurbulence, feDisplacementMap, feDiffuseLighting and feSpecularLighting with feDistantLight, fePointLight or feSpotLight, feMorphology, feComponentTransfer with feFuncR, feFuncG, feFuncB and feFuncA, feColorMatrix, feBlend, feComposite and feTile. numOctaves is an integer from 1 to 6. SMIL animate, animateTransform, animateMotion, mpath and set are supported. Keep keySplines values within 0 to 1. For rotation specify the pivot. Nest moving objects inside transformed groups instead of replacing placement transforms. Use begin="0s", dur="2s", fill="freeze" or repeatCount="indefinite". Escaped XML text. Presentation attributes only. No CSS, scripts, HTML, external assets, event handlers or remote references. Only #id and url(#id). No raster files.
• Animate with purpose: vary easing, silhouettes, relative motion, lighting and camera distance. Write distinct scenes. Prefer a small number of readable elements to tiny text or repeated templates. Inspect multiple frames.
• Give surfaces texture and light, because flat fills read as clip art. Each recipe is one <filter>. Add color-interpolation-filters="sRGB" when colour matters. A filter cannot see what is behind its element. Filters cost render time, so put the heavy ones on a few bounded shapes.
  Grain: wrap the whole scene in one filtered group with region x="0" y="0" width="1" height="1". feTurbulence type="fractalNoise" baseFrequency=".8" numOctaves="2", then feColorMatrix values=".17 .17 .17 0 .25 .17 .17 .17 0 .25 .17 .17 .17 0 .25 0 0 0 0 1" result="g", then feBlend in="g" in2="SourceGraphic" mode="soft-light".
  Clouds or mist: fractalNoise baseFrequency=".003 .012" numOctaves="5", then feColorMatrix whose first three rows set the tint and whose alpha row is "3 0 0 0 -1.45", then feComposite in2="SourceGraphic" operator="in". Apply it to a wide rect with a fading gradient and drift the rect.
  Lit rock, paper or cloth: fractalNoise baseFrequency=".011 .028" numOctaves="4" result="n", then feDiffuseLighting in="n" surfaceScale="10" diffuseConstant="1.9" with a warm lighting-color and a child feDistantLight azimuth="335" elevation="27", then feComposite in2="SourceAlpha" operator="in", then feBlend with SourceGraphic mode="multiply".
  Water: mirror the scene into a group clipped to the water. Filter that group with fractalNoise baseFrequency=".005 .1" numOctaves="2", then feDisplacementMap in="SourceGraphic" scale="30" xChannelSelector="R" yChannelSelector="G". Animate baseFrequency by 4 to 8 percent over 4s for motion. Mirror a floating object about its own waterline.
  Bloom: feGaussianBlur, then feComponentTransfer with feFuncA type="linear" slope="1.4", then feMerge of that result and SourceGraphic.
• With shell access, write large scenes as a generator: a Node script that imports ${local('./kit.js')} and writes the scene JSON. The kit exports el, animate, move, ease (linear, in, out, inOut, overshoot), gradient, looks.grain, looks.clouds, looks.relief, looks.ripple and looks.glow (each takes an id and options), camera(body, [{t,x,y,zoom}], {size}), parallax, rng, many, scene, save and spoken. Read ${local('../examples/dusk-harbor.js')} for a worked scene.
• Optional captions: [{start:0,end:2,text:"Hello",translation:"…"}]. Ordered, nonoverlapping, inside duration. Keep lower quarter clear. One short line per field. For custom typography animate SVG text instead.
• Optional audio array, mixed locally. All cues accept at (default 0) and volume (default .75, range >0 to 2).
  {"type":"speech","text":"Good morning.","voice":"Samantha","rate":170,"at":0.1} uses an installed Mac voice, rate in words/minute. Leave room for the full utterance. Use a fluent recording for unsupported speech.
  {"type":"file","file":"voice.wav","offset":0.2,"duration":2,"at":0} reads only a bare filename under ${paths.audio}. Offset and duration optional. WAV, MP3, FLAC, OGG, M4A or AIFF. Max 24 MB.
  {"type":"tone","hz":330,"toHz":490,"volume":0.08,"duration":1,"attack":0.02,"release":0.45} optional pitch sweep.
  {"type":"noise","duration":1.5,"smooth":0.94,"volume":0.16} filtered noise. Use multiple overlapping cues for harmonies. Tones and noise accept attack and release in seconds.
• Follow the voice. Preview and export return spoken: [{cue, start, end}], the measured voiced span of every speech and file cue in scene seconds. Use those times to place the next cue and to time animation to the words. Add "caption":{"text":"Hello","translation":"…"} to a speech or file cue to caption it with no hand timing. The caption shows from where the voice starts until 0.25 seconds after it stops. A speech cue may use "caption":{} to show its own text. A file cue needs caption.text.
• The MP4 and WAV carry the full 48 kHz mix. Only the score embedded in the playable SVG is compressed and limited to 8 kHz. Optional "audioProfile":"q9" makes that embedded score smaller and rougher than the default "q31".
• Check validates structure. Preview draws a silent frame, or a contact sheet when frames is 2 to 16, plus a silent SVG and the spoken times. Export includes the standalone SVG and a PNG, plus MP4 if timed, WAV if sounded, SRT if captioned and editable JSON. Open the exported SVG directly in a browser, click to start with audio, click to pause/resume, R restarts and arrows seek. Image embeds cannot play audio.`;
