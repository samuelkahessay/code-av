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
- **Sound.** Mix tones, filtered noise, [installed macOS voices](examples/speech.json) or recordings. Put a WAV, MP3, FLAC, AIFF, M4A or OGG in `~/Movies/CodeAV/audio/` and use `{"type":"file","file":"voice.wav","at":0.3}`. Choose a suitable licensed voice or recording before publishing. System voices and fonts vary by computer. The WAV and the default MP4 soundtrack carry the full 48 kHz mono mix. Only the score inside the playable SVG is compressed and limited to 8 kHz. Set `"audioProfile": "q9"` for a smaller, rougher embedded score than the default `q31`.
- **Original recording.** Set `"mp4Audio": "copy"` with one `{"type":"file","file":"take.m4a","volume":1}` cue to preserve AAC packets and stereo in the MP4. Start at zero and omit the cue duration. Use a self-contained, unfragmented, single-track AAC M4A with its index first (fast start). The scene and recording must be within 30 ms of each other. Preview checks the recording. For cuts, volume changes, or additional tracks use the default mix.
- **Subtitles.** Time two lines of Unicode text per cue. The renderer measures the text, burns it into the animation and writes an SRT. Install a font that covers your language. To skip hand timing, put `"caption": {"text": "…", "translation": "…"}` on a speech or file cue. The caption then covers the span where that cue is audible.
- **Voice timing.** Preview and export report `spoken`, the measured start and end of every speech and file cue in scene seconds. Use it to place the next cue and to time animation to the voice. In a generator, `spoken(audio)` from the kit returns the same list before you build the scene.
- **Outputs.** Every preview and export includes `scene.json`, `scene.svg` and `frame.png`. A preview with `frames` greater than one or a list of `times` adds `sheet.png`, a contact sheet at most 1920 pixels wide. Its frames sit on black, as in the MP4, and the scene cannot move or hide the time labels. Timed exports add H.264 MP4, scored exports add 48 kHz PCM WAV and captioned scenes include SRT. Preview skips mixing and movie encoding. Edit `scene.json` to render again. Keep recording files available for edits.
- **Limits.** Up to 90 seconds, 60 fps, 3840 pixels per side, 8.29 megapixels, six billion rendered pixels per clip and 1 MB of input. Use even dimensions for movies. A full 1080 × 1920 clip at 30 fps fits the 90-second limit. Split longer videos into shots.
- **Paths.** Set `CODE_AV_HOME` to change the parent of `audio/`, `scenes/` and `renders/`. The MCP server only accepts saved input filenames within `scenes/` or result IDs. The CLI can read an explicit path. Set `CODE_AV_CHROMIUM` to use a specific compatible Chromium executable.

For details see [the model instructions](src/guide.js), [scene validation](src/scene.js) and [codec notes](FORMAT.md).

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

- Each line takes `text` split at spaces or `words` containing objects with `text`, optional `reading`, `color`, and `breakBefore`. Use explicit words for scripts without spaces. Add `translation` to the line. The renderer measures the local fonts and wraps the text. Split a line if it needs more than three rows of text or translation.
- Use `cue` to select a speech or file entry by its zero-based audio index. A single voice is selected automatically. Consecutive untimed lines on one cue share its audible span. The renderer uses loudness, pauses, and text length to estimate word times. Music, effects, and fast speech can shift these estimates. For a dialogue with several speakers, one recording per line gives more reliable boundaries.
- For exact line boundaries, set `start` and `end` in scene seconds. Without a recording, the renderer distributes the words by text length and punctuation. To correct one word, set `"times": [null, 1.35, null]` on a three-word line. The second word starts at 1.35 seconds. Other words keep their estimated times where possible. Set `lesson.hold` to keep automatic lines visible for up to five extra seconds, capped at the next line or the scene end. The default is 0.25 seconds. The kit uses the gap by default.
- Choose a style with the zero-based `speaker` index into `lesson.speakers`. The default is a centered panel near the bottom. Each style accepts `x`, `y` (top), `align` (`left`, `center`, or `right`), maximum `width`, and font `size` in artboard units. Set `accent`, `ink`, and `border` to six-digit hex colors. Use `mode` of `highlight` for the current word or `reveal` for cumulative emphasis. Set `separator` to an empty string for subtitles without spaces.
- Set `tail` on the speaker to a point such as `[240, 350]` or an SVG group ID. The bubble follows the group's origin through camera moves. For a speaking character, draw its open mouth around the origin inside `<g id="talk" display="none">`, position the parent group, and set `"mouth": "talk"`. Speech energy drives the opening. This approximates jaw motion.
- Add `"actions": [{"id":"lift","word":1,"offset":-0.1}]` to a line to start the SVG animation with ID `lift` a tenth of a second before the second word. Omit `word` for line start. Give each action its own animation with a duration and no absolute end.
- Preview and export write `timings.json` and `captions.srt`. The editable scene keeps automatic entries automatic. Use lesson lines instead of regular captions in the same scene. Keep lines ordered and separate. Limits are 160 lines, 48 words per line, and 1,600 words per scene.

## How this relates to Qwen-SVG

This independent implementation takes inspiration from [Qwen-SVG](https://github.com/QwenLM/Qwen-SVG) and implements the windowed MDCT and q9 reconstruction equations in [the paper, section 3.3](https://arxiv.org/html/2612.15631v1). The default `q31` profile is a project extension that uses the same equations with 31 levels in place of 9. It packages editable vector art, motion, text and sound in a single document. The browser reconstructs the audio from coefficients and band envelopes. No remote audio file is needed.

The coding model supplies the artwork. A local compiler supplies the audio coefficients. This project contains no Qwen model weights, inference service or copied example assets. Its XML dialect is independent and makes no claim of byte compatibility with Qwen's research examples. Output quality depends on the model, the brief and visual review.

## Upgrading from Vector Reel

The new command is `code-av`. The `vector-reel` CLI alias, original MCP tool names and legacy `VECTOR_REEL_*` settings still work. The new defaults use `~/Movies/CodeAV`. Existing installations with only `~/Movies/VectorReel` keep using it so you can reopen old results. Point your MCP registration at the new checkout if you move the directory. Old exported SVGs contain their own player.

## Development

Run `npm test` to check the codec profiles, the 48 kHz master, XML restrictions, filter rendering, the generator kit, contact sheets, cue captions, timeline validation, cross-session MCP editing, MP4 frame timing and browser audio playback. Use `node examples/blue-hour.js` or `node examples/dusk-harbor.js` to regenerate a large scene from its drawing code.

Keep this stdio server local. It validates a restricted SVG vocabulary and renders in isolated Chromium with network requests blocked. Use trusted inputs and updated media libraries. Inspect generated scenes before sharing them.

[MIT license](LICENSE) · Independent project by Samuel Kahessay
