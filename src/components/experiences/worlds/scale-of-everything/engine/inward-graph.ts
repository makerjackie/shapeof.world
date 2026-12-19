/**
 * The inward chain below the back of the hand (the inward lane owns this file):
 *
 *   skin → corneocytes (dead layer) → living-layer → living-cell → nucleus → chromatin →
 *   carbon (one sugar carbon of the DNA backbone) → c12 (its nucleus; the zoom axis ends here)
 *
 * Heights along the skin normal, measured above HOME (the carbon nucleus), decide where each
 * focus sink happens (scene/sink.ts) because the eye sits U = 10^s above HOME:
 *   skin surface 12.9 µm · living-cell tops 2.9 µm · nuclear envelope top 1.2 µm · chromatin top 0.
 * Every number is in ../SOURCES.md under the node's source keys. Which cell, which nucleosome
 * and which carbon are followed is schematic (示意); the carbon is chosen offline so that no
 * other atom lies in the cone above it (tools/build-inward.mjs), so the line of sight holds at
 * every scale.
 */
import type { ScaleNodeSpec } from './scale-graph'
import type { Vec3 } from './math'

export const SKIN_PATCH_M = 1e-2
export const STRATUM_CORNEUM_PATCH_M = 1e-3
export const LIVING_LAYER_PATCH_M = 4e-4
/** Dead layer: 7 layers of corneocytes stacked 1.5 µm apart, ~0.5 µm thick each (top layer at the surface). */
export const SC_LAYERS = 7
export const SC_LAYER_STEP_M = 1.5e-6
export const CORNEOCYTE_THICKNESS_M = 0.5e-6
/** Bottom of the dead layer = top of the living layer. */
export const LIVING_LAYER_TOP_M = 10e-6
export const CORNEOCYTE_DIAMETER_M = 35e-6
export const KERATINOCYTE_DIAMETER_M = 12e-6
/** Keratinocyte half-height (they are a little flattened toward the surface). */
export const KERATINOCYTE_HALF_HEIGHT_M = 5.5e-6
/** Depth of the followed cell's centre below the skin surface (its top touches the dead layer). */
export const LIVING_CELL_DEPTH_M = LIVING_LAYER_TOP_M + KERATINOCYTE_HALF_HEIGHT_M
export const NUCLEUS_DIAMETER_M = 7e-6
/** Nuclear pore complex: ~120 nm across the cytoplasmic ring; ~10 per µm² of envelope (HeLa). */
export const NUCLEAR_PORE_DIAMETER_M = 120e-9
export const NUCLEAR_PORE_DENSITY_PER_UM2 = 10
/** HOME (the followed chromatin) sits this far below the top of the nuclear envelope. */
export const HOME_BELOW_ENVELOPE_M = 1.2e-6

/** Nucleosome core particle (147 bp): ~11 nm across, ~5.7 nm high. */
export const NUCLEOSOME_DIAMETER_M = 11e-9
/** HOME (a C5′ at the top of the followed nucleosome) is this far above the superhelix axis (tools/build-inward.mjs). */
export const NUCLEOSOME_CENTRE_BELOW_HOME_M = 5.15e-9
/** B-DNA: 2.0 nm wide, 0.34 nm rise, 10.5 bp per turn. */
export const DNA_WIDTH_M = 2e-9
export const DNA_RISE_M = 0.34e-9
export const DNA_BP_PER_TURN = 10.5

/** Carbon: van der Waals radius 1.70 Å (Bondi 1964); C–C bond 1.54 Å. */
export const CARBON_VDW_RADIUS_M = 1.7e-10
/** Bohr radius, CODATA 2022. */
export const BOHR_M = 5.29177210544e-11
/** Carbon-12 rms charge radius 2.4702(22) fm (Angeli & Marinova 2013). */
export const C12_CHARGE_RADIUS_M = 2.4702e-15
/** Proton rms charge radius 0.84075(64) fm (CODATA 2022). */
export const PROTON_CHARGE_RADIUS_M = 0.84075e-15

const NONE = 'none' as const
const CORNEO_IN_SKIN: Vec3 = [0.1234, 0.0567, 0]
const CELL_IN_LAYER: Vec3 = [0.0789, -0.0321, -KERATINOCYTE_HALF_HEIGHT_M / 1e-4]
const NUCLEUS_IN_CELL: Vec3 = [0.05, -0.08, 0.03]
/** HOME in the nucleus frame (µm): 1.2 µm below the envelope top, a little off the centre line. */
const HOME_IN_NUCLEUS: Vec3 = [0.3, -0.2, NUCLEUS_DIAMETER_M / 2 / 1e-6 - HOME_BELOW_ENVELOPE_M / 1e-6]

