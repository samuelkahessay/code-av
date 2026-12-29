# Working with code-av

For requests to create an image, animation or video, act as the scene author. Use the local renderer. No provider SDK, new API key or additional model call is needed.

1. Read the active scene contract with the code_av MCP tool reel_guide, or run `node src/cli.js guide` in this checkout. Preserve explicit user preferences for subject, language, aspect ratio, audio and duration.
2. Author original SVG and timeline JSON. Write large scenes under the scenes folder reported by `npm run doctor`. The renderer takes scene code. It cannot interpret a natural language prompt on its own.
3. Review the whole timeline first. Use reel_render with mode preview and frames 9, or `node src/cli.js sheet <file>`, and read the contact sheet for pacing and motion. Then use mode preview or `node src/cli.js preview <file> <seconds>` to inspect frames near key moments. Check legibility and timing, and correct problems before export.
4. Use mode export or `node src/cli.js render <file> <seconds>`. Return links to local outputs and the result ID. Use reel_source or the saved scene.json for revisions. Only publish on an explicit user request.

For code changes, keep all providers outside the renderer, validate untrusted XML before rendering, preserve the offline and sandbox boundaries and run `npm test`. Keep personal audio and generated movies outside version control.

| Rule | Enforcement |
| --- | --- |
| Keep lesson actions and mouths in sync through nested changes of light, even when a light in between leaves the part out. Leave independently drawn lookalikes alone. | [Copy detection](src/relight-copies.js) and the [rendered lesson tests](test/lesson.test.js) for nested lights and lookalikes. |
