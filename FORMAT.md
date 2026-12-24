# code-av format v1

The editable input is a UTF-8 JSON object. The drawing is a complete SVG string and the timeline uses seconds. The result is a standalone SVG with declarative SMIL animation and an optional score. The exported JSON retains the source cues for later edits.

## Audio path

1. Render local speech, recordings, tone sweeps and deterministic noise into one mono 48,000 Hz master mix. A file cue with `speed` is trimmed first and then stretched without a pitch change. The mixer attenuates hot peaks. The WAV is this master as 16-bit PCM, and the default MP4 soundtrack is AAC encoded from the WAV. With `mp4Audio: "copy"`, the muxer copies the original AAC packets from one validated recording, preserving its channels and sample rate. Any padding beyond the scene is excluded from the WAV and SVG mixes. Neither the WAV nor the MP4 passes through the codec below.
2. For the score inside the SVG, low-pass the master at 7,650 Hz with a 385-tap Blackman-windowed sinc and keep every third sample. The result is 16,000 Hz. Analyze a sine-windowed 1,024-sample block every 512 samples. Zero pad both ends. Each frame is centered on the time in its `at` field. The forward MDCT projection uses a scale of 2/512.
3. Group frames in spans of 16. Each group stores a reference gain in dB. Each frame stores a gain delta and runs of up to 16 integer coefficients. The profile sets the level count L: 9 for `q9` and 31 for `q31`, the default. A coefficient c becomes `sign(c) × min(L, round(L × √(|c| × scale)))`. For instance `27:-3,2 42:6` uses bins 27, 28 and 42.
4. For discarded bins, estimate RMS in 11 bands. The edges in our implementation are 0, 4, 8, 16, 24, 36, 54, 80, 120, 190, 300 and 512. The XML stores frame-index and dB pairs. The decoder interpolates in dB and uses a seeded noise sequence for missing coefficients only.
5. Reconstruct a selected coefficient as `sign(q) × 10^((gainDb + gainOffsetDb)/20) × (q/L)²`. The decoder reads L from the number in the `profile` attribute. Overlap-add the windowed basis, trim the leading hop, and limit the peak. The browser and Node use the same decoder. Only the SVG score is lossy and band-limited. On the speech example, `q9` measures about 20 dB of waveform signal-to-noise ratio and `q31` about 30 dB, for an SVG about 34 percent larger.

Illustrative fragment inside an exported SVG, using the `urn:code-av:v1` namespace.

```xml
<metadata>
  <vr:audio xmlns:vr="urn:code-av:v1" sampleRate="16000" hop="512" profile="q31" samples="16000">
    <vr:band from="80" end="120" knots="0:-100 4:-82 16:-120"/>
    <vr:group gainDb="-20">
      <vr:cosine at="0.032" gainOffsetDb="1" bins="27:-3,2 42:6"/>
    </vr:group>
  </vr:audio>
</metadata>
```

The base frequency, gain rule, window, addressing and coefficient grouping follow [Qwen-SVG, equations 2 and 3](https://arxiv.org/html/2612.15631v1). The paper names only q9. The `q31` profile, our encoder heuristics, XML namespace, exact band boundaries, playback controls and pseudo-random seed are project choices.

## Playback

The script-free render pass freezes SVG time and seeks to frame index divided by fps and never before it, so a change timed to a frame shows on that frame. An export opens the scene on four pages. Each page draws every fourth frame, and FFmpeg receives the frames in order. The SVG clock is paused before it starts, a capture waits until its moment is painted, and Chromium's partial raster is off. The number of pages is fixed as well, because Chromium can draw a frame a few shades differently after other frames. The same scene then gives the same MP4 on one computer. The audio track starts at zero. A partial final frame rounds up to a full frame. Captions use timed opacity switches and an SRT with millisecond boundaries. A caption attached to a speech or file cue starts where that cue becomes audible and ends 0.25 seconds after the cue falls silent. The optional script embedded in the final SVG synchronizes SMIL time to the browser audio clock after a gesture. It runs only in a viewer that permits SVG scripting. Use the MP4 for social platforms and restrictive viewers.

## Trust model

Author data is parsed as XML and checked against element and attribute allowlists. File cues use bare names, an audio directory and a 24 MB input cap. External URLs and user scripts are rejected. Filter primitives are limited to ones that take no reference, so `feImage` is rejected, and `numOctaves` is capped at 6. The renderer serves a single in-memory SVG to its own isolated Chromium context and aborts other requests. Model-created code generators are a separate matter. Review any script before executing it. Do not expose the local MCP server as a public conversion service.
