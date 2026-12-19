/**
 * Every number the rocket-landing world uses, with where it came from.
 *
 * Tags in the comments:
 * - 待核对 (to verify): sources disagree, or the figure is a placeholder handed to the
 *   scaffold until the parameter research is merged. Do not present it as settled.
 * - 示意 (illustrative): a modelling choice, not a measured value. The UI must say so.
 *
 * Source keys (full list with URLs in SOURCES.md):
 * [UG]    SpaceX, Falcon Payload User's Guide, 2025-05-09.
 *         https://www.spacex.com/assets/media/falcon-users-guide-2025-05-09.pdf
 * [SA]    U.S. Standard Atmosphere, 1976 (NOAA-S/T 76-1562, NASA-TM-X-74335).
 *         https://ntrs.nasa.gov/citations/19770009539
 * [BRIEF] Placeholder public figures given to the scaffold task on 2026-12-19. Their
 *         primary sources are still being traced; every one of them is 待核对.
 *
 * The vehicle is a Falcon 9 class first stage built from public dimensions. It is a
 * teaching model, not a drawing of any real vehicle.
 */

/** Newtons per pound-force (exact by definition, NIST SP 811). */
export const LBF = 4.4482216152605

export const EARTH = {
  /** Standard gravity, m/s². Exact by definition; also the [SA] g0. */
  g0: 9.80665,
  /**
   * Earth radius for the flight model, m. IUGG mean radius 6,371.0088 km, rounded.
   * 示意: the model is a sphere with g = g0 (R / (R + h))², no rotation, no oblateness.
   */
  radius: 6_371_000,
  /** Sea-level pressure, Pa. [SA] */
  seaLevelPressure: 101_325,
} as const

export const STAGE1 = {
  /** Dry mass, kg. [BRIEF] 约 25.6 t; published estimates range roughly 22-26 t. 待核对 */
  dryMass: 25_600,
  /** Usable propellant, kg. [BRIEF] 约 395.7 t. 待核对 */
  propellantMass: 395_700,
  /** Outer diameter, m. [UG] Table 2-1: 3.66 m (12 ft). */
  diameter: 3.66,
  /** First stage plus interstage, m. [BRIEF] 约 47 m. 待核对 */
  lengthWithInterstage: 47,
  /** Interstage share of that length, m. 示意 split, 待核对 */
  interstageLength: 6,
  /** Nozzle exit plane to the engine-bay heat shield, m. 示意 */
  engineBayLength: 1.3,
} as const

export const MERLIN = {
  /** [UG] §2.3: nine M1D engines, "eight engines surrounding a center engine". */
  count: 9,
  outerRing: 8,
  /** Sea-level thrust per engine, N. [UG] §2.3: 845 kN (190,000 lbf); [BRIEF] 845 kN. */
  thrustSeaLevel: 845_000,
  /** Vacuum thrust per engine, N. [BRIEF] 约 914 kN. 待核对 */
  thrustVacuum: 914_000,
  /** Sea-level specific impulse, s. [BRIEF] 约 282 s. 待核对 (see derived note below) */
  ispSeaLevel: 282,
  /** Vacuum specific impulse, s. [BRIEF] 约 311 s. 待核对 */
  ispVacuum: 311,
  /**
   * Lowest sea-level thrust per engine, N. [UG] Table 2-1 "Throttle capability: 190,000 lbf
   * to 108,300 lbf sea level", i.e. about 57 %. [BRIEF] gave about 40 %; sources disagree. 待核对
   */
  minThrustSeaLevel: 108_300 * LBF,
} as const

/**
 * Engine model used everywhere (示意 but standard): thrust = κ·F_vac − p_amb·A_e, where κ is
 * the throttle as a fraction of rated propellant flow, so F(κ = 1, sea level) = F_sl.
 * A_e follows from the two rated thrusts; flow follows from F_vac and Isp_vac.
 *
 * The [BRIEF] figures are not fully self-consistent: F_sl / F_vac · Isp_vac = 287.5 s, not the
 * quoted 282 s. The model keeps F_sl, F_vac and Isp_vac and derives sea-level Isp (待核对).
 */
export const MERLIN_DERIVED = (() => {
  const exitArea = (MERLIN.thrustVacuum - MERLIN.thrustSeaLevel) / EARTH.seaLevelPressure
  const massFlow = MERLIN.thrustVacuum / (MERLIN.ispVacuum * EARTH.g0)
  const minThrottle = (MERLIN.minThrustSeaLevel + EARTH.seaLevelPressure * exitArea) / MERLIN.thrustVacuum
  return {
    /** m², about 0.68 m²; diameter about 0.93 m. */
    exitArea,
    exitDiameter: Math.sqrt((4 * exitArea) / Math.PI),
    /** kg/s per engine at κ = 1. */
    massFlow,
    /** Sea-level Isp implied by the model, s (about 287.5 s). */
    ispSeaLevelImplied: MERLIN.thrustSeaLevel / (massFlow * EARTH.g0),
    /** Minimum throttle as a flow fraction κ (about 0.60 for the [UG] 57 % sea-level figure). */
    minThrottle,
  }
})()

