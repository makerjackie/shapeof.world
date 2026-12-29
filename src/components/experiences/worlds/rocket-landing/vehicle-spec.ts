/**
 * Specifications and assumptions for the reference flight and model.
 * 示意 marks our choices. The fixed-flow comparison is defined in descent.ts.
 *
 * Source keys (full list with URLs in SOURCES.md):
 * [UG]    SpaceX, Falcon Payload User's Guide, 2025-05-09.
 *         https://www.spacex.com/assets/media/falcon-users-guide-2025-05-09.pdf
 * [SA]    U.S. Standard Atmosphere, 1976 (NOAA-S/T 76-1562, NASA-TM-X-74335).
 *         https://ntrs.nasa.gov/citations/19770009539
 * [TD]    shahar603/Telemetry-Data (Unlicense): altitude and speed read off SpaceX webcast
 *         frames. SAOCOM 1A (2018-10-08) landing burn T+436-467 s, from 5.0 km at 314 m/s;
 *         Iridium NEXT 8 (2019-01-11, droneship): separation T+150 s at 1,896 m/s and 68.5 km,
 *         boostback 33 s, entry burn 45.6 -> 31.2 km and 1,268 -> 846 m/s.
 *         https://github.com/shahar603/Telemetry-Data
 * [FAA]   FAA, Final Environmental Assessment for the SpaceX Falcon Program (2020), §2.1.2.3:
 *         "a final burn of one to three engines slows the booster to a velocity of zero"; the
 *         droneship holds position with four thrusters; a robot secures the booster.
 *         https://www.faa.gov/sites/faa.gov/files/space/environmental/nepa_docs/SpaceX_Falcon_Program_Final_EA_and_FONSI.pdf
 * [SRP]   NASA, Advancing Supersonic Retropropulsion Using Mars-Relevant Flight Data (NTRS
 *         20170008725): a retro plume reshapes the flow ahead of the vehicle and changes its
 *         aerodynamic forces. https://ntrs.nasa.gov/api/citations/20170008725/downloads/20170008725.pdf
 * [ASDS]  Elon Musk, 2014-11-22, quoted by TechCrunch: droneship base 300 x 100 ft, wings
 *         extend the width to 170 ft. https://techcrunch.com/2014/11/22/space-x-x-wing-rocket-drone-landing-pads/
 * [F9S]   xeroxzen/falcon-9-simulator (MIT): descent drag coefficients fitted to two flights.
 *         https://github.com/xeroxzen/falcon-9-simulator
 * [F9]    Manufacturer's launch mass and fairing dimensions.
 * [MPC]   Aerospace 2025, 12(2), 111, Table 1. Estimated masses.
 * [VAFB]  Vandenberg AFB environmental assessment. Returned height about 160 ft.
 * [AST]   FAA 2018 Annual Compendium. First-stage vacuum thrust.
 * [UA]    University of Alabama, Table 2.16. Engine parameters.
 * [DLR]   Ascent and descent guidance for reusable rockets, Table 5.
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
  /** Dry mass, kg. [MPC], [DLR] estimate. */
  dryMass: 25_600,
  /** Initial propellant, kg. [MPC] estimate. */
  propellantMass: 395_700,
  /** Outer diameter, m. [UG] Table 2-1: 3.66 m (12 ft). */
  diameter: 3.66,
  /** Nozzle to interstage top, m. 示意 split of [VAFB] 160 ft with 1.75 m foot clearance. */
  lengthWithInterstage: 47,
  /** Interstage share of that length, m. 示意 */
  interstageLength: 6.6,
  /** Nozzle exit plane to the engine-bay heat shield, m. 示意 */
  engineBayLength: 1.3,
} as const

export const MERLIN = {
  /** [UG] §2.3: nine M1D engines, "eight engines surrounding a center engine". */
  count: 9,
  outerRing: 8,
  /** Sea-level thrust per engine, N. [UG] §2.3: 845 kN (190,000 lbf). */
  thrustSeaLevel: 845_000,
  /** Vacuum thrust per engine, N. [AST] 8,227 kN / 9, rounded, also [UA]. */
  thrustVacuum: 914_000,
  /** Sea-level specific impulse, s. [DLR] comparison only. */
  ispSeaLevel: 282,
  /** Vacuum specific impulse, s. [UA]. */
  ispVacuum: 311,
  /**
   * Lowest sea-level thrust per engine, N. [UG] Table 2-1 "Throttle capability: 190,000 lbf
   * to 108,300 lbf sea level", i.e. about 57 % of rated sea-level thrust.
   */
  minThrustSeaLevel: 108_300 * LBF,
} as const

