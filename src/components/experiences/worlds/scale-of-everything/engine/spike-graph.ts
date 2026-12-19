/**
 * The C0 spike's scale graph: real sizes (see ../SOURCES.md, keys in `sources`) and
 * deliberately awkward offsets and rotations (galactic ↔ ecliptic ↔ Earth-fixed ↔ local
 * ground frames, an odd 0.37 m on the Earth–Sun distance, a 20.8 pc solar height above
 * the galactic plane, an observable universe centred on the observer).
 *
 * Zoom axis (root → leaf):
 *   observable-universe → laniakea → local-group → milky-way → solar-neighbourhood →
 *   heliosphere → sun → earth → ground → person → hand → skin → corneocytes →
 *   living-layer → living-cell → nucleus
 * Off-axis nodes (exercise the LCA path where neither node is the other's ancestor):
 *   andromeda, alpha-centauri-system → alpha-centauri-a (a 'frame' node fills the
 *   1e17 → 1e9 m gap), moon.
 * The night sky is not a separate backdrop: it is the Milky Way and solar-neighbourhood
 * point sets themselves, drawn at infinity while their nearest point is far away
 * (visibility.ts, `farSky`), and in 3D from the same points once parallax could show.
 *
 * Sizes for the inward chain are the size people would quote (diameter / width);
 * `radiusM` is the bounding radius. Offsets for the inward chain (where on the hand,
 * which cell) are illustrative and flagged as such in `note`.
 */
import { DEG, mat3FromColumns, mat3Mul, mat3MulVec, mat3RotX, mat3RotZ, quatFromAxisAngle, quatFromMat3, type Mat3, type Vec3 } from './math'
import { moonGeocentric } from './ephemeris'
import { placementInAncestor } from './relative'
import { buildScaleGraph, type ScaleGraph, type ScaleNodeSpec } from './scale-graph'
import { EPOCH_JD, FIELD_LAT_DEG, FIELD_LON_DEG, SUBSOLAR_LAT_DEG, SUBSOLAR_LON_DEG } from './sun'

export const PARSEC_M = 3.0856775814913673e16
export const KPC_M = PARSEC_M * 1e3
export const MPC_M = PARSEC_M * 1e6
/** IAU 2012 Resolution B2: exactly 149 597 870 700 m. */
export const AU_M = 149_597_870_700

/** J2000 mean obliquity of the ecliptic (rounded; NASA Earth fact sheet gives 23.44°). */
export const OBLIQUITY_RAD = 23.4393 * DEG

/**
 * Equatorial (ICRS) → galactic rotation, r_gal = M · r_eq (Hipparcos catalogue vol. 1
 * §1.5.3, 10-digit values). Row 1 is the direction of the galactic centre (RA 266.4°, Dec −28.9°).
 */
const EQ_TO_GAL: Mat3 = [
  -0.0548755604, -0.8734370902, -0.4838350155,
  0.4941094279, -0.4448296300, 0.7469822445,
  -0.8676661490, -0.1980763734, 0.4559837762,
]

/** Ecliptic → equatorial is a rotation by +ε about x. */
const ECL_TO_EQ: Mat3 = mat3RotX(OBLIQUITY_RAD)
/** Ecliptic → galactic. */
const ECL_TO_GAL: Mat3 = mat3Mul(EQ_TO_GAL, ECL_TO_EQ)

/** Galactic unit vector of an ICRS direction (RA/Dec in degrees). */
function galacticDirFromRaDec(raDeg: number, decDeg: number): Vec3 {
  const a = raDeg * DEG
  const d = decDeg * DEG
  return mat3MulVec(EQ_TO_GAL, [Math.cos(d) * Math.cos(a), Math.cos(d) * Math.sin(a), Math.sin(d)])
}

function scaled(v: Vec3, k: number): Vec3 {
  return [v[0] * k, v[1] * k, v[2] * k]
}

function normalised(v: Vec3): Vec3 {
  const n = Math.hypot(v[0], v[1], v[2])
  return [v[0] / n, v[1] / n, v[2] / n]
}

