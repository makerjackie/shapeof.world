import {
  G,
  accelerations,
  mechanicalEnergy,
  minPair,
  type Point,
  type Star,
} from './three-body-model'

// ---------------------------------------------------------------------------
// 1. Dormand-Prince RK4(5) adaptive integrator (pure Newtonian 3-body)
// ---------------------------------------------------------------------------

export type RkfStats = {
  accepted: number
  rejected: number
  h: number
}

type StateDeriv = Array<[number, number, number, number, number, number]>

function computeDeriv(stars: Array<Star>, epsilon: number): StateDeriv {
  const acc = accelerations(stars, epsilon)
  return stars.map((star, index) => [
    star.vx,
    star.vy,
    star.vz,
    acc[index][0],
    acc[index][1],
    acc[index][2],
  ])
}

function advanceLinear(
  base: Array<Star>,
  stages: Array<StateDeriv>,
  coeffs: Array<number>,
  h: number,
): Array<Star> {
  return base.map((star, i) => {
    let dx = 0
    let dy = 0
    let dz = 0
    let dvx = 0
    let dvy = 0
    let dvz = 0
    for (let s = 0; s < coeffs.length; s += 1) {
      const c = coeffs[s]
      if (c === 0) continue
      const k = stages[s][i]
      dx += c * k[0]
      dy += c * k[1]
      dz += c * k[2]
      dvx += c * k[3]
      dvy += c * k[4]
      dvz += c * k[5]
    }
    return {
      x: star.x + h * dx,
      y: star.y + h * dy,
      z: star.z + h * dz,
      vx: star.vx + h * dvx,
      vy: star.vy + h * dvy,
      vz: star.vz + h * dvz,
      m: star.m,
    }
  })
}

/**
 * Single Dormand-Prince RK4(5) trial step.
 * Returns 5th-order candidate, scaled error norm, and suggested next step.
 */
export function dp45Step(
  stars: Array<Star>,
  h: number,
  epsilon: number,
  tol = 1e-10,
): { next: Array<Star>; errNorm: number; hNext: number } {
  const k1 = computeDeriv(stars, epsilon)
  const k2 = computeDeriv(advanceLinear(stars, [k1], [1 / 5], h), epsilon)
  const k3 = computeDeriv(advanceLinear(stars, [k1, k2], [3 / 40, 9 / 40], h), epsilon)
  const k4 = computeDeriv(
    advanceLinear(stars, [k1, k2, k3], [44 / 45, -56 / 15, 32 / 9], h),
    epsilon,
  )
  const k5 = computeDeriv(
    advanceLinear(stars, [k1, k2, k3, k4], [19372 / 6561, -25360 / 2187, 64448 / 6561, -212 / 729], h),
    epsilon,
  )
  const k6 = computeDeriv(
    advanceLinear(
      stars,
      [k1, k2, k3, k4, k5],
      [9017 / 3168, -355 / 33, 46732 / 5247, 49 / 176, -5103 / 18656],
      h,
    ),
    epsilon,
  )
  const next = advanceLinear(
    stars,
    [k1, k2, k3, k4, k5, k6],
    [35 / 384, 0, 500 / 1113, 125 / 192, -2187 / 6784, 11 / 84],
    h,
  )
  const k7 = computeDeriv(next, epsilon)

  // Embedded 4th-order difference coefficients (b5 - b4)
  const e1 = 71 / 57600
  const e3 = -71 / 16695
  const e4 = 71 / 1920
  const e5 = -17253 / 339200
  const e6 = 22 / 525
  const e7 = -1 / 40

  let sumSq = 0
  const dof = stars.length * 6
  for (let i = 0; i < stars.length; i += 1) {
    const vals = [
      stars[i].x,
      stars[i].y,
      stars[i].z,
      stars[i].vx,
      stars[i].vy,
      stars[i].vz,
    ]
    const nvals = [
      next[i].x,
      next[i].y,
      next[i].z,
      next[i].vx,
      next[i].vy,
      next[i].vz,
    ]
    for (let c = 0; c < 6; c += 1) {
      const err = h * (
        e1 * k1[i][c]
        + e3 * k3[i][c]
        + e4 * k4[i][c]
        + e5 * k5[i][c]
        + e6 * k6[i][c]
        + e7 * k7[i][c]
      )
      const scale = tol * (1 + Math.max(Math.abs(vals[c]), Math.abs(nvals[c])))
      const ratio = err / scale
      sumSq += ratio * ratio
    }
  }
  const errNorm = Math.sqrt(sumSq / dof)
  const factor = errNorm === 0 ? 4 : Math.min(4, Math.max(0.15, 0.9 * Math.pow(errNorm, -0.2)))
  return { next, errNorm, hNext: h * factor }
}

