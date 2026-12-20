# Inside a chip — data, rights and model boundaries

Checked 2026-10-26; opening scene added 2026-12-19. Third-party layouts retain
their upstream licenses; they are not relicensed as original project content.
No third-party photo is shipped.

## Opening scene: a corner of a real chip, out to the whole die and down to its wiring (2026-12-19; fifth pass 2026-12-20)

### Which chip, which corner

- **Chip:** Caravel, the harness die that Efabless taped out on every SKY130 open
  MPW shuttle. [Repository](https://github.com/efabless/caravel), pinned commit
  [`27cbe49c90ba5362ad52c9968dd98e035c30c74f`](https://github.com/efabless/caravel/tree/27cbe49c90ba5362ad52c9968dd98e035c30c74f),
  file `gds/caravel.gds.gz` (gzip SHA-256 `5d129edf0d68aa4d67438a6638c9a63e964b6f4d390968275cd525bd90b5f0ad`).
  [License at that commit](https://github.com/efabless/caravel/blob/27cbe49c90ba5362ad52c9968dd98e035c30c74f/LICENSE):
  Apache License 2.0 (read 2026-12-19). The repository has no NOTICE file.
  Attribution and the license text are in `stack/data/`.
- **Chip outline:** the top cell `caravel` spans 3588 × 5188 µm in the GDS (`manifest.json`):
  the fixed padframe and everything inside it. Efabless gives the harness as “3.6 × 5.2 mm”
  and calls the frame the “fixed padframe” ([Efabless, UNIC-CASS 2024 slides](https://ieee-cas.org/files/ieeecass/slides/unic_cass_2024_slides.pdf),
  slide 7); the screen says 3.6 × 5.2 mm. (Earlier passes of this file called 3588 × 5188 µm
  “the die”; it is the layout's outline, not a measured die size.)
- **Corner window:** x 2948–3588 µm, y 0–640 µm, the bottom-right corner of the die
  (metal 1 to metal 5 and the pad openings). It contains bond pads with their passivation
  openings (GDS 76/20; the openings are 173.5–233.5 × 29.6–99.6 µm and
  540.8–610.8 × 507.5–567.5 µm in window coordinates), the pad-ring buses and power rings
  in metal 5 with 45° corners, the power straps, the text “Sailing The ICs” (drawn in
  metal 5 in the GDS), and part of the `housekeeping` block. Since the fifth pass the world
  opens here; the whole die is the view zoomed out from it.
- **Why the wide metal bands** (the corner's lead text and its label). The pad ring's cells carry
  the supply buses across the top metals and, placed edge to edge, form rings of each supply
  all the way around the die; corner cells turn every bus ([ChipVerify, “Building the Pad Ring”](https://chipverify.com/physical-design/building-the-pad-ring),
  which reads Caravel's padframe DEF: “The supply buses run across every one of these cells on
  the upper metals … the cells form rings of VDDIO, VSSIO, VCCD, VSSD and the other supplies all
  the way around the die”). Caravel's own top level names the supplies: `vddio` “Common 3.3V
  padframe/ESD power”, `vccd` “Management/Common 1.8V power” ([`verilog/rtl/caravel.v`](https://github.com/efabless/caravel/blob/27cbe49c90ba5362ad52c9968dd98e035c30c74f/verilog/rtl/caravel.v)).
  The screen says: power comes in at the pads and runs around the chip's edge, so the rings are
  the thickest level, metal 5. The label adds that at the same width metal 5 has about a quarter
  of metal 1's resistance: SkyWater's [RCX resistance table](https://skywater-pdk.readthedocs.io/en/main/rules/rcx.html)
  (Table 91) gives Metal1 125 and Metal5 29 mΩ per square (29 / 125 = 0.23).
- **Who wrote “Sailing The ICs”** (the corner's lead text). The pinned commit's
  [`mag/caravel_motto.mag`](https://github.com/efabless/caravel/blob/27cbe49c90ba5362ad52c9968dd98e035c30c74f/mag/caravel_motto.mag)
  is a cell of its own (`caravel_motto`) placed in `caravel.mag`; it uses the glyph cells
  `font_53`, `font_61`, … `font_73` and two `font_22` (the quote marks) from
  `libs.ref/sky130_ml_xx_hd`, which open_pdks describes as “a third-party library containing
  layouts of alphanumeric characters for adding text to layout” ([open_pdks `sky130/README`](https://github.com/fossi-foundation/open-pdks/blob/fe6654e15839bce1723ceeb60d3c3506be85e9f8/sky130/README), the commit pinned below).
  The screen: the designers wrote the line into the metal with a layout font. It does not say
  why they chose these words.
- **Housekeeping:** the block that configures Caravel's GPIO and the SPI link
  (absolute bounds 2861.5–3271.7 × 400.5–951.5 µm). It holds 32,987 standard-cell
  instances in the GDS, of which 7,624 are logic cells (not fill, decap, tap or antenna
  diode). The corner text calls it “内务管理逻辑（housekeeping）”; a tap on it on the whole die
  says “约 7,600 个逻辑单元” (about 7,600 logic cells).
- **Front-end window (close-up and scan):** x 3148–3272 µm, y 460–590 µm
  (124 × 130 µm) inside housekeeping, with every front-end layer, li1 and mcon. The scan
  sweeps exactly this patch, so every level it patterns has real geometry under the slit.
- **The labelled gate:** a `sky130_fd_sc_hd__clkbuf_16`. One poly finger crosses active area
  at x 3236.435–3236.585 µm, y 512.255–513.255 µm (0.150 µm across, 1.0 µm wide); the two
  ticks of the dimension line on screen are its two edges. The labelled contact is the
  licon square at 3236.640–3236.810 × 512.965–513.135 µm next to it. The cell's
  [SPICE netlist](https://github.com/google/skywater-pdk-libs-sky130_fd_sc_hd/blob/main/cells/clkbuf/sky130_fd_sc_hd__clkbuf_16.spice)
  gives every device `l=150000u` (0.15 µm).

### The whole die (zoomed out from the opening)

The whole-die view shows the whole Caravel chip (the GDS outline, 3588 × 5188 µm) as one slab. Its top is six
greyscale images rendered offline from the same pinned GDS by `tools/build-die.py`: for each
texel (1.752 µm on desktops, 3.504 µm on phones) the exact area fraction where each class is
the top-most conductor, seen from above: met5; met4 not under met5; met3 not under met4 or
met5; met2; met1; and the front end (li1, poly, diffusion, tap) under no metal. The fractions
come from KLayout's `Region.rasterize` (exact polygon area per pixel), not from a screen
renderer, so dense routing keeps its true density. Files: `stack/data/die/*.webp` (lossy WebP,
quality 82: 1.76 MB for the desktop set, 0.57 MB for phones) and `die.json` (source,
checksums, texel size, mean coverage of each class, and the 63 merged pad openings of
GDS 76/20). A test checks the files against `die.json`. The browser only blends the six
images in a shader; it draws no polygons for the whole die.

Blocks named on screen (labels and tap-to-identify), from the GDS hierarchy and the Caravel
[README at the pinned commit](https://github.com/efabless/caravel/blob/27cbe49c90ba5362ad52c9968dd98e035c30c74f/README.rst):

- **User project area:** `user_project_wrapper`, 289.6–3296.5 × 1209.2–4805.5 µm. It has no
  child instances in this GDS; its shapes are power straps and pins on met2–met5. README:
  “This is the user space. It has a limited silicon area ``2.92mm x 3.52mm``”. The screen:
  2.92 × 3.52 mm; in this tape-out only pins along its edges and the power grid (metals 4 and 5).
- **Management area:** README: “The management area is a drop-in module … It typically
  includes a RISC-V based SoC” and “implements SRAM for the management SoC”. (For a class:
  Efabless's slide 7 labels these “storage areas (DFFRAM)”, memory built from standard-cell
  flip-flops; the GDS names the blocks `RAM128`, which is what a tap shows.) In the GDS the
  strip below the user area (inside `caravel_core`, y < 1209 µm) holds three `RAM128`
  instances (301.6–707.8 × 385.5–823.4, 793.5–1199.7 × 385.5–823.4,
  2011.5–2417.7 × 335.5–773.4 µm) and `housekeeping`; its logic is flattened into
  `caravel_core`. The screen: “a RISC-V management processor and its memory”; a tap on a
  RAM128 block names it by its layout name.
- **I/O ring:** the rest of `chip_io` around the core: bond pads, I/O cells, the outer power
  rings.

What is illustrative on the whole die (said on screen: colours and die thickness):

- **Colours.** Each class is a reflector at its own depth under the glass and gets a
  thin-film tint, `1 + s·cos(4π·n·d·cosθ/λ)` with n = 1.6, at illustrative thicknesses of
  300–900 nm (the real oxide stack is several µm thick and not uniform). The thickness also
  follows the local wiring density sampled about 100 µm wide (polishing leaves the glass
  thinner over dense wiring) plus a slow sweep across the die, so the colours follow the
  layout and shift with the viewing angle, as real die photographs do. Aluminium is near
  white, the front end a dark brown, empty oxide over silicon a dark teal.
- **Relief.** The top glass is drawn with faint ridges over met5 that catch the light; their
  height is not measured.
- **Thickness.** The silicon under the wiring is drawn 150 µm thick; the real die thickness
  is not published with the layout. The cut faces show the six wiring levels as lines at
  their SKY130 heights, stretched ×10 (on screen: “vertical exaggeration ×10, on the wiring
  levels at the cut edge only”).
- **Light.** A studio of a few soft boxes, evaluated in the shader; nothing about it is
  physical beyond reflection and the thin-film tint.

The poster and the opening frame line up: the posters are this scene rendered at its first
frame (`?czstill=1`), and while the opening is on screen its camera narrows the vertical
field of view to exactly the part of the 16:10 (or phone) poster that `object-fit: cover`
shows, so the cross-fade has no double image.

Zooming (wheel, pinch, keys) runs along die ↔ corner ↔ standard cell: past the end of a
shot's range the camera rides on to the next one. The title, the lead and the facts follow the
shot the camera is nearer to (judged by the vertical exaggeration, which eases between shots),
so a half-finished zoom out of the close-up already reads “一颗真芯片的一角”. In the corner the die
image dissolves over a 640 × 640 µm window where the real geometry below is drawn in 3D. The
whole-die text says where the opening corner is: “the one nearest you (the layout's bottom
right)”.

### Layers, heights and materials

GDS layers (SkyWater [layer reference](https://skywater-pdk.readthedocs.io/en/main/rules/layers.html)):
nwell 64/20, diff 65/20, tap 65/44, poly 66/20, licon 66/44, li1 67/20, mcon 67/44,
met1 68/20, via1 68/44, met2 69/20, via2 69/44, met3 70/20, via3 70/44, met4 71/20,
via4 71/44, met5 72/20, pad opening 76/20.

Heights and thicknesses (µm): SkyWater [`metal_stack.svg`](https://skywater-pdk.readthedocs.io/en/main/_static/metal_stack.svg)
(“Diagram not to scale!” but the values are labelled), cross-checked against open_pdks
[`sky130/magic/sky130-extract.tech`](https://github.com/fossi-foundation/open-pdks/blob/fe6654e15839bce1723ceeb60d3c3506be85e9f8/sky130/magic/sky130-extract.tech)
(`height` lines, non-ReRAM branch). The two agree on the wiring stack in this table:

| Layer | Bottom | Thickness | | Layer | Bottom | Thickness |
| --- | --- | --- | --- | --- | --- | --- |
| poly | 0.3262 | 0.18 | | via2 | 2.3661 | 0.42 |
| li1 | 0.9361 | 0.10 | | met3 | 2.7861 | 0.845 |
| mcon | 1.0361 | 0.34 | | via3 | 3.6311 | 0.39 |
| met1 | 1.3761 | 0.36 | | met4 | 4.0211 | 0.845 |
| via1 | 1.7361 | 0.27 | | via4 | 4.8661 | 0.505 |
| met2 | 2.0061 | 0.36 | | met5 | 5.3711 | 1.26 |

They do not agree on the front end. metal_stack.svg draws a contact on active area from the
silicon surface (0.0) up to li1 (0.9361 µm); open_pdks' extraction model starts it at
0.3262 µm with a height of 0.61 µm (`height alldiffcont 0.3262 0.61`), and contacts on poly at
0.5062 µm (`pc`). SkyWater's criteria add that the field oxide steps up “(above silicon
surface) … underneath poly” by 0.07 µm (FOXSTEP). (In metal_stack.svg's own drawing the 0.0 line is
the top of the diffusion, the gate poly sits on it, and the field poly sits on the field oxide at
0.3262 µm; the 0.6099 µm it labels is from that oxide top to li1.)

Two sources, each named where it is used (fifth pass):

- **The 3D scene** draws the front end after the extraction model: active area, poly and the
  contacts on them start at 0.3262 µm, so a contact on active area is drawn 0.61 µm tall and the
  drawn silicon lies 0.33 µm above metal_stack.svg's 0.0. From the drawn silicon to the top of
  metal 5 is therefore 6.30 µm. The close-up says this under the scene: “竖直 ×1（不放大）” (not
  “true scale” any more) and “前道按 SKY130 的提取模型（open_pdks）画：硅面画在 0.33 µm 高，有源区上的
  接触孔画成 0.61 µm；标尺按剖面图从硅表面量”.
- **The height ruler** follows metal_stack.svg from the silicon surface: licon 0 to 0.9361 µm, the
  top of metal 5 at 6.63 µm. In the close-up it also draws a dashed line at 0.33 µm with the note
  “单元画面按提取模型：硅面画在 0.33 µm 处，有源区上的接触孔画成 0.61 µm”.
- **A tap on a contact on active area** gives both: “画面里高 0.61 µm（提取模型）；SkyWater 剖面图从硅
  表面量到 li1 是 0.936 µm”. A contact on poly is 0.43 µm in both sources (0.5062 to 0.9361).

Drawing the cross-section's front end instead (gate poly on the diffusion, field poly 0.3262 µm
up on the oxide, contacts on active area 0.936 µm tall) needs the poly split into gate and field
parts in the offline pipeline; it is not done. Each via exactly fills the gap between the two
conductors it joins; a unit test checks this.

- **Aluminium and titanium nitride.** [Tim Edwards, Introduction to the SkyWater PDK (2021)](https://isn.ucsd.edu/courses/beng207/lectures/Tim_Edwards_2021_slides.pdf),
  slide 46: “5 layers of aluminum metal”; slide 47: “Titanium Nitride (TiN) aka
  ‘Local interconnect’”. The five metals are drawn as silver-white aluminium and li1 as
  gold titanium nitride: these two are their own colours.
- **Contacts and vias.** SkyWater's [criteria table](https://skywater-pdk.readthedocs.io/en/main/rules/assumptions.html)
  lists licon as “Local Intr Cont.1”, mcon as “Contact” and via1–via4 as “Via”; the screen
  says 接触孔 (contact) for licon and mcon and 通孔 (via) for via1–via4. The same page's
  physical criteria give a “min. etch and fill capability for isolation, licon, and met1”
  (and separately for mcon and for via); isolation trenches are filled with oxide, so that
  line alone does not say what fills the holes. For aluminium wiring in general,
  [Halbleiter.org](https://www.halbleiter.org/en/metallization/copper-technology/): “While in
  aluminum technology the vias between layers are made with tungsten”. None of the SkyWater
  pages read (assumptions, layers, periphery, rcx, glossary, metal_stack.svg) names the fill
  metal, so the screen says only that the holes are filled with metal (填满金属) and does not
  name it; the steel grey of the plugs is illustrative.
- **Photoresist:** drawn 1.14 µm thick in the scan, an illustrative thickness. SkyWater's
  criteria, Physical Criteria table, list “Photoresist thickness 1.14 (PRTHICKN)” among the
  implant rules (next to “Photoresist thickness for HV Tip Implants 0.3”, NTM shadowing and
  tilted-implant penetration), so it is a generic resist thickness in an implant context;
  the resist used for each metal level is not published. The screen gives no resist
  thickness. Positive resist is assumed and said on screen (the exposed resist is developed
  away). [Wikipedia, Photoresist](https://en.wikipedia.org/wiki/Photoresist): “A positive
  photoresist is a type of photoresist in which a portion is exposed to light and becomes
  soluble to the photoresist developer. The unexposed portion of the photoresist remains
  insoluble in the photoresist developer.” The amber colour and the brightness of the latent
  image are illustrative (on screen).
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
an etch step / remove the resist”. Exposure changes only the resist: with positive resist
the exposed part becomes soluble in the developer and the unexposed part does not
([Wikipedia, Photoresist](https://en.wikipedia.org/wiki/Photoresist), quoted above).

Each level in the scan, in this order: the contacts or vias under it are already there — a
separate lithography step made them (insulator deposited, holes patterned and etched, filled
with metal, polished), which the screen says in one line under the level's name; they only
light up as the level starts, they do not grow. The whole field is covered with the conductor
(aluminium, or titanium nitride for li1; the li1 text says the five levels above are
aluminium); then with photoresist; then the slit sweeps, always left to right. Ahead of the
slit the resist is one uniform film: nothing of the pattern shows before the light arrives.
Where the slit has passed, the resist over the future wires (unexposed, under the mask's
chrome) keeps its colour and the exposed resist is a little lighter: the latent image.
Behind the slit follow, as fronts, the steps that really come one after another: the
developer removes the exposed resist (10 µm behind the slit), the etch removes the film the
resist no longer covers (20 µm), and the resist is stripped (30 µm), leaving the wires.
Travelling tags (掩模, 曝光, 潜像, 显影, 刻蚀, 去胶) name each zone; a line under the level's
name says what the whole field is going through (沉积, 涂胶, …); while the slit sweeps it reads
“光缝下曝光；显影、刻蚀、去胶跟在后面” (exposure happens under the slit, the other steps follow). The lead text begins
“光只改变光刻胶，不碰金属”: light changes only the resist; the wires appear only after
developing and etching.

What is simplified, and said so on screen:

- **Several steps in one sweep** (on screen): in a fab each step is done on the whole wafer
  before the next; here develop, etch and strip follow the slit so that one frame shows them
  in order.
- **The mask** (on screen: “掩模（示意）：铬挡光的地方 = 将来的导线”): a strip of mask rides
  above the slit, chrome lines on quartz. The chrome is the level's own pattern, over the
  future wires: with positive resist and subtractive etching the resist must stay there, so
  the light must not reach it. On screen (under “哪些是示意”): “as in a scanner: the real slit
  stays still while the mask and the wafer move in opposite directions; the real mask is 4×
  larger, reduced through a lens”; mask and slit are not to scale; the real light is
  ultraviolet. [ASML, Our technology](https://www.asml.com/en/technology): “The blueprint is
  four times larger than the intended pattern on the chip. With the pattern encoded in the
  light, the system's optics shrink and focus the pattern onto a photosensitive silicon
  wafer.” [ASML, Mechanics & mechatronics](https://www.asml.com/en/technology/lithography-principles/mechanics-and-mechatronics):
  “the reticle moves smoothly through a narrow slit of light, exposing only a small part of
  the pattern at a time. Meanwhile, the wafer moves smoothly in the opposite direction to
  capture the whole pattern.” Here the mask sits 3.5 µm (×3) above the level, unreduced, so
  its pattern lines up with the latent image below it. SKY130 does not publish which
  lithography tools it uses.
- **Slit and field not to scale** (on screen): a scanner exposes a field of 26 × 33 mm
  ([ASML, TWINSCAN XT:1060K](https://www.asml.com/en/products/duv-lithography-systems/twinscan-xt-1060k):
  “a full 26 x 33 mm field, 4X reduction”), far larger than the whole Caravel chip. The slit
  here is narrow and blue-white so the direction of the scan
  can be seen, and it is the slit that moves (see the line above). The Wikipedia page on
  steppers cited by earlier passes is no longer used: it is tagged as needing more citations.
- **Dielectric between levels not drawn** (on screen) in the scan; its deposition and the
  via etch and fill are not shown.
- **Timing and camera:** per level, deposit 0.45 s, coat 0.5 s, sweep 3.6 s, then 1 s on the
  finished level. The deposited film fades in from see-through so the wiring below never
  vanishes at once (illustrative; while it is deposited a line under the level's step says
  “膜画成半透明，是为了看见下面”). The camera follows the slit from the near edge of the
  field, closer for the fine levels (92 µm from the target for li1 up to 136 µm for met5),
  so the narrowest lines stay a few pixels wide. After metal 5 the camera backs off a little
  and the levels sink back, top first, before li1 starts again.

### Other simplifications on screen

- **Vertical exaggeration** ×10 (whole die, cut faces only), ×5 (corner), ×3 (scan), ×1 = not
  stretched (close-up; its front end follows the extraction model, see “Two sources”); always on
  screen, and it changes continuously while the camera moves between shots.
- **Colours:** aluminium and titanium nitride in their own colours (on screen); deeper
  levels in the corner view are tinted darker and cooler as if seen through the dielectric
  (on screen, illustrative); in the close-up polysilicon is red-brown, active area green and
  the contacts steel grey, after the usual textbook layout colours (on screen, illustrative).
- **Cutaway** (on screen): in the close-up each level is cut back a little further than the
  one below it on the far side and the flanks, and everything between the camera and the
  labelled gate is cut away, so all levels show at once. No geometry is added; the cut only
  removes. The labels name the gate (0.15 µm gate length between the ticks; the long side,
  1.0 µm, is the gate width), the active area beside it (diff 287.3–289.7 × 512.255–513.255
  µm in window coordinates, between two fingers), a contact, and the met1 power rail at the
  top of the cell row (y 514.50–514.98 µm).
- **Tap to identify:** on the whole die the block under the pointer (from the GDS hierarchy
  above). In the 3D window the tap's ray is followed through the decoded shapes as prisms
  (top faces and side walls alike, the cut-away parts of the close-up and the levels not
  yet built in the scan skipped) and the nearest one is named; lines thinner than about two
  pixels (a finger's width on touch screens) count as hit when the exact ray misses them.
  Beyond the 640 µm window the ray reaches the die picture and names its block; into empty
  space or the fog it finds nothing and no tag appears. In the scan the films the scene adds
  come first: the film while it is deposited, the resist while it is spun on, the mask strip
  over the slit, and behind the slit what each step has left (latent image, resist kept
  over the future wires, the bared film after developing, the resist left on the etched
  wires). The mask strip hangs over the latent image the slit has just left, so a tap on the
  strip names the mask and adds what is seen through it (for example “曝光过，留下潜像”).
  Outside the scanned field the tag says it is there for reference only. A contact or via tag
  gives its height (the ruler's values; a contact on active area gives both heights, see “Two
  sources”). A tap on a block that already carries its label makes that label light up instead
  of adding a second one; for pads only the labelled pad does (a tap within 44 px of its leader
  dot). A tap that comes before the label has faded in shows its tag, and the label waits until
  the tag has gone.
- **Scale bar:** µm per pixel at the look-at point, recomputed every frame; shown in every
  shot, the scan included, and only once the live camera has taken over from the poster.
- **Height ruler** (corner, close-up and scan at every window size: a slim card drawn to scale
  with “6.63 µm” on the corner and in the close-up, opened with one click; open in the scan, where
  its conductor rows are the level buttons; in the “说明和标尺” sheet on phones): the stack at true
  scale from the silicon surface, 0 to 7 µm, every conductor and every layer of contacts or vias
  with its height (the table above; licon 0 to 0.9361 µm as in metal_stack.svg), and the top of
  metal 5 at 6.63 µm. A legend says which rows are wires (导线) and which are contacts and vias
  (接触孔、通孔). Above the scale a line names the top of the passivation, 11.88 µm, off the scale:
  metal_stack.svg labels 11.8834 µm, 5.2523 µm above the top of metal 5 (TOPOX, TOPNIT and the
  polyimide PI1 are drawn there). A folded block for the teacher answers classroom question 3:
  wires 0.1 + 0.36 + 0.36 + 0.845 + 0.845 + 1.26 = 3.77 µm; contacts and vias 0.936 + 0.34 +
  0.27 + 0.42 + 0.39 + 0.505 = 2.86 µm; together the top of metal 5, 6.63 µm; 6.63 µm ÷ 3600 µm
  ≈ 1/540.
- **Gate length:** the close-up's gate label adds “SKY130 最短的晶体管就是 0.15 µm”. Edwards
  (2021), slide 17: “*caveat: for obscure reasons, the minimum size device in the SKY130
  process is actually 150 nm. . .”
- The silicon surface is drawn at the field-poly height 0.3262 µm with active area as a
  flush inlay (Magic's own 3D model raises diffusion by 0.12 µm instead); see “Two sources”
  above for what the screen says about it.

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

`tools/build-die.py` (same Python and KLayout, plus numpy and `cwebp` from libwebp) makes the
whole-die images described above. The CZS files are decoded in a Web Worker; the 3D window
is built after the opening is on screen.

Rebuild:

```sh
uv venv --python 3.12 .venv && uv pip install --python .venv/bin/python klayout==0.30.14 numpy
curl -LO https://raw.githubusercontent.com/efabless/caravel/27cbe49c90ba5362ad52c9968dd98e035c30c74f/gds/caravel.gds.gz
.venv/bin/python src/components/experiences/worlds/chip-zoom/tools/build-stack.py --gds caravel.gds.gz
.venv/bin/python src/components/experiences/worlds/chip-zoom/tools/build-die.py --gds caravel.gds.gz \
  --out src/components/experiences/worlds/chip-zoom/stack/data/die
```

### Posters

The posters and the social card (`public/assets/posters/**/chip-zoom.*`) are the opening
frame of this scene rendered in a browser (`?czstill=1`, interface hidden); no third-party
image is used.

### Fourth pass (2026-12-20): drawn for clarity, not measured

- **Whole-die surface.** The die image now carries a mip pyramid averaged by area offline and two
  met5 edge "shoulder" maps (`tools/build-die.py`). The shoulder width (1 µm) and slope (about 32°)
  are illustrative, chosen so the wide met5 straps catch the light; they are not measured profiles.
- **Thin-film colours.** The colours on the whole die are taken per block of the layout hierarchy
  (`user_project_wrapper`, `RAM128`, `housekeeping`, `caravel_core`) with an illustrative film
  thickness per block. They show where wiring is dense; they are not a measured oxide thickness.
- **Depth of field** in the standard-cell close-up is a camera effect for legibility, not part of the chip.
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
