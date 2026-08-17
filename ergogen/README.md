# 58-key asymmetric angled monoblock

Ergogen source for a wireless, ultra-low-profile unibody keyboard sized to
straddle the keyboard well of a 14"/16" MacBook Pro.

![board preview](preview.svg)

| | |
|---|---|
| Layout | 58 keys — left 4×6 + 3 thumbs (27), right 4×7 + 3 thumbs (31) |
| Switches | Kailh Choc v1, 18×17mm pitch, SMD hotswap sockets |
| Splay | 22.5° per half |
| Footprint | 298.9 × 135.7 mm incl. 3mm bezel |
| Controller | nice!nano v2 (Pro Micro footprint), ZMK |
| Matrix | 13 columns × 5 rows = 18 GPIO |

## Usage

`keyboard.yaml` is the whole board — points, outlines, and PCB in one file.

```sh
npm install
npm run check     # geometry + wiring verification
npm run build     # -> output/{points,outlines,pcbs}
npm run preview   # -> preview.svg
```

`tools/check.js` verifies key count and the 27/31 split, physical key
collisions (SAT against the rotated key rectangles), that every key owns a
unique `(column_net, row_net)` intersection, the GPIO budget, overall width
against the 312.6mm MacBook chassis, and that the plate resolves to exactly
one closed loop. It exits non-zero, so it can gate a build.

Ergogen emits placement, nets, and edge cuts. Traces are still yours to draw
in KiCad.

## Things that will bite you if you change them

**`reverse: false` on the Choc footprint is deliberate.** `reverse` exists so
one panel can serve *both halves of a split board*. This is a unibody: one
board, one assembly orientation. Ergogen's `mirror()` negates x and rotation
and emits `(at x y r)` — a rotation, never a copper mirror; there is no
layer-flip path in `pcbs.js` at all. Turning `reverse` on adds 116 surplus
3mm drills across 58 switches, 58 of which are *exact duplicates* at
(0, −5.95), because `pins()` is called twice and that hole is emitted
identically both times.

**The diode sits above the switch, not below.** The hotswap socket occupies
y ≈ −7.5…−2.3 with 3mm drills at (±5, −3.75) and (0, −5.95). Placing the
diode at `[0, -4.7]` puts its 0.99mm drill 1.52mm from the centre of a 3mm
hole — inside it. `[0, 5]` clears the centre hole by 2.3mm and the next
row's socket by 3.6mm.

**The battery does not connect to RAW.** RAW is the 5V/USB input to the
regulator. The nice!nano expects the cell on B+/B− so its onboard charger
can see it; netted to RAW the board runs but never charges, and USB then
drives the rail the cell sits on. The chain is cell → JST → `BAT_P` →
slider → `BAT_SW`, with `BAT_SW` hand-wired to B+. `BAT_SW` and `BAT_N`
showing as single-pad nets is expected — do not "fix" that by connecting
them to RAW.

**The plate is not centred on the origin.** It runs x = −141.1 … +157.8, so
its geometric centre is x = +8.3, because the 7th column exists only on the
right. Centre the board on the machine and the origin sits 8.3mm left of the
machine centreline. The `bumpons` outline encodes this: feet must stay
within x = −130.7 … +147.3, or they land outboard of the 278mm keyboard well
on the perforated speaker grille.

**No trackpad relief, on purpose.** The 14"/16" trackpad is Force Touch —
solid state, no travel — and silicone is non-conductive, so a foot resting
on it cannot register. Cutting a relief would only weaken the web carrying
the battery.

## Where the depth goes

Splay is what makes this board deep, not the number row:

| | depth |
|---|---|
| 4 rows, splay 0° | 105.4 mm |
| 3 rows, splay 0° | 91.2 mm |
| 4 rows, splay 22.5° | 135.7 mm |

