export const G = 6.67430e-11
export const C = 299_792_458
export const SOLAR_MASS_KG = 1.98847e30
export const STANDARD_GRAVITY = 9.80665
export const HUMAN_HEIGHT_M = 1.8
export const AU_M = 1.495978707e11
export const LIGHT_HOUR_M = C * 3600

export const REFERENCE_RADII_M = {
  earth: 6.371e6,
  sun: 6.9634e8,
  neptuneOrbit: 30.07 * AU_M,
  voyager1: 166.5 * AU_M,
} as const

export type BlackHoleId = 'cyg-x1' | 'sgr-a' | 'm87' | 'ton-618'

export type BlackHoleCatalogEntry = {
  id: BlackHoleId
  name: string
  nameEn: string
  classLabel: string
  classLabelEn: string
  massSolar: number
  defaultSpin: number
  /** Visual accretion disk tint temperature scale (K) for legible rendering. */
  diskBaseTempK: number
  /** Characteristic Eddington-scaled physical inner temperature order of magnitude (K). */
  physicalPeakTempK: number
  distanceLabel: string
  distanceLabelEn: string
  note: string
  noteEn: string
}

export const BLACK_HOLES: ReadonlyArray<BlackHoleCatalogEntry> = [
  {
    id: 'cyg-x1',
    name: '天鹅座 X-1',
    nameEn: 'Cygnus X-1',
    classLabel: '恒星级',
    classLabelEn: 'Stellar-mass',
    massSolar: 21.2,
    defaultSpin: 0.99,
    diskBaseTempK: 9200,
    physicalPeakTempK: 1.5e7,
    distanceLabel: '约 7,200 光年',
    distanceLabelEn: '~7,200 ly',
    note: '双星系统中的高速自旋黑洞，视界仅比一座大城市稍宽；潮汐力瞬间将人体撕裂。',
    noteEn: 'Fast-spinning binary black hole whose horizon spans barely more than a large city; tides shred a human instantly.',
  },
  {
    id: 'sgr-a',
    name: '人马座 A*',
    nameEn: 'Sgr A*',
    classLabel: '超大质量',
    classLabelEn: 'Supermassive',
    massSolar: 4.297e6,
    defaultSpin: 0.9,
    diskBaseTempK: 5600,
    physicalPeakTempK: 1.0e5,
    distanceLabel: '约 2.67 万光年',
    distanceLabelEn: '~26,700 ly',
    note: '银河系中心黑洞，视界半径约 1,270 万公里；2022 年由事件视界望远镜直接成像。',
    noteEn: 'Galactic Center black hole (~12.7M km Schwarzschild radius), imaged by EHT in 2022.',
  },
  {
    id: 'm87',
    name: 'M87*',
    nameEn: 'M87*',
    classLabel: '超大质量',
    classLabelEn: 'Supermassive',
    massSolar: 6.5e9,
    defaultSpin: 0.9,
    diskBaseTempK: 4900,
    physicalPeakTempK: 1.8e4,
    distanceLabel: '约 5,350 万光年',
    distanceLabelEn: '~53.5 Mly',
    note: '人类首张黑洞阴影照片（EHT 2019）的主角，视界比海王星轨道还要宽广。',
    noteEn: 'Subject of the first black-hole shadow image (EHT 2019); its horizon dwarfs Neptune’s orbit.',
  },
  {
    id: 'ton-618',
    name: 'TON 618',
    nameEn: 'TON 618',
    classLabel: '极巨质量',
    classLabelEn: 'Ultramassive',
    massSolar: 4.07e10,
    defaultSpin: 0.95,
    diskBaseTempK: 6400,
    physicalPeakTempK: 1.1e4,
    distanceLabel: '约 104 亿光年（光行时）',
    distanceLabelEn: '~10.4 Gly light-travel',
    note: '已知最庞大的类星体黑洞之一，旅行者 1 号飞出太阳系的距离还不及它半径的五分之一。',
    noteEn: 'One of the largest known quasar black holes; Voyager 1’s distance fits five times inside its radius.',
  },
] as const

export function getBlackHoleById(id: string | undefined | null): BlackHoleCatalogEntry {
  return BLACK_HOLES.find((entry) => entry.id === id) ?? BLACK_HOLES[2]
}

export function clampSpin(spin: number): number {
  if (!Number.isFinite(spin)) return 0
  return Math.max(0, Math.min(0.998, spin))
}

export function massKgFromSolar(massSolar: number): number {
  return Math.max(1e-6, massSolar) * SOLAR_MASS_KG
}

/** Schwarzschild radius r_s = 2GM/c^2 in metres. */
export function schwarzschildRadiusM(massKg: number): number {
  return (2 * G * massKg) / (C * C)
}