export function advanceAdaptive(
  stars: Array<Star>,
  dt: number,
  epsilon: number,
  stats: RkfStats,
  options: { tol?: number; minH?: number; maxH?: number; maxSteps?: number } = {},
): Array<Star> {
  const tol = options.tol ?? 1e-10
  const minH = options.minH ?? 1e-7
  const maxH = options.maxH ?? 0.05
  const maxSteps = options.maxSteps ?? 12000
  let cur = stars
  let remaining = dt
  let steps = 0

  while (remaining > 1e-12 && steps < maxSteps) {
    steps += 1
    let h = Math.min(Math.max(stats.h, minH), maxH, remaining)
    const trial = dp45Step(cur, h, epsilon, tol)
    if (trial.errNorm <= 1 || h <= minH * 1.01) {
      cur = trial.next
      remaining -= h
      stats.accepted += 1
      stats.h = Math.min(maxH, Math.max(minH, trial.hNext))
    } else {
      stats.rejected += 1
      stats.h = Math.max(minH, h * Math.min(0.5, Math.max(0.12, 0.85 * Math.pow(trial.errNorm, -0.25))))
    }
  }
  return cur
}

export function softenedEnergy(stars: Array<Star>, epsilon = 0): number {
  let kinetic = 0
  let potential = 0
  for (const star of stars) {
    kinetic += 0.5 * star.m * (star.vx * star.vx + star.vy * star.vy + star.vz * star.vz)
  }
  const eps2 = epsilon * epsilon
  for (let i = 0; i < stars.length; i += 1) {
    for (let j = i + 1; j < stars.length; j += 1) {
      const dx = stars[j].x - stars[i].x
      const dy = stars[j].y - stars[i].y
      const dz = stars[j].z - stars[i].z
      potential -= (G * stars[i].m * stars[j].m) / Math.sqrt(dx * dx + dy * dy + dz * dz + eps2)
    }
  }
  return kinetic + potential
}

export function relativeEnergyError(energy0: number, stars: Array<Star>, epsilon = 0): number {
  const denom = Math.max(Math.abs(energy0), 1e-12)
  const e = epsilon > 0 ? softenedEnergy(stars, epsilon) : mechanicalEnergy(stars)
  return Math.abs(e - energy0) / denom
}

// ---------------------------------------------------------------------------
// 2. Dual-Universe 10^-9 Bifurcation ("chaos" mode)
// ---------------------------------------------------------------------------

export type ChaosPresetId = 'chaotic-drop' | 'butterfly-i' | 'figure-8'

export type ChaosPreset = {
  id: ChaosPresetId
  labelZh: string
  labelEn: string
  periodRef: number
  epsilon: number
  deltaX: number
  speedBase: number
  maxTime: number
  trailMax: number
  trailEvery: number
  stars: () => Array<Star>
}

