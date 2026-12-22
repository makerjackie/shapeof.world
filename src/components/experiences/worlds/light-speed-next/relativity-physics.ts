/**
 * Exact Special & General Relativity math library for light-speed-next.
 * Pure TypeScript module — zero DOM or WebGL dependencies.
 *
 * Sign conventions:
 * - Observer (ship) moves along +Z in the world rest frame with speed v = βc (0 ≤ β < 1).
 * - Rest-frame direction cosine cosθ_rest = z / r (+1 = dead ahead, 0 = abeam, -1 = dead astern).
 * - Observer-frame apparent direction cosine cosθ_obs = (cosθ_rest + β) / (1 + β·cosθ_rest).
 * - Relativistic Doppler factor D = ν_obs / ν_rest:
 *     D = γ(1 + β·cosθ_rest) = [γ(1 - β·cosθ_obs)]⁻¹
 *   Thus D > 1 (blueshift) for stars ahead (cosθ_rest > 0) and D < 1 (redshift) astern.
 * - Specific intensity beaming scales as I_obs = D³ · I_rest (from invariant I_ν / ν³).
 * - Blackbody spectrum shifts cleanly via T_obs = D · T_rest.
 */

export const C_MPS = 299_792_458
export const SECONDS_PER_DAY = 86_400
export const SECONDS_PER_JULIAN_YEAR = 365.25 * SECONDS_PER_DAY
export const LIGHT_YEAR_M = C_MPS * SECONDS_PER_JULIAN_YEAR

export const EARTH_RADIUS_M = 6_378_137
export const EARTH_GM = 3.986_004_418e14 // m³/s²
export const GPS_ORBIT_RADIUS_M = 26_560_000 // ~20,182 km altitude above equatorial radius
export const EARTH_WGS84_GEOID_POTENTIAL = -6.263_685_6e7 // m²/s² (Ashby 2003 / IERS)

export const MUON_REST_LIFETIME_US = 2.196_981_1
export const MUON_DEFAULT_BETA = 0.994
export const MUON_DEFAULT_ALTITUDE_KM = 15

export type RgbColor = {
  r: number
  g: number
  b: number
}