/** Gravitational radius r_g = GM/c^2 (= M in geometric units) in metres. */
export function gravitationalRadiusM(massKg: number): number {
  return (G * massKg) / (C * C)
}

/** Outer Kerr event horizon r_+ / M = 1 + sqrt(1 - a_*^2). At a_*=0, r_+=2M=r_s. */
export function kerrHorizonRatioM(spin: number): number {
  const a = clampSpin(spin)
  return 1 + Math.sqrt(Math.max(0, 1 - a * a))
}

/** Inner Kerr Cauchy horizon r_- / M = 1 - sqrt(1 - a_*^2). */
export function kerrInnerHorizonRatioM(spin: number): number {
  const a = clampSpin(spin)
  return 1 - Math.sqrt(Math.max(0, 1 - a * a))
}

/** Outer Kerr event horizon radius in metres. */
export function kerrHorizonRadiusM(massKg: number, spin: number): number {
  return gravitationalRadiusM(massKg) * kerrHorizonRatioM(spin)
}

/** Outer Kerr horizon expressed as a fraction of r_s = 2M. */
export function kerrHorizonRatioRs(spin: number): number {
  return kerrHorizonRatioM(spin) * 0.5
}

/** Static-limit ergosphere radius r_ergo / M = 1 + sqrt(1 - a_*^2 cos^2(theta)). */
export function kerrErgosphereRatioM(spin: number, polarAngleRad = Math.PI / 2): number {
  const a = clampSpin(spin)
  const cosTheta = Math.cos(polarAngleRad)
  return 1 + Math.sqrt(Math.max(0, 1 - a * a * cosTheta * cosTheta))
}

/** Exact Bardeen-Press-Teukolsky (1972) ISCO radius in units of M = GM/c^2. */
export function kerrIscoRatioM(spin: number, prograde = true): number {
  const a = clampSpin(spin)
  const oneMinusA2 = Math.max(0, 1 - a * a)
  const z1 = 1 + Math.cbrt(oneMinusA2) * (Math.cbrt(1 + a) + Math.cbrt(1 - a))
  const z2 = Math.sqrt(3 * a * a + z1 * z1)
  const root = Math.sqrt(Math.max(0, (3 - z1) * (3 + z1 + 2 * z2)))
  return prograde ? 3 + z2 - root : 3 + z2 + root
}

/** Schwarzschild photon sphere r_ph = 3M = 1.5 r_s (in units of M). */
export function schwarzschildPhotonSphereRatioM(): number {
  return 3
}

/** Exact Kerr equatorial photon orbit radius r_ph / M = 2[1 + cos((2/3) arccos(∓a_*))]. */
export function kerrPhotonOrbitRatioM(spin: number, prograde = true): number {
  const a = clampSpin(spin)
  const arg = prograde ? -a : a
  return 2 * (1 + Math.cos((2 / 3) * Math.acos(Math.max(-1, Math.min(1, arg)))))
}

/**
 * Exact Bardeen (1973) equatorial critical impact parameters (in units of M)
 * defining the left (prograde) and right (retrograde) edges of the D-shaped shadow.
 * For a_* = 0, both equal 3*sqrt(3) ≈ 5.196 M.
 */
export function kerrEquatorialShadowEdgesM(spin: number): {
  progradeM: number
  retrogradeM: number
  centerShiftM: number
  widthM: number
  asymmetry: number
} {
  const a = clampSpin(spin)
  if (a < 1e-6) {
    const b0 = 3 * Math.sqrt(3)
    return {
      progradeM: -b0,
      retrogradeM: b0,
      centerShiftM: 0,
      widthM: 2 * b0,
      asymmetry: 0,
    }
  }
  const xi = (r: number) => {
    const denom = a * (r - 1)
    if (Math.abs(denom) < 1e-9) return 2
    return -((r * r * (r - 3) + a * a * (r + 1)) / denom)
  }
  const rPro = kerrPhotonOrbitRatioM(a, true)
  const rRet = kerrPhotonOrbitRatioM(a, false)
  // Convention: prograde approaching limb sits at negative screen x.
  const xPro = -xi(rPro)
  const xRet = -xi(rRet)
  const left = Math.min(xPro, xRet)
  const right = Math.max(xPro, xRet)
  const centerShiftM = 0.5 * (left + right)
  const widthM = right - left
  return {
    progradeM: left,
    retrogradeM: right,
    centerShiftM,
    widthM,
    asymmetry: Math.abs(Math.abs(right) - Math.abs(left)) / Math.max(widthM, 1e-6),
  }
}

