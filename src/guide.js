import { paths } from './media.js';

export const sample = {
  title: 'Signal',
  duration: 3,
  fps: 24,
  background: '#151b35',
  svg: '<svg viewBox="0 0 720 720"><circle cx="360" cy="300" r="120" fill="#ffbc78"><animate attributeName="r" values="100;164;100" dur="3s" repeatCount="indefinite"/></circle></svg>',
  captions: [{ start: 0.25, end: 2.75, text: 'A new day', translation: 'A short example' }],
  audio: [{ type: 'tone', hz: 440, toHz: 660, duration: 1.2, at: 0.25, volume: 0.12, release: 0.6 }],
};

export const guide = `Vector Reel • local SVG animation for any model
You are the scene author. Interpret the user's brief, draw original art and write the timed scene yourself. This renderer takes code, not a prose prompt. It never calls another provider. Keep the user's subject, language and aspect ratio.
Use reel_render with source as a string containing either a full SVG for a still or JSON for a movie. You may also write a .json or .svg to ${paths.scenes} and pass its bare filename. Pass a previous result id to re-render its source. Use mode preview at a representative time, check the PNG, correct problems and then use export to deliver. Link the absolute files in the response. Each run has a new folder.
Example JSON:
${JSON.stringify(sample, null, 2)}

SVG rules
• Start with <svg viewBox="0 0 W H">. Even integers up to 3840 for video. Try 1080×1920 portrait, 1280×720 wide. Include a background for MP4 or it will be black. For a still omit duration. Seconds are numbers, max 90s, 1–60 fps, up to 6 billion pixels per clip.
• Use layered groups, paths, polygons, basic shapes, text, gradients, local definitions/use, masks, clipPath, patterns, Gaussian blur and drop shadows. SMIL animate, animateTransform, animateMotion, mpath and set are supported. For rotation specify the pivot. Nest moving objects inside transformed groups instead of replacing placement transforms. Use begin="0s", dur="2s", fill="freeze" or repeatCount="indefinite". Escaped XML text. Presentation attributes only. No CSS, scripts, HTML, external assets, event handlers or remote references. Only #id and url(#id). No raster files.
• Animate with purpose: vary easing, silhouettes, relative motion, lighting and camera distance. Write distinct scenes. Prefer a small number of readable elements to tiny text or repeated templates. Inspect multiple frames.
• Optional captions: [{start:0,end:2,text:"Hello",translation:"…"}]. Ordered, nonoverlapping, inside duration. Keep lower quarter clear. One short line per field. For custom typography animate SVG text instead.
• Optional audio array, mixed locally. All cues accept at (default 0) and volume (default .75, range >0 to 2).
  {"type":"speech","text":"Good morning.","voice":"Samantha","rate":170,"at":0.1} uses an installed Mac voice, rate in words/minute. Leave room for the full utterance. Use a fluent recording for unsupported speech.
  {"type":"file","file":"voice.wav","offset":0.2,"duration":2,"at":0} reads only a bare filename under ${paths.audio}. Offset and duration optional. WAV, MP3, FLAC, OGG, M4A or AIFF. Max 24 MB.
  {"type":"tone","hz":330,"toHz":490,"volume":0.08,"duration":1,"attack":0.02,"release":0.45} optional pitch sweep.
  {"type":"noise","duration":1.5,"smooth":0.94,"volume":0.16} filtered noise. Use multiple overlapping cues for harmonies. Tones and noise accept attack and release in seconds.
• Check validates structure, preview draws a silent frame plus silent SVG, export includes the standalone SVG and a PNG, plus MP4 if timed, WAV if sounded, SRT if captioned and editable JSON. Open the exported SVG directly in a browser, click to start with audio, click to pause/resume, R restarts and arrows seek. Image embeds cannot play audio.`;