export type Vec3 = {
  x: number
  y: number
  z: number
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

export function clampBeta(beta: number, maxBeta = 0.99999): number {
  if (!Number.isFinite(beta)) return 0
  return clamp(beta, 0, maxBeta)
}

/** Lorentz factor γ = (1 - β²)⁻¹ᐟ². */
export function lorentzFactor(beta: number): number {
  const b = clampBeta(beta)
  return 1 / Math.sqrt(Math.max(1e-12, 1 - b * b))
}

/** Relativistic rapidity φ = atanh(β). */
export function rapidity(beta: number): number {
  const b = clampBeta(beta)
  return Math.atanh(b)
}

/**
 * Relativistic aberration: maps world-frame direction cosine cosθ_rest
 * of a distant source (+1 = dead ahead) to observer-frame apparent cosθ_obs.
 */
export function relativisticAberrationCos(cosThetaRest: number, beta: number): number {
  const b = clampBeta(beta)
  const c = clamp(cosThetaRest, -1, 1)
  return clamp((c + b) / (1 + b * c), -1, 1)
}

/** Inverse aberration: maps observer ray direction cosine cosθ_obs back to world frame. */
export function inverseAberrationCos(cosThetaObs: number, beta: number): number {
  const b = clampBeta(beta)
  const c = clamp(cosThetaObs, -1, 1)
  return clamp((c - b) / (1 - b * c), -1, 1)
}

/** Apparent angle (radians) of stars that lie 90° abeam (cosθ_rest = 0) in the world frame. */
export function abeamAberrationAngleRad(beta: number): number {
  return Math.acos(relativisticAberrationCos(0, beta))
}

/**
 * Relativistic Doppler factor D = ν_obs / ν_rest given source angle in the world rest frame.
 * D = γ(1 + β·cosθ_rest). Forward (cosθ_rest = +1) gives blueshift D > 1.
 */
export function dopplerFactorFromRestCos(cosThetaRest: number, beta: number): number {
  const b = clampBeta(beta)
  const g = lorentzFactor(b)
  return g * (1 + b * clamp(cosThetaRest, -1, 1))
}

/**
 * Relativistic Doppler factor D = ν_obs / ν_rest given apparent angle in the observer frame.
 * D = [γ(1 - β·cosθ_obs)]⁻¹. Exact identity with dopplerFactorFromRestCos.
 */
export function dopplerFactorFromObservedCos(cosThetaObs: number, beta: number): number {
  const b = clampBeta(beta)
  const g = lorentzFactor(b)
  const denom = Math.max(1e-9, g * (1 - b * clamp(cosThetaObs, -1, 1)))
  return 1 / denom
}

/** Relativistic headlight beaming factor on integrated radiance/intensity: D³. */
export function beamingIntensity(dopplerFactor: number): number {
  const d = Math.max(0, dopplerFactor)
  return d * d * d
}

/** Shifted apparent blackbody temperature T_obs = D · T_rest (K). */
export function shiftedTemperature(restKelvin: number, dopplerFactor: number): number {
  return Math.max(1, restKelvin * Math.max(0, dopplerFactor))
}

/**
 * Visibility factor for human photopic vision (roughly 380–740 nm) as a blackbody shifts
 * into far UV (> 28,000 K) or deep IR (< 2,400 K). Used gently so visual dimming feels real
 * while keeping extreme scenes legible when minFloor > 0.
 */
export function blackbodyVisibilityFactor(kelvin: number, minFloor = 0): number {
  const t = Math.max(1, kelvin)
  let vis = 1
  if (t < 2400) {
    vis = Math.exp(-Math.pow((2400 - t) / 900, 1.5))
  } else if (t > 28000) {
    vis = Math.pow(28000 / t, 0.55)
  }
  return clamp(minFloor + (1 - minFloor) * vis, 0, 1)
}

/**
 * Smooth blackbody chromaticity RGB in [0, 1] (Tanner Helland / Planckian fit).
 * Ranges from deep ember IR (~1,000 K) through warm white (5,800 K) to blue-violet UV (> 25,000 K).
 */
export function blackbodyToRgb(kelvin: number, applyVisibilityFade = false, minFloor = 0.08): RgbColor {
  const t = clamp(kelvin, 800, 80000) / 100
  let r: number
  let g: number
  let b: number

  if (t <= 66) {
    r = 255
    g = t <= 1 ? 0 : 99.4708025861 * Math.log(t) - 161.1195681661
    if (t <= 19) {
      b = 0
    } else {
      b = 138.5177312231 * Math.log(t - 10) - 305.0447927307
    }
  } else {
    r = 329.698727446 * Math.pow(t - 60, -0.1332047592)
    g = 288.1221695283 * Math.pow(t - 60, -0.0755148492)
    b = 255
  }

  if (kelvin < 2200) {
    const ir = clamp((2200 - kelvin) / 1400, 0, 1)
    r = r * (1 - 0.35 * ir)
    g = g * (1 - 0.72 * ir)
    b = 0
  }

  if (kelvin > 26000) {
    const uv = clamp((Math.log(kelvin) - Math.log(26000)) / 1.4, 0, 1)
    r = r * (1 - 0.15 * uv) + 145 * uv * 0.28
    g = g * (1 - 0.32 * uv)
    b = Math.max(b, 240)
  }

  const vis = applyVisibilityFade ? blackbodyVisibilityFactor(kelvin, minFloor) : 1
  return {
    r: clamp((r / 255) * vis, 0, 1),
    g: clamp((g / 255) * vis, 0, 1),
    b: clamp((b / 255) * vis, 0, 1),
  }
}

export type TerrellPoint = {
  /** Apparent position in the observer instantaneous rest frame at t_obs = 0. */
  apparentPos: Vec3
  /** Retarded time in world frame (c * t_ret_world = -r_rest). */
  ctRetWorld: number
  /** Retarded time in observer frame (c * t'_ret = -γ(r + βz)). */
  ctRetObserver: number
  /** Local Doppler factor for light arriving from this vertex. */
  doppler: number
}

/**
 * Exact Terrell-Penrose retarded-time transformation.
 * Given a vertex at rest-frame displacement (x, y, z) relative to the observer at t = 0
 * (observer moving at +βĉ_z), returns the exact event position where an emitted photon
 * intersects the observer's eye simultaneously at (0, 0, 0, 0):
 *
 *   x' = x
 *   y' = y
 *   z' = γ(z + βr)     where r = √(x² + y² + z²)
 *   ct' = -γ(r + βz)
 *
 * Satisfies the null light-cone condition x'² + y'² + z'² = (ct')² identically, and
 * naturally produces both Lorentz contraction AND the Terrell-Penrose optical rotation
 * that brings the rear face (-Z) of a passing object into view!
 */
export function terrellRetardedPosition(restPos: Vec3, beta: number): TerrellPoint {
  const b = clampBeta(beta)
  const g = lorentzFactor(b)
  const { x, y, z } = restPos
  const r = Math.hypot(x, y, z)
  const zPrime = g * (z + b * r)
  const ctRetObserver = -g * (r + b * z)
  const cosRest = r > 1e-9 ? z / r : 1
  return {
    apparentPos: { x, y, z: zPrime },
    ctRetWorld: -r,
    ctRetObserver,
    doppler: dopplerFactorFromRestCos(cosRest, b),
  }
}

/** Apparent Terrell-Penrose rotation angle for a small object directly abeam: α = asin(β). */
export function terrellRotationAngleRad(beta: number): number {
  return Math.asin(clampBeta(beta))
}

export type TwinDestinationId = 'proxima' | 'vega' | 'galactic' | 'andromeda'

export type TwinDestination = {
  id: TwinDestinationId
  labelZh: string
  labelEn: string
  distanceLy: number
  noteZh: string
  noteEn: string
}

export const TWIN_DESTINATIONS: ReadonlyArray<TwinDestination> = [
  {
    id: 'proxima',
    labelZh: '比邻星',
    labelEn: 'Proxima Centauri',
    distanceLy: 4.24,
    noteZh: '距地球最近的恒星',
    noteEn: 'Nearest star to the Sun',
  },
  {
    id: 'vega',
    labelZh: '织女星',
    labelEn: 'Vega',
    distanceLy: 25.0,
    noteZh: '夏季大三角亮星',
    noteEn: 'Bright summer beacon',
  },
  {
    id: 'galactic',
    labelZh: '银河系中心',
    labelEn: 'Galactic Center',
    distanceLy: 26_670,
    noteZh: '人马座 A* 方向',
    noteEn: 'Direction of Sagittarius A*',
  },
  {
    id: 'andromeda',
    labelZh: '仙女座星系',
    labelEn: 'Andromeda (M31)',
    distanceLy: 2_537_000,
    noteZh: '最近的漩涡星系',
    noteEn: 'Nearest spiral galaxy',
  },
]

export type TwinParadoxResult = {
  distanceLy: number
  beta: number
  gamma: number
  earthOneWayYears: number
  earthTotalYears: number
  shipOneWayYears: number
  shipTotalYears: number
  ageGapYears: number
  earthSimultaneousBeforeTurn: number
  earthSimultaneousAfterTurn: number
  simultaneityJumpYears: number
}

/** Idealized constant-cruise Twin Paradox round trip with instantaneous turnaround. */
export function computeTwinParadox(distanceLy: number, beta: number): TwinParadoxResult {
  const d = Math.max(0.01, distanceLy)
  const b = clampBeta(Math.max(0.01, beta), 0.999999)
  const g = lorentzFactor(b)
  const earthOneWayYears = d / b
  const earthTotalYears = 2 * earthOneWayYears
  const shipOneWayYears = earthOneWayYears / g
  const shipTotalYears = 2 * shipOneWayYears
  const earthSimultaneousBeforeTurn = earthOneWayYears * (1 - b * b)
  const earthSimultaneousAfterTurn = earthOneWayYears * (1 + b * b)
  return {
    distanceLy: d,
    beta: b,
    gamma: g,
    earthOneWayYears,
    earthTotalYears,
    shipOneWayYears,
    shipTotalYears,
    ageGapYears: earthTotalYears - shipTotalYears,
    earthSimultaneousBeforeTurn,
    earthSimultaneousAfterTurn,
    simultaneityJumpYears: earthSimultaneousAfterTurn - earthSimultaneousBeforeTurn,
  }
}

export type GpsRelativityResult = {
  orbitRadiusKm: number
  altitudeKm: number
  orbitalSpeedMps: number
  srDriftUsPerDay: number
  grDriftUsPerDay: number
  netDriftUsPerDay: number
  positionErrorKmPerDay: number
}

/**
 * GPS satellite relativistic clock offset relative to a sea-level reference clock.
 * Matches Ashby (2003), Living Reviews in Relativity: SR ≈ -7.2 μs/day, GR ≈ +45.9 μs/day,
 * net ≈ +38.7 μs/day (~11.6 km/day position error if uncorrected).
 */
export function computeGpsRelativity(
  orbitRadiusM = GPS_ORBIT_RADIUS_M,
  earthRadiusM = EARTH_RADIUS_M,
): GpsRelativityResult {
  const v = Math.sqrt(EARTH_GM / orbitRadiusM)
  const c2 = C_MPS * C_MPS
  const srFraction = -(v * v) / (2 * c2)
  const earthPotential = earthRadiusM === EARTH_RADIUS_M ? EARTH_WGS84_GEOID_POTENTIAL : -EARTH_GM / earthRadiusM
  const orbitPotential = -EARTH_GM / orbitRadiusM
  const grFraction = (orbitPotential - earthPotential) / c2
  const srDriftUsPerDay = srFraction * SECONDS_PER_DAY * 1e6
  const grDriftUsPerDay = grFraction * SECONDS_PER_DAY * 1e6
  const netDriftUsPerDay = srDriftUsPerDay + grDriftUsPerDay
  const positionErrorKmPerDay = (netDriftUsPerDay * 1e-6 * C_MPS) / 1000
  return {
    orbitRadiusKm: orbitRadiusM / 1000,
    altitudeKm: (orbitRadiusM - earthRadiusM) / 1000,
    orbitalSpeedMps: v,
    srDriftUsPerDay,
    grDriftUsPerDay,
    netDriftUsPerDay,
    positionErrorKmPerDay,
  }
}

export type MuonSurvivalResult = {
  beta: number
  gamma: number
  altitudeKm: number
  contractedAltitudeKm: number
  restLifetimeUs: number
  dilatedLifetimeUs: number
  earthTravelTimeUs: number
  muonTravelTimeUs: number
  survivalRelativistic: number
  survivalNewtonian: number
  enhancementRatio: number
}

/**
 * Cosmic-ray muon survival across the atmosphere comparing:
 * - Earth frame: fixed altitude d, dilated lifetime γ·τ₀.
 * - Muon frame: Lorentz-contracted altitude d/γ, proper rest lifetime τ₀.
 */
export function computeMuonSurvival(
  beta = MUON_DEFAULT_BETA,
  altitudeKm = MUON_DEFAULT_ALTITUDE_KM,
  restLifetimeUs = MUON_REST_LIFETIME_US,
): MuonSurvivalResult {
  const b = clampBeta(Math.max(0.01, beta), 0.99999)
  const g = lorentzFactor(b)
  const distanceM = Math.max(0.1, altitudeKm) * 1000
  const speedMps = b * C_MPS
  const earthTravelTimeUs = (distanceM / speedMps) * 1e6
  const contractedAltitudeKm = altitudeKm / g
  const muonTravelTimeUs = earthTravelTimeUs / g
  const dilatedLifetimeUs = restLifetimeUs * g
  const survivalRelativistic = Math.exp(-earthTravelTimeUs / dilatedLifetimeUs)
  const survivalNewtonian = Math.exp(-earthTravelTimeUs / restLifetimeUs)
  return {
    beta: b,
    gamma: g,
    altitudeKm,
    contractedAltitudeKm,
    restLifetimeUs,
    dilatedLifetimeUs,
    earthTravelTimeUs,
    muonTravelTimeUs,
    survivalRelativistic,
    survivalNewtonian,
    enhancementRatio: survivalNewtonian > 0 ? survivalRelativistic / survivalNewtonian : Infinity,
  }
}

/** Deterministic PRNG (Mulberry32) for zero-license procedural star catalogs. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export type ProceduralStar = {
  dx: number
  dy: number
  dz: number
  temperatureK: number
  luminance: number
  size: number
  galactic: boolean
}

/**
 * Generates a pure procedural Harvard O–M blackbody star catalog with a subtle
 * tilted Milky Way galactic band — zero external dataset or license risk.
 */
export function createProceduralStarCatalog(count = 8500, seed = 20261222): Array<ProceduralStar> {
  const rng = mulberry32(seed)
  const stars: Array<ProceduralStar> = []

  const tilt = 0.91
  const cosTilt = Math.cos(tilt)
  const sinTilt = Math.sin(tilt)
  const roll = 0.42
  const cosRoll = Math.cos(roll)
  const sinRoll = Math.sin(roll)

  for (let i = 0; i < count; i++) {
    const galactic = i < Math.floor(count * 0.34)
    let x: number
    let y: number
    let z: number

    if (galactic) {
      const lon = rng() * Math.PI * 2
      const u1 = Math.max(1e-6, rng())
      const u2 = rng()
      const lat = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2) * 0.14
      const gx = Math.cos(lat) * Math.cos(lon)
      const gy = Math.sin(lat)
      const gz = Math.cos(lat) * Math.sin(lon)
      const ty = gy * cosTilt - gz * sinTilt
      const tz = gy * sinTilt + gz * cosTilt
      x = gx * cosRoll - ty * sinRoll
      y = gx * sinRoll + ty * cosRoll
      z = tz
    } else {
      const u = rng() * 2 - 1
      const phi = rng() * Math.PI * 2
      const s = Math.sqrt(Math.max(0, 1 - u * u))
      x = s * Math.cos(phi)
      y = s * Math.sin(phi)
      z = u
    }

    const p = rng()
    let temperatureK: number
    let lumBoost = 1
    if (p < 0.02) {
      temperatureK = 28000 + rng() * 14000 // O-type
      lumBoost = 1.45
    } else if (p < 0.09) {
      temperatureK = 10500 + rng() * 17000 // B-type
      lumBoost = 1.25
    } else if (p < 0.21) {
      temperatureK = 7400 + rng() * 3000 // A-type
      lumBoost = 1.1
    } else if (p < 0.37) {
      temperatureK = 6000 + rng() * 1400 // F-type
    } else if (p < 0.56) {
      temperatureK = 5200 + rng() * 800 // G-type
    } else if (p < 0.78) {
      temperatureK = 3900 + rng() * 1300 // K-type
    } else {
      temperatureK = 2700 + rng() * 1200 // M-type
      lumBoost = 0.85
    }

    const mag = Math.pow(rng(), galactic ? 2.8 : 2.3)
    const luminance = clamp((0.18 + mag * 0.85) * lumBoost, 0.15, 1.0)
    const size = galactic ? 0.75 + mag * 1.65 : 0.8 + mag * 2.25

    const norm = Math.hypot(x, y, z) || 1
    stars.push({
      dx: x / norm,
      dy: y / norm,
      dz: z / norm,
      temperatureK,
      luminance,
      size,
      galactic,
    })
  }

  return stars
}
