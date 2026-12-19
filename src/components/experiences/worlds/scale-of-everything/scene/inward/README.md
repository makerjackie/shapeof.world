# Inward: from the nucleus to the carbon-12 nucleus

What draws s ≈ −5.2 … −14 (eye height 6 µm … 10 fm above HOME). HOME is one backbone carbon
(C5′ of DNA chain I, base pair 2) of one nucleosome. Sources and numbers are in `../../SOURCES.md`
under "Inside the nucleus".

## Graph (engine/inward-graph.ts)

| node | unit | band (s) | visual |
| --- | --- | --- | --- |
| nucleus | 1e-6 m | −6.4 … −2 | `tissue.ts` (envelope, 10 pores/µm²) |
| chromatin | 1e-7 m, chunked 6×6×1 | −10.4 … −5.15 | `chromatin.ts` |
| nucleosome | 1e-9 m frame | −10.4 … −6.5 | (frame and label only) |
| atoms | 1e-10 m, chunked | −14.2 … −8 | `carbon.ts` |
| carbon | 1e-11 m frame | −14.2 … −8 | (frame and label only) |
| c12 | 1e-15 m | −14.2 … −8.4 | `c12-visual.ts` |

The way in is the focus sink (`../sink.ts`), the same three times: dead layer → living cells,
cells → nucleus envelope, envelope → chromatin.

## Asset route per level

| level | s | what is drawn | built from | licence |
| --- | --- | --- | --- | --- |
| chromatin | −5.2 … −7 | ~163k nucleosomes in a 2.4 µm disc, 60 nm thick, clustered as clutches, joined by linker DNA; far ones merge into a floor of their average colour | field generated at run time (`field.ts`, seeded), one template molecule | own code |
| nucleosome | −6.5 … −8.3 | one template at four nested levels (sprite → 82 parts → 1268 residues → 13 607 atoms), each growing out of its parent; linker DNA as one sphere per bp, then 1BNA atoms per bp | PDB 1KX5 + 1BNA, reduced offline by `tools/build-inward.mjs` into `assets/inward/nucleosome.bin` (136 KB) + `.json` (7 KB) | CC0 1.0 (wwPDB) |
| atoms near HOME | −8 … −10 | atoms within 2 nm of HOME: hard van der Waals spheres (identical to the nucleosome's, s ≥ −8.4) that turn into their electron column density (s −8.4 … −9.4), then the exposure falls | Hartree–Fock density of carbon (Koga et al. 1999 STO basis, `carbon-density.ts`), scaled per element to its Bondi radius | published coefficients, cited |
| one carbon | −9.5 … −12 | the HOME atom's density: dense core, faint shell, then an almost empty atom with one bright point | same | — |
| C-12 nucleus | −11.5 … −14 | 12 soft nucleons (Gaussian, proton rms radius), α-cluster arrangement scaled to the measured charge radius 2.4702 fm; below a pixel it stays one point (PSF, peak kept) | `c12.ts`; CODATA 2022 (NIST), Angeli & Marinova 2013 | numbers cited |

Rendering: every molecule is a camera-facing quad per sphere with an exact ray–sphere hit and
its true depth (`impostor.ts`), instanced per molecule from one float template texture; the
Goodsell outline is the quad's rim drawn at the silhouette's depth pushed back, so touching
atoms merge. Colours follow the RCSB PDB-101 / Goodsell convention and fade toward neutral
below ~0.2 µm (`inwardLook`); the HUD note says that they are a convention.

## Rebuilding the asset

Download https://files.rcsb.org/download/1KX5.cif and .../1BNA.cif into a source folder, then
`SRC=<that folder> node src/components/experiences/worlds/scale-of-everything/tools/build-inward.mjs`
rewrites `assets/inward/` (see the script's header). The output is committed.
