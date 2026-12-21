#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { guide } from './guide.js';
import { doctor, render } from './render.js';
import { setup, voices } from './media.js';

const [cmd, source, ...rest] = process.argv.slice(2);
const listed = cmd === 'sheet' && rest[0] === '--times';
const plain = ![source, ...rest].includes('--times') && (cmd !== 'sheet' || rest.length < 2);
try {
  setup();
  if (cmd === 'doctor') console.log(JSON.stringify(await doctor(), null, 2));
  else if (cmd === 'voices') console.log(voices().join('\n'));
  else if (cmd === 'guide') console.log(guide);
  else if (['check', 'preview', 'render', 'sheet'].includes(cmd) && source && (listed || plain)) {
    const result = await render(
      readFileSync(source === '-' ? 0 : source, 'utf8'),
      listed
        ? { mode: 'preview', times: rest.slice(1).map((s) => (s.trim() ? Number(s) : NaN)) }
        : cmd === 'sheet'
          ? { mode: 'preview', frames: Number(rest[0] ?? 9) }
          : { mode: cmd === 'render' ? 'export' : cmd, time: Number(rest[0] ?? 0) },
    );
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log(
      'Usage: code-av doctor | voices | guide | (check|preview|render) <scene.json|art.svg|-> [frameSeconds] | sheet <scene.json|-> [frames=9 | --times <seconds>...]',
    );
    if (cmd && cmd !== '--help') process.exitCode = 1;
  }
} catch (err) {
  console.error(err.message);
  process.exitCode = 1;
}
