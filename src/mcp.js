import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { readdirSync, readFileSync, realpathSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { guide } from './guide.js';
import { render, inlineBytes } from './render.js';
import { setup, paths, localFile, voices } from './media.js';

setup();
const server = new McpServer(
  { name: 'code-av', version: '1.1.0' },
  {
    instructions:
      'For a requested SVG, animation or narrated video, use reel_guide, author a scene using the active model, then reel_render. No remote generator or key.',
  },
);
const msg = (value) => ({
  type: 'text',
  text: typeof value === 'string' ? value : JSON.stringify(value, null, 2),
});
const readOnly = { readOnlyHint: true, openWorldHint: false };
function load(ref) {
  ref = ref.trim();
  if (ref.startsWith('{') || ref.startsWith('<') || ref.startsWith('```')) return ref;
  if (/\.(json|svg)$/i.test(ref)) return localFile(paths.scenes, ref, 1e6).toString();
  if (!/^[a-z0-9-]+-[A-Za-z0-9]{6}$/.test(ref))
    throw Error('Use inline JSON, SVG, a scene filename or an export id. Call reel_guide for syntax.');
  const dir = realpathSync(join(paths.renders, ref));
  if (dirname(dir) !== realpathSync(paths.renders)) throw Error('Outside renders.');
  return localFile(dir, 'scene.json', 1e6).toString();
}

server.registerTool(
  'reel_guide',
  {
    description:
      'Get the code-av scene format, sample and animation/audio instructions. Call before authoring SVGs, motion graphics, captions or narrated videos. Optionally list available voices and audio files.',
    inputSchema: { assets: z.boolean().optional() },
    annotations: readOnly,
  },
  async ({ assets }) => ({
    content: [
      msg(guide),
      ...(assets
        ? [
            msg({
              voices: voices(),
              audio: readdirSync(paths.audio)
                .filter((n) => /\.(wav|mp3|m4a|flac|aiff?|ogg)$/i.test(n))
                .slice(0, 120),
            }),
          ]
        : []),
    ],
  }),
);

server.registerTool(
  'reel_source',
  {
    description:
      'Read editable scene JSON by a previous code-av result id, or a .json or .svg filename in the scenes folder, to revise with any model.',
    inputSchema: { reference: z.string().max(160) },
    annotations: readOnly,
  },
  async ({ reference }) => ({ content: [msg(load(reference))] }),
);

let busy = false;
server.registerTool(
  'reel_render',
  {
    description:
      'Turn the scene you authored into a standalone SVG, PNG, MP4, sound and captions locally. Use reel_guide for the format. Before export, preview with frames 6 to 9 to see motion and pacing across the whole timeline in one labeled contact sheet, then use time for one detail or times for a sheet of selected moments.',
    inputSchema: {
      source: z
        .string()
        .max(1000000)
        .describe(
          'Inline JSON scene string or still SVG, a bare filename in the scenes folder or a prior result id. Not a prose prompt.',
        ),
      mode: z
        .enum(['check', 'preview', 'export'])
        .default('export')
        .describe('Validate only, silent PNG preview or contact sheet, or finished media.'),
      time: z.number().min(0).max(90).default(0).describe('Seconds into the animation for the PNG.'),
      frames: z
        .number()
        .int()
        .min(1)
        .max(16)
        .optional()
        .describe(
          'Preview only. With 2 to 16, returns one contact sheet of evenly spaced frames, each labeled with its time in seconds, in reading order.',
        ),
      times: z
        .array(z.number().min(0).max(90))
        .min(2)
        .max(16)
        .optional()
        .describe(
          'Preview only. List 2 to 16 timestamps in seconds, each at or after zero and before the end of the scene. Omit frames. The labeled sheet keeps your order and any repeats.',
        ),
      image: z
        .boolean()
        .optional()
        .describe('Return the PNG in the tool response. Defaults to true for preview.'),
    },
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
  },
  async ({ source, mode, time, frames, times, image }, extra) => {
    if (busy)
      return { isError: true, content: [msg('An export is in progress. Retry when it finishes.')] };
    busy = true;
    try {
      const token = extra._meta?.progressToken;
      const progress =
        token === undefined
          ? null
          : (progress, total) =>
              extra.sendNotification({
                method: 'notifications/progress',
                params: { progressToken: token, progress, total },
              });
      const result = await render(load(source), { mode, time, frames, times, progress });
      const content = [msg(result)];
      if ((image ?? mode === 'preview') && result.files) {
        const file = result.files.sheet ?? result.files.png;
        const data = readFileSync(file);
        if (data.length < inlineBytes)
          content.push({ type: 'image', mimeType: 'image/png', data: data.toString('base64') });
        else content.push(msg('PNG exceeds inline size. Review the local file ' + file));
      }
      return { content };
    } catch (err) {
      return { isError: true, content: [msg(err.message.slice(0, 1600))] };
    } finally {
      busy = false;
    }
  },
);
await server.connect(new StdioServerTransport());