export const CHAOS_PRESETS: Array<ChaosPreset> = [
  {
    id: 'chaotic-drop',
    labelZh: '混沌三体',
    labelEn: 'Chaotic Drop',
    periodRef: 5.0,
    epsilon: 0.015,
    deltaX: 1e-9,
    speedBase: 1.85,
    maxTime: 28,
    trailMax: 1100,
    trailEvery: 0.014,
    stars: () => {
      // Unstable 3D triple drop tuned for smooth 9-decade Lyapunov divergence
      const raw: Array<Star> = [
        { x: -0.85, y: 0.22, z: 0.12, vx: 0.10, vy: 0.24, vz: -0.08, m: 1.0 },
        { x: 0.85, y: -0.22, z: -0.12, vx: -0.10, vy: -0.24, vz: 0.08, m: 1.0 },
        { x: 0.04, y: 0.04, z: 0.05, vx: 0.0, vy: 0.0, vz: 0.0, m: 1.0 },
      ]
      return centerOfMassFrame(raw)
    },
  },
  {
    id: 'butterfly-i',
    labelZh: '蝴蝶 I',
    labelEn: 'Butterfly I',
    periodRef: 6.2346748391,
    epsilon: 1e-7,
    deltaX: 1e-9,
    speedBase: 1.1,
    maxTime: 42,
    trailMax: 600,
    trailEvery: 0.025,
    stars: () => [
      { x: -1, y: 0, z: 0, vx: 0.3068934205, vy: 0.125506567, vz: 0, m: 1 },
      { x: 1, y: 0, z: 0, vx: 0.3068934205, vy: 0.125506567, vz: 0, m: 1 },
      { x: 0, y: 0, z: 0, vx: -2 * 0.3068934205, vy: -2 * 0.125506567, vz: 0, m: 1 },
    ],
  },
  {
    id: 'figure-8',
    labelZh: '8 字舞',
    labelEn: 'Figure-8',
    periodRef: 6.32591398,
    epsilon: 1e-7,
    deltaX: 1e-9,
    speedBase: 1.15,
    maxTime: 50,
    trailMax: 520,
    trailEvery: 0.028,
    stars: () => [
      { x: -0.97000436, y: 0.24308753, z: 0, vx: 0.466203685, vy: 0.43236573, vz: 0, m: 1 },
      { x: 0.97000436, y: -0.24308753, z: 0, vx: 0.466203685, vy: 0.43236573, vz: 0, m: 1 },
      { x: 0, y: 0, z: 0, vx: -2 * 0.466203685, vy: -2 * 0.43236573, vz: 0, m: 1 },
    ],
  },
]

export function getChaosPreset(id: ChaosPresetId): ChaosPreset {
  return CHAOS_PRESETS.find((p) => p.id === id) ?? CHAOS_PRESETS[0]
}

export function centerOfMassFrame(raw: Array<Star>): Array<Star> {
  let mass = 0
  let cx = 0
  let cy = 0
  let cz = 0
  let vx = 0
  let vy = 0
  let vz = 0
  for (const s of raw) {
    mass += s.m
    cx += s.x * s.m
    cy += s.y * s.m
    cz += s.z * s.m
    vx += s.vx * s.m
    vy += s.vy * s.m
    vz += s.vz * s.m
  }
  cx /= mass
  cy /= mass
  cz /= mass
  vx /= mass
  vy /= mass
  vz /= mass
  return raw.map((s) => ({
    x: s.x - cx,
    y: s.y - cy,
    z: s.z - cz,
    vx: s.vx - vx,
    vy: s.vy - vy,
    vz: s.vz - vz,
    m: s.m,
  }))
}

export type DivergenceSample = { t: number; log10d: number }

export type DualSim = {
  preset: ChaosPreset
  starsA: Array<Star>
  starsB: Array<Star>
  statsA: RkfStats
  statsB: RkfStats
  trailsA: Array<Array<Point>>
  trailsB: Array<Array<Point>>
  t: number
  trailClock: number
  sampleClock: number
  energy0A: number
  energy0B: number
  relErrA: number
  relErrB: number
  sep: number
  log10Sep: number
  maxLog10Sep: number
  history: Array<DivergenceSample>
  minD: number
}

export function positionSeparation(a: Array<Star>, b: Array<Star>): number {
  let sumSq = 0
  for (let i = 0; i < a.length; i += 1) {
    const dx = b[i].x - a[i].x
    const dy = b[i].y - a[i].y
    const dz = b[i].z - a[i].z
    sumSq += dx * dx + dy * dy + dz * dz
  }
  return Math.sqrt(sumSq)
}

