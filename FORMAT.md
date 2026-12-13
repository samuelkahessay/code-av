# Vector Reel format v1

The editable input is a UTF-8 JSON object. The drawing is a complete SVG string and the timeline uses seconds. The result is a standalone SVG with declarative SMIL animation and an optional score. The exported JSON retains the source cues for later edits.

## Audio path

1. Render local speech, recordings, tone sweeps and deterministic noise into a mono 16,000 Hz mix. The mixer attenuates hot peaks before encoding.
2. Analyze a sine-windowed 1,024-sample block every 512 samples. Zero pad both ends. Each frame is centered on the time in its `at` field. The forward MDCT projection uses a scale of 2/512.
3. Group frames in spans of 16. Each group stores a reference gain in dB. Each frame stores a gain delta and runs of up to 16 integer q9 coefficients. For instance `27:-3,2 42:6` uses bins 27, 28 and 42.
4. For discarded bins, estimate RMS in 11 bands. The edges in our implementation are 0, 4, 8, 16, 24, 36, 54, 80, 120, 190, 300 and 512. The XML stores frame-index and dB pairs. The decoder interpolates in dB and uses a seeded noise sequence for missing coefficients only.
5. Reconstruct a selected coefficient as `sign(q) × 10^((gainDb + gainOffsetDb)/20) × (q/9)²`. Overlap-add the windowed basis, trim the leading hop, and limit the peak. The browser and Node use the same decoder. WAV and MP4 audio start from this decoded signal. The format is lossy and band-limited. Keep original recordings for archival use.

Illustrative fragment inside an exported SVG, using the `urn:vector-reel:v1` namespace.

```xml
<metadata>
  <vr:audio xmlns:vr="urn:vector-reel:v1" sampleRate="16000" hop="512" profile="q9" samples="16000">
    <vr:band from="80" end="120" knots="0:-100 4:-82 16:-120"/>
    <vr:group gainDb="-20">
      <vr:cosine at="0.032" gainOffsetDb="1" bins="27:-3,2 42:6"/>
    </vr:group>
  </vr:audio>
</metadata>
```

The base frequency, gain rule, window, addressing and coefficient grouping follow [Qwen-SVG, equations 2 and 3](https://arxiv.org/html/2612.15631v1). Our encoder heuristics, XML namespace, exact band boundaries, playback controls and pseudo-random seed are project choices.

## Playback

The script-free render pass freezes SVG time and seeks to frame index divided by fps. The audio track starts at zero. A partial final frame rounds up to a full frame. Captions use timed opacity switches and an SRT with millisecond boundaries. The optional script embedded in the final SVG synchronizes SMIL time to the browser audio clock after a gesture. It runs only in a viewer that permits SVG scripting. Use the MP4 for social platforms and restrictive viewers.

## Trust model

Author data is parsed as XML and checked against element and attribute allowlists. File cues use bare names, an audio directory and a 24 MB input cap. External URLs and user scripts are rejected. The renderer serves a single in-memory SVG to its own isolated Chromium context and aborts other requests. Model-created code generators are a separate matter. Review any script before executing it. Do not expose the local MCP server as a public conversion service.
