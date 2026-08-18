'use strict';

// Loads keyboard.yaml and measures it. Shared by the tests and the preview
// renderer so both describe the same board.

const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');
const maker = require('makerjs');
const prepare = require('ergogen/src/prepare');
const units_lib = require('ergogen/src/units');
const points_lib = require('ergogen/src/points');
const outlines_lib = require('ergogen/src/outlines');

const SOURCE = path.join(__dirname, '..', 'keyboard.yaml');

// Points carry the 18x17 pitch cell as width/height. The keycap that actually
// sits there is smaller, so cap clearance is the physical question and pitch
// clearance is the conservative proxy.
const PITCH = { width: 18, height: 17 };
const CAP = { width: 17.5, height: 16.5 };

// Host-machine dimensions the design is fitted to, 14"/16" MacBook Pro.
// These come from the machine, not from this source -- every fit assertion
// below depends on them, so they live in one place.
const MACBOOK = {
  chassisWidth: 312.6, // hard limit on plate width
  wellWidth: 278, // keyboard recess; outboard of this is speaker grille
};

// Usable GPIO on the Pro Micro footprint. There is no P11-P13 or P17.
const PRO_MICRO_PINS = [
  'P0', 'P1', 'P2', 'P3', 'P4', 'P5', 'P6', 'P7', 'P8', 'P9', 'P10',
  'P14', 'P15', 'P16', 'P18', 'P19', 'P20', 'P21',
];

// `overrides` patches the units block, which is how the tests sweep splay,
// center_gap and t_tilt without maintaining forked copies of the source.
// `mutate` gets the raw document for structural edits, e.g. dropping a row.
function load(overrides = {}, mutate = null) {
  const doc = yaml.load(fs.readFileSync(SOURCE, 'utf8'));
  Object.assign(doc.units, overrides);
  if (mutate) mutate(doc);
  const config = prepare.unnest(doc);
  const units = units_lib.parse(config);
  const points = points_lib.parse(config.points, units);
  // Lazy: the bridge outline anchors to matrix_inner_num, so variants that
  // drop a row can still be measured as long as they never ask for outlines.
  let outlines = null;
  return {
    doc,
    config,
    units,
    points,
    get outlines() {
      if (!outlines) outlines = outlines_lib.parse(config.outlines, points, units);
      return outlines;
    },
  };
}

// The four corners of a key's footprint, rotated into board space.
function corners(point, size = null) {
  const width = size ? size.width : point.meta.width;
  const height = size ? size.height : point.meta.height;
  const r = ((point.r || 0) * Math.PI) / 180;
  const cos = Math.cos(r);
  const sin = Math.sin(r);
  return [
    [-width / 2, -height / 2], [width / 2, -height / 2],
    [width / 2, height / 2], [-width / 2, height / 2],
  ].map(([dx, dy]) => [
    point.x + dx * cos - dy * sin,
    point.y + dx * sin + dy * cos,
  ]);
}

// Signed separation of two convex polygons by separating-axis test.
// Positive is a gap, negative is interpenetration depth, zero is tangent.
function separation(a, b) {
  let best = -Infinity;
  for (const poly of [a, b]) {
    for (let i = 0; i < poly.length; i++) {
      const [x1, y1] = poly[i];
      const [x2, y2] = poly[(i + 1) % poly.length];
      let ax = -(y2 - y1);
      let ay = x2 - x1;
      const len = Math.hypot(ax, ay);
      if (!len) continue;
      ax /= len;
      ay /= len;
      const pa = a.map(([x, y]) => x * ax + y * ay);
      const pb = b.map(([x, y]) => x * ax + y * ay);
      best = Math.max(best, Math.max(
        Math.min(...pa) - Math.max(...pb),
        Math.min(...pb) - Math.max(...pa),
      ));
    }
  }
  return best;
}

// Tightest gap between any two keys, at the given key size.
function closestPair(points, size) {
  const names = Object.keys(points);
  const boxes = names.map((n) => corners(points[n], size));
  let gap = Infinity;
  let pair = null;
  for (let i = 0; i < names.length; i++) {
    for (let j = i + 1; j < names.length; j++) {
      const d = separation(boxes[i], boxes[j]);
      if (d < gap) {
        gap = d;
        pair = [names[i], names[j]];
      }
    }
  }
  return { gap, pair };
}

