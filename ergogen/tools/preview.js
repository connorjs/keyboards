#!/usr/bin/env node
// Render an annotated SVG preview of the board.
//
//   node tools/preview.js 03-pcb.yaml preview.svg
//
// The plate boundary is drawn from the extracted chain polygon rather than
// makerjs' toSVGPathData: that exporter emits interior union seams, which
// stroke as phantom edges and make solid regions look like cut-outs.

const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');
const m = require('makerjs');
const prep = require('ergogen/src/prepare');
const units_lib = require('ergogen/src/units');
const points_lib = require('ergogen/src/points');
const outlines_lib = require('ergogen/src/outlines');

const src = process.argv[2] || path.join(__dirname, '..', 'keyboard.yaml');
const dest = process.argv[3] || path.join(__dirname, '..', 'preview.svg');

const cfg = prep.unnest(yaml.load(fs.readFileSync(src, 'utf8')));
const units = units_lib.parse(cfg);
const points = points_lib.parse(cfg.points, units);
const outlines = outlines_lib.parse(cfg.outlines, points, units);

const ext = m.measure.modelExtents(outlines.case);
const pad = 6;
const W = (ext.high[0] - ext.low[0]) + pad * 2;
const H = (ext.high[1] - ext.low[1]) + pad * 2;
const tx = x => (x - ext.low[0] + pad).toFixed(2);
const ty = y => (ext.high[1] - y + pad).toFixed(2); // SVG y grows downward

let chains = m.model.findChains(outlines.case);
if (!Array.isArray(chains)) chains = [chains];
const poly = m.chain.toKeyPoints(chains[0], 0.4);
const casePath = poly.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(2) + ' ' + p[1].toFixed(2)).join(' ') + ' Z';

let keys = '';
for (const [name, p] of Object.entries(points)) {
  const w = p.meta.width, h = p.meta.height, r = -(p.r || 0);
  const fill = name.includes('thumbs') ? '#f2b134'
             : name.includes('ext_')   ? '#4ba69a'
             : '#ccd6de';
  keys += `<g transform="translate(${tx(p.x)},${ty(p.y)}) rotate(${r.toFixed(2)})">`
        + `<rect x="${(-w/2).toFixed(2)}" y="${(-h/2).toFixed(2)}" width="${w}" height="${h}" `
        + `rx="1" fill="${fill}" fill-opacity="0.9" stroke="#5a5f66" stroke-width="0.3"/></g>\n`;
}

// approximate component envelopes, mm
const comps = [
  ['nice!nano', 0, -28, 18, 33, '#b294bb'],
  ['LiPo JST',  0, -52, 10,  8, '#cc6666'],
  ['power',     0,  -4, 12,  8, '#81a2be'],
  ['reset',     0,   8,  8,  8, '#81a2be'],
];
let comp = '';
for (const [n, x, y, w, h, c] of comps) {
  comp += `<rect x="${tx(x - w/2)}" y="${ty(y + h/2)}" width="${w}" height="${h}" rx="1" `
        + `fill="${c}" fill-opacity="0.6" stroke="#3b4048" stroke-width="0.35"/>`
        + `<text x="${tx(x)}" y="${ty(y)}" font-size="3.2" text-anchor="middle" `
        + `dominant-baseline="middle" fill="#22252a" font-family="sans-serif">${n}</text>\n`;
}

const caption = `58 keys - ${(ext.high[0]-ext.low[0]).toFixed(1)} x ${(ext.high[1]-ext.low[1]).toFixed(1)} mm`
              + ` - ${units.splay} deg splay - Choc ${units.kx}x${units.ky}`;

fs.writeFileSync(dest, `<svg xmlns="http://www.w3.org/2000/svg" width="${W.toFixed(1)}mm" height="${H.toFixed(1)}mm" viewBox="0 0 ${W.toFixed(2)} ${H.toFixed(2)}">
<rect width="100%" height="100%" fill="#ffffff"/>
<g transform="translate(${pad - ext.low[0]},${ext.high[1] + pad}) scale(1,-1)">
  <path d="${casePath}" fill="#e6ecf2" stroke="#1d2733" stroke-width="0.8"/>
</g>
${keys}${comp}
<text x="${(W/2).toFixed(1)}" y="${(H-1.5).toFixed(1)}" font-size="3.6" text-anchor="middle" font-family="sans-serif" fill="#4a4f57">${caption}</text>
</svg>`);

console.log(`wrote ${dest}  (${W.toFixed(1)} x ${H.toFixed(1)} mm)`);