Splay costs 30.3mm; the number row costs 14.2mm. Splay is 2.1× the cost and
the number row is the feature actually asked for. Sharper still: deleting
the number row *from the main matrix* changes depth by **0.0mm**, because
`ext_num` — the 7th column's number key — is the single highest point on the
board at y = 54.0, some 6.9mm above anything else. That one key is the
cheapest 6.9mm available.

## Why the centre gap is 82mm

Not because a spec said 298–302mm — because of the case-wall budget. A
298.9mm plate leaves ~7mm per side inside the 312.6mm chassis. At gap 90 the
plate is 306.4mm with ~3mm per side, which is not enough for a wall plus
tolerance.

The splay leans the top of each half *toward* the centreline, so the halves
are tightest at the number row. Measured clearance between the two inner
number keys:

| inner-column gap | overall width | clearance |
|---|---|---|
| 50mm | 266.4mm | **−11.2mm — keys interpenetrate** |
| 66mm | 282.4mm | 3.5mm |
| **82mm** | **298.9mm** | **18.3mm** |

A 50mm gap is unbuildable, not merely tight.

## Open decisions

1. **Layer legibility — the biggest unresolved risk.** The Voyager only
   became usable when RGB colour-coded each layer. RGB is pruned here for
   battery life and *nothing replaces it*. Options: the nice!nano's onboard
   LED as a ZMK layer indicator (0 GPIO, 0 area, visible if the MCU is
   socketed face-up); one WS2812 (1 GPIO — the fatal battery number was 58
   LEDs, not one); or more keycap colour-coding. Freeing that pin costs the
   `ext_num` key. This is a judgement call, not a technical one.
2. **GPIO headroom.** 13 columns + 5 rows consumes all 18 Pro Micro pins.
   17 pins is reachable by hanging the ext column off the right half's spare
   `(column, P21)` slots, which means dropping `ext_num` to 3 keys. 16 pins
   requires a cross-board matrix — 7 column traces crossing the centre wedge,
   the outer pair ~250mm — roughly doubling routing work on 2 layers. You
   cannot free 2 pins without that.
3. **The encoder.** "Right knob used often for zoom" is the strongest
   daily-use signal in the history, and it is pruned. It should probably
   stay pruned here — 2 GPIO this board doesn't have, and a knob is a
   protrusion on a board meant to sit in a laptop well and get carried onto
   a factory floor — but there should be a keymap answer for zoom.
4. **"~50mm wedge" may have meant "~50° wedge."** 2 × 25° = 50°, and 25° is
   the top of the stated 20–25° per-side range. If so, the two specs were
   never in conflict. Worth confirming.
5. **Shoulder width is not addressed.** Index home keys are 100.1mm apart,
   half-centres ~154mm — much narrower than the Q11 split. Splay fixes wrist
   deviation at that spacing; it does nothing for shoulder adduction. That's
   inherent to a monoblock. If it matters more than portability, the answer
   is a split board, not a wider monoblock.
6. **Thumb reachability is still unvalidated.** The cluster is now a true
   circular arc (`spread: 0` + constant `origin`, so every key shares one
   pivot), with `t_tilt` counter-rotating against the finger splay. Reach
   from the index home key is 41.0 / 42.6 / 53.6mm — a 12.6mm spread, down
   from 21.0mm. `t_tilt` is the one knob: 0 → 18.5mm spread and 144.0mm
   depth; 12 → 12.6mm and 135.7mm; past ~16 the cluster collides with the
   inner bottom-row key. Print the DXF 1:1 before committing to it.
7. **Nothing about the case is modelled.** A ~1.6mm plate spanning 299mm
   with a protruding 7th-column lobe and two thumb lobes is a stiffness
   question this file cannot answer.

One caveat on the 7th column: it has **4 keys**, but the rationale for it
lists **7 legends** (`- = [ ] ' \` plus Enter). It anchors the symbols that
hurt most when they move; it does not eliminate layers. Worth not
overselling to yourself.