/**
 * Static gravitational time dilation factor dτ/dt = sqrt(1 - r_s / r).
 * Goes strictly to 0 at the Schwarzschild horizon r = r_s.
 */
export function staticTimeDilation(rOverRs: number): number {
  if (rOverRs <= 1) return 0
  return Math.sqrt(1 - 1 / rOverRs)
}

/**
 * Combined gravitational + kinematic time dilation dτ/dt for a local observer
 * at radius r/r_s moving at local speed β = v/c.
 */
export function combinedTimeDilation(rOverRs: number, localBeta: number): number {
  const grav = staticTimeDilation(rOverRs)
  const beta = Math.max(0, Math.min(0.999999, localBeta))
  return grav * Math.sqrt(1 - beta * beta)
}

/**
 * Local circular-orbit speed β = v/c in Schwarzschild geometry (valid for r > 1.5 r_s).
 */
export function circularOrbitBeta(rOverRs: number): number {
  if (rOverRs <= 1.5) return 0.999
  return Math.sqrt(1 / (2 * (rOverRs - 1)))
}

/** Free-fall escape/infall speed β = v/c from rest at infinity in Schwarzschild metric. */
export function freefallBetaFromInfinity(rOverRs: number): number {
  if (rOverRs <= 1) return 1
  return Math.sqrt(1 / rOverRs)
}

/** Prograde equatorial Kerr Keplerian angular frequency Ω * M = 1 / (r^{3/2} + a_*). */
export function kerrKeplerianOmegaM(rOverM: number, spin: number): number {
  const r = Math.max(1.01, rOverM)
  const a = clampSpin(spin)
  return 1 / (Math.pow(r, 1.5) + a)
}

/**
 * Normalized Novikov-Thorne radial emissivity factor (zero-torque inner boundary at r_ISCO).
 * Returns 0 for r <= r_ISCO and peaks around ~1.36 r_ISCO.
 */
export function novikovThorneFluxNormalized(rOverM: number, rIscoOverM: number): number {
  if (rOverM <= rIscoOverM) return 0
  const x = rOverM / rIscoOverM
  const value = (1 / (x * x * x)) * (1 - Math.sqrt(1 / x))
  // Maximum of x^-3 (1 - x^-1/2) occurs at x = (7/6)^2 = 49/36 ≈ 1.36111.
  const xPeak = (7 / 6) * (7 / 6)
  const peak = (1 / (xPeak * xPeak * xPeak)) * (1 - Math.sqrt(1 / xPeak))
  return Math.max(0, Math.min(1, value / peak))
}

/** Novikov-Thorne effective temperature profile T(r) ∝ F(r)^{1/4}. */
export function diskTemperatureAtRadiusK(
  rOverM: number,
  spin: number,
  peakTempK: number,
): number {
  const rIsco = kerrIscoRatioM(spin, true)
  const flux = novikovThorneFluxNormalized(rOverM, rIsco)
  return peakTempK * Math.pow(flux, 0.25)
}

/**
 * Relativistic Doppler shift factor g = ν_obs / ν_emit = g_grav * sqrt(1 - β^2) / (1 - β cos θ).
 * cosTheta > 0 means emitting plasma is moving toward the observer (blueshift + brightening).
 */
export function relativisticDopplerFactor(
  beta: number,
  cosTheta: number,
  gravitationalRedshift = 1,
): number {
  const b = Math.max(0, Math.min(0.9999, beta))
  const mu = Math.max(-1, Math.min(1, cosTheta))
  const gammaInv = Math.sqrt(1 - b * b)
  return Math.max(0, gravitationalRedshift) * (gammaInv / Math.max(1e-5, 1 - b * mu))
}

/** Bolometric relativistic beaming intensity factor I_obs / I_emit = g^4. */
export function beamingIntensityFactor(dopplerG: number): number {
  const g = Math.max(0, dopplerG)
  return g * g * g * g
}

/** Tidal acceleration Δa = 2 G M ΔL / r^3 in m/s^2 across a body of height ΔL. */
export function tidalAccelerationMs2(
  massKg: number,
  radiusM: number,
  deltaLengthM = HUMAN_HEIGHT_M,
): number {
  const r = Math.max(1, radiusM)
  return (2 * G * massKg * deltaLengthM) / (r * r * r)
}

/** Tidal acceleration expressed in Earth g (g_0 = 9.80665 m/s^2). */
export function tidalGForce(
  massKg: number,
  radiusM: number,
  deltaLengthM = HUMAN_HEIGHT_M,
): number {
  return tidalAccelerationMs2(massKg, radiusM, deltaLengthM) / STANDARD_GRAVITY
}