function gapBetween(points, a, b, size) {
  return separation(corners(points[a], size), corners(points[b], size));
}

// Bounding box of the key field itself, in mm. Depth attribution uses this
// rather than the plate outline, because the bridge outline anchors to
// matrix_inner_num and so cannot be built for a board with no number row.
function keyField(points, size = null) {
  const xs = [];
  const ys = [];
  for (const name of Object.keys(points)) {
    for (const [x, y] of corners(points[name], size)) {
      xs.push(x);
      ys.push(y);
    }
  }
  return {
    width: Math.max(...xs) - Math.min(...xs),
    depth: Math.max(...ys) - Math.min(...ys),
  };
}

// Bounding box of a makerjs model, in mm.
function extents(model) {
  const e = maker.measure.modelExtents(model);
  return {
    left: e.low[0], right: e.high[0], bottom: e.low[1], top: e.high[1],
    width: e.high[0] - e.low[0],
    depth: e.high[1] - e.low[1],
    centerX: (e.high[0] + e.low[0]) / 2,
  };
}

// Number of closed loops in an outline. The plate must be exactly one.
function loops(model) {
  const found = maker.model.findChains(model) || [];
  const chains = Array.isArray(found) ? found : [found];
  return { count: chains.length, closed: chains.every((c) => c.endless) };
}

// Is a disc of `radius` at `center` entirely within `model`?
function discInside(model, center, radius, samples = 48) {
  if (!maker.measure.isPointInsideModel(center, model)) return false;
  for (let i = 0; i < samples; i++) {
    const a = (i / samples) * 2 * Math.PI;
    const p = [center[0] + radius * Math.cos(a), center[1] + radius * Math.sin(a)];
    if (!maker.measure.isPointInsideModel(p, model)) return false;
  }
  return true;
}

// Rows are written as dotted keys (`num.row_net`), so they are only addressable
// by prefix before prepare.unnest() flattens them.
function dropRow(zone, row) {
  return (doc) => {
    const rows = doc.points.zones[zone].rows;
    for (const key of Object.keys(rows)) {
      if (key === row || key.startsWith(`${row}.`)) delete rows[key];
    }
  };
}

// Area centroid of a model, by grid sampling. Used to check that the feet
// actually support the board rather than merely sitting on it.
function areaCentroid(model, step = 0.75) {
  const e = extents(model);
  let sx = 0;
  let sy = 0;
  let n = 0;
  for (let x = e.left; x <= e.right; x += step) {
    for (let y = e.bottom; y <= e.top; y += step) {
      if (maker.measure.isPointInsideModel([x, y], model)) {
        sx += x;
        sy += y;
        n++;
      }
    }
  }
  return [sx / n, sy / n];
}

// Counter-clockwise convex hull (monotone chain).
function convexHull(input) {
  const pts = [...input].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const hull = [];
  for (const p of pts) {
    while (hull.length > 1 && cross(hull[hull.length - 2], hull[hull.length - 1], p) <= 0) hull.pop();
    hull.push(p);
  }
  const lower = hull.length + 1;
  for (let i = pts.length - 2; i >= 0; i--) {
    const p = pts[i];
    while (hull.length >= lower && cross(hull[hull.length - 2], hull[hull.length - 1], p) <= 0) hull.pop();
    hull.push(p);
  }
  hull.pop();
  return hull;
}

// Distance from a point to the nearest edge of a CCW polygon.
// Positive means inside; the magnitude is how far it could shift before tipping.
function marginInside(point, polygon) {
  let margin = Infinity;
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i];
    const b = polygon[(i + 1) % polygon.length];
    const ex = b[0] - a[0];
    const ey = b[1] - a[1];
    const d = ((point[0] - a[0]) * ey - (point[1] - a[1]) * ex) / Math.hypot(ex, ey);
    margin = Math.min(margin, -d);
  }
  return margin;
}

module.exports = {
  SOURCE, PITCH, CAP, MACBOOK, PRO_MICRO_PINS,
  load, corners, separation, closestPair, gapBetween, extents, loops, discInside, dropRow, keyField, areaCentroid, convexHull, marginInside,
};