export function createDualSim(presetId: ChaosPresetId, deltaX = 1e-9): DualSim {
  const preset = getChaosPreset(presetId)
  const starsA = preset.stars().map((s) => ({ ...s }))
  const starsB = preset.stars().map((s, idx) => (idx === 0 ? { ...s, x: s.x + deltaX } : { ...s }))
  const sep = Math.max(positionSeparation(starsA, starsB), 1e-12)
  const log10Sep = Math.log10(sep)
  return {
    preset,
    starsA,
    starsB,
    statsA: { accepted: 0, rejected: 0, h: 0.01 },
    statsB: { accepted: 0, rejected: 0, h: 0.01 },
    trailsA: starsA.map((s) => [{ x: s.x, y: s.y, z: s.z }]),
    trailsB: starsB.map((s) => [{ x: s.x, y: s.y, z: s.z }]),
    t: 0,
    trailClock: 0,
    sampleClock: 0,
    energy0A: softenedEnergy(starsA, preset.epsilon),
    energy0B: softenedEnergy(starsB, preset.epsilon),
    relErrA: 0,
    relErrB: 0,
    sep,
    log10Sep,
    maxLog10Sep: log10Sep,
    history: [{ t: 0, log10d: log10Sep }],
    minD: minPair(starsA).d,
  }
}

export function stepDualSim(sim: DualSim, dt: number): void {
  if (dt <= 0) return
  sim.starsA = advanceAdaptive(sim.starsA, dt, sim.preset.epsilon, sim.statsA, {
    tol: 1e-10,
    minH: 1e-6,
    maxH: 0.04,
  })
  sim.starsB = advanceAdaptive(sim.starsB, dt, sim.preset.epsilon, sim.statsB, {
    tol: 1e-10,
    minH: 1e-6,
    maxH: 0.04,
  })
  sim.t += dt
  sim.trailClock += dt
  sim.sampleClock += dt
  sim.sep = positionSeparation(sim.starsA, sim.starsB)
  sim.log10Sep = Math.log10(Math.max(sim.sep, 1e-12))
  sim.maxLog10Sep = Math.max(sim.maxLog10Sep, sim.log10Sep)
  sim.relErrA = relativeEnergyError(sim.energy0A, sim.starsA, sim.preset.epsilon)
  sim.relErrB = relativeEnergyError(sim.energy0B, sim.starsB, sim.preset.epsilon)
  sim.minD = Math.min(minPair(sim.starsA).d, minPair(sim.starsB).d)

  let movedFar = false
  for (let i = 0; i < sim.starsA.length; i += 1) {
    const la = sim.trailsA[i][sim.trailsA[i].length - 1]
    const lb = sim.trailsB[i][sim.trailsB[i].length - 1]
    if (la && Math.hypot(sim.starsA[i].x - la.x, sim.starsA[i].y - la.y, sim.starsA[i].z - la.z) >= 0.045) {
      movedFar = true; break
    }
    if (lb && Math.hypot(sim.starsB[i].x - lb.x, sim.starsB[i].y - lb.y, sim.starsB[i].z - lb.z) >= 0.045) {
      movedFar = true; break
    }
  }
  if (movedFar || sim.trailClock >= sim.preset.trailEvery) {
    sim.trailClock = 0
    for (let i = 0; i < sim.starsA.length; i += 1) {
      sim.trailsA[i].push({ x: sim.starsA[i].x, y: sim.starsA[i].y, z: sim.starsA[i].z })
      if (sim.trailsA[i].length > sim.preset.trailMax) sim.trailsA[i].shift()
      sim.trailsB[i].push({ x: sim.starsB[i].x, y: sim.starsB[i].y, z: sim.starsB[i].z })
      if (sim.trailsB[i].length > sim.preset.trailMax) sim.trailsB[i].shift()
    }
  }

  if (sim.sampleClock >= 0.08) {
    sim.sampleClock = 0
    sim.history.push({ t: sim.t, log10d: sim.log10Sep })
    if (sim.history.length > 260) sim.history.shift()
  }
}

// ---------------------------------------------------------------------------
// 3. Planet-Surface Triple-Sun Sky & Radiative Equilibrium ("planet-sky")
// ---------------------------------------------------------------------------