/**
 * Engine model used everywhere (示意 but standard): thrust = κ·F_vac − p_amb·A_e, where κ is
 * the throttle as a fraction of rated propellant flow, so F(κ = 1, sea level) = F_sl.
 * A_e follows from the two rated thrusts; flow follows from F_vac and Isp_vac.
 *
 * The pressure term with [UA] vacuum Isp gives 287.5 s at sea level. Keep
 * the separate [DLR] 282 s estimate only for the comparison in the tests.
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
  /** 示意 upper stack, kg. [F9] rounded to 549 t less [MPC] first-stage masses. */
  mass: 127_700,
  /** Height above the interstage, m: [UG] Table 2-1 total height 70 m minus 47 m. */
  length: 23,
  /** Fairing diameter and length, m. [F9]. */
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
  /**
   * Empty stage falling engines first, grid fins out. 示意 shape; the values follow the
   * third-party fit [F9S] (1.15-1.30 below Mach 0.85; 1.42 at 1.05;
   * 1.65 above Mach 1.5; 1.5 at Mach 8).
   */
  cdDescent: [
    [0, 1.2],
    [0.85, 1.3],
    [1.05, 1.42],
    [1.5, 1.65],
    [3, 1.66],
    [8, 1.5],
  ] as ReadonlyArray<readonly [number, number]>,
  /**
   * Share of the drag left while the engines fire against the airflow. 示意: [SRP] shows that a
   * retro plume pushes the shock away from the vehicle and changes the aerodynamic forces; the
   * value is tuned so the landing burn lasts about as long as [TD] SAOCOM 1A (31 s from 5.0 km).
   */
  retroDragFactor: 0.25,
} as const

/** Geometry of the procedural model. Shapes are for teaching, not drawings. */
export const GEOMETRY = {
  /** Outer-ring engine radius from the axis, m. 示意 (fits eight 0.93 m nozzles). */
  outerEngineRadius: 1.25,
  /** Nozzle length below the heat shield, m. 示意 */
  nozzleLength: 1.3,
  gridFin: {
    /** [UG] §2.3 gives the number of grid fins. Individual dimensions are 示意. */
    count: 4,
    span: 1.5,
    height: 1.2,
    depth: 0.3,
    /** Distance of the fin hinge below the top of the interstage, m. 示意 (folded fins stay below the top) */
    belowTop: 1.95,
  },
  leg: {
    /** [UG] §2.3 gives the number of legs. 示意 geometry opens to an 18.62 m span. */
    count: 4,
    length: 8.5,
    /** Hinge height above the nozzle exit plane, m. 示意 */
    hingeHeight: 2.5,
    /** Rotation from stowed (along the body) to deployed, degrees. 示意; gives about an 18 m span. */
    deployAngle: 120,
    /**
     * Telescoping pusher: body pivot above the hinge, and attach point along the leg. 示意 (near
     * the foot, so leg and pusher read as an A-frame as in photographs of deployed legs).
     */
    strutBodyAbove: 3,
    strutLegShare: 0.86,
  },
} as const

/**
 * Reference droneship flight used to initialise the descent. 示意 unless noted: a partial boostback toward
 * a droneship downrange, shaped after [TD] Iridium NEXT 8 above the clouds and [TD] SAOCOM 1A
 * for the landing burn.
 */
