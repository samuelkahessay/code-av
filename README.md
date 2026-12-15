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
| `reel_render` | Accepts a string containing scene JSON, a still SVG, a saved filename or an earlier result ID. Choose `check`, `preview` or `export`. In `preview`, set `frames` from 2 to 16 to get one labeled contact sheet of the whole timeline. |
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
node src/cli.js preview examples/night-market.json 1.8
node src/cli.js render examples/night-market.json 1.8
node src/cli.js render examples/lantern.svg
node src/cli.js voices
```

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
- **Sound.** Mix tones, filtered noise, [installed macOS voices](examples/speech.json) or recordings. Put a WAV, MP3, FLAC, AIFF, M4A or OGG in `~/Movies/CodeAV/audio/` and use `{"type":"file","file":"voice.wav","at":0.3}`. Choose a suitable licensed voice or recording before publishing. System voices and fonts vary by computer. The WAV and the MP4 soundtrack carry the full 48 kHz mono mix. Only the score inside the playable SVG is compressed and limited to 8 kHz. Set `"audioProfile": "q9"` for a smaller, rougher embedded score than the default `q31`.
- **Subtitles.** Time two lines of Unicode text per cue. The renderer measures the text, burns it into the animation and writes an SRT. Install a font that covers your language. To skip hand timing, put `"caption": {"text": "…", "translation": "…"}` on a speech or file cue. The caption then covers the span where that cue is audible.
- **Voice timing.** Preview and export report `spoken`, the measured start and end of every speech and file cue in scene seconds. Use it to place the next cue and to time animation to the voice. In a generator, `spoken(audio)` from the kit returns the same list before you build the scene.
- **Outputs.** Every preview and export includes `scene.json`, `scene.svg` and `frame.png`. A preview with `frames` set adds `sheet.png`, a contact sheet at most 1920 pixels wide. Its frames sit on black, as in the MP4, and the scene cannot move or hide the time labels. Timed exports add H.264 MP4, scored exports add 48 kHz PCM WAV and captioned scenes include SRT. Preview skips mixing and movie encoding. Edit `scene.json` to render again. Keep recording files available for edits.
- **Limits.** Up to 90 seconds, 60 fps, 3840 pixels per side, 8.29 megapixels, six billion rendered pixels per clip and 1 MB of input. Use even dimensions for movies. A full 1080 × 1920 clip at 30 fps fits the 90-second limit. Split longer videos into shots.
- **Paths.** Set `CODE_AV_HOME` to change the parent of `audio/`, `scenes/` and `renders/`. The MCP server only accepts saved input filenames within `scenes/` or result IDs. The CLI can read an explicit path. Set `CODE_AV_CHROMIUM` to use a specific compatible Chromium executable.

For details see [the model instructions](src/guide.js), [scene validation](src/scene.js) and [codec notes](FORMAT.md).

## How this relates to Qwen-SVG

This independent implementation takes inspiration from [Qwen-SVG](https://github.com/QwenLM/Qwen-SVG) and implements the windowed MDCT and q9 reconstruction equations in [the paper, section 3.3](https://arxiv.org/html/2612.15631v1). The default `q31` profile is a project extension that uses the same equations with 31 levels in place of 9. It packages editable vector art, motion, text and sound in a single document. The browser reconstructs the audio from coefficients and band envelopes. No remote audio file is needed.

The coding model supplies the artwork. A local compiler supplies the audio coefficients. This project contains no Qwen model weights, inference service or copied example assets. Its XML dialect is independent and makes no claim of byte compatibility with Qwen's research examples. Output quality depends on the model, the brief and visual review.

## Upgrading from Vector Reel

The new command is `code-av`. The `vector-reel` CLI alias, original MCP tool names and legacy `VECTOR_REEL_*` settings still work. The new defaults use `~/Movies/CodeAV`. Existing installations with only `~/Movies/VectorReel` keep using it so you can reopen old results. Point your MCP registration at the new checkout if you move the directory. Old exported SVGs contain their own player.

## Development

Run `npm test` to check the codec profiles, the 48 kHz master, XML restrictions, filter rendering, the generator kit, contact sheets, cue captions, timeline validation, cross-session MCP editing, MP4 frame timing and browser audio playback. Use `node examples/blue-hour.js` or `node examples/dusk-harbor.js` to regenerate a large scene from its drawing code.

Keep this stdio server local. It validates a restricted SVG vocabulary and renders in isolated Chromium with network requests blocked. Use trusted inputs and updated media libraries. Inspect generated scenes before sharing them.

[MIT license](LICENSE) · Independent project by Samuel Kahessay