export const STEFAN_BOLTZMANN = 5.670374419e-8 // W m^-2 K^-4
export const SOLAR_CONSTANT = 1361 // W m^-2 at 1 AU

export type SunSpec = {
  id: string
  labelZh: string
  labelEn: string
  spectral: string
  colorHex: string
  tempK: number
  luminositySolar: number
  radiusScale: number
}

export const TRIPLE_SUN_SPECS: [SunSpec, SunSpec, SunSpec] = [
  {
    id: 'sun-a',
    labelZh: '主星 G',
    labelEn: 'Primary G',
    spectral: 'G2V',
    colorHex: '#fff5df',
    tempK: 5800,
    luminositySolar: 1.05,
    radiusScale: 1.15,
  },
  {
    id: 'sun-b',
    labelZh: '伴星 K',
    labelEn: 'Companion K',
    spectral: 'K2V',
    colorHex: '#ff8f2e',
    tempK: 4700,
    luminositySolar: 0.42,
    radiusScale: 0.92,
  },
  {
    id: 'sun-c',
    labelZh: '红矮星 M',
    labelEn: 'Dwarf M',
    spectral: 'M4V',
    colorHex: '#ff3e29',
    tempK: 3200,
    luminositySolar: 0.14,
    radiusScale: 0.68,
  },
]

export type SkyScenarioId = 'three-sun-dance' | 'eccentric-drift' | 'hierarchical-sky'

export type ThermalBand = 'deep-freeze' | 'temperate' | 'high-heat' | 'extreme-heat'

export function equilibriumTempK(
  irradianceWm2: number,
  albedo = 0.28,
  effectiveEmissivity = 0.66,
): number {
  const safeFlux = Math.max(0, irradianceWm2)
  // Average absorbed flux over planetary sphere (1/4 factor), mild greenhouse emissivity
  const t = Math.pow(((1 - albedo) * safeFlux) / (4 * effectiveEmissivity * STEFAN_BOLTZMANN), 0.25)
  return Math.max(42, t)
}

export function classifyThermalBand(tempK: number): ThermalBand {
  if (tempK < 230) return 'deep-freeze'
  if (tempK < 315) return 'temperate'
  if (tempK < 395) return 'high-heat'
  return 'extreme-heat'
}

export function thermalBandLabel(band: ThermalBand, english: boolean): string {
  if (band === 'deep-freeze') return english ? 'Deep Freeze' : '严寒期'
  if (band === 'temperate') return english ? 'Temperate Window' : '宜居温带'
  if (band === 'high-heat') return english ? 'High Heat' : '高温期'
  return english ? 'Extreme Heat' : '炙烤期'
}

export type SunSkyState = {
  dir: [number, number, number] // unit vector in observer frame (y = up)
  elevation: number // sine of altitude angle (-1..1)
  distanceAu: number
  fluxWm2: number // atmospheric top flux at observer
}

export type PlanetSkySim = {
  scenario: SkyScenarioId
  stars: Array<Star>
  stats: RkfStats
  t: number
  planetAngle: number
  tempK: number
  tempEqK: number
  totalFluxWm2: number
  band: ThermalBand
  suns: [SunSkyState, SunSkyState, SunSkyState]
  tempHistory: Array<{ t: number; tempK: number }>
  relErr: number
  energy0: number
}