/** Heights above HOME (m) of the layers the focus sink passes, from the offsets above. */
export const HEIGHT_ABOVE_HOME = (() => {
  const homeBelowSurface = LIVING_CELL_DEPTH_M - NUCLEUS_IN_CELL[2] * 1e-5 - HOME_IN_NUCLEUS[2] * 1e-6
  return {
    skinSurface: homeBelowSurface,
    cellTops: homeBelowSurface - LIVING_LAYER_TOP_M,
    envelope: HOME_BELOW_ENVELOPE_M,
    chromatinTop: 0,
  }
})()

/** Deepest zoom: the carbon-12 nucleus (~8 fm across with its soft edge) fills the frame height. */
export const INWARD_S_MIN = -14.0

export function inwardNodeSpecs(skinInHand: Vec3): ScaleNodeSpec[] {
  return [
    {
      id: 'skin', parent: 'hand', unitM: 1e-2, radiusM: SKIN_PATCH_M / 2, sizeM: SKIN_PATCH_M,
      offset: skinInHand,
      // A slab: 100 µm of epidermis/dermis below the surface, 50 µm of relief above.
      bounds: { min: [-0.5, -0.5, -0.01], max: [0.5, 0.5, 0.005] },
      // The dead-cell disc is cut out of the skin mesh (whole 0.1 mm cells inside 0.47 mm).
      hole: { centre: CORNEO_IN_SKIN, radiusM: 3.2e-4 },
      renderer: 'mesh', band: [-4.7, 1.2], axisChild: 'corneocytes', focusWindow: NONE,
      sources: ['skin'], label: { zh: '皮肤', en: 'Skin' },
      note: { zh: '在手背上的位置为示意', en: 'Position on the hand is schematic' },
    },
    {
      id: 'corneocytes', parent: 'skin', unitM: 1e-4, radiusM: STRATUM_CORNEUM_PATCH_M / 2, sizeM: CORNEOCYTE_DIAMETER_M,
      offset: CORNEO_IN_SKIN,
      // The dead layer: plates from 0.3 µm above the surface down to the living layer, 1 mm across.
      bounds: { min: [-5, -5, -LIVING_LAYER_TOP_M / 1e-4], max: [5, 5, 0.006] },
      renderer: 'instanced', band: [-4.7, 0.2], axisChild: 'living-layer', focusWindow: NONE,
      sources: ['corneocyte', 'skin'], label: { zh: '角质细胞（死细胞）', en: 'Corneocytes (dead cells)' },
      note: { zh: '层数和排列为示意', en: 'Layer count and arrangement are schematic' },
    },
    {
      id: 'living-layer', parent: 'corneocytes', unitM: 1e-4, radiusM: LIVING_LAYER_PATCH_M / 2, sizeM: KERATINOCYTE_DIAMETER_M,
      offset: [0, 0, -LIVING_LAYER_TOP_M / 1e-4],
      // Living keratinocytes from 10 µm to 40 µm below the surface (the focus-sink lower layer).
      bounds: { min: [-2, -2, -0.3], max: [2, 2, 0] },
      renderer: 'instanced', band: [-5.8, -0.2], axisChild: 'living-cell', focusWindow: NONE,
      sources: ['keratinocyte', 'skin'], label: { zh: '活细胞层', en: 'Living cell layer' },
      note: { zh: '细胞排列为示意', en: 'Cell arrangement is schematic' },
    },
    {
      id: 'living-cell', parent: 'living-layer', unitM: 1e-5, radiusM: KERATINOCYTE_DIAMETER_M / 2, sizeM: KERATINOCYTE_DIAMETER_M,
      offset: CELL_IN_LAYER,
      renderer: 'mesh', band: [-5.8, -1.7], axisChild: 'nucleus', focusWindow: NONE,
      sources: ['keratinocyte', 'skin'], label: { zh: '活细胞（角质形成细胞）', en: 'Living cell (keratinocyte)' },
      note: { zh: '选哪一个细胞为示意', en: 'Which cell is schematic' },
    },
    {
      id: 'nucleus', parent: 'living-cell', unitM: 1e-6, radiusM: NUCLEUS_DIAMETER_M / 2, sizeM: NUCLEUS_DIAMETER_M,
      offset: NUCLEUS_IN_CELL,
      renderer: 'mesh', band: [-6.4, -2], axisChild: 'chromatin', focusWindow: NONE,
      sources: ['nucleus', 'nuclear-pore'], label: { zh: '细胞核', en: 'Nucleus' },
      note: { zh: '核孔位置为示意', en: 'Pore positions are schematic' },
    },
    {
      id: 'chromatin', parent: 'nucleus', unitM: 1e-7, radiusM: 2.4e-6, sizeM: NUCLEOSOME_DIAMETER_M,
      offset: HOME_IN_NUCLEUS,
      // Nucleosome chains in a slab 0–200 nm below HOME, bucketed in an octree (6×6×1 base cells),
      // each chunk with its own origin, so coordinates stay small near the eye.
      chunks: { half: [24, 24, 2], grid: [6, 6, 1] },
      bounds: { min: [-24, -24, -2], max: [24, 24, 0.13] },
      renderer: 'instanced', band: [-10.4, -5.15], axisChild: 'nucleosome', focusWindow: NONE,
      sources: ['chromatin', 'nucleosome-1kx5', 'b-dna'], label: { zh: '染色质', en: 'Chromatin' },
      note: { zh: '核小体链的走向为示意，结构来自 PDB 1KX5', en: 'Chain paths are schematic; structure from PDB 1KX5' },
    },
    {
      // The followed nucleosome (drawn by the chromatin visual; this node names it).
      id: 'nucleosome', parent: 'chromatin', unitM: 1e-9, radiusM: NUCLEOSOME_DIAMETER_M / 2, sizeM: NUCLEOSOME_DIAMETER_M,
      offset: [0, 0, -NUCLEOSOME_CENTRE_BELOW_HOME_M / 1e-7],
      renderer: 'frame', band: [-10.4, -6.5], axisChild: 'atoms', focusWindow: NONE,
      sources: ['nucleosome-1kx5', 'b-dna'], label: { zh: '核小体：DNA 缠绕组蛋白', en: 'Nucleosome: DNA wound on histones' },
      note: { zh: '结构来自 PDB 1KX5；颜色是约定（分子没有颜色）', en: 'Structure from PDB 1KX5; colours are a convention (molecules have none)' },
    },
    {
      id: 'atoms', parent: 'nucleosome', unitM: 1e-10, radiusM: 2.2e-9, sizeM: 2 * CARBON_VDW_RADIUS_M,
      offset: [0, 0, NUCLEOSOME_CENTRE_BELOW_HOME_M / 1e-9],
      // The atoms within 2 nm of HOME with their physical electron density, in an octree so
      // coordinates stay small near the eye. The band starts where the chromatin visual stops
      // drawing these atoms (s = −8): the same atoms, same shader, so the handover is exact.
      chunks: { half: [22, 22, 22], grid: [1, 1, 1] },
      renderer: 'instanced', band: [-14.2, -8], axisChild: 'carbon', focusWindow: NONE,
      sources: ['carbon-density', 'nucleosome-1kx5'], label: { zh: '原子', en: 'Atoms' },
      note: { zh: '电子云：计算的电子密度（概率），不是表面', en: 'Electron clouds: computed electron density (a probability), not a surface' },
    },
    {
      // The followed carbon (C5′ of the DNA backbone), drawn by 'atoms'; this node names it.
      id: 'carbon', parent: 'atoms', unitM: 1e-11, radiusM: CARBON_VDW_RADIUS_M, sizeM: 2 * CARBON_VDW_RADIUS_M,
      renderer: 'frame', band: [-14.2, -8], axisChild: 'c12', focusWindow: NONE,
      sources: ['carbon-density'], label: { zh: '一个碳原子', en: 'One carbon atom' },
      note: { zh: '6 个电子的概率云，中间是原子核', en: 'A probability cloud of 6 electrons around the nucleus' },
    },
    {
      id: 'c12', parent: 'carbon', unitM: 1e-15, radiusM: 4e-15, sizeM: 2 * C12_CHARGE_RADIUS_M,
      // Drawn even when far below a pixel: the one bright point inside the atom (c12-visual.ts).
      renderer: 'procedural', band: [-14.2, -8.4], focusWindow: NONE, lod: { pointBelowPx: 0, impostorBelowPx: 0 },
      sources: ['carbon-12', 'proton-radius'], label: { zh: '碳-12 原子核', en: 'Carbon-12 nucleus' },
      note: { zh: '6 个质子 + 6 个中子；排布为示意（α 团簇模型）', en: '6 protons + 6 neutrons; arrangement is schematic (alpha-cluster model)' },
    },
  ]
}

/** HOME: the point the frame stays centred on (the axis leaf's origin). */
export const INWARD_HOME = 'c12'

/**
 * Orbit pitch limit (radians) as a function of s. Inside the skin a tilted view would look
 * along the tissue into a black void with a sharp horizon over the focus sink's blur, so the
 * tilt allowed shrinks from 80° (s ≥ −2.4) to 26° (s ≤ −3.2). Zooming in while tilted rights
 * the camera gently over that range (the only place the view turns during a zoom).
 */
export function pitchLimitAt(s: number): number {
  const t = Math.min(1, Math.max(0, (-2.4 - s) / 0.8))
  const e = t * t * (3 - 2 * t)
  return (80 * Math.PI) / 180 + e * (0.45 - (80 * Math.PI) / 180)
}
