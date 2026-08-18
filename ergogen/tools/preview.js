#!/usr/bin/env node
'use strict';

// Renders preview.png from keyboard.yaml.
//
//   node tools/preview.js [out.png]
//
// The plate boundary is traced from the extracted chain rather than makerjs'
// toSVGPathData, which emits interior union seams that stroke as phantom edges
// and make solid regions read as cut-outs.

const fs = require('fs');
const path = require('path');
const maker = require('makerjs');
const { Resvg } = require('@resvg/resvg-js');
const g = require('../lib/geometry');

const dest = process.argv[2] || path.join(__dirname, '..', 'preview.png');

// Approximate envelopes, mm. Positions come from the source so they cannot
// drift from the PCB; only the body sizes live here.
const PARTS = {
  promicro: { width: 18, height: 33, label: 'nice!nano', fill: '#b294bb' },
  jstph: { width: 10, height: 8, label: 'LiPo JST', fill: '#cc6666' },
  slider: { width: 12, height: 8, label: 'power', fill: '#81a2be' },
  button: { width: 8, height: 8, label: 'reset', fill: '#81a2be' },
};

const PX_PER_MM = 4;
const PAD = 6;

const { doc, units, points, outlines } = g.load();
const box = g.extents(outlines.case);

const W = box.width + PAD * 2;
const H = box.depth + PAD * 2;
const tx = (x) => (x - box.left + PAD).toFixed(2);
const ty = (y) => (box.top - y + PAD).toFixed(2); // SVG y grows downward

const found = maker.model.findChains(outlines.case);
const chain = Array.isArray(found) ? found[0] : found;
const plate = maker.chain.toKeyPoints(chain, 0.4)
  .map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(2)} ${p[1].toFixed(2)}`)
  .join(' ') + ' Z';

const keys = Object.entries(points).map(([name, p]) => {
  const { width, height } = p.meta;
  const fill = name.includes('thumbs') ? '#f2b134'
    : name.includes('ext_') ? '#4ba69a'
      : '#ccd6de';
  return `<g transform="translate(${tx(p.x)},${ty(p.y)}) rotate(${(-(p.r || 0)).toFixed(2)})">`
    + `<rect x="${(-width / 2).toFixed(2)}" y="${(-height / 2).toFixed(2)}" `
    + `width="${width}" height="${height}" rx="1" fill="${fill}" fill-opacity="0.9" `
    + `stroke="#5a5f66" stroke-width="0.3"/></g>`;
}).join('\n');

const parts = Object.values(doc.pcbs.monoblock.footprints)
  .filter((fp) => PARTS[fp.what] && fp.where && fp.where.shift)
  .map((fp) => {
    const { width, height, label, fill } = PARTS[fp.what];
    const [x, y] = fp.where.shift;
    return `<rect x="${tx(x - width / 2)}" y="${ty(y + height / 2)}" width="${width}" `
      + `height="${height}" rx="1" fill="${fill}" fill-opacity="0.6" stroke="#3b4048" stroke-width="0.35"/>`
      + `<text x="${tx(x)}" y="${ty(y)}" font-size="3.2" text-anchor="middle" `
      + `dominant-baseline="middle" fill="#22252a" font-family="sans-serif">${label}</text>`;
  }).join('\n');

const feet = (outlines.bumpons ? doc.outlines.bumpons[0].where : [])
  .map(({ shift: [x, y] }) => `<circle cx="${tx(x)}" cy="${ty(y)}" r="4" `
    + `fill="none" stroke="#8a94a0" stroke-width="0.4" stroke-dasharray="1.5 1.5"/>`)
  .join('\n');

const caption = `${Object.keys(points).length} keys — `
  + `${box.width.toFixed(1)} × ${box.depth.toFixed(1)} mm — `
  + `${units.splay}° splay — Choc ${units.kx}×${units.ky} pitch`;

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W.toFixed(2)}" height="${H.toFixed(2)}" viewBox="0 0 ${W.toFixed(2)} ${H.toFixed(2)}">
<rect width="100%" height="100%" fill="#ffffff"/>
<g transform="translate(${PAD - box.left},${box.top + PAD}) scale(1,-1)">
  <path d="${plate}" fill="#e6ecf2" stroke="#1d2733" stroke-width="0.8"/>
</g>
${keys}
${parts}
${feet}
<text x="${(W / 2).toFixed(2)}" y="${(H - 1.5).toFixed(2)}" font-size="3.6" text-anchor="middle" font-family="sans-serif" fill="#4a4f57">${caption}</text>
</svg>`;

const png = new Resvg(svg, {
  fitTo: { mode: 'width', value: Math.round(W * PX_PER_MM) },
}).render().asPng();

fs.writeFileSync(dest, png);
console.log(`wrote ${path.relative(process.cwd(), dest)} `
  + `(${box.width.toFixed(1)} × ${box.depth.toFixed(1)} mm, `
  + `${Math.round(W * PX_PER_MM)}px wide, ${(png.length / 1024).toFixed(0)} KB)`);