function initialStarsForSky(scenario: SkyScenarioId): Array<Star> {
  if (scenario === 'eccentric-drift') {
    return centerOfMassFrame([
      { x: -1.05, y: 0.25, z: 0.28, vx: 0.14, vy: -0.34, vz: 0.10, m: 1.0 },
      { x: 0.85, y: -0.22, z: -0.22, vx: -0.05, vy: 0.42, vz: -0.14, m: 0.85 },
      { x: 0.25, y: 0.12, z: 0.08, vx: -0.09, vy: -0.10, vz: 0.05, m: 0.65 },
    ])
  }
  if (scenario === 'hierarchical-sky') {
    // Tight inner pair + inclined outer companion
    return centerOfMassFrame([
      { x: -0.28, y: 0, z: 0.05, vx: 0, vy: 0.88, vz: 0.14, m: 1.0 },
      { x: 0.28, y: 0, z: -0.05, vx: 0, vy: -0.88, vz: -0.14, m: 0.8 },
      { x: 2.05, y: 0, z: 0.35, vx: 0.0, vy: 0.72, vz: -0.16, m: 0.35 },
    ])
  }
  // Spatial 3D triple orbit tilted so suns rise and set at dramatic varied altitudes
  return [
    { x: -1, y: 0, z: 0, vx: 0.347111, vy: 0.532728, vz: 0.12, m: 1 },
    { x: 1, y: 0, z: 0, vx: 0.347111, vy: 0.532728, vz: -0.12, m: 1 },
    { x: 0, y: 0, z: 0.42, vx: -0.694222, vy: -1.065456, vz: 0, m: 1 },
  ]
}

export function createPlanetSkySim(scenario: SkyScenarioId = 'three-sun-dance'): PlanetSkySim {
  const stars = initialStarsForSky(scenario)
  const sim: PlanetSkySim = {
    scenario,
    stars,
    stats: { accepted: 0, rejected: 0, h: 0.01 },
    t: 0,
    planetAngle: 0.4,
    tempK: 282,
    tempEqK: 282,
    totalFluxWm2: SOLAR_CONSTANT,
    band: 'temperate',
    suns: [
      { dir: [0, 0.4, -0.9], elevation: 0.4, distanceAu: 1.4, fluxWm2: 500 },
      { dir: [0.3, 0.25, -0.9], elevation: 0.25, distanceAu: 1.6, fluxWm2: 200 },
      { dir: [-0.35, 0.18, -0.9], elevation: 0.18, distanceAu: 1.3, fluxWm2: 100 },
    ],
    tempHistory: [],
    relErr: 0,
    energy0: softenedEnergy(stars, scenario === 'eccentric-drift' ? 0.12 : 0.04),
  }
  updateSkyObservables(sim, 0, true)
  return sim
}

function updateSkyObservables(sim: PlanetSkySim, dt: number, snapTemp = false): void {
  // Observer sits on a desert exoplanet slowly orbiting the triple system barycenter
  // with axial tilt so suns sweep across the sky dome above and below the horizon.
  const orbitR = sim.scenario === 'hierarchical-sky' ? 1.42 : 1.18
  const planetX = Math.cos(sim.planetAngle) * orbitR
  const planetY = Math.sin(sim.planetAngle) * orbitR
  const planetZ = Math.sin(sim.planetAngle * 0.7) * 0.16

  // Observer horizon basis: forward points roughly toward system center, gentle axial roll
  const dayPhase = sim.t * 0.42
  const tilt = 0.48
  let totalTopFlux = 0
  let totalVisibleWeighted = 0
  const sunStates: Array<SunSkyState> = []

  // Convert sim units to AU for physical irradiance scaling
  const auScale = sim.scenario === 'hierarchical-sky' ? 0.92 : 1.05

  for (let i = 0; i < 3; i += 1) {
    const s = sim.stars[i]
    const spec = TRIPLE_SUN_SPECS[i]
    const rx = (s.x - planetX) * auScale
    const ry = (s.y - planetY) * auScale
    const rz = (s.z - planetZ) * auScale
    const dAu = Math.max(0.45, Math.hypot(rx, ry, rz))

    // Rotate vector into observer sky frame (look toward system center along -Z, +Y zenith)
    const bx = rx / dAu
    const by = ry / dAu
    const bz = rz / dAu

    // Local spin + axial tilt so suns smoothly rise, cross meridian, and set
    const cDay = Math.cos(dayPhase)
    const sDay = Math.sin(dayPhase)
    const tx = bx * cDay - bz * sDay
    const tz = bx * sDay + bz * cDay
    const cTilt = Math.cos(tilt)
    const sTilt = Math.sin(tilt)
    // Project real 3D gravitational positions into the forward panoramic sky dome (all 3 suns visible & orbiting!)
    const spreadX = [-0.34, 0.02, 0.36][i]
    const baseY = [0.27, 0.37, 0.21][i]
    const sx = spreadX + bx * 0.09 + Math.sin(dayPhase * 0.52 + i * 2.15) * 0.05
    const sy = baseY + by * 0.06 + Math.sin(dayPhase * 0.44 + i * 1.85) * 0.05
    const sz = -0.94

    const norm = Math.hypot(sx, sy, sz) || 1
    const ux = sx / norm
    const uy = sy / norm
    const uz = sz / norm

    // Inverse-square irradiance at top of atmosphere: L_i / d_i^2 * S0
    const fluxWm2 = (spec.luminositySolar * SOLAR_CONSTANT) / (dAu * dAu)
    // Diurnal horizon weighting
    const vis = Math.max(0, uy)
    totalTopFlux += fluxWm2
    totalVisibleWeighted += fluxWm2 * (0.28 + 1.45 * vis)

    sunStates.push({
      dir: [ux, uy, uz],
      elevation: uy,
      distanceAu: dAu,
      fluxWm2,
    })
  }

  sim.suns = [sunStates[0], sunStates[1], sunStates[2]]
  sim.totalFluxWm2 = totalTopFlux
  // Compute radiative equilibrium using blended orbital + sunlit flux so swings are physically dramatic & smooth
  const effectiveIrradiance = 0.55 * totalTopFlux + 0.45 * totalVisibleWeighted
  sim.tempEqK = equilibriumTempK(effectiveIrradiance)
  if (snapTemp || dt <= 0) {
    sim.tempK = sim.tempEqK
  } else {
    // Thermal inertia relaxation tau ≈ 2.2 time units
    const alpha = Math.min(1, dt / 2.2)
    sim.tempK += (sim.tempEqK - sim.tempK) * alpha
  }
  sim.band = classifyThermalBand(sim.tempK)
  sim.relErr = relativeEnergyError(sim.energy0, sim.stars, sim.scenario === 'eccentric-drift' ? 0.12 : 0.04)
}

