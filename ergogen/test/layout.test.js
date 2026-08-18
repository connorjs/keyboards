'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const g = require('../lib/geometry');

const { points } = g.load();
const names = Object.keys(points);

test('58 keys, split 27 left / 31 right', () => {
  const left = names.filter((n) => !n.startsWith('mirror_'));
  const right = names.filter((n) => n.startsWith('mirror_'));
  assert.equal(names.length, 58);
  assert.equal(left.length, 27);
  assert.equal(right.length, 31);
});

test('the 7th column exists only on the right', () => {
  const ext = names.filter((n) => n.includes('ext_'));
  assert.equal(ext.length, 4);
  assert.ok(ext.every((n) => n.startsWith('mirror_')), `left-side ext keys: ${ext}`);
});

// A monoblock runs one controller, so a mirrored key must not inherit its
// twin's column net -- both would register as a single press.
test('every key owns a unique (column_net, row_net)', () => {
  const seen = new Map();
  for (const n of names) {
    const key = `${points[n].meta.column_net}/${points[n].meta.row_net}`;
    seen.set(key, [...(seen.get(key) || []), n]);
  }
  const collisions = [...seen].filter(([, keys]) => keys.length > 1);
  assert.deepEqual(collisions, [], `shared intersections: ${JSON.stringify(collisions)}`);
  assert.equal(seen.size, 58);
});

test('matrix is 13 columns x 5 rows and fits the 18 Pro Micro pins', () => {
  const columns = new Set(names.map((n) => points[n].meta.column_net));
  const rows = new Set(names.map((n) => points[n].meta.row_net));
  assert.equal(columns.size, 13);
  assert.equal(rows.size, 5);
  assert.equal(columns.size + rows.size, g.PRO_MICRO_PINS.length);
});

test('every net is a real Pro Micro pin', () => {
  const used = new Set(names.flatMap((n) => [points[n].meta.column_net, points[n].meta.row_net]));
  const unknown = [...used].filter((pin) => !g.PRO_MICRO_PINS.includes(pin));
  assert.deepEqual(unknown, [], `not on the Pro Micro footprint: ${unknown}`);
});
