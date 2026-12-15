import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { parseScene } from '../src/scene.js';

const home = mkdtempSync(join(tmpdir(), 'reel-filters-'));
process.env.CODE_AV_HOME = home;
after(() => rmSync(home, { recursive: true, force: true }));
const doc = (s) => '<svg viewBox="0 0 320 180">' + s + '</svg>';
const scene = (s) => JSON.stringify({ svg: doc(s), duration: 1 });
const lit =
  '<filter id="f">' +
  '<feTurbulence type="fractalNoise" baseFrequency=".02 .05" numOctaves="3" seed="4" stitchTiles="stitch" result="n">' +
  '<animate attributeName="baseFrequency" values=".02 .05;.021 .052" dur="1s"/>' +
  '<animate attributeName="seed" values="1;2" dur="1s" calcMode="discrete"/></feTurbulence>' +
  '<feDisplacementMap in="SourceGraphic" in2="n" scale="12" xChannelSelector="R" yChannelSelector="G">' +
  '<animate attributeName="scale" values="8;16" dur="1s"/></feDisplacementMap>' +
  '<feDiffuseLighting in="n" surfaceScale="6" diffuseConstant="1.2" lighting-color="#ffc9a0" result="d">' +
  '<feDistantLight azimuth="300" elevation="30"><animate attributeName="azimuth" values="300;340" dur="1s"/>' +
  '<animate attributeName="elevation" values="20;40" dur="1s"/></feDistantLight></feDiffuseLighting>' +
  '<feSpecularLighting in="n" surfaceScale="4" specularConstant=".8" specularExponent="18" result="s">' +
  '<fePointLight x="10" y="10" z="80"><animate attributeName="z" values="60;90" dur="1s"/></fePointLight></feSpecularLighting>' +
  '<feDiffuseLighting in="n" result="sp"><feSpotLight x="0" y="0" z="90" pointsAtX="160" pointsAtY="90" pointsAtZ="0" limitingConeAngle="30" specularExponent="2"/>' +
  '<animate attributeName="surfaceScale" values="2;6" dur="1s"/></feDiffuseLighting>' +
  '<feMorphology operator="dilate" radius="2" in="d" result="m"/>' +
  '<feComponentTransfer in="m"><feFuncR type="table" tableValues="0 .5 1"/><feFuncG type="linear" slope="1.2" intercept="-.1"/>' +
  '<feFuncB type="gamma" amplitude="1" exponent="2" offset="0"/><feFuncA type="discrete" tableValues="0 1"/></feComponentTransfer>' +
  '<feTile in="s"/></filter><rect width="320" height="180" filter="url(#f)"/>';

test('filter vocabulary for texture, lighting and distortion validates', () => {
  assert.equal(parseScene(scene(lit)).art.animated, true);
});

test('filters still refuse external content and unbounded octaves', () => {
  for (const raw of [
    '<filter id="f"><feImage href="#r"/></filter><rect id="r"/>',
    '<rect id="r"/><filter id="f"><feTile href="#r"/></filter>',
    '<rect id="r"/><filter id="f"><feTurbulence href="#r"/></filter>',
    '<linearGradient id="g"/><filter id="f"><feDiffuseLighting lighting-color="url(#g)"><feDistantLight/></feDiffuseLighting></filter>',
    '<filter id="f"><feComponentTransfer><feFuncR type="table" tableValues="url(https://example.org)"/></feComponentTransfer></filter>',
    '<filter id="f"><feTurbulence numOctaves="7"/></filter>',
    '<filter id="f"><feTurbulence numOctaves="0"/></filter>',
    '<filter id="f"><feTurbulence numOctaves="2.5"/></filter>',
    '<filter id="f"><feTurbulence numOctaves="99999"/></filter>',
    '<filter id="f"><feTurbulence><animate attributeName="numOctaves" values="1;6" dur="1s"/></feTurbulence></filter>',
  ])
    assert.throws(() => parseScene(scene(raw)), raw);
  assert.ok(parseScene(scene('<filter id="f"><feTurbulence numOctaves="6"/></filter>')));
});

test('Chromium draws a turbulence fill', async () => {
  const { render } = await import('../src/render.js');
  const svg = doc(
    '<filter id="n" x="0" y="0" width="1" height="1"><feTurbulence baseFrequency=".05" numOctaves="2"/></filter>' +
      '<rect width="320" height="180" fill="#000" filter="url(#n)"/>',
  );
  const { files } = await render(svg, { mode: 'preview' });
  const gray = execFileSync('ffmpeg', [
    '-v',
    'error',
    '-i',
    files.png,
    '-f',
    'rawvideo',
    '-pix_fmt',
    'gray',
    '-',
  ]);
  assert.equal(gray.length, 320 * 180);
  assert.ok(new Set(gray).size > 40, 'expected a noisy fill');
});
