# Human lane (s ≈ −1.5 … 3.3): back of the hand → the student → the field → the streets

One continuous take straight down on a teenage student lying on the infield turf of a school
400 m track in Hangzhou (示意: a fictional campus at the hub's site, 30.25 N 120.12 E), at
2026-10-15 10:30 CST under the one Sun of `engine/sun.ts` (elevation 47.3°, azimuth 152°).
HOME is on the back of his left hand, which lies flat on the grass, back up.

## Route per level

| s (decade of the frame) | What carries the picture | Code / data |
|---|---|---|
| below −1.5 | the inward lane's skin and dead-cell nodes (not this lane) | `scene/tissue.ts`, `scene/surface.ts` |
| −1.5 … −0.7 | **hand node**: the real hand, sampled straight down into a 1 mm table (height + outline distance) on a grid aligned with the 1 cm skin hole. Within 6 mm of the hole the surface *is* the shared plateau and the albedo is the shared `SKIN` (identity with the skin node); 6–30 mm blends to the real hand. Detail: albedo + object-space normal at 0.054 mm/px (tendons, veins, knuckle creases, nails authored in `author_hand.py`), the shared skin shader (furrows, mottle, cells) on top. Silhouette: the albedo's coverage alpha (per pixel), not the mesh; near and past the outline the mesh height is sampled 1 mm inside along the outline gradient, so the cut surface is smooth from any view angle. | `hand.ts`, `hand_albedo.webp` (alpha = coverage), `hand_normal.webp`, `hand_field.bin` |
| −0.7 … 1.5 | **person node**: the MakeHuman/MPFB2 student (CC0), posed in Blender (knee up, elbow out, head turned, open book on his chest), one 4096² atlas: albedo (+alpha for hair), object-space normal, light map (R: baked Sun visibility, G: AO, B: material kind). Lit at runtime by N·L with the same wrap and ambient as the hand; the lit colour is never baked. Knit weave and skin mottle merge by size. | `person.ts`, `person.glb` (Draco), `person_*.webp` |
| −1 … 2 | **ground node**, turf: zero-mean octaves 0.9 m … 7.5 mm (clumps, tufts, dry tips), then blades and rubber crumb from ~0.4 mm/px; roll stripes 5 m. The student's and the hand's shadows/AO on the grass are baked maps (`ground_light`, `groundhand_light`) from the same Sun. | `field.ts` `turf()` |
| 1 … 2.5 | track (IAAF: straights 84.39 m, radius 36.5 m, 8 × 1.22 m lanes, worn inner lane, EPDM grain), pitch markings, a ring of 55 plane trees with lit domes and dappled shadows | `field.ts` `trackSurface()`, `ringTrees()` |
| 2 … 3.3 | campus (cell 0,0 of the street grid: teaching blocks, gym, courts, lawns, trees) and the city: jittered street grid (avenues every third line, lane markings, kerbside trees), blocks of five kinds (towers in Sun-spaced rows, mid-rise slabs, podium + towers, old low-rise, parks with ponds), roofs from a palette with stair/lift housings, analytic box shadows along the Sun (own block + the blocks east and south). Each building merges into its block's mean below ~1.5 px. | `field.ts` `campus()`, `city()` |
| ≥ 3.3 | the cosmic lane's regional imagery. Here: the town (campus, streets, blocks) is weighted by `townWeight()` = a continuous urban mask (3.5–9 km) × `detailWeight(25 m street, fw)`, and the rest is `farField()` (the earth's look). So the town merges into the far field as its streets drop under ~1.5 px (s ≈ 3.9–4.5 at 1080p), with no per-block cut. `farField()` is the single call to swap for the imagery. | `field.ts` `townWeight()`, `farField()` |

Nothing fades by scale band: every detail is weighted by its projected size (`detailWeight`).

## Pipeline (`tools/human/run_human.sh`, Blender 5.2 + MPFB 2.0.18, M4 mini)

`build` (MakeHuman model, expression units) → `pose` → `bake` (`bake_hand.py`: top-down hand
renders; `bake_person.py`: atlas, light maps, grass maps; `dome.py`: the person's empty sphere over the hand, the node's hole) → `author` (`author_hand.py`,
`author_person.py`: skin normalised to the shared `SKIN`, tracksuit recolour, WebP/Draco;
`gen_layout.py` writes `engine/human-layout.ts`). Copy `out/v1/*` to
`public/assets/scale-of-everything/human/v1/` and the layout to `engine/`.

## Licences

All MakeHuman assets used are CC0 (see `SOURCES.md`, *Third-party assets*). Everything else
here is our own code.