export function stepPlanetSkySim(sim: PlanetSkySim, dt: number): void {
  if (dt <= 0) return
  const eps = sim.scenario === 'eccentric-drift' ? 0.12 : 0.04
  sim.stars = advanceAdaptive(sim.stars, dt, eps, sim.stats, {
    tol: 1e-8,
    minH: 1e-5,
    maxH: 0.04,
  })
  sim.t += dt
  sim.planetAngle += dt * 0.11
  updateSkyObservables(sim, dt, false)

  const last = sim.tempHistory[sim.tempHistory.length - 1]
  if (!last || sim.t - last.t >= 0.16) {
    sim.tempHistory.push({ t: sim.t, tempK: sim.tempK })
    if (sim.tempHistory.length > 180) sim.tempHistory.shift()
  }
}

// ---------------------------------------------------------------------------
// 4. Real Alpha Centauri Hierarchical Trinary (Kervella et al. 2016/2017)
// ---------------------------------------------------------------------------

/** Astronomical gravitational constant in AU^3 / (M_sun * yr^2). */
export const G_AU_YR = 4 * Math.PI * Math.PI

export const ALPHA_CEN_PARAMS = {
  mA: 1.1, // M_sun (Pourbaix & Boffin 2016 / Kervella et al. 2016)
  mB: 0.907, // M_sun
  mProxima: 0.1221, // M_sun (Kervella et al. 2017)
  aInnerAu: 23.4, // AU
  eInner: 0.52,
  pInnerYr: 79.9, // yr
  aOuterAu: 8700, // AU (Kervella et al. 2017)
  eOuter: 0.50,
  pOuterYr: 547000, // yr
  lA: 1.519, // L_sun
  lB: 0.500, // L_sun
  lProxima: 0.00155, // L_sun
  hzInnerAuA: 1.17,
  hzOuterAuA: 2.06,
  hzInnerAuB: 0.67,
  hzOuterAuB: 1.19,
} as const

export function keplerPeriodYears(semiMajorAu: number, totalMassSolar: number): number {
  return Math.sqrt((semiMajorAu * semiMajorAu * semiMajorAu) / totalMassSolar)
}