/**
 * Tidal g-force at the horizon (r_s for Schwarzschild, r_+ for Kerr).
 * At fixed spin, scales strictly as 1/M^2: smaller black holes tear humans apart,
 * ultramassive black holes are astonishingly gentle.
 */
export function tidalAtHorizonGForce(
  massKg: number,
  spin = 0,
  deltaLengthM = HUMAN_HEIGHT_M,
): number {
  const rH = spin > 0 ? kerrHorizonRadiusM(massKg, spin) : schwarzschildRadiusM(massKg)
  return tidalGForce(massKg, rH, deltaLengthM)
}

/** Smooth logarithmic mapping of journey progress p ∈ [0, 1] -> r / r_s ∈ [30, 1.01]. */
export function journeyRadiusFromProgress(progress: number): number {
  const p = Math.max(0, Math.min(1, progress))
  const rMax = 30
  const rMin = 1.01
  return rMax * Math.pow(rMin / rMax, p)
}

/** Inverse mapping from r / r_s ∈ [1.01, 30] -> progress p ∈ [0, 1]. */
export function journeyProgressFromRadius(rOverRs: number): number {
  const rMax = 30
  const rMin = 1.01
  const clamped = Math.max(rMin, Math.min(rMax, rOverRs))
  return Math.log(clamped / rMax) / Math.log(rMin / rMax)
}

export type HumanTidalVerdict = {
  level: 'gentle' | 'noticeable' | 'lethal' | 'spaghettify'
  label: string
  labelEn: string
}

export function classifyTidalG(gForce: number): HumanTidalVerdict {
  if (gForce < 0.05) {
    return { level: 'gentle', label: '毫无察觉', labelEn: 'Imperceptible' }
  }
  if (gForce < 2) {
    return { level: 'noticeable', label: '轻度拉伸', labelEn: 'Mild tug' }
  }
  if (gForce < 100) {
    return { level: 'lethal', label: '致命撕扯', labelEn: 'Lethal shear' }
  }
  return { level: 'spaghettify', label: '瞬间面条化', labelEn: 'Instant spaghettification' }
}

/** Approximate Planckian blackbody sRGB color (0..1) for UI swatches (Tanner Helland fit). */
export function blackbodyRgb(tempK: number): [number, number, number] {
  const t = Math.max(1000, Math.min(40000, tempK)) / 100
  let r: number
  let g: number
  let b: number

  if (t <= 66) {
    r = 255
    g = 99.4708025861 * Math.log(t) - 161.1195681661
    b = t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307
  } else {
    r = 329.698727446 * Math.pow(t - 60, -0.1332047592)
    g = 288.1221695283 * Math.pow(t - 60, -0.0755148492)
    b = 255
  }

  return [
    Math.max(0, Math.min(1, r / 255)),
    Math.max(0, Math.min(1, g / 255)),
    Math.max(0, Math.min(1, b / 255)),
  ]
}

export function formatDistanceCompact(meters: number, isEn: boolean): string {
  if (meters >= 10 * LIGHT_HOUR_M) {
    const lh = meters / LIGHT_HOUR_M
    return isEn ? `${lh.toFixed(lh >= 100 ? 0 : 1)} lt-hr` : `${lh.toFixed(lh >= 100 ? 0 : 1)} 光时`
  }
  if (meters >= 0.5 * AU_M) {
    const au = meters / AU_M
    return `${au.toFixed(au >= 100 ? 0 : 1)} AU`
  }
  const km = meters / 1000
  if (km >= 1e6) {
    return isEn ? `${(km / 1e6).toFixed(1)}M km` : `${(km / 1e4).toFixed(0)} 万公里`
  }
  return km >= 1000 ? `${Math.round(km).toLocaleString('en-US')} km` : `${km.toFixed(km >= 100 ? 0 : 1)} km`
}

export function formatGForceCompact(gForce: number): string {
  if (!Number.isFinite(gForce)) return '∞'
  if (gForce < 1e-6) return `${gForce.toExponential(1)} g`
  if (gForce < 0.01) return `${gForce.toFixed(4)} g`
  if (gForce < 100) return `${gForce.toFixed(2)} g`
  if (gForce < 1e6) return `${Math.round(gForce).toLocaleString('en-US')} g`
  return `${gForce.toExponential(1)} g`
}

export function formatDurationCompact(seconds: number): string {
  const s = Math.max(0, seconds)
  const hrs = Math.floor(s / 3600)
  const mins = Math.floor((s % 3600) / 60)
  const secs = s % 60
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${secs.toFixed(1).padStart(4, '0')}`
  }
  return `${String(mins).padStart(2, '0')}:${secs.toFixed(1).padStart(4, '0')}`
}