/** East-North-Up frame at geodetic-ish (spherical) latitude/longitude, as a rotation ground→earth-fixed. */
function enu(latDeg: number, lonDeg: number): { up: Vec3; rot: Mat3 } {
  const phi = latDeg * DEG
  const lam = lonDeg * DEG
  const up: Vec3 = [Math.cos(phi) * Math.cos(lam), Math.cos(phi) * Math.sin(lam), Math.sin(phi)]
  const east: Vec3 = [-Math.sin(lam), Math.cos(lam), 0]
  const north: Vec3 = [-Math.sin(phi) * Math.cos(lam), -Math.sin(phi) * Math.sin(lam), Math.cos(phi)]
  return { up, rot: mat3FromColumns(east, north, up) }
}

// ---- Numbers (every one has an entry in SOURCES.md) ----
export const R_OBSERVABLE_UNIVERSE_M = 4.40e26
export const R_LANIAKEA_M = 62 * MPC_M // 124 Mpc major-axis diameter / 2
export const R_LOCAL_GROUP_M = 2.555 * MPC_M // 5.11 Mpc diameter / 2
export const MW_TO_LG_BARYCENTRE_M = 447 * KPC_M
export const M31_DISTANCE_M = 752 * KPC_M
export const M31_DIR_GAL = galacticDirFromRaDec(10.6846, 41.2692) // 00h42m44.3s +41°16′09″
export const R_M31_M = (46.56 / 2) * KPC_M
export const R_MILKY_WAY_M = 5e20
export const SUN_TO_GC_M = 8.178 * KPC_M // GRAVITY 2019
export const SUN_ABOVE_PLANE_M = 20.8 * PARSEC_M // Bennett & Bovy 2019
/** The star field around the Sun (HYG catalogue stars out to ~300 pc, scene/cosmic/stars.ts). */
export const R_SOLAR_NEIGHBOURHOOD_M = 1e19
/** Proxima Centauri is 1.30 pc away: nothing is nearer to the Sun. */
export const R_NEIGHBOURHOOD_HOLE_M = 3.9e16
export const ALPHA_CEN_DISTANCE_M = 1.3319 * PARSEC_M // 4.344 ly (parallax 750.81 mas)
export const ALPHA_CEN_DIR_GAL = galacticDirFromRaDec(219.9020, -60.8340) // 14h39m36.49s −60°50′02.4″
export const R_ALPHA_CEN_A_M = 1.223 * 6.957e8
export const R_HELIOPAUSE_M = 120 * AU_M // Voyager 1: 121.6 au, Voyager 2: 119 au
export const R_TERMINATION_SHOCK_M = 84 * AU_M // Voyager 2 crossed at ~84 au
export const R_SUN_M = 6.957e8 // IAU 2015 B3 nominal solar radius
export const EARTH_SUN_M = 1.495978707e11 + 0.37 // 1 au (to 10 digits) plus a deliberately odd 0.37 m
export const R_EARTH_M = 6.371e6 // NASA Earth fact sheet, volumetric mean radius
export const R_MOON_M = 1.7374e6
export const EARTH_MOON_M = 3.844e8
/** The field west-southwest of West Lake, Hangzhou (sun.ts, hub decision 1). */
export const GROUND_LAT_DEG = FIELD_LAT_DEG
export const GROUND_LON_DEG = FIELD_LON_DEG
/** Ground patch: 600 km square (half side 300 km) on the true sphere, so tilted views near the ground never meet the coarse sphere mesh. */
export const R_GROUND_PATCH_M = 3e5 * Math.SQRT2
export const PERSON_HEIGHT_M = 1.7
export const HAND_LENGTH_M = 0.19
export const HAND_BREADTH_M = 0.085
export const SKIN_PATCH_M = 1e-2
export const STRATUM_CORNEUM_PATCH_M = 1e-3
export const LIVING_LAYER_PATCH_M = 4e-4
export const LIVING_LAYER_TOP_M = 10e-6
export const CORNEOCYTE_DIAMETER_M = 35e-6 // 25–50 µm reported; ~1 µm thick
export const LIVING_CELL_DEPTH_M = 18e-6 // living cells 10–20 µm below the surface; stratum corneum 10–40 µm
export const KERATINOCYTE_DIAMETER_M = 12e-6
export const NUCLEUS_DIAMETER_M = 7e-6

/** Spike zoom range (log10 m). s = −5.2 frames the nucleus; 27.1 shows the whole observable universe at 40° fov. */
export const SPIKE_S_MIN = -5.3
export const SPIKE_S_MAX = 27.1
/** Canonical orientation frame for yaw/pitch (look straight down at the ground, north up). */
export const SPIKE_VIEW_FRAME = 'ground'
/** Vertical field of view of the spike camera. */
export const SPIKE_FOV_Y = 40 * DEG

