# 58-key asymmetric angled monoblock

Ergogen source for a wireless, ultra-low-profile unibody keyboard sized to
straddle the keyboard well of a 14"/16" MacBook Pro.

![board preview](preview.svg)

| | |
|---|---|
| Layout | 58 keys — left 4×6 + 3 thumbs (27), right 4×7 + 3 thumbs (31) |
| Switches | Kailh Choc v1, 18×17mm pitch, SMD hotswap sockets |
| Splay | 22.5° per half |
| Footprint | 298.4 × 142.6 mm incl. 3mm bezel |
| Controller | nice!nano v2 (Pro Micro footprint), ZMK |
| Matrix | 13 columns × 5 rows = 18 GPIO |

## Files

| File | Contents |
|---|---|
| `01-points.yaml` | Key positions only — paste into the ergogen web UI to check kinematics |
| `02-outline.yaml` | …plus the unibody plate outline (DXF) |
| `03-pcb.yaml` | …plus footprints, nets, and the KiCad PCB |

```sh
npm install
npm run check     # geometry + wiring verification
npm run build     # -> output/{points,outlines,pcbs}
npm run preview   # -> preview.svg
```

`tools/check.js` is the important one. It verifies key count and the 27/31
split, physical key collisions (SAT against the rotated key rectangles),
that every key owns a unique `(column_net, row_net)` intersection, the GPIO
budget, overall width against the 312.6mm MacBook chassis, and that the
plate resolves to exactly one closed loop. It exits non-zero on failure.

## Two spec numbers that turned out to be incompatible

The brief asked for both a **~50mm center wedge** and a **298–302mm overall
width**. With 13 columns at 18mm Choc pitch and 22.5° of splay, those two
numbers are ~30mm apart and cannot both hold.

The splay leans the top of each half *toward* the centerline, so the gap
between the halves is narrowest at the number row. Sweeping the separation
between the two inner columns:

| inner-column gap | overall width | clearance at the number row |
|---|---|---|
| 50mm (as specified) | 266.4mm | **−11.2mm — keys interpenetrate** |
| 60mm | 276.4mm | −2.0mm — still overlapping |
| 66mm | 282.4mm | 3.5mm |
| **82mm (used here)** | **298.4mm** | **18.3mm** |

A 50mm gap is not merely tight, it is unbuildable — the two inner number
keys occupy the same space. The width target is the constraint that
survives, so `center_gap: 82` is what the configs use. The wedge is
Λ-shaped, opening out toward the user, so the pocket that actually holds
the nice!nano measures 33–70mm across — far more room than the 50mm figure
was reaching for.

## Deviations from the original three-config proposal

The proposal did not run. Beyond syntax, several defects were structural.
Running `tools/check.js` against it reports 4 failures: wrong-side column
split, key collisions up to 14.3mm, 26 matrix intersections for 58 keys,
and a plate in 2 disconnected pieces.

**Fatal — every key shared a coordinate with its mirror twin.** Ergogen
copies `column_net` verbatim when mirroring, so both halves sat on `P0`–`P5`
and 58 keys collapsed onto 31 intersections. Left and right twins would
register as one keypress. Fixed with `key.mirror.column_net` overrides
giving the right half its own columns, for 13 columns × 5 rows.

**The halves interpenetrated.** A zone is built rightward from its anchor,
so anchoring the left half at `-center_gap/2` put its *outer* column there
and marched the rest across the centerline — the left half's inner column
landed at x=+54, well right of the right half's outer column at x=+31.5.
The anchor is now back-computed via `anchor_x` so the *inner* column lands
at `-center_gap/2`.

**The splay ran the wrong way.** `rotate: 22.5` on the left half raises the
index side and drops the pinky side, which increases ulnar deviation
instead of relieving it. The left forearm approaches from the lower left,
so the knuckle line wants the pinky farther away and the index nearer —
`rotate: -splay`.

**Choc spacing was not applied.** `width`/`height` size the outline box;
`spread`/`padding` set placement pitch. Setting only `width: 18` left
columns at ergogen's 19mm default. (Ergogen already ships `cx`/`cy` as 18/17.)

**The 7th column landed inside the board.** Anchored to
`mirror_matrix_outer_home` with `shift: [kx, 0]`, it moved *inward* — x=31.5
to x=8.4 — because shifts are mirrored in a mirrored frame. It also
inherited the wrong rotation (−22.5° against the right half's +22.5°), so it
fanned away from the board. It is now built on the left with
`asym: clone`, which drops the source copy and keeps the mirror.

**v3 syntax throughout.** `outlines.exports:` was removed in v4, and outline
parts take `what:`, not `type:`. `final_monoblock` also referenced itself
while being defined.

**The center bridge didn't bridge.** The plate came out as 2 disjoint
islands. The rewritten `bridge` polygon walks a proper ring and unions to a
single closed loop (verified).

**Footprint wiring.** The switches had no nets at all; the diodes pointed at
`{{column_net}}` rather than the switch's own `colrow`. `slider` requires
`from`/`to` and errored without them. `reverse: true` on the Choc footprint
is required rather than optional — half the keys are mirrored points, so
their footprints mirror too.

**MCU counter-rotation was unnecessary.** An anchor with no `ref` is already
unrotated, so the MCU just sits at `[0, -28]`.

## Known limitations

- **Trackpad relief is not cut.** The plate is 142.6mm deep against a 108mm
  keyboard well, so ~34.6mm overhangs — but which end it overhangs depends
  on where the silicone feet land, which is a physical measurement. The
  bottom-center web between the thumb clusters is only ~38mm wide, so a
  relief deep enough to matter starts eating the thumb bezel. The outline
  is exported as `trackpad_relief` for tuning; measure first, then subtract.
- **No spare GPIO.** 13 columns + 5 rows consumes all 18 Pro Micro pins.
  The nice!nano exposes extra pads the Pro Micro footprint does not carry,
  so headroom exists in hardware but not in this footprint.
- **Battery wiring is partly manual.** The `promicro` footprint has no
  B+/B− pads. A `jstph` connector and a `slider` cutoff are placed and
  netted (`BAT_P` → `RAW`), but confirm against the nice!nano's actual
  battery pads before fabricating.
- **Routing is still manual.** Ergogen emits placement, nets, and edge cuts.
  Traces are yours to draw in KiCad.
- Thumb arc geometry (`-10°` per key) and stagger are reasonable starting
  values, not tested against your hands. Print the DXF 1:1 first.
