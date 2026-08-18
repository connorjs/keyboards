'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const yaml = require('js-yaml');
const fs = require('fs');
const ergogen = require('ergogen');
const g = require('../lib/geometry');

const ROW_PITCH = 17;
const SWITCH = 'PG1350';
const DIODE = 'ComboDiode';

async function build(mutate = null) {
  const doc = yaml.load(fs.readFileSync(g.SOURCE, 'utf8'));
  if (mutate) mutate(doc);
  const result = await ergogen.process(doc, true, () => {});
  return result.pcbs.monoblock;
}

const modules = (pcb, name) => pcb.split(/\n\s*\(module\s/).slice(1).filter((m) => m.startsWith(name));

// Non-plated holes: the hotswap socket cavity and the switch legs.
const nonPlated = (mod) => [...mod.matchAll(
  /\(pad\s+\S+\s+np_thru_hole\s+circle\s+\(at\s+([-\d.]+)\s+([-\d.]+)\)\s+\(size\s+([\d.]+)/g,
)].map((m) => ({ x: +m[1], y: +m[2], r: +m[3] / 2 }));

// Plated drills, e.g. the diode's own through-hole pads.
const plated = (mod) => [...mod.matchAll(
  /\(pad\s+\S+\s+thru_hole\s+\S+\s+\(at\s+([-\d.]+)\s+([-\d.]+)[^)]*\)\s+\(size\s+[\d.]+\s+[\d.]+\)\s+\(drill\s+([\d.]+)/g,
)].map((m) => ({ x: +m[1], y: +m[2], r: +m[3] / 2 }));

const countSmd = (pcb) => (pcb.match(/\(pad\s+\S+\s+smd\s+/g) || []).length;
const countNonPlated = (pcb) => (pcb.match(/\(pad\s+\S+\s+np_thru_hole\s+/g) || []).length;

// Duplicate drill coordinates within a single footprint -- two drills at the
// same place is a manufacturing defect, not a redundancy.
function duplicateDrills(pcb) {
  let total = 0;
  const where = new Set();
  for (const mod of modules(pcb, SWITCH)) {
    const seen = new Map();
    for (const h of nonPlated(mod)) {
      const key = `${h.x},${h.y}`;
      seen.set(key, (seen.get(key) || 0) + 1);
    }
    for (const [key, n] of seen) {
      if (n > 1) {
        total += n - 1;
        where.add(key);
      }
    }
  }
  return { total, where: [...where] };
}

test('the shipped PCB drills each switch hole exactly once', async () => {
  const pcb = await build();
  assert.equal(modules(pcb, SWITCH).length, 58);
  assert.deepEqual(duplicateDrills(pcb), { total: 0, where: [] });
});

// `reverse` exists so one panel can serve both halves of a SPLIT board.
// Ergogen mirrors a point by negating x and r and emitting a plain (at x y r);
// there is no copper-mirror path. On a unibody it only duplicates hardware.
test('reverse: true duplicates hardware and must stay off', async () => {
  const off = await build();
  const on = await build((doc) => {
    doc.pcbs.monoblock.footprints.switches.params.reverse = true;
  });

  assert.equal(countNonPlated(on) - countNonPlated(off), 116, 'surplus non-plated drills');
  assert.equal(countSmd(on) - countSmd(off), 116, 'surplus SMD pads');

  const dupes = duplicateDrills(on);
  assert.equal(dupes.total, 58, 'one duplicate drill per switch');
  assert.deepEqual(dupes.where, ['0,-5.95']);
});

// Minimum edge-to-edge clearance between the diode's drills and the switch
// holes of its own key and the keys one row above and below.
function diodeClearance(switchMod, diodeMod, [sx, sy]) {
  const holes = nonPlated(switchMod);
  let worst = { gap: Infinity };
  for (const d of plated(diodeMod)) {
    for (const dy of [0, ROW_PITCH, -ROW_PITCH]) {
      for (const h of holes) {
        const gap = Math.hypot(sx + d.x - h.x, sy + d.y - (h.y + dy)) - d.r - h.r;
        if (gap < worst.gap) worst = { gap, drill: [d.x, d.y], hole: [h.x, h.y], row: dy / ROW_PITCH };
      }
    }
  }
  return worst;
}

test('the diode clears the hotswap socket above the switch, but not below', async () => {
  const pcb = await build();
  const switchMod = modules(pcb, SWITCH)[0];
  const diodeMod = modules(pcb, DIODE)[0];
  const shift = g.load().doc.pcbs.monoblock.footprints.diodes.adjust.shift;

  assert.deepEqual(shift, [0, 5], 'diode is placed above the switch');

  const above = diodeClearance(switchMod, diodeMod, shift);
  assert.ok(above.gap > 3.9,
    `expected >3.9mm, got ${above.gap.toFixed(2)}mm at hole [${above.hole}]`);

  // The obvious alternative. Its drill lands inside the socket's 3mm hole at
  // (5, -3.75), which is why the diode is not placed below the switch.
  const below = diodeClearance(switchMod, diodeMod, [0, -4.7]);
  assert.ok(below.gap < 0, 'diode below the switch should breach a socket hole');
  assert.deepEqual(below.hole, [5, -3.75]);
});