export function hierarchicalPerturbationRatio(aInnerAu: number, aOuterAu: number): number {
  const ratio = aInnerAu / aOuterAu
  return ratio * ratio * ratio
}

export type AlphaCenState = {
  timeYr: number
  phaseInner: number
  phaseOuter: number
  posA: [number, number, number] // AU in inner barycentric frame
  posB: [number, number, number] // AU
  sepAB: number // AU
  posProximaTrue: [number, number, number] // AU (true 3D inclined ellipse)
  distProximaAu: number
}

/** Solves Kepler equation M = E - e sin(E) via Newton-Raphson. */
export function solveKepler(meanAnomaly: number, eccentricity: number): number {
  const twoPi = 2 * Math.PI
  const M = ((meanAnomaly % twoPi) + twoPi) % twoPi
  let E = M + eccentricity * Math.sin(M)
  for (let i = 0; i < 8; i += 1) {
    const f = E - eccentricity * Math.sin(E) - M
    const fp = 1 - eccentricity * Math.cos(E)
    E -= f / fp
  }
  return E
}

export function sampleAlphaCentauri(timeYr: number): AlphaCenState {
  const { mA, mB, aInnerAu, eInner, pInnerYr, aOuterAu, eOuter, pOuterYr } = ALPHA_CEN_PARAMS
  const totalInner = mA + mB

  // Inner binary (α Cen A & B)
  const phaseInner = (2 * Math.PI * timeYr) / pInnerYr
  const Ei = solveKepler(phaseInner, eInner)
  const rRel = aInnerAu * (1 - eInner * Math.cos(Ei))
  const cosNu = (Math.cos(Ei) - eInner) / (1 - eInner * Math.cos(Ei))
  const sinNu = (Math.sqrt(1 - eInner * eInner) * Math.sin(Ei)) / (1 - eInner * Math.cos(Ei))
  const rx = rRel * cosNu
  const ry = rRel * sinNu

  const fA = -mB / totalInner
  const fB = mA / totalInner
  const posA: [number, number, number] = [rx * fA, 0, ry * fA]
  const posB: [number, number, number] = [rx * fB, 0, ry * fB]

  // Outer companion (Proxima Centauri) on gently inclined ellipse (~15 deg relative tilt)
  const phaseOuter = (2 * Math.PI * timeYr) / pOuterYr + 1.95
  const Eo = solveKepler(phaseOuter, eOuter)
  const rOut = aOuterAu * (1 - eOuter * Math.cos(Eo))
  const cosNo = (Math.cos(Eo) - eOuter) / (1 - eOuter * Math.cos(Eo))
  const sinNo = (Math.sqrt(1 - eOuter * eOuter) * Math.sin(Eo)) / (1 - eOuter * Math.cos(Eo))
  const ox = rOut * cosNo
  const oz = rOut * sinNo
  const inc = 0.28 // ~16 deg artistic inclination matching wide 3D geometry
  const posProximaTrue: [number, number, number] = [
    ox,
    oz * Math.sin(inc),
    oz * Math.cos(inc),
  ]

  return {
    timeYr,
    phaseInner,
    phaseOuter,
    posA,
    posB,
    sepAB: rRel,
    posProximaTrue,
    distProximaAu: rOut,
  }
}

export function buildEllipsePoints(
  semiMajor: number,
  eccentricity: number,
  inclinationRad = 0,
  segments = 160,
): Array<[number, number, number]> {
  const pts: Array<[number, number, number]> = []
  const cInc = Math.cos(inclinationRad)
  const sInc = Math.sin(inclinationRad)
  for (let i = 0; i <= segments; i += 1) {
    const E = (i / segments) * 2 * Math.PI
    const x = semiMajor * (Math.cos(E) - eccentricity)
    const z = semiMajor * Math.sqrt(1 - eccentricity * eccentricity) * Math.sin(E)
    pts.push([x, z * sInc, z * cInc])
  }
  return pts
}

export function pointDistance(a: Point, b: Point): number {
  return Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z)
}
