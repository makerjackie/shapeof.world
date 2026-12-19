# Inside a chip — data, rights and model boundaries

Checked 2026-10-26; opening scene added 2026-12-19. Third-party layouts retain
their upstream licenses; they are not relicensed as original project content.
No third-party photo is shipped.

## Opening scene: the wiring stack of a real chip (2026-12-19, second pass the same night)

### Which chip, which corner

- **Chip:** Caravel, the harness die that Efabless taped out on every SKY130 open
  MPW shuttle. [Repository](https://github.com/efabless/caravel), pinned commit
  [`27cbe49c90ba5362ad52c9968dd98e035c30c74f`](https://github.com/efabless/caravel/tree/27cbe49c90ba5362ad52c9968dd98e035c30c74f),
  file `gds/caravel.gds.gz` (gzip SHA-256 `5d129edf0d68aa4d67438a6638c9a63e964b6f4d390968275cd525bd90b5f0ad`).
  [License at that commit](https://github.com/efabless/caravel/blob/27cbe49c90ba5362ad52c9968dd98e035c30c74f/LICENSE):
  Apache License 2.0 (read 2026-12-19). The repository has no NOTICE file.
  Attribution and the license text are in `stack/data/`.
- **Die:** top cell `caravel`, 3588 × 5188 µm (`manifest.json`, read from the GDS).
- **Corner window:** x 2948–3588 µm, y 0–640 µm, the bottom-right corner of the die
  (metal 1 to metal 5 and the pad openings). It contains bond pads with their passivation
  openings (GDS 76/20; the openings are 173.5–233.5 × 29.6–99.6 µm and
  540.8–610.8 × 507.5–567.5 µm in window coordinates), the pad-ring buses and power rings
  in metal 5 with 45° corners, the power straps, the text “Sailing The ICs” (drawn in
  metal 5 in the GDS), and part of the `housekeeping` block.
- **Housekeeping:** the block that configures Caravel's GPIO and the SPI link
  (absolute bounds 2861.5–3271.7 × 400.5–951.5 µm). It holds 32,987 standard-cell
  instances in the GDS, of which 7,624 are logic cells (not fill, decap, tap or antenna
  diode). The screen calls it “内务管理逻辑（housekeeping）” and gives no count.
- **Front-end window (close-up and scan):** x 3148–3272 µm, y 460–590 µm
  (124 × 130 µm) inside housekeeping, with every front-end layer, li1 and mcon. The scan
  sweeps exactly this patch, so every level it patterns has real geometry under the slit.
- **The labelled gate:** a `sky130_fd_sc_hd__clkbuf_16`. One poly finger crosses active area
  at x 3236.435–3236.585 µm, y 512.255–513.255 µm (0.150 µm across, 1.0 µm wide); the two
  ticks of the dimension line on screen are its two edges. The labelled contact is the
  licon square at 3236.640–3236.810 × 512.965–513.135 µm next to it. The cell's
  [SPICE netlist](https://github.com/google/skywater-pdk-libs-sky130_fd_sc_hd/blob/main/cells/clkbuf/sky130_fd_sc_hd__clkbuf_16.spice)
  gives every device `l=150000u` (0.15 µm).

### Layers, heights and materials

GDS layers (SkyWater [layer reference](https://skywater-pdk.readthedocs.io/en/main/rules/layers.html)):
nwell 64/20, diff 65/20, tap 65/44, poly 66/20, licon 66/44, li1 67/20, mcon 67/44,
met1 68/20, via1 68/44, met2 69/20, via2 69/44, met3 70/20, via3 70/44, met4 71/20,
via4 71/44, met5 72/20, pad opening 76/20.

Heights and thicknesses (µm): SkyWater [`metal_stack.svg`](https://skywater-pdk.readthedocs.io/en/main/_static/metal_stack.svg)
(“Diagram not to scale!” but the values are labelled), cross-checked against open_pdks
[`sky130/magic/sky130-extract.tech`](https://github.com/fossi-foundation/open-pdks/blob/fe6654e15839bce1723ceeb60d3c3506be85e9f8/sky130/magic/sky130-extract.tech)
(`height` lines, non-ReRAM branch). Both agree:

| Layer | Bottom | Thickness | | Layer | Bottom | Thickness |
| --- | --- | --- | --- | --- | --- | --- |
| poly | 0.3262 | 0.18 | | via2 | 2.3661 | 0.42 |
| li1 | 0.9361 | 0.10 | | met3 | 2.7861 | 0.845 |
| mcon | 1.0361 | 0.34 | | via3 | 3.6311 | 0.39 |
| met1 | 1.3761 | 0.36 | | met4 | 4.0211 | 0.845 |
| via1 | 1.7361 | 0.27 | | via4 | 4.8661 | 0.505 |
| met2 | 2.0061 | 0.36 | | met5 | 5.3711 | 1.26 |

Contacts on active area run 0.3262–0.9361 and contacts on poly 0.5062–0.9361
(open_pdks `alldiffcont` and `pc`). Each via exactly fills the gap between the two
conductors it joins; a unit test checks this.

- **Aluminium and titanium nitride.** [Tim Edwards, Introduction to the SkyWater PDK (2021)](https://isn.ucsd.edu/courses/beng207/lectures/Tim_Edwards_2021_slides.pdf),
  slide 46: “5 layers of aluminum metal”; slide 47: “Titanium Nitride (TiN) aka
  ‘Local interconnect’”. The five metals are drawn as silver-white aluminium and li1 as
  gold titanium nitride: these two are their own colours.
- **Contacts and vias.** SkyWater's [criteria table](https://skywater-pdk.readthedocs.io/en/main/rules/assumptions.html)
  lists licon as “Local Intr Cont.1”, mcon as “Contact” and via1–via4 as “Via”; the screen
  says 接触孔 (contact) for licon and mcon and 通孔 (via) for via1–via4. The same page's
  physical criteria give a “min. etch and fill capability” for licon, mcon and via: they are
  etched holes filled with metal. None of the SkyWater pages read (assumptions, layers,
  periphery, rcx, glossary, metal_stack.svg) names the fill metal, so the screen does not
  name it either; the steel grey of the plugs is illustrative.
- **Photoresist:** 1.14 µm thick in the scan — SkyWater criteria, Physical Criteria table,
  “Photoresist thickness 1.14 (PRTHICKN)”. Its amber colour is illustrative (resist is
  handled under yellow light; the colour is not a measurement).
- **Dielectric:** in the corner view the dielectric is drawn as tinted glass from the silicon
  surface to about 1 µm above metal 5, with horizontal lines at each metal level on the cut
  faces. metal_stack.svg names these layers (FOX, PSG, LINT, NILD2–NILD6, TOPOX, TOPNIT,
  PI1); their exact thicknesses are not drawn, the faint thin-film colours on the glass and
  the silicon are illustrative, and the pad openings are left bare (“glass cut”).

### The scan: how one level is patterned

SKY130's metals are aluminium, patterned subtractively. [Halbleiter.org, Copper technology](https://www.halbleiter.org/en/metallization/copper-technology/):
“The ‘ordinary,’ subtractive process for patterning a layer, as is also used for aluminum,
essentially proceeds through the following steps: deposit the layer to be patterned / apply
photoresist, expose, and develop it / transfer the resist mask into the underlying layer in
an etch step / remove the resist”. Exposure changes only the resist: [Wikipedia, Stepper](https://en.wikipedia.org/wiki/Stepper):
“bright light, normally ultraviolet, is shone through the mask. Exposure to the light causes
sections of the resist to either harden or soften”.

Each level in the scan, in this order: the contacts or vias under it are finished (they rise
into place); the whole field is covered with the conductor (aluminium, or titanium nitride
for li1); then with photoresist; then the slit sweeps. Where it has passed, the exposed resist
shows a latent image (lighter; the unexposed resist, which stays where the wires will be,
keeps its colour). Behind the slit follow, as fronts, the steps that really come one after
another: the developer removes the exposed resist (10 µm behind the slit), the etch removes
the film the resist no longer covers (20 µm), and the resist is stripped (30 µm), leaving the
wires. Travelling tags (曝光, 潜像, 显影, 刻蚀, 去胶) and a step strip name each zone.

What is simplified, and said so on screen:

- **Several steps in one sweep** (on screen): in a fab each step is done on the whole wafer
  before the next; here develop, etch and strip follow the slit so that one frame shows them
  in order.
- **Slit and mask not to scale** (on screen): a scanner's exposure slit is as wide as the
  exposure field, millimetres across (Wikipedia, Stepper: “an ‘exposure slit’ that is as wide
  as the exposure field … such as a 9x25 mm slit for a 35x25 mm field”), larger than the
  whole Caravel die, and the light is invisible ultraviolet. The slit here is narrow and
  blue-white so the direction of the scan can be seen. In a real scanner the slit stays
  still while the mask and wafer move in opposite directions; the mask is not drawn.
  SKY130 does not publish which lithography tools it uses.
- **Dielectric between levels not drawn** (on screen) in the scan; its deposition, the via
  etch and fill are compressed into the contacts or vias rising before each level.
- The scan alternates direction from one level to the next; after metal 5 the camera backs
  off and the levels sink back, top first, before li1 starts again.

### Other simplifications on screen

- **Vertical exaggeration** ×5 (corner), ×3 (scan), ×1 = true scale (close-up); always on
  screen. Lead text: thicknesses keep their SKY130 ratios, stretched five times vertically.
- **Colours:** aluminium and titanium nitride in their own colours (on screen); deeper
  levels in the corner view are tinted darker and cooler as if seen through the dielectric
  (on screen, illustrative); polysilicon, active area, resist and plug colours are
  illustrative (on screen in the close-up).
- **Cutaway** (on screen): in the close-up each level is cut back a little further than the
  one below it, so all levels show at once. No geometry is added; the cut only removes.
- **Scale bar:** µm per pixel at the look-at point, recomputed every frame.
- The silicon surface is drawn at the field-poly height 0.3262 µm with active area as a
  flush inlay (Magic's own 3D model raises diffusion by 0.12 µm instead).

### Data pipeline

`tools/build-stack.py` (Python 3.12, KLayout's Python module 0.30.14, GPL-3.0, used only
as an offline converter; none of its code ships to the browser) reads the GDS, checks its
checksum, clips the two windows, merges each layer and splits it into horizontal or vertical
trapezoids, and stores standard contact and via squares (licon/mcon 0.17 µm, via1 0.15 µm,
via2/via3 0.20 µm, via4 0.80 µm) as single points. Coordinates are integers on the 5 nm
SKY130 grid, delta and varint coded, then gzipped (`stack/data/*.czs`: corner 435 KB,
front-end window 187 KB). `stack/data/manifest.json` records the source, checksums and
per-layer counts, and a test decodes both files and checks them against it. The browser only
undoes the delta coding and draws each layer as one instanced prism mesh; nothing is
triangulated at run time.

Rebuild:

```sh
uv venv --python 3.12 .venv && uv pip install --python .venv/bin/python klayout==0.30.14
curl -LO https://raw.githubusercontent.com/efabless/caravel/27cbe49c90ba5362ad52c9968dd98e035c30c74f/gds/caravel.gds.gz
.venv/bin/python src/components/experiences/worlds/chip-zoom/tools/build-stack.py --gds caravel.gds.gz
```

### Posters

The posters and the social card (`public/assets/posters/**/chip-zoom.*`) are frames of this
scene rendered in a browser; no third-party image is used.

## Real layout (seven-scale journey)

- **Design:** Ryan Cornateanu, ALU, Tiny Tapeout 02.
  [Design repository](https://github.com/ryancor/tt02-submission-template),
  [design license](https://github.com/ryancor/tt02-submission-template/blob/main/LICENSE):
  Apache License 2.0. The upstream description identifies the ALU; the prototype
  displays physical geometry, not a simulated netlist of this ALU.
- **Pinned fabrication-layout artifact:**
  [TinyTapeout/tinytapeout-02, commit 90098b825ac7e1bf1a97555da7a55bf656491ef3](https://github.com/TinyTapeout/tinytapeout-02/tree/90098b825ac7e1bf1a97555da7a55bf656491ef3),
  `gds/alu_top.gds.gz`.
  [License at that revision](https://github.com/TinyTapeout/tinytapeout-02/blob/90098b825ac7e1bf1a97555da7a55bf656491ef3/LICENSE)
  begins “Apache License / Version 2.0, January 2004”.
  Original retained at `data/alu_top.gds.gz`; decoded SHA-256:
  `7db89b760cd058e125290989f529363c93a56c85c40645f51947a5c9ccf1a2f7`.
- **Foundry standard cells:** SkyWater / Google,
  [sky130_fd_sc_hd](https://github.com/google/skywater-pdk-libs-sky130_fd_sc_hd),
  [Apache-2.0 license](https://github.com/google/skywater-pdk-libs-sky130_fd_sc_hd/blob/main/LICENSE).
  The artifact also contains Efabless `sky130_ef_sc_hd__decap_12`, distributed in
  [open-pdks custom cells](https://github.com/fossi-foundation/open-pdks/tree/main/sky130/custom/sky130_fd_sc_hd),
  under [Apache-2.0](https://github.com/fossi-foundation/open-pdks/blob/main/LICENSE).
- Complete Apache terms accompany these files in `data/LICENSE-APACHE-2.0.txt`.
  Author acknowledgments and transformation notice are in `data/NOTICE.md`.

### Extraction and transformations

`tools/extract-layout.py` reads the original GDS with **gdstk 0.9.61**, flattens
references without inventing routes, and exports selected drawing masks in
integer nanometres to `data/alu-layout.json.gz`. `data/manifest.json` records
units, bounds, polygon counts, source commit and checksum. Rebuild with:

```sh
python -m pip install gdstk==0.9.61
python src/components/experiences/worlds/chip-zoom/tools/extract-layout.py
```

gdstk is an offline conversion tool only; its code is neither vendored nor shipped
to the browser. [Upstream license](https://github.com/heitzmann/gdstk/blob/main/LICENSE)
is **Boost Software License 1.0**, not MIT. Browser triangulation uses the existing
Three.js dependency (MIT); runtime decompression uses existing fflate (MIT).

The source macro bounds are **150 × 170 μm**. This is a macro on the shared
Tiny Tapeout chip, not the entire die, and not the chip in a modern smartphone.
The selected placed inverter is `sky130_fd_sc_hd__inv_2`, with all selected masks
in the bounding box `[67.430,105.840]–[69.190,109.040] μm`. Its **1.76 × 3.20 μm**
display dimensions include mask extensions; they are not a transistor pitch or
the standard-cell placement-site dimensions. Its poly and active geometry are
from the same GDS, including the original reference transform.

### Layer mapping and display

[Official SKY130 GDS layer reference](https://skywater-pdk.readthedocs.io/en/main/rules/layers.html),
[official process stack](https://skywater-pdk.readthedocs.io/en/main/rules/assumptions.html#process-stack-diagram).

| Display | GDS layer:datatype | Meaning |
| --- | --- | --- |
| nwell | 64:20 | N-well |
| diff | 65:20 | Active area |
| poly | 66:20 | Polysilicon |
| licon | 66:44 | Contact to local interconnect |
| LI | 67:20 | Local interconnect |
| mcon | 67:44 | LI–M1 contact |
| M1 / v1 | 68:20 / 68:44 | Metal 1 / via to M2 |
| M2 / v2 | 69:20 / 69:44 | Metal 2 / via to M3 |
| M3 / v3 | 70:20 / 70:44 | Metal 3 / via to M4 |
| M4 | 71:20 | Metal 4 |

SKY130 supports five metal layers plus local interconnect, but **this macro has
no M5 geometry**. The five peel operations are M4, M3, M2, M1, LI. A via leaves
with its upper conductor. Actual contacts are included, not random decorations.

XY shapes and their relative placement are retained. Z thickness and spacing are
greatly exaggerated for inspection; they do not reproduce the process stack
dimensions. Mask colors are false color. Insulating media, implants, taps,
text, pin annotations and verification masks are omitted. The model is not a
manufacturing cross-section or a validated electrical extraction.

## Planar NMOS teaching model

[SKY130 device documentation](https://skywater-pdk.readthedocs.io/en/main/rules/device-details.html)
provides the planar 1.8 V device context. FinFET / GAA is intentionally not
substituted for SKY130 planar geometry.

For the causal model, see the physical equations in
[TU Graz — MOSFET gradual-channel approximation](https://lampz.tugraz.at/~hadley/psd/L10/gradualchannelapprox.php),
and [MIT 6.012 — gradual-channel approximation](https://ocw.mit.edu/courses/6-012-microelectronic-devices-and-circuits-fall-2009/resources/mit6_012f09_lec11_gradual/).
Only the scientific relationships are used. No lecture image, slide, prose or
code is copied into the product; these reference materials are not licensed
product assets.

The body is assumed tied to source. For `u = max(VGS − VT, 0)`:

- `I / β = u VDS − VDS² / 2` for `0 ≤ VDS < u`;
- `I / β = u² / 2` for `VDS ≥ u`;
- zero current in this idealized model if `u = 0` or `VDS = 0`.

`VT = 0.65 V` is an **illustrative parameter**, not an extracted SKY130 threshold.
Both voltage inputs are bounded to 0–1.8 V. Current is normalized to the value at
VGS = VDS = 1.8 V and reported as a percentage, never as measured amperes.
Leakage, subthreshold conduction, body effect, capacitance, mobility degradation,
velocity saturation and channel-length modulation are omitted. The visual
channel is binary for readability and does not model pinch-off geometry.

White particles represent electrons drifting from source to positive drain;
conventional current runs in the opposite direction. Their speed and size are
illustrative. The insulating layer separates the gate from the channel: the
gate's electric field changes the channel, rather than electrons passing from
the gate through the oxide. The cutaway is original geometry, not a SEM image.

## Round 2: scale journey, modern structures, logic and atoms

All new models and circuit code are authored for this project. No external
photos, slide illustrations, brand marks or meshes are shipped. The board,
screen, battery, display-back, die-top and aluminium-grain textures are drawn
procedurally in `textures.ts` at run time.

### Continuous scales and original schematics

The phone (150 × 72 mm), package (14 mm), and die/floorplan (8 mm) are chosen
illustrative dimensions, not a manufacturer's product or measured area ratios.
CPU, GPU, cache and NPU blocks explain roles, not their market-specific layout.
A persistent sample-change message separates these schematics from the real
150 × 170 μm Tiny Tapeout macro. The scale ladder and pinch, wheel and slider
all change the logarithm of the horizontal orthographic field in metres.
Adjacent scenes change size continuously and crossfade. The macro-to-cell
anchor uses the actual inverter's GDS centre. All Z dimensions and schematic
sizes remain illustrative. The transistor view's scale bar says schematic field;
it is not a metrology view of any of the three transistor shapes.

### Aluminium and modern transistor shapes

[Tim Edwards, Introduction to the SkyWater PDK (2021)](https://isn.ucsd.edu/courses/beng207/lectures/Tim_Edwards_2021_slides.pdf)
identifies the SKY130 routing stack as five layers of aluminium. This macro still
contains only M1–M4. The renderer uses silvery reflective material with subtle
false-color tint. A procedural Three.js RoomEnvironment supplies reflections;
no environment image is downloaded. Via geometry remains from the source GDS.

Around the standard cell, the neighbouring cells in its row and the M1
(horizontal) and M2 (vertical) wiring with V1 plugs are generated in
`routing.ts`; they are illustrative, not from the GDS. The track pitches
(0.34 / 0.46 μm), wire width (0.14 μm), 0.46 μm placement site and the rail
positions follow SKY130 conventions; over the cell, the faint rails coincide
with its own M1 rails. The wiring is drawn as faint ghosts because the panel
shows M1–M4 removed at this scale. Signal wiring stops short of the cell.

[imec: A view on the logic technology roadmap](https://www.imec-int.com/en/articles/view-logic-technology-roadmap)
describes three-sided electrostatic control in FinFETs and gate-all-around control
of suspended sheets. Our planar, fin and nanosheet models are independent,
non-proportional cutaways. A translucent front portion reveals the wrapped
channel. The same teaching current model is used in all three to isolate the
causal experiment; it does **not** predict or compare process performance.

[Intel, Mark Bohr, 14 nm Process Technology (2014)](https://www.intel.com/content/dam/www/public/us/en/documents/technology-briefs/bohr-14nm-idf-2014-brief.pdf),
PDF pages 11, 14 and 17: fin width 8 nm, transistor gate pitch 70 nm, fin height
42 nm. These are a specific published example, not universal FinFET dimensions,
and not SKY130 values. Only factual dimensions are cited. No Intel image, slide,
logo or code is reproduced. GAA is shown structurally without invented process
dimensions.

### Hair comparison

[NASA/JPL-Caltech: Orion microchip at 500X](https://science.nasa.gov/resource/orion-microchip-at-500x-magnification/)
uses roughly 100 μm for a hair diameter. The UI computes
`100,000 nm / 70 nm = 1,428.57` and says about 1,400 **gate pitches**. Gate pitch
includes spacing; it is not a complete device width, a universal hair diameter,
or the pitch of this SKY130 layout. The hair graphic and pitch marks are original
schematics. No NASA image is used.

### Teaching netlist

The actual [pinned ALU RTL](https://github.com/TinyTapeout/tinytapeout-02/blob/90098b825ac7e1bf1a97555da7a55bf656491ef3/verilog/rtl/007_alu_top.v)
and [gate netlist](https://github.com/TinyTapeout/tinytapeout-02/blob/90098b825ac7e1bf1a97555da7a55bf656491ef3/verilog/gl/alu_top.v)
were inspected under the same pinned Apache-2.0 license. The wrapper takes
**two-bit operands**, A from io_in[7:6], B from io_in[5:4], and a four-bit operation
selector. It is not the required four-bit input adder. No part of that netlist is
copied into the browser and no GDS route is falsely colored as a verified signal.

`logic-model.ts` is an original 36-NAND Boolean network: nine NAND gates per
full-adder bit, with two four-NAND XOR networks and one final carry NAND.
C0 is zero for four-bit addition; the one-bit lesson exposes C0 as an input.
The fifth output bit preserves overflow (15 + 15 = 30). All 256 four-bit input
pairs and all eight one-bit input triples are tested. Gate depth determines
when a value is revealed. The animation's ticks are a teaching topological order,
not real gate delays, transient voltages or a timing-accurate CMOS simulation.
The inverter and NAND lessons show ideal PMOS/NMOS on/off states; no analogue
cross-conduction or dynamic power is modeled.

### Diamond-cubic silicon

[NIST 2022 CODATA complete listing](https://physics.nist.gov/cuu/Constants/Table/allascii.txt)
gives the silicon lattice parameter `5.431020511 × 10^-10 m`; the display rounds
to **0.543 nm**. The generated positions use the diamond-cubic basis: an FCC
lattice plus the (1/4, 1/4, 1/4) offset. Nearest neighbours are separated by
`sqrt(3) a / 4`, approximately 0.235 nm. Interior atoms have four neighbours;
a finite cropped surface has fewer. Sphere radii, bond cylinders and colors are
visual symbols, not measured atomic boundaries, electron orbitals or bonds as
physical rods. Nothing is presented as quantum simulation.