export const MISSION = {
  /** Vertical rise, then a small pitch kick, then a gravity turn. 示意 */
  pitchKickStart: 8,
  pitchKickEnd: 18,
  pitchKickDeg: 4.25,
  /**
   * Main engine cutoff when this share of stage-1 propellant is left. 示意, tuned together with
   * the entry-burn end speed so the stage falls through 23.3 km at about 650 m/s ([TD] SAOCOM 1A:
   * 666 m/s), reaches 5.0 km at about 336 m/s ([TD]: 314 m/s) and lands with about 1.5 t left.
   */
  mecoPropellantReserve: 0.13,
  /** MECO to stage separation, s. [UG] Tables 10-3/10-4 show 3-4 s. */
  separationDelay: 3,
  /** Separation to boostback ignition: the flip on cold-gas thrusters, s. 示意 */
  flipDelay: 2,
  flipDuration: 12,
  /**
   * Three engines for the boostback: the usual account. The [FAA] text gives three only for the
   * reentry burn and does not say how many the boostback uses. 示意
   */
  boostbackEngines: 3,
  /** Boostback thrust direction from local vertical toward downrange, degrees. 示意 */
  boostbackAttitudeDeg: -90,
  /**
   * Target touchdown downrange distance for the boostback solver: the droneship, m. 示意, chosen
   * so the stage still drifts a little (about 2° of tilt 20 s before touchdown).
   */
  landingTargetDownrange: 82_000,
  gridFinDeployDelay: 3,
  gridFinDeployDuration: 2,
  /** [FAA] §2.1.2.3: "three of the nine first stage M1D engines are restarted to conduct a reentry burn". */
  entryEngines: 3,
  /** Entry burn starts when falling through this altitude, m. [TD] Iridium NEXT 8: 45.6 km. */
  entryStartAltitude: 45_600,
  /** Entry burn ends at this speed, or after entryMaxDuration, whichever first. 示意, tuned. */
  entryEndSpeed: 450,
  entryMaxDuration: 22,
  /** [FAA]: one to three engines for the landing burn; this flight uses one. */
  landingEngines: 1,
  /**
   * The landing burn lights when falling through this altitude, m. [TD] SAOCOM 1A: 5.0 km
   * (at 314 m/s, burn T+436-467 s).
   */
  landingIgnitionAltitude: 5_000,
  /**
   * Guidance during the landing burn (示意, not the real flight software): hold the vertical
   * deceleration that brings the stage to this touchdown speed exactly at the deck, m/s.
   */
  touchdownSpeed: 1.4,
  /** Largest tilt of the thrust from vertical the landing guidance uses to null the drift, degrees. 示意 */
  landingMaxTiltDeg: 12,
  /** The guidance nulls the sideways drift over this share of the time still to go. 示意 */
  landingDriftShare: 1.1,
  /** Default flow fraction for stand-alone solver tests. The scene uses FLOW in descent.ts. 示意 */
  landingThrottle: 0.85,
  /** Legs start to open this long before touchdown and take this long, s. 示意 (no primary timing found) */
  legsLead: 6.4,
  legsDuration: 2.6,
  /**
   * After the feet touch the deck, the shock absorbers in the legs stop the last sink over this
   * long, s. 示意: there is no public figure. With the 1.4 m/s touchdown it means about 0.2 m of
   * stroke and a leg force about 1.5 times the weight while it lasts. The picture keeps the legs
   * rigid; only reference velocity and force calculations use the stroke.
   */
  legStrokeTime: 0.3,
  /** Timeline keeps running this long after touchdown, s. */
  afterTouchdown: 10,
  /** Integrator step and recorded sample spacing, s. */
  dt: 0.02,
  sampleEvery: 0.1,
} as const

/** Contact thresholds for the numerical examples. 示意 */
export const LANDING = {
  /** Touchdown speed the legs are assumed to absorb, m/s. 示意 */
  safeTouchdownSpeed: 3,
  /** Legacy guidance tolerance, m. Fixed flow uses the contact speed above. 示意 */
  stopTolerance: 1,
} as const

/** The droneship and the sea around it. */
export const DRONESHIP = {
  /** Deck length along the hull, m. [ASDS] 300 ft. */
  length: 91,
  /** Hull width, m. [ASDS] 100 ft. */
  hullWidth: 30,
  /** Deck width with both wings out, m. [ASDS] 170 ft. */
  deckWidth: 52,
  /** Deck height above the waterline, m. 示意 */
  freeboard: 3.2,
  /** [FAA]: four thrusters hold the position. */
  thrusters: 4,
  /** Blast wall at the stern: height and its distance aft of the deck centre, m. 示意 */
  blastWallHeight: 7.5,
  blastWallAft: 34,
  /** Target ring radius painted on the deck, m. 示意 (neutral ring and cross, no logo) */
  targetRadius: 13,
} as const

/**
 * Sea state 3 for the ocean spectrum. 示意 values inside the WMO sea state 3 band
 * (significant wave height 0.5-1.25 m).
 */
export const SEA = {
  /** Wind speed 10 m above the sea, m/s. 示意 */
  windSpeed: 7.5,
  /** Direction the wind blows toward, degrees from north toward east. 示意 */
  windTowardDeg: 60,
  /** Target significant wave height, m. 示意 */
  significantWaveHeight: 0.9,
} as const