const NONE = 'none' as const
/** Where the hand sits on the person, the skin patch on the hand, the dead-cell patch in the skin (parent units). */
const HAND_IN_PERSON: Vec3 = [0.3123, 0.1456, 0.0789]
const SKIN_IN_HAND: Vec3 = [0.0123, -0.0456, 0.2]
const CORNEO_IN_SKIN: Vec3 = [0.1234, 0.0567, 0]

export interface SpikeGraphOptions {
  /**
   * Default false: the frame centre stays on HOME (the hand) at every scale, as in the
   * Eames film. true: pan the look-at point to the Sun (s≈12) and the
   * galactic centre (s≈21) over one decade each (camera.ts focus windows).
   */
  panToCentres?: boolean
}

/**
 * The Earth's place on its orbit and its rotation at the epoch, solved from the hub's
 * subsolar point (sun.ts) so that the graph's own Sun reproduces it exactly:
 * - the Sun's ecliptic latitude is 0, so its declination fixes its ecliptic longitude λ
 *   (sin δ = sin ε · sin λ; mid-October puts λ in (180°, 270°)); the Earth is at λ − 180°;
 * - the Sun's right ascension α then fixes the Earth's rotation angle θ = α − subsolar longitude
 *   (Earth-fixed → equatorial is a turn by θ about the pole).
 * Cross-check: Standish's elements give the Earth–Moon barycentre at 21.3° on this date
 * (ephemeris.ts), the solve gives 21.77°.
 */
export function earthAtEpoch(): { longitude: number; theta: number; rot: Mat3 } {
  const lambda = Math.PI - Math.asin(Math.sin(SUBSOLAR_LAT_DEG * DEG) / Math.sin(OBLIQUITY_RAD))
  const alpha = Math.atan2(Math.cos(OBLIQUITY_RAD) * Math.sin(lambda), Math.cos(lambda))
  const theta = alpha - SUBSOLAR_LON_DEG * DEG
  return { longitude: lambda - Math.PI, theta, rot: mat3Mul(mat3RotX(-OBLIQUITY_RAD), mat3RotZ(theta)) }
}

/** The Moon's offset from the Earth in Earth-fixed axes (m) at the epoch (ephemeris.ts). */
export function moonInEarthFixed(): Vec3 {
  const { rot } = earthAtEpoch()
  const ecl = moonGeocentric(EPOCH_JD)
  // Earth-fixed = rotᵀ · ecliptic.
  return [rot[0] * ecl[0] + rot[3] * ecl[1] + rot[6] * ecl[2], rot[1] * ecl[0] + rot[4] * ecl[1] + rot[7] * ecl[2], rot[2] * ecl[0] + rot[5] * ecl[1] + rot[8] * ecl[2]]
}

/** The Milky Way's focus window: the frame glides from the Sun to the Galactic Centre and is centred by s = 21. */
export const MILKY_WAY_FOCUS_WINDOW: [number, number] = [19.9, 21.0]

