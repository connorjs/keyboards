'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const g = require('../lib/geometry');

const { doc, points, outlines } = g.load();
const plate = g.extents(outlines.case);
const near = (actual, expected, tol = 0.05) => Math.abs(actual - expected) <= tol;

test('plate is 298.9 x 136.2 mm', () => {
  assert.ok(near(plate.width, 298.9, 0.05), `width ${plate.width.toFixed(2)}`);
  assert.ok(near(plate.depth, 136.2, 0.05), `depth ${plate.depth.toFixed(2)}`);
});

test('plate fits inside the MacBook chassis', () => {
  assert.ok(plate.width <= g.MACBOOK.chassisWidth,
    `${plate.width.toFixed(1)}mm exceeds the ${g.MACBOOK.chassisWidth}mm chassis`);
});

// The 7th column exists only on the right, so the key field is not centred on
// the origin. Anything positioned against the machine has to carry this offset.
test('plate centre sits 8.3mm right of the origin', () => {
  assert.ok(near(plate.left, -141.15, 0.05), `left edge ${plate.left.toFixed(2)}`);
  assert.ok(near(plate.right, 157.78, 0.05), `right edge ${plate.right.toFixed(2)}`);
  assert.ok(near(plate.centerX, 8.31, 0.05), `centre ${plate.centerX.toFixed(2)}`);
});

test('the two splayed halves only become one body via the bridge', () => {
  assert.equal(g.loops(outlines.halves).count, 2, 'halves alone are disjoint islands');
  const plateLoops = g.loops(outlines.case);
  assert.equal(plateLoops.count, 1, 'plate must be a single closed loop for the edge cut');
  assert.ok(plateLoops.closed);
});

// Feet outboard of the keyboard well land on the perforated speaker grille.
test('every bumpon sits inside the plate and inside the keyboard well', () => {
  const radius = doc.outlines.bumpons[0].radius;
  const feet = doc.outlines.bumpons[0].where.map((w) => w.shift);
  const half = g.MACBOOK.wellWidth / 2;
  const well = [plate.centerX - half, plate.centerX + half];

  assert.equal(feet.length, 6);
  for (const [x, y] of feet) {
    // 1mm past the foot edge, so a foot cannot sit flush against a boundary --
    // the bottom-centre pair once landed in the notch beside the thumb lobe.
    assert.ok(g.discInside(outlines.case, [x, y], radius + 1, 180),
      `foot [${x}, ${y}] is not fully on the plate with 1mm to spare`);
    assert.ok(x - radius >= well[0] && x + radius <= well[1],
      `foot [${x}, ${y}] spans ${(x - radius).toFixed(1)}..${(x + radius).toFixed(1)}, `
      + `outside the well ${well[0].toFixed(1)}..${well[1].toFixed(1)}`);
  }
});

// Depth attribution, measured on the key field rather than the plate: the
// bridge outline anchors to matrix_inner_num, so no-number-row variants have
// no buildable outline to measure.
test('splay costs 2.1x what the number row costs', () => {
  const depth = (overrides, mutate) => g.keyField(g.load(overrides, mutate).points, g.PITCH).depth;
  const splayed = depth();
  const flat = depth({ splay: 0 });
  const flatThreeRow = depth({ splay: 0 }, g.dropRow('matrix', 'num'));

  assert.ok(near(splayed, 129.7, 0.05), `splayed ${splayed.toFixed(1)}`);
  assert.ok(near(flat, 99.4, 0.05), `flat ${flat.toFixed(1)}`);
  assert.ok(near(splayed - flat, 30.4, 0.05), 'splay should cost 30.4mm');
  assert.ok(near(flat - flatThreeRow, 14.2, 0.05), 'number row should cost 14.2mm');
});

// ext_num sits one column further outboard than matrix_outer_num, and outboard
// means upward at 22.5 degrees, so it alone sets the top of the board.
test('ext_num alone sets board depth; the main number row is free', () => {
  const depth = (mutate) => g.keyField(g.load({}, mutate).points, g.PITCH).depth;
  const base = depth();
  assert.equal(depth(g.dropRow('matrix', 'num')).toFixed(1), base.toFixed(1),
    'dropping the main number row should not change depth at all');
  assert.ok(near(base - depth(g.dropRow('ext', 'num')), 6.9, 0.05),
    'dropping ext_num should save 6.9mm');
  assert.ok(points.mirror_ext_extra_num.y > points.matrix_outer_num.y);
});

// Feet exist for stability. Six feet on solid plate still tip if they do not
// surround the board's mass, so check the support polygon, not just placement.
test('the feet form a support polygon around the plate centroid', () => {
  const feet = doc.outlines.bumpons[0].where.map((w) => w.shift);
  const support = g.convexHull(feet);
  const centroid = g.areaCentroid(outlines.case);

  assert.equal(support.length, feet.length, 'a foot inside the hull contributes no stability');
  assert.ok(g.marginInside(centroid, support) > 25,
    `centroid [${centroid.map((v) => v.toFixed(1))}] is only `
    + `${g.marginInside(centroid, support).toFixed(1)}mm from tipping`);
});
