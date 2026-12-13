#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { guide } from './guide.js';
import { doctor, render } from './render.js';
import { setup, voices } from './media.js';

const [cmd, source, t = '0'] = process.argv.slice(2);
try {
  setup();
  if (cmd === 'doctor') console.log(JSON.stringify(await doctor(), null, 2));
  else if (cmd === 'voices') console.log(voices().join('\n'));
  else if (cmd === 'guide') console.log(guide);
  else if (['check', 'preview', 'render'].includes(cmd) && source) {
    const result = await render(readFileSync(source === '-' ? 0 : source, 'utf8'), {
      mode: cmd === 'render' ? 'export' : cmd,
      time: Number(t),
    });
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log(
      'Usage: vector-reel doctor | voices | guide | (check|preview|render) <scene.json|art.svg|-> [frameSeconds]',
    );
    if (cmd && cmd !== '--help') process.exitCode = 1;
  }
} catch (err) {
  console.error(err.message);
  process.exitCode = 1;
}
