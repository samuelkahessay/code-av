# code-av

**Generate video, music and speech from code with the model you already use.** Write vector artwork, animation, captions and a score on one timeline. Render locally to MP4, playable SVG, WAV, PNG and SRT. Works through MCP in T3 Code, or through a command line and plain files.

[![Blue Hour, a lighthouse sweeping the evening sky above a sailboat. The image itself is an animated SVG.](assets/blue-hour.svg)](https://github.com/samuelkahessay/code-av/releases/latest/download/blue-hour.mp4)

**Blue Hour** &nbsp;·&nbsp; [Watch with sound](https://github.com/samuelkahessay/code-av/releases/latest/download/blue-hour.mp4) &nbsp;·&nbsp; [Download the playable SVG](https://github.com/samuelkahessay/code-av/releases/latest/download/blue-hour.svg) &nbsp;·&nbsp; [See the drawing code](examples/blue-hour.js) &nbsp;·&nbsp; [Vertical short](https://github.com/samuelkahessay/code-av/releases/latest/download/night-market.mp4)

The preview above is a script-free SVG. Open the **downloaded** SVG directly in a desktop browser and click it to play with audio. Space pauses or resumes, R restarts and the arrow keys seek. Image embeds and most repository previews mute or disable scripts.

## Try it in a minute

Install Node.js 22+ and FFmpeg with libx264, AAC and ffprobe on your PATH. On macOS with Homebrew, run `brew install node ffmpeg` if needed.

```sh
git clone https://github.com/samuelkahessay/code-av.git
cd code-av
npm ci
npx playwright-core install chromium
npm run doctor
npm run demo
```

On a Linux system missing browser libraries, use `npx playwright-core install --with-deps chromium`. No image model, GPU, account or rendering API key is needed. The selected model still has its usual cost and privacy settings.

The demo renders without an LLM. It prints the absolute output paths under `~/Movies/CodeAV/renders/`. Each run gets a new folder. You can also [download the examples](https://github.com/samuelkahessay/code-av/releases/latest) before installing anything.

## Use it in T3 Code

After installation, open this folder as a project in T3 and choose a coding model. For access across projects, register **one stdio MCP server** named `code_av` in the T3 environment. Give T3 this instruction from the checkout.

> Register code-av as an environment-wide MCP server using t3_mcp_server_update. Use the absolute path to node as command, the absolute path to src/mcp.js as its single argument, and set CODE_AV_FFMPEG to the absolute path to ffmpeg. Enable it and verify the saved entry.

Start a new session if an existing one has cached its tool list. Try this with any model that can call tools.

> Use code-av to draw a paper boat crossing a rainy city canal at night. Make a six-second vertical animation with ripples, a moving reflection and two soft chimes. Preview at 1 and 4 seconds, fix any clipping and export the MP4 and playable SVG.

Then switch models and ask the next one to open the result ID with `reel_source`, change the weather and render a new version. The files and renderer stay on the same machine.

| Tool | What it does |
| --- | --- |
| `reel_guide` | Returns the authoring instructions, an example and optional installed voice and audio lists. |
| `reel_render` | Accepts a string containing scene JSON, a still SVG, a saved filename or an earlier result ID. Choose `check`, `preview` or `export`. In `preview`, set `frames` from 2 to 16 to get one labeled contact sheet of the whole timeline, or list 2 to 16 `times` in seconds to inspect chosen moments in one sheet. |
| `reel_source` | Retrieves the editable source by ID or scene filename for another pass. |

Other MCP hosts can use this configuration after replacing both paths. Use `node` directly so stdout carries only MCP messages.

```json
{
  "mcpServers": {
    "code_av": {
      "command": "/absolute/path/to/node",
      "args": ["/absolute/path/to/code-av/src/mcp.js"],
      "env": { "CODE_AV_FFMPEG": "/absolute/path/to/ffmpeg" }
    }
  }
}
```

### No MCP support?

Models with shell access can run the following commands from this checkout. A text-only model can receive the output of `guide` in its prompt and return a JSON file for the CLI. A prose prompt alone is insufficient input to the renderer.

```sh
node src/cli.js guide
node src/cli.js check examples/night-market.json
node src/cli.js sheet examples/night-market.json 9
node src/cli.js sheet examples/night-market.json --times 1.75 1.8 6
node src/cli.js preview examples/night-market.json 1.8
node src/cli.js render examples/night-market.json 1.8
node src/cli.js render examples/lantern.svg
node src/cli.js voices
```

Use `--times` with 2 to 16 timestamps in seconds, each from zero up to but excluding the scene duration. The sheet keeps your order and repeats. With `reel_render`, pass `"mode": "preview", "times": [1.75, 1.8, 6]` and omit `frames`. The result reports `sheetTimes`. The saved scene stays unchanged.

Use `-` as the filename to read stdin. Run `npm link` if you want the optional `code-av` command on your PATH.

## Write a scene

Copy this example to `pulse.json` and run `node src/cli.js render pulse.json 1`. All times are seconds. To make a still, pass a complete static SVG directly.

```json
{
  "title": "Pulse",
  "duration": 3,
  "fps": 24,
  "background": "#151b35",
  "svg": "<svg viewBox='0 0 720 720'><circle cx='360' cy='300' r='100' fill='#ffbc78'><animate attributeName='r' values='100;164;100' dur='3s' repeatCount='indefinite'/></circle></svg>",
  "captions": [{ "start": 0.25, "end": 2.75, "text": "Pulse", "translation": "Pulsation" }],
  "audio": [{ "type": "tone", "hz": 440, "toHz": 660, "at": 0.25, "duration": 1.2, "volume": 0.12 }]
}
```

- **Artwork and movement.** Use a zero-origin viewBox, groups, paths, text, gradients, masks, clip paths, local references and SMIL animation. Use presentation attributes. Author input excludes CSS, JavaScript, remote URLs and raster images. The renderer adds its own fixed player to timed SVGs.
- **Texture and light.** Filters include turbulence, displacement maps, diffuse and specular lighting, morphology and component transfer. Use them for grain, clouds, lit surfaces, rippling water and bloom. `numOctaves` takes an integer from 1 to 6. `feImage` and external references stay blocked. [The model instructions](src/guide.js) give a recipe for each look.
- **Generators.** Write a large scene as a Node script that imports [`src/kit.js`](src/kit.js) and saves the JSON. The kit has markup and SMIL builders, named easing, a `looks` registry of filters, a pan and zoom `camera`, `parallax` layers and a seeded `rng`. `save` validates the scene before it writes. See [Dusk Harbor](examples/dusk-harbor.js).
- **Lit artwork.** Name what a shape is made of and which light the shot has. The kit writes the filters for shading, highlights, rim light and shadows. See [Light a scene](#light-a-scene).
- **Sound.** Mix tones, filtered noise, [installed macOS voices](examples/speech.json) or recordings. Put a WAV, MP3, FLAC, AIFF, M4A or OGG in `~/Movies/CodeAV/audio/` and use `{"type":"file","file":"voice.wav","at":0.3}`. Choose a suitable licensed voice or recording before publishing. System voices and fonts vary by computer. The WAV and the default MP4 soundtrack carry the full 48 kHz mono mix. Only the score inside the playable SVG is compressed and limited to 8 kHz. Set `"audioProfile": "q9"` for a smaller, rougher embedded score than the default `q31`.
- **Slower speech.** Add `speed` from 0.5 to 1.5 to a file cue. The pitch stays the same. `offset` and `duration` still count seconds of the recording. Word times and mouths follow the new speed.
- **Original recording.** Set `"mp4Audio": "copy"` with one `{"type":"file","file":"take.m4a","volume":1}` cue to preserve AAC packets and stereo in the MP4. Start at zero and omit the cue duration and speed. Use a self-contained, unfragmented, single-track AAC M4A with its index first (fast start). The scene and recording must be within 30 ms of each other. Preview checks the recording. For cuts, volume changes, or additional tracks use the default mix.
- **Subtitles.** Time two lines of Unicode text per cue. The renderer measures the text, burns it into the animation and writes an SRT. Install a font that covers your language. To skip hand timing, put `"caption": {"text": "…", "translation": "…"}` on a speech or file cue. The caption then covers the span where that cue is audible.
- **Voice timing.** Preview and export report `spoken`, the measured start and end of every speech and file cue in scene seconds. Use it to place the next cue and to time animation to the voice. In a generator, `spoken(audio)` from the kit returns the same list before you build the scene.
- **Outputs.** Every preview and export includes `scene.json`, `scene.svg` and `frame.png`. A preview with `frames` greater than one or a list of `times` adds `sheet.png`, a contact sheet at most 1920 pixels wide. Its frames sit on black, as in the MP4, and the scene cannot move or hide the time labels. Timed exports add H.264 MP4, scored exports add 48 kHz PCM WAV and captioned scenes include SRT. Preview skips mixing and movie encoding. Edit `scene.json` to render again. Keep recording files available for edits.
- **Limits.** Up to 90 seconds, 60 fps, 3840 pixels per side, 8.29 megapixels, six billion rendered pixels per clip and 1 MB of input. Use even dimensions for movies. A full 1080 × 1920 clip at 30 fps fits the 90-second limit. Split longer videos into shots.
- **Paths.** Set `CODE_AV_HOME` to change the parent of `audio/`, `scenes/` and `renders/`. The MCP server only accepts saved input filenames within `scenes/` or result IDs. The CLI can read an explicit path. Set `CODE_AV_CHROMIUM` to use a specific compatible Chromium executable.

For details see [the model instructions](src/guide.js), [scene validation](src/scene.js) and [codec notes](FORMAT.md).

## Light a scene

[Firefly Inn](examples/firefly-inn.js) is a 13.7-second story whose lantern lights up a dark room. All of its art, light and sound come from the generator.

```sh
node examples/firefly-inn.js firefly-inn.json
node src/cli.js sheet firefly-inn.json
node src/cli.js render firefly-inn.json 6
```

[`src/light.js`](src/light.js) holds two tables. `materials` says how light behaves on a substance such as `clay`, `metal`, `wool` or `skin`. `lights` says where the light stands and what colour it has: `day`, `golden`, `lamp`, `window`, `dusk` or `night`. Artwork names a material. The scene names a light. To see the same art at another time of day, change one word.

```js
import { el, save, scene } from './src/kit.js';
import { fade, lit, soft } from './src/light.js';

const pot = [
  el('path', { d: 'M330 250H390V400H330Z', fill: '#a4583a', filter: lit('clay', 'm') }),
  el('ellipse', { cx: 360, cy: 440, rx: 130, ry: 104, fill: '#a4583a', filter: lit('clay', 'l') }),
];
save('pot.json', scene({
  size: [720, 720],
  light: 'golden',
  body: [
    el('rect', { width: 720, height: 720, fill: '#d9a066' }),
    fade(0, 0, 720, 500, '#7a4a3a', 0.6),
    soft(380, 536, 170, 22, '#2a0c1a', 0.7),
    pot,
  ],
}));
```

- **Size.** The second argument of `lit` says how far light wraps in from the edge: `s` for shapes under 44 units on the short side, `m` under 100, `l` under 240 and `xl` above that. Put thin parts such as handles in their own `s` group. For a large flat surface use `s` and paint its shading with `soft`.
- **Your own light.** Pass `lights: { cave: { from: 250, height: 30, key: '#88aaff' } }` to `scene` or `story`, then use the name `cave`. Fields you leave out come from `day`. Colours are hex.
- **Fill colours.** A full light raises exposure, so near-white fills lose their shading. Use `#efe2c8` in place of `#ffffff`. `dyed('#a07050')` is a flat fill that follows the light without a filter.
- **Air.** `soft`, `fade`, `motes`, `beams` and `vapor` draw glows, haze, dust, light beams and steam. All except `beams` work without filters and cost little.
- **Depth.** Give `camera` a list that holds `plane(distance, art, { blur })`. The subject is at 1, a hill at 4 and a branch in front of the lens at 0.6. Far planes move less than near ones.
- **Light that changes.** `relight(draw, [before, after], { from, at, dur, size })` spreads a second light over the picture from a point. It draws the art twice. Give a part the same ID in both drawings and use that ID in the lesson. Its action or mouth then works in both lights.
- **Mirrors and turns.** Mirror lit art with `flipped(art)`. A plain `scale(-1 1)`, or a static `rotate(180)`, turns the art black in Chromium. `move('rotate', ...)` avoids the angle for you. Turn a static group by 179.95 degrees.
- **Render time.** Chromium runs a filter again on every frame in which its shape moves. Put one filter on a group, not on each shape in it. Trim large lit shapes to the part the camera sees.

`person` and `puppet` in [`src/cast.js`](src/cast.js) are lit in the same way. Their `dangle` list holds parts that swing after the body, such as an earring or a tail. `cast: true` on a person throws a shadow on the wall behind. In [`story`](src/story.js), `light` sets the light of every shot, a shot can name its own, and `finish: false` leaves out the bloom and colour grade.

## Choose a style

A style is a preset that decides how a generated scene is drawn. `toy` is the default, with soft clay-like forms. `gondar` draws after Ethiopian painting. `ligne` draws in the clear line of Franco-Belgian comic albums. The poses, timing, voices and captions stay the same in every style.

[The Third Cup](examples/third-cup.js) is a 13-second coffee story that any style can draw. Its speech cues use two macOS voices, Samantha and Daniel. Pass other names to `build({ voices })`.

```sh
node examples/third-cup.js third-cup.json gondar
node examples/third-cup.js third-cup-ligne.json ligne
node examples/third-cup.js third-cup-toy.json toy
node src/cli.js render third-cup.json 5
```

- **Turn it on.** Add `style: 'gondar'` to `story` or `scene`. Remove it, or name `toy`, to turn the style off. A single shot can name its own style.
- **Turn it on without an edit.** Set `CODE_AV_STYLE=gondar` when you run a generator. It applies wherever the script names no style.
- **Figures outside a shot.** Write `body: () => [person(...)]` in `scene`, and use a function in the same way for `defs` and for `over` in `story`. The figures are then drawn after the style is known. A shot's `draw` is already a function.
- **Frame.** `gondar` puts a painted border around a story, and `ligne` a paper margin with an ink rule. `frame: false` leaves it off. The border follows the story, also where a shot names another style. On a 720 by 1280 picture the `gondar` border covers 65 units at the top and bottom and 25 at each side, and the `ligne` margin 24 on every side. Keep captions inside it.
- **Speaker panels.** `gondar` and `ligne` give a story's speakers their own `accent`, `ink` and `border` colours, taken from the style of the shot. Colours you set in `speakers` win.
- **What a style changes.** It draws `person`, `puppet` and `face`, everything filled with `lit`, `dyed`, `soft` or `fade`, and the final colour grade. Plain shapes and flat fills of your own keep their drawn colours, apart from the grade. `gondar` draws no `cast` shadows, and `ligne` draws them with a clear edge. IDs with two dots, and IDs that fit a generated name such as `soft-aabbcc`, belong to the generator. A saved scene JSON holds finished artwork, so rerun its generator to change the style.
- **Animals and objects.** `gondar` and `ligne` give people a drawn nose and leave other faces to their own art. Add `nose: true` to a puppet's `face` to draw it there too.
- **Ornament.** [`src/styles/gondar.js`](src/styles/gondar.js) exports `harag` (a climbing vine), `chevrons`, `frame` and the `pigments` palette. [`src/styles/ligne.js`](src/styles/ligne.js) exports `frame` and the `palette` of flat album inks. Place the ornament inside a `scene` or `story`, which writes the clip shapes it refers to. In a plain SVG file those references are missing and validation fails.

`gondar` takes these features from church murals at Gondar and Lake Tana, from icons and from later canvases: one line from brow to nostril, large almond eyes under a heavy lid, warm red shading along the edge of a face, rows of parallel folds, patterned hems and flat mineral colours inside a dark outline. For animation it has a speaking mouth that opens wide and keeps the mood, brows and lids that move further, and a ground texture that holds still. Halos, crosses and angels belong to worship, so the preset has none.

`ligne` takes these features from the albums: one even line of dark ink round every form, flat clean colour inside it, shadow as one hard-edged step of a cooler tone, a small sharp highlight on glaze and metal, few folds in cloth and white paper round the panel. For animation it has oval eyes with a coloured iris so a look reads at video size, a lid that closes as one clean line, and a speaking mouth that keeps the mood.

To add a style, write a module in [`src/styles/`](src/styles/) with any of the parts described in [`src/style.js`](src/style.js) and register it there. Helpers that more than one style uses, such as the ink contour and the speaking mouth, are in [`src/styles/shared.js`](src/styles/shared.js). Parts that you leave out are drawn as in `toy`.

## Reuse a character in different poses

[Signal Crew](examples/signal-crew.js) draws one robot seated and another standing. Both use the same `robot()` drawing. Change that drawing once and rerun the generator to update both. Earlier saved scenes keep their own SVG.

```sh
node examples/signal-crew.js signal-crew.json
node src/cli.js sheet signal-crew.json
node src/cli.js sheet signal-crew.json --times 0.625 1.25 4 5
```

- Draw each part relative to its attachment point at `0 0`. Nest `joint([x, y], angle, ...children)` for a shoulder, elbow and hand. Put the prop inside the hand. The outer SVG group places the joint and the inner group rotates it in degrees. A `move('rotate', ...)` child replaces only that angle.
- Give each instance a unique prefix. Pass an `id` to `move` or `animate` and use it in a lesson action. In the example, `pip-wave` and `odo-wave` start on different words.
- The example includes local sound effects. For mouth movement, pass `build({ voices: [pip, odo] })` one speech or file cue per robot, timed to its lines on the eight-second timeline. Use `build({ panel: false })` for clean artwork.

## Stage a story

`story` from [`src/story.js`](src/story.js) turns a shot list into a scene. It measures each recording first and then draws, so gestures, cuts and camera moves can follow the words. `person` and `puppet` from [`src/cast.js`](src/cast.js) draw characters from a list of poses.

```js
import { save } from './src/kit.js';
import { story } from './src/story.js';
import { person } from './src/cast.js';

const ada = { skin: '#8d5a3a', shade: '#74452b', top: '#3c7a5b', trim: '#e6b94a', bottom: '#33415e', hairColor: '#20151a' };
save('wave.json', story({
  title: 'A wave',
  size: [720, 1280],
  background: '#f2d9b0',
  shots: [{
    turns: [{ who: 'ada', seconds: 1.4, text: 'Over here!' }],
    draw: (shot) => ({
      body: person(shot.id('ada'), ada, {
        at: [360, 1000], scale: 1.6, span: [shot.start, shot.end],
        keys: [{ mood: 'happy' }, { t: shot.at(0, 1), R: [112, -196], gripR: 'open', palmR: 180, mood: 'bliss' }],
      }),
      camera: [{ t: shot.start, x: 360, y: 640 }, { t: shot.end, x: 360, y: 600, zoom: 1.15 }],
    }),
  }],
}));
```

- **Shots.** Each shot takes `turns`, `lead` (seconds before the first line), `gap`, `hold` (time to react after the last line) and `draw`. `draw` receives the shot with `start`, `end`, `lines` and `at(line, word, offset)`, all in scene seconds. It returns `body` and optional `camera` keyframes and `audio` cues. `id(name)` keeps ids unique between shots.
- **Turns.** Give a turn an `audio` cue, or a length in `seconds` for a silent line. Add `text` or `words`, and a `translation`. Pass `onsets` when you know where each word starts in its recording. Set `off: true` for a voice from off screen.
- **Poses.** The first key is the starting pose. Every later key has a time `t`, an optional `dur` and only what changes: `mood`, `look`, `turn`, `tilt`, `lean`, `hop`, `flush`, `at`, `walk`, and the hands `L` and `R` with their grips and palms. Hands are targets measured from the hip. The arm bends to reach them, and a target out of reach is an error. Pass markup in `hold.L` or `hold.R` to put a prop in a hand.
- **Moods.** `neutral`, `happy`, `soft`, `smug`, `deadpan`, `worried`, `sad`, `shock`, `angry` and the rest of `moods` set brows, lids, pupils and mouth together. `puppet` puts the same face on an animal or an object.
- **Sound.** Tones and noise drop to 35 percent of their volume while a line is spoken. Change this with `duck`. Give `audio` as a list, or as a function of the finished duration for a music bed.

## Make a language lesson

Run `node src/cli.js sheet examples/lesson.json 9` to see [a two-line Amharic lesson](examples/lesson.json). It works without a recording. The book moves on the word **ስር** (under). Change the dialogue or its timing and the animation follows the word.

For one recording, set the scene duration to cover the file and add these fields to your scene. Keep the file in the audio folder.

```json
{
  "audio": [{ "type": "file", "file": "conversation.wav" }],
  "lesson": {
    "lines": [
      { "text": "Where is the key?" },
      { "text": "Look under the book." }
    ]
  }
}
```

For separate takes, the [generator kit](src/kit.js) measures each clip, schedules it, and calculates the scene duration. Supply the artwork once. Replacing a take then requires no new timestamps.

```js
import { dialogue, save } from './src/kit.js';
import { readFileSync } from 'node:fs';

const { svg, background, lesson } = JSON.parse(readFileSync('examples/lesson.json'));
const turns = lesson.lines.map(({ start, end, ...line }, i) => ({
  ...line,
  audio: { type: 'file', file: 'take-' + (i + 1) + '.wav' },
}));
const clip = dialogue(turns, { speakers: lesson.speakers, gap: 0.5 });
save('lesson.json', { svg, background, ...clip });
```

### Lesson fields

To add your own subtitles later, set `"panel": false` inside `lesson` or pass `panel: false` to `dialogue`. This hides the lesson text and speech bubbles and skips panel layout. Speech, mouth motion, word actions, `timings.json` and `captions.srt` stay intact. The saved scene remembers this choice. Omit `panel` or set it to `true` to show the text again.

- Each line takes `text` split at spaces or `words` containing objects with `text`, optional `reading`, `color`, `gloss` and `breakBefore`. `gloss` names the words of the `translation` that this word means, and they take the same `color`. Use explicit words for scripts without spaces. Add `translation` to the line. The renderer measures the local fonts and wraps the text. Split a line if it needs more than three rows of text or translation.
- Use `cue` to select a speech or file entry by its zero-based audio index. A single voice is selected automatically. Consecutive untimed lines on one cue share its audible span. The renderer uses loudness, pauses, and text length to estimate word times. Music, effects, and fast speech can shift these estimates. For a dialogue with several speakers, one recording per line gives more reliable boundaries.
- For exact line boundaries, set `start` and `end` in scene seconds. Without a recording, the renderer distributes the words by text length and punctuation. To correct one word, set `"times": [null, 1.35, null]` on a three-word line. The second word starts at 1.35 seconds. Other words keep their estimated times where possible. Set `lesson.hold` to keep automatic lines visible for up to five extra seconds, capped at the next line or the scene end. The default is 0.25 seconds. The kit uses the gap by default.
- Choose a style with the zero-based `speaker` index into `lesson.speakers`. The default is a centered panel near the bottom. Each style accepts `x`, `y` (top), `align` (`left`, `center`, or `right`), maximum `width`, and font `size` in artboard units. Set `accent`, `ink`, and `border` to six-digit hex colors. Use `mode` of `highlight` for the current word or `reveal` for cumulative emphasis. Set `separator` to an empty string for subtitles without spaces.
- Set `tail` on the speaker to a point such as `[240, 350]` or an SVG group ID. The bubble follows the group's origin through camera moves. For a speaking character, draw its open mouth around the origin inside `<g id="talk" display="none">`, position the parent group, and set `"mouth": "talk"`. Speech energy drives the opening. This approximates jaw motion. If the character also has a drawn expression, put its closed mouth in a visible group and name it in `rest`. It hides while the voice is audible and comes back when the voice stops. `person` and `puppet` provide both groups as `<id>-mouth` and `<id>-rest`.
- Set `name` on a speaker to show a name badge on the panel.
- Add `"actions": [{"id":"lift","word":1,"offset":-0.1}]` to a line to start the SVG animation with ID `lift` a tenth of a second before the second word. Omit `word` for line start. Give each action its own animation with a duration and no absolute end.
- Preview and export write `timings.json` and `captions.srt`. The editable scene keeps automatic entries automatic. Use lesson lines instead of regular captions in the same scene. Keep lines ordered and separate. Limits are 160 lines, 48 words per line, and 1,600 words per scene.

## How this relates to Qwen-SVG

This independent implementation takes inspiration from [Qwen-SVG](https://github.com/QwenLM/Qwen-SVG) and implements the windowed MDCT and q9 reconstruction equations in [the paper, section 3.3](https://arxiv.org/html/2612.15631v1). The default `q31` profile is a project extension that uses the same equations with 31 levels in place of 9. It packages editable vector art, motion, text and sound in a single document. The browser reconstructs the audio from coefficients and band envelopes. No remote audio file is needed.

The coding model supplies the artwork. A local compiler supplies the audio coefficients. This project contains no Qwen model weights, inference service or copied example assets. Its XML dialect is independent and makes no claim of byte compatibility with Qwen's research examples. Output quality depends on the model, the brief and visual review.

## Upgrading from Vector Reel

The new command is `code-av`. The `vector-reel` CLI alias, original MCP tool names and legacy `VECTOR_REEL_*` settings still work. The new defaults use `~/Movies/CodeAV`. Existing installations with only `~/Movies/VectorReel` keep using it so you can reopen old results. Point your MCP registration at the new checkout if you move the directory. Old exported SVGs contain their own player.

## Development

Run `npm test` to check the codec profiles, the 48 kHz master, XML restrictions, filter rendering, lights and materials, styles, repeatable exports, the generator kit, contact sheets, cue captions, timeline validation, cross-session MCP editing, MP4 frame timing and browser audio playback. Use `node examples/blue-hour.js` or `node examples/dusk-harbor.js` to regenerate a large scene from its drawing code.

Keep this stdio server local. It validates a restricted SVG vocabulary and renders in isolated Chromium with network requests blocked. Use trusted inputs and updated media libraries. Inspect generated scenes before sharing them.

[MIT license](LICENSE) · Independent project by Samuel Kahessay
