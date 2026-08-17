#!/usr/bin/env node
// Geometry + wiring sanity check for the monoblock ergogen configs.
//
//   npm i ergogen makerjs js-yaml
//   node tools/check.js ../03-pcb.yaml
//
// Checks, in order:
//   1. key count and left/right split
//   2. physical key-to-key collisions (SAT on the rotated key rectangles)
//   3. matrix wiring -- every key must own a unique (column_net, row_net)
//   4. overall footprint
//   5. outline connectivity -- the plate must be ONE closed loop
//
// Exits non-zero on any failure so it can gate a build.

const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');
const m = require('makerjs');
const prep = require('ergogen/src/prepare');
const units_lib = require('ergogen/src/units');
const points_lib = require('ergogen/src/points');
const outlines_lib = require('ergogen/src/outlines');

const file = process.argv[2] || path.join(__dirname, '..', '03-pcb.yaml');
const cfg = prep.unnest(yaml.load(fs.readFileSync(file, 'utf8')));
const units = units_lib.parse(cfg);
const points = points_lib.parse(cfg.points, units);

let failures = 0;
const ok = (label, pass, detail) => {
  console.log(`  ${pass ? 'PASS' : 'FAIL'}  ${label}${detail ? ' -- ' + detail : ''}`);
  if (!pass) failures++;
};

console.log(`\nchecking ${path.basename(file)}\n`);

// ---- 1. key count -------------------------------------------------------
const names = Object.keys(points);
const left = names.filter(n => !n.startsWith('mirror_'));
const right = names.filter(n => n.startsWith('mirror_'));
ok('key count', names.length === 58, `${names.length} keys (${left.length} left / ${right.length} right)`);
ok('asymmetric split', left.length === 27 && right.length === 31, 'expect 27 left / 31 right');

// ---- 2. collisions ------------------------------------------------------
const corners = p => {
  const w = p.meta.width, h = p.meta.height, r = (p.r || 0) * Math.PI / 180;
  return [[-w/2,-h/2],[w/2,-h/2],[w/2,h/2],[-w/2,h/2]].map(([dx,dy]) => [
    p.x + dx*Math.cos(r) - dy*Math.sin(r),
    p.y + dx*Math.sin(r) + dy*Math.cos(r),
  ]);
};
const penetration = (a, b) => {
  let best = Infinity;
  for (const poly of [a, b]) {
    for (let i = 0; i < poly.length; i++) {
      const [x1,y1] = poly[i], [x2,y2] = poly[(i+1) % poly.length];
      let ax = -(y2-y1), ay = (x2-x1);
      const n = Math.hypot(ax, ay); if (!n) continue;
      ax /= n; ay /= n;
      const pa = a.map(([x,y]) => x*ax + y*ay);
      const pb = b.map(([x,y]) => x*ax + y*ay);
      best = Math.min(best, Math.min(Math.max(...pa), Math.max(...pb)) - Math.max(Math.min(...pa), Math.min(...pb)));
    }
  }
  return best;
};
const boxes = {}; for (const n of names) boxes[n] = corners(points[n]);
const clashes = [];
for (let i = 0; i < names.length; i++)
  for (let j = i+1; j < names.length; j++) {
    const d = penetration(boxes[names[i]], boxes[names[j]]);
    if (d > 0.01) clashes.push(`${names[i]}/${names[j]} by ${d.toFixed(2)}mm`);
  }
ok('no key collisions', clashes.length === 0, clashes.length ? clashes.slice(0,3).join(', ') : 'none');

// ---- 3. matrix wiring ---------------------------------------------------
const seen = new Map();
for (const n of names) {
  const k = `${points[n].meta.column_net}/${points[n].meta.row_net}`;
  seen.set(k, (seen.get(k) || 0) + 1);
}
const dupes = [...seen.entries()].filter(([, v]) => v > 1);
const cols = new Set(names.map(n => points[n].meta.column_net));
const rows = new Set(names.map(n => points[n].meta.row_net));
ok('unique matrix intersections', dupes.length === 0,
   `${seen.size} intersections for ${names.length} keys` + (dupes.length ? ` -- COLLIDING: ${dupes.slice(0,3).map(d=>d[0]).join(', ')}` : ''));
ok('GPIO budget', cols.size + rows.size <= 18, `${cols.size} cols + ${rows.size} rows = ${cols.size + rows.size} pins (Pro Micro exposes 18)`);

// ---- 4. footprint -------------------------------------------------------
const xs = names.flatMap(n => boxes[n].map(c => c[0]));
const ys = names.flatMap(n => boxes[n].map(c => c[1]));
const W = Math.max(...xs) - Math.min(...xs) + 6;
const H = Math.max(...ys) - Math.min(...ys) + 6;
ok('fits MacBook chassis (312.6mm)', W <= 312.6, `${W.toFixed(1)} x ${H.toFixed(1)} mm incl. 3mm bezel`);

// ---- 5. outline connectivity -------------------------------------------
if (cfg.outlines) {
  const outlines = outlines_lib.parse(cfg.outlines, points, units);
  for (const [name, model] of Object.entries(outlines)) {
    let chains = m.model.findChains(model) || [];
    if (!Array.isArray(chains)) chains = [chains];
    if (name === 'case') {
      ok('plate is one connected body', chains.length === 1 && chains[0].endless,
         `${chains.length} loop(s)`);
    }
  }
}

console.log(`\n${failures ? failures + ' CHECK(S) FAILED' : 'all checks passed'}\n`);
process.exit(failures ? 1 : 0);