export const UPPER_STACK = {
  /**
   * Second stage + payload + fairing mass carried during ascent, kg. 示意 placeholder: a
   * commonly quoted 549 t liftoff mass minus the [BRIEF] first stage (421.3 t). The liftoff
   * figure could not be checked against a primary source yet. 待核对
   */
  mass: 127_700,
  /** Height above the interstage, m: [UG] Table 2-1 total height 70 m minus 47 m. 待核对 */
  length: 23,
  /** Fairing diameter, m. 示意 placeholder for the model, 待核对 against [UG] Figure 4-3. */
  fairingDiameter: 5.2,
  fairingLength: 13.1,
} as const

/** Aerodynamics. All drag coefficients are 示意 piecewise-linear curves against Mach number. */
export const AERO = {
  /** Reference area from the [UG] diameter, m². */
  referenceArea: Math.PI * (STAGE1.diameter / 2) ** 2,
  /** Full stack flying nose first. 示意 */
  cdAscent: [
    [0, 0.3],
    [0.8, 0.32],
    [1.05, 0.5],
    [1.3, 0.46],
    [2, 0.36],
    [3, 0.29],
    [5, 0.25],
  ] as ReadonlyArray<readonly [number, number]>,
  /** Empty stage falling engines first, grid fins out. 示意 */
  cdDescent: [
    [0, 0.8],
    [0.8, 0.9],
    [1.1, 1.25],
    [1.5, 1.2],
    [3, 1.05],
    [5, 1.0],
  ] as ReadonlyArray<readonly [number, number]>,
} as const

/** Placeholder geometry for the procedural model. Shapes are for teaching, not drawings. */
export const GEOMETRY = {
  /** Outer-ring engine radius from the axis, m. 示意 (fits eight 0.93 m nozzles). */
  outerEngineRadius: 1.25,
  /** Nozzle length below the heat shield, m. 示意 */
  nozzleLength: 1.3,
  gridFin: {
    /** [UG] §2.3: four grid fins near the top of the first stage. Sizes 示意, 待核对 */
    count: 4,
    span: 1.5,
    height: 1.2,
    depth: 0.25,
    /** Distance of the fin hinge below the top of the interstage, m. 示意 */
    belowTop: 1.2,
  },
  leg: {
    /** [UG] §2.3: four deployable legs at the base. Sizes 示意, 待核对 */
    count: 4,
    length: 8.5,
    /** Hinge height above the nozzle exit plane, m. 示意 */
    hingeHeight: 2.5,
    /** Rotation from stowed (along the body) to deployed, degrees. 示意; gives about an 18 m span. */
    deployAngle: 120,
  },
} as const

/** Reference return-to-launch-site profile used for the scrub timeline. 示意 unless noted. */
export const MISSION = {
  /** Launch site for the sky and sun only. 示意: near Cape Canaveral, no specific pad. */
  site: { latitude: 28.5, longitude: -80.6 },
  /** Sun direction at the site. 示意 */
  sun: { azimuthDeg: 235, elevationDeg: 24 },
  /** Vertical rise, then a small pitch kick, then a gravity turn. 示意 */
  pitchKickStart: 8,
  pitchKickEnd: 18,
  pitchKickDeg: 4.25,
  /**
   * Main engine cutoff when this share of stage-1 propellant is left. 示意, tuned so the
   * return-to-launch-site flight closes with about 2 t to spare.
   */
  mecoPropellantReserve: 0.14,
  /** MECO to stage separation, s. [UG] Tables 10-3/10-4 show 3-4 s. */
  separationDelay: 3,
  /** Separation to boostback ignition: the flip on cold-gas thrusters, s. 示意 */
  flipDelay: 2,
  flipDuration: 12,
  boostbackEngines: 3,
  /** Boostback thrust direction from local vertical toward downrange, degrees. 示意 */
  boostbackAttitudeDeg: -90,
  /** Target touchdown downrange distance for the boostback solver, m. 示意 */
  landingTargetDownrange: 1_500,
  gridFinDeployDelay: 3,
  gridFinDeployDuration: 2,
  entryEngines: 3,
  /** Entry burn starts when falling through this altitude, m. 示意 */
  entryStartAltitude: 55_000,
  /** Entry burn ends at this speed, or after entryMaxDuration, whichever first. 示意 */
  entryEndSpeed: 600,
  entryMaxDuration: 22,
  landingEngines: 1,
  /** Landing-burn throttle as a flow fraction κ. 示意 */
  landingThrottle: 0.85,
  /** Legs start to open this long before touchdown and take this long, s. 示意 */
  legsLead: 8,
  legsDuration: 3,
  /** Timeline keeps running this long after touchdown, s. */
  afterTouchdown: 10,
  /** Integrator step and recorded sample spacing, s. */
  dt: 0.02,
  sampleEvery: 0.1,
} as const

/** Landing-burn game thresholds. 示意 */
export const LANDING = {
  /** Touchdown speed the legs are assumed to absorb, m/s. 示意 */
  safeTouchdownSpeed: 3,
  /** Stopping this close above the deck counts as landed, m. 示意 */
  stopTolerance: 1,
} as const