export function spikeNodeSpecs(opts: SpikeGraphOptions = {}): ScaleNodeSpec[] {
  const pan = opts.panToCentres ?? true
  const eclToGal = quatFromMat3(ECL_TO_GAL)
  const earthPose = earthAtEpoch()
  const earthRot = quatFromMat3(earthPose.rot)
  const earthL = earthPose.longitude
  const moonOffset = moonInEarthFixed()
  const ground = enu(GROUND_LAT_DEG, GROUND_LON_DEG)
  const mwInLg = scaled(M31_DIR_GAL, -MW_TO_LG_BARYCENTRE_M / 1e22)
  const m31InLg = scaled(M31_DIR_GAL, (M31_DISTANCE_M - MW_TO_LG_BARYCENTRE_M) / 1e22)
  const lgInLaniakea = scaled(normalised([-0.6, 0.7, -0.39]), (0.55 * R_LANIAKEA_M) / 1e24)
  const sunInMw: Vec3 = [-SUN_TO_GC_M / 1e20, 0, SUN_ABOVE_PLANE_M / 1e20]
  return [
    {
      id: 'observable-universe', parent: null, unitM: 1e26, radiusM: R_OBSERVABLE_UNIVERSE_M,
      renderer: 'procedural', band: [21.5, 28], axisChild: 'laniakea', focusWindow: NONE,
      // Its points dim with distance (scene/weights.ts): at the band start they are < 1e-4 of full brightness.
      luminous: true,
      // The cosmic web leaves out the ~1e25 m around us (local structures are other nodes)
      // and is bucketed in an octree (8³ base grid) so web points near the eye keep small coordinates.
      hole: { centre: [0, 0, 0], radiusM: 1e25 },
      chunks: { half: [4.4, 4.4, 4.4], grid: [8, 8, 8] },
      sources: ['observable-universe'], label: { zh: '可观测宇宙', en: 'Observable universe' },
      note: { zh: '以观察者为中心', en: 'Centred on the observer' },
    },
    {
      id: 'laniakea', parent: 'observable-universe', unitM: 1e24, radiusM: R_LANIAKEA_M,
      // offset filled in by createSpikeGraph so that the universe is centred on the Earth.
      renderer: 'frame', axisChild: 'local-group', focusWindow: NONE,
      sources: ['laniakea'], label: { zh: '拉尼亚凯亚超星系团', en: 'Laniakea Supercluster' },
      note: { zh: '本星系群在其中的位置为示意', en: 'Position of the Local Group inside it is schematic' },
    },
    {
      id: 'local-group', parent: 'laniakea', unitM: 1e22, radiusM: R_LOCAL_GROUP_M, offset: lgInLaniakea,
      renderer: 'frame', axisChild: 'milky-way', focusWindow: NONE,
      sources: ['local-group'], label: { zh: '本星系群', en: 'Local Group' },
    },
    {
      id: 'andromeda', parent: 'local-group', unitM: 1e20, radiusM: R_M31_M, offset: m31InLg,
      renderer: 'points', luminous: true, band: [19, 28],
      sources: ['andromeda'], label: { zh: '仙女座星系', en: 'Andromeda Galaxy' },
    },
    {
      id: 'milky-way', parent: 'local-group', unitM: 1e20, radiusM: R_MILKY_WAY_M, offset: mwInLg,
      // A volume (disc, bulge, bar, arms, dust) ray-marched per pixel from the eye's place in
      // this frame (scene/cosmic/galaxy.ts): drawn as a sky pass, so it has no mesh and no k limit.
      // It is the night sky from the Earth, the disc seen from above, and the galaxy from outside.
      renderer: 'sky', luminous: true, band: [-6, 28], axisChild: 'solar-neighbourhood',
      focusWindow: pan ? MILKY_WAY_FOCUS_WINDOW : NONE,
      sources: ['milky-way', 'sun-galactic-position'], label: { zh: '银河系', en: 'Milky Way' },
      note: { zh: '旋臂、棒和尘埃带按观测模型绘制，细节为示意', en: 'Arms, bar and dust lanes follow published models; fine detail is schematic' },
    },
    {
      id: 'solar-neighbourhood', parent: 'milky-way', unitM: 1e17, radiusM: R_SOLAR_NEIGHBOURHOOD_M, offset: sunInMw,
      renderer: 'points', luminous: true, band: [-6, 28], axisChild: 'heliosphere', focusWindow: NONE, farSky: true,
      hole: { centre: [0, 0, 0], radiusM: R_NEIGHBOURHOOD_HOLE_M },
      // HYG v3 stars (Hipparcos, Yale BSC, Gliese) at their catalogue positions, bucketed in an octree.
      chunks: { half: [100, 100, 100], grid: [4, 4, 4] },
      sources: ['hyg', 'alpha-centauri'], label: { zh: '太阳邻域', en: 'Solar neighbourhood' },
    },
    {
      id: 'alpha-centauri-system', parent: 'solar-neighbourhood', unitM: 1e13, radiusM: 1e13,
      offset: scaled(ALPHA_CEN_DIR_GAL, ALPHA_CEN_DISTANCE_M / 1e17),
      renderer: 'frame',
      sources: ['alpha-centauri'], label: { zh: '半人马座α星系统', en: 'Alpha Centauri system' },
    },
    {
      id: 'alpha-centauri-a', parent: 'alpha-centauri-system', unitM: 1e9, radiusM: R_ALPHA_CEN_A_M,
      renderer: 'mesh', luminous: true, band: [-6, 28],
      sources: ['alpha-centauri'], label: { zh: '半人马座α星A', en: 'Alpha Centauri A' },
    },
    {
      id: 'heliosphere', parent: 'solar-neighbourhood', unitM: 1e13, radiusM: R_HELIOPAUSE_M, rot: eclToGal,
      renderer: 'procedural', band: [8, 28], axisChild: 'sun', focusWindow: NONE,
      hole: { centre: [0, 0, 0], radiusM: R_TERMINATION_SHOCK_M },
      sources: ['heliopause', 'galactic-frame'], label: { zh: '日球层', en: 'Heliosphere' },
      note: { zh: '画成以太阳为中心的球壳（示意）', en: 'Drawn as a Sun-centred shell (schematic)' },
    },
    {
      id: 'sun', parent: 'heliosphere', unitM: 1e9, radiusM: R_SUN_M,
      renderer: 'mesh', luminous: true, band: [-6, 28], axisChild: 'earth',
      // The frame stays on the Earth (HOME) until the Milky Way's window.
      focusWindow: NONE,
      sources: ['sun'], label: { zh: '太阳', en: 'Sun' },
    },
    {
      id: 'earth', parent: 'sun', unitM: 1e7, radiusM: R_EARTH_M,
      offset: [(EARTH_SUN_M * Math.cos(earthL)) / 1e9, (EARTH_SUN_M * Math.sin(earthL)) / 1e9, 0],
      rot: earthRot,
      // The ground patch draws the surface under its footprint (the sphere discards it there),
      // so the sphere's nearest content is the patch edge: the inscribed circle is a hole.
      hole: { centre: scaled(ground.up, R_EARTH_M / 1e7), radiusM: 0.97 * (R_GROUND_PATCH_M / Math.SQRT2) },
      renderer: 'mesh', band: [-6, 13], axisChild: 'ground', focusWindow: NONE,
      sources: ['earth', 'au'], label: { zh: '地球', en: 'Earth' },
    },
    {
      id: 'moon', parent: 'earth', unitM: 1e6, radiusM: R_MOON_M,
      // Its true place at the epoch (Meeus ch. 47, ephemeris.ts), in Earth-fixed axes.
      offset: scaled(moonOffset, 1 / 1e7),
      // Half a degree wide from the ground at every scale, so it may be drawn from the start.
      renderer: 'mesh', band: [-6, 13],
      sources: ['moon'], label: { zh: '月球', en: 'Moon' },
    },
    {
      id: 'ground', parent: 'earth', unitM: 1e4, radiusM: R_GROUND_PATCH_M,
      offset: scaled(ground.up, R_EARTH_M / 1e7), rot: quatFromMat3(ground.rot),
      // Tiles lie on the Earth's sphere (exact, per tile, in doubles), so the patch is curved like the ground.
      tileSphereM: R_EARTH_M,
      renderer: 'tiles', band: [-6, 10], axisChild: 'person', focusWindow: NONE,
      sources: ['earth'], label: { zh: '地面', en: 'Ground' },
      note: { zh: '杭州西湖以西：卫星影像；操场为示意', en: 'West of West Lake, Hangzhou: satellite imagery; the sports field is schematic' },
    },
    {
      id: 'person', parent: 'ground', unitM: 1, radiusM: PERSON_HEIGHT_M / 2, sizeM: PERSON_HEIGHT_M,
      offset: [12.345e-4, -6.789e-4, (PERSON_HEIGHT_M / 2) * 1e-4],
      // The hand is its own node; the arm stops at the wrist, ≥ 5.9 cm from the hand origin.
      hole: { centre: HAND_IN_PERSON, radiusM: 0.055 },
      renderer: 'mesh', band: [-6, 3.4], axisChild: 'hand', focusWindow: NONE,
      sources: ['person'], label: { zh: '人', en: 'Person' },
    },
    {
      id: 'hand', parent: 'person', unitM: 0.1, radiusM: HAND_LENGTH_M / 2 + 0.005, sizeM: HAND_BREADTH_M,
      offset: HAND_IN_PERSON, rot: quatFromAxisAngle([0, 0, 1], 0.4),
      // Content box: 19 cm × 9 cm × 4 cm, back of the hand at z = +2.05 cm.
      bounds: { min: [-0.95, -0.45, -0.2], max: [0.95, 0.45, 0.205] },
      // The skin patch (1 cm square) is cut out of the hand mesh: a 4 mm sphere holds no hand triangle.
      hole: { centre: SKIN_IN_HAND, radiusM: 0.004 },
      renderer: 'mesh', band: [-6, 2.5], axisChild: 'skin', focusWindow: NONE,
      sources: ['hand'], label: { zh: '手背', en: 'Back of the hand' },
    },
    {
      id: 'skin', parent: 'hand', unitM: 1e-2, radiusM: SKIN_PATCH_M / 2, sizeM: SKIN_PATCH_M,
      offset: SKIN_IN_HAND,
      // A slab: 100 µm of epidermis/dermis below the surface, 50 µm of relief above.
      bounds: { min: [-0.5, -0.5, -0.01], max: [0.5, 0.5, 0.005] },
      // The dead-cell disc is cut out of the skin mesh (whole 0.1 mm cells inside 0.47 mm).
      hole: { centre: CORNEO_IN_SKIN, radiusM: 3.2e-4 },
      renderer: 'mesh', band: [-6, 1.2], axisChild: 'corneocytes', focusWindow: NONE,
      sources: ['skin'], label: { zh: '皮肤', en: 'Skin' },
      note: { zh: '在手背上的位置为示意', en: 'Position on the hand is schematic' },
    },
    {
      id: 'corneocytes', parent: 'skin', unitM: 1e-4, radiusM: STRATUM_CORNEUM_PATCH_M / 2, sizeM: CORNEOCYTE_DIAMETER_M,
      offset: CORNEO_IN_SKIN,
      // The dead layer: four shingled plates, 0.4 µm above to 7.5 µm below the surface, 1 mm across.
      bounds: { min: [-5, -5, -0.08], max: [5, 5, 0.01] },
      renderer: 'instanced', band: [-5.6, 0.2], axisChild: 'living-layer', focusWindow: NONE,
      sources: ['corneocyte', 'skin'], label: { zh: '角质细胞（死细胞）', en: 'Corneocytes (dead cells)' },
    },
    {
      id: 'living-layer', parent: 'corneocytes', unitM: 1e-4, radiusM: LIVING_LAYER_PATCH_M / 2, sizeM: KERATINOCYTE_DIAMETER_M,
      offset: [0, 0, -LIVING_LAYER_TOP_M / 1e-4],
      // Living keratinocytes from 10 µm to 70 µm below the surface (the focus-sink lower layer).
      bounds: { min: [-2, -2, -0.6], max: [2, 2, 0] },
      renderer: 'instanced', band: [-5.6, -0.2], axisChild: 'living-cell', focusWindow: NONE,
      sources: ['keratinocyte', 'skin'], label: { zh: '活细胞层', en: 'Living cell layer' },
      note: { zh: '细胞排列为示意', en: 'Cell arrangement is schematic' },
    },
    {
      id: 'living-cell', parent: 'living-layer', unitM: 1e-5, radiusM: KERATINOCYTE_DIAMETER_M / 2, sizeM: KERATINOCYTE_DIAMETER_M,
      offset: [0.0789, -0.0321, -(LIVING_CELL_DEPTH_M - LIVING_LAYER_TOP_M) / 1e-4], // parent (living-layer) units
      renderer: 'mesh', band: [-5.6, -1.7], axisChild: 'nucleus', focusWindow: NONE,
      sources: ['keratinocyte', 'skin'], label: { zh: '活细胞', en: 'Living cell' },
      note: { zh: '选哪一个细胞为示意', en: 'Which cell is schematic' },
    },
    {
      id: 'nucleus', parent: 'living-cell', unitM: 1e-6, radiusM: NUCLEUS_DIAMETER_M / 2, sizeM: NUCLEUS_DIAMETER_M,
      offset: [0.05, -0.08, 0.03],
      renderer: 'mesh', band: [-5.6, -2],
      sources: ['nucleus'], label: { zh: '细胞核', en: 'Nucleus' },
    },
  ]
}

/**
 * Build the spike graph. The observable universe is centred on the observer, so the
 * Laniakea frame's offset is set to minus the Earth's position in that frame.
 */
export function createSpikeGraph(opts: SpikeGraphOptions = {}): ScaleGraph {
  const specs = spikeNodeSpecs(opts)
  const provisional = buildScaleGraph(specs)
  const earthInLaniakea = placementInAncestor(provisional, 'earth', 'laniakea').posM
  const lan = specs.find((s) => s.id === 'laniakea')!
  lan.offset = scaled(earthInLaniakea, -1 / 1e26)
  return buildScaleGraph(specs)
}

/** HOME: the point the frame stays centred on (the leaf's origin). */
export const SPIKE_HOME = 'nucleus'
