# 58-key asymmetric angled monoblock

Ergogen source for a wireless, ultra-low-profile unibody keyboard sized to
straddle the keyboard well of a 14"/16" MacBook Pro.

![board preview](preview.png)

| | |
|---|---|
| Layout | 58 keys — left 4×6 + 3 thumbs (27), right 4×7 + 3 thumbs (31) |
| Switches | Kailh Choc v1, 18×17mm pitch, SMD hotswap sockets |
| Splay | 22.5° per half |
| Plate | 298.9 × 136.2 mm incl. 3mm bezel |
| Controller | nice!nano v2 (Pro Micro footprint), ZMK |
| Matrix | 13 columns × 5 rows = 18 GPIO |

## Usage

`keyboard.yaml` is the whole board — points, outlines, and PCB in one file.

```sh
npm install
npm test       # geometry, matrix and PCB verification
npm run build  # -> output/{points,outlines,pcbs}
npm run preview
```

Ergogen emits placement, nets, and edge cuts. Traces are still yours to draw
in KiCad.

## Host machine

Three numbers come from the laptop rather than from this source, and most of
the fit assertions depend on them. They live in `lib/geometry.js`.

| | |
|---|---|
| Chassis width | 312.6 mm — hard limit on plate width |
| Keyboard well width | 278 mm — outboard of this is speaker grille |
| Keyboard well depth | 108 mm — the plate is deeper, so it overhangs |

The overhang is the price of the splay. It lands on the trackpad, which is
fine: Force Touch has no moving parts to depress and silicone feet are not
conductive, so there is no relief cut.

## Things that will bite you

Each of these is enforced by a test, so changing one fails the suite rather
than reaching the fab.

**`reverse: false` on the Choc footprint is deliberate.** `reverse` exists so
one panel can serve *both halves of a split board*. This is a unibody. Ergogen
mirrors a point by negating x and rotation and emitting `(at x y r)` — a
rotation, never a copper mirror. Turning it on adds 116 surplus drills and 116
surplus SMD pads, including one duplicate drill per switch at (0, −5.95).

**The diode sits above the switch.** The hotswap socket drills 3mm holes at
(5, −3.75) and (0, −5.95). At `[0, -4.7]` the diode's own drill breaches the
first by 0.47mm. At `[0, 5]` the nearest hole is 3.93mm away.

**The battery does not connect to RAW.** The nice!nano expects the cell on
B+/B− so its onboard charger can see it; netted to RAW the board runs but
never charges. The chain is cell → JST → `BAT_P` → slider → `BAT_SW`, with
`BAT_SW` hand-wired to B+. `BAT_SW` and `BAT_N` showing as single-pad nets is
expected — do not "fix" that.

**Mirrored keys need their own column nets.** Ergogen copies `column_net`
verbatim when mirroring, so without `key.mirror.column_net` every key and its
twin share a matrix intersection and register as one press.

**The plate is not centred on the origin.** It runs x = −141.1 … +157.8, so
its centre is x = +8.3, because the 7th column exists only on the right. Feet
and any case feature positioned against the machine must carry that offset.

**`center_gap` is a floor.** Splay leans the top of each half toward the
centreline, so the halves are tightest at the number row. At 82mm they clear
by 18.3mm; at 66mm by 3.5mm; at 60mm they interpenetrate.

**`t_tilt` has under 1mm of headroom.** At 12° the thumb cluster clears the
inner bottom-row key by 0.85mm of keycap. Caps foul at ~13.7°.

**Feet must surround the board's mass.** All six are hull vertices of the
support polygon, and the plate centroid sits 44.5mm inside it. Moving one
inboard makes it contribute nothing; moving the front pair up narrows the
stance.

## Where the depth goes

Measured on the key field, since a board with no number row has no buildable
plate outline to measure:

| | depth |
|---|---|
| 4 rows, splay 0° | 99.4 mm |
| 3 rows, splay 0° | 85.2 mm |
| 4 rows, splay 22.5° | 129.7 mm |

Splay costs 30.4mm; the number row costs 14.2mm. But `ext_num` — the 7th
column's number key — is the highest point on the board, so deleting the
entire main number row changes depth by **0.0mm** while it is still there.
Cutting that one key saves 6.9mm and frees a GPIO.

## Unvalidated

The thumb cluster has not been checked against a real hand. Print the DXF 1:1
before ordering. `t_tilt` is the knob, and it is nearly out of room.
