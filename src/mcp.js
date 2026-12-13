import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { readdirSync, readFileSync, realpathSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { guide } from './guide.js';
import { render } from './render.js';
import { setup, paths, localFile, voices } from './media.js';

setup();
const server = new McpServer(
  { name: 'vector-reel', version: '1.0.0' },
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
      'Get the Vector Reel scene format, sample and animation/audio instructions. Call before authoring SVGs, motion graphics, captions or narrated videos. Optionally list available voices and audio files.',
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
      'Read editable scene JSON by a previous Vector Reel result id, or a .json or .svg filename in the scenes folder, to revise with any model.',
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
      'Turn the scene you authored into a standalone SVG, PNG, MP4, sound and captions locally. Use reel_guide for the format. Use preview to visually check frames before export.',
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
        .describe('Validate only, silent PNG preview, or finished media.'),
      time: z.number().min(0).max(90).default(0).describe('Seconds into the animation for the PNG.'),
      image: z
        .boolean()
        .optional()
        .describe('Return the PNG in the tool response. Defaults to true for preview.'),
    },
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
  },
  async ({ source, mode, time, image }, extra) => {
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
      const result = await render(load(source), { mode, time, progress });
      const content = [msg(result)];
      if ((image ?? mode === 'preview') && result.files) {
        const data = readFileSync(result.files.png);
        if (data.length < 3_000_000)
          content.push({ type: 'image', mimeType: 'image/png', data: data.toString('base64') });
        else content.push(msg('PNG exceeds inline size. Review the local frame.png file.'));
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
