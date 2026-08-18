'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const g = require('../lib/geometry');

const { points } = g.load();
const near = (actual, expected, tol = 0.05) => Math.abs(actual - expected) <= tol;

test('no keycap overlaps anywhere on the board', () => {
  const { gap, pair } = g.closestPair(points, g.CAP);
  assert.ok(gap > 0, `${pair && pair.join(' / ')} overlap by ${(-gap).toFixed(2)}mm`);
});

// Adjacent staggered columns are exactly tangent at an 18x17 pitch, so the
// pitch-cell metric reads 0.00 board-wide by construction. Only the cap metric
// says anything about physical fouling.
test('pitch cells are tangent, caps clear by 0.5mm', () => {
  assert.ok(near(g.closestPair(points, g.PITCH).gap, 0), 'pitch cells should be tangent');
  assert.ok(near(g.closestPair(points, g.CAP).gap, 0.5), 'caps should clear by the pitch-to-cap margin');
});

// t_tilt counter-rotates the thumb cluster against the half's splay. Too much
// and t2 drives into the inner bottom-row key.
test('thumb cluster clears the inner bottom-row key at t_tilt 12', () => {
  const gap = g.gapBetween(points, 'thumbs_t2_cluster', 'matrix_inner_bottom', g.CAP);
  assert.ok(near(gap, 0.85, 0.05), `expected ~0.85mm cap clearance, got ${gap.toFixed(2)}`);
});

test('t_tilt has room above the chosen 12 before the caps foul', () => {
  const gapAt = (t) => g.gapBetween(
    g.load({ t_tilt: t }).points, 'thumbs_t2_cluster', 'matrix_inner_bottom', g.CAP,
  );
  let lo = 12;
  let hi = 20;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (gapAt(mid) > 0) lo = mid; else hi = mid;
  }
  assert.ok(near(lo, 13.73, 0.05), `cap collision onset moved to t_tilt ${lo.toFixed(2)}`);
  assert.ok(gapAt(16) < 0, 't_tilt 16 should collide -- it is not a usable option');
});

// Splay leans the top of each half toward the centreline, so the halves are
// tightest at the number row. center_gap is what buys that clearance.
test('inner number keys clear by 18.3mm at center_gap 82', () => {
  const gap = g.gapBetween(points, 'matrix_inner_num', 'mirror_matrix_inner_num', g.PITCH);
  assert.ok(near(gap, 18.3, 0.05), `expected ~18.3mm, got ${gap.toFixed(2)}`);
});

test('narrow centre gaps interpenetrate at the number row', () => {
  const gapAt = (center_gap) => g.gapBetween(
    g.load({ center_gap }).points, 'matrix_inner_num', 'mirror_matrix_inner_num', g.PITCH,
  );
  assert.ok(near(gapAt(50), -11.2, 0.05), 'gap 50 should overlap by 11.2mm');
  assert.ok(near(gapAt(60), -2.0, 0.05), 'gap 60 should overlap by 2.0mm');
  assert.ok(gapAt(66) > 0, 'gap 66 should clear');
});
