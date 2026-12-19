/**
 * The four scaffold scenes and their live simulation, with no rendering code:
 *   helix    one particle in a uniform field (textbook 选必二 1.3 例题 numbers)
 *   mirror   a straight magnetic bottle with a loss cone
 *   torus    the field bent into a ring, no twist: ions drift up, electrons down
 *   tokamak  the twisted field (ITER-like analytic model): banana and passing orbits
 *
 * Positions are kept in physics coordinates (metres, z up). Trail.writeScene maps them
 * to the three.js frame (y up) as (x, y, z) -> (x, z, -y), a proper rotation, so the
 * handedness and therefore every drift direction on screen is the physical one.
 *
 * Each scene has a fixed time scale (simulated seconds per real second); the screen
 * always shows the resulting slow-motion factor. Lengths are true to scale unless a
 * preset says otherwise (none does in the scaffold).
 */
import { createState, pushParticle, staggerVelocity, type Field } from './physics/boris.ts'
import {
  bananaWidthEstimate,
  bounceTimeThinOrbit,
  guidingCentre,
  lossConeHalfAngle,
  toroidalDriftVelocity,
  traceFieldLine,
  trappedPitchBoundary,
} from './physics/confinement.ts'
import { KEV, MEV } from './physics/constants.ts'
import {
  fieldLineSafetyFactor,
  mirrorField,
  mirrorFieldLineRadius,
  tokamakField,
  toroidalField,
  uniformField,
  type MirrorParams,
  type TokamakParams,
  type TorusParams,
} from './physics/fields.ts'
import { ALPHA, ELECTRON, PROTON, speedFromEnergy, type Species } from './physics/species.ts'
import { TEXTBOOK_DEFAULTS, TEXTBOOK_PARTICLE, gyroPeriod, gyroRadius, helixPitch } from './physics/textbook.ts'

export const SCENE_IDS = ['helix', 'mirror', 'torus', 'tokamak'] as const
export type SceneId = (typeof SCENE_IDS)[number]

/** Scene parameters (SOURCES.md lists where each comes from). */
export const HELIX = { ...TEXTBOOK_DEFAULTS.uniform, species: TEXTBOOK_PARTICLE, halfHeight: 0.15 }
export const MIRROR: MirrorParams & { energy: number; species: Species; coilRadius: number } = {
  B0: 0.1,
  mirrorRatio: 4,
  halfLength: 1,
  energy: 1 * KEV,
  species: PROTON,
  coilRadius: 0.35,
}
/** Teaching torus (示意 size): small enough that a 1 keV electron can be pushed in real time. */
export const TEACHING_TORUS: TorusParams & { energy: number; pitch: number } = { R0: 1, a: 0.3, B0: 0.1, energy: 1 * KEV, pitch: 0.7 }
/** ITER-like analytic tokamak (R0 6.2 m, a 2.0 m, 5.3 T from ITER; q from 1 to 3 is a model choice). */
export const ITER_LIKE: TokamakParams & { energy: number; r0: number } = { R0: 6.2, a: 2.0, B0: 5.3, q0: 1, qa: 3, energy: 3.5 * MEV, r0: 0.8 }

/** Pitch control per scene: angle between v and B in degrees (helix, mirror) or v_par / v (tokamak). */
export const PITCH_RANGE: Record<SceneId, { min: number; max: number; step: number; initial: number }> = {
  helix: { min: 10, max: 90, step: 1, initial: 60 },
  mirror: { min: 5, max: 85, step: 1, initial: 45 },
  torus: { min: 0.7, max: 0.7, step: 0.1, initial: 0.7 },
  tokamak: { min: 0.1, max: 0.95, step: 0.05, initial: 0.3 },
}

export type ParticleStatus = 'running' | 'escaped' | 'wall'

export class Trail {
  readonly capacity: number
  readonly data: Float64Array
  head = 0
  size = 0
  lastX = Number.NaN
  lastY = 0
  lastZ = 0

  constructor(capacity: number) {
    this.capacity = capacity
    this.data = new Float64Array(3 * capacity)
  }

  push(x: number, y: number, z: number): void {
    const i = 3 * this.head
    this.data[i] = x
    this.data[i + 1] = y
    this.data[i + 2] = z
    this.head = (this.head + 1) % this.capacity
    this.size = Math.min(this.size + 1, this.capacity)
    this.lastX = x
    this.lastY = y
    this.lastZ = z
  }

  /** Squared distance from the last stored point, m^2 (Infinity when empty). */
  distance2(x: number, y: number, z: number): number {
    if (Number.isNaN(this.lastX)) return Number.POSITIVE_INFINITY
    return (x - this.lastX) ** 2 + (y - this.lastY) ** 2 + (z - this.lastZ) ** 2
  }

  clear(): void {
    this.head = 0
    this.size = 0
    this.lastX = Number.NaN
  }

  /** Move every stored point (used to wrap the helix along a uniform field). */
  shift(dx: number, dy: number, dz: number): void {
    for (let i = 0; i < this.size; i++) {
      this.data[3 * i] += dx
      this.data[3 * i + 1] += dy
      this.data[3 * i + 2] += dz
    }
    this.lastX += dx
    this.lastY += dy
    this.lastZ += dz
  }

  /** Oldest-to-newest positions into `target` in scene units (three.js frame). Returns the count. */
  writeScene(target: Float32Array, scale: number): number {
    const start = this.size < this.capacity ? 0 : this.head
    for (let k = 0; k < this.size; k++) {
      const i = 3 * ((start + k) % this.capacity)
      target[3 * k] = this.data[i] * scale
      target[3 * k + 1] = this.data[i + 2] * scale
      target[3 * k + 2] = -this.data[i + 1] * scale
    }
    return this.size
  }
}

export type TrackedParticle = {
  id: string
  species: Species
  state: Float64Array
  qm: number
  /** Boris step, s. */
  dt: number
  /** Simulated time not yet stepped, s. */
  pending: number
  /** Simulated time since launch, s. */
  time: number
  status: ParticleStatus
  /** Real seconds since the particle stopped (for the relaunch pause). */
  stoppedFor: number
  trail: Trail
  /** Minimum spacing of trail points, m. */
  spacing: number
  /** Guiding-centre trail with its own spacing (tokamak scene only). */
  centre: { trail: Trail; spacing: number } | null
}

export type Simulation = {
  scene: SceneId
  pitch: number
  /** Metres to scene units. */
  scale: number
  /** Simulated seconds per real second. */
  timeScale: number
  particles: Array<TrackedParticle>
  field: Field
  /** Static field lines in scene units (three.js frame). */
  fieldLines: Array<Float32Array>
  /** Camera framing in scene units: target and default eye. */
  camera: { target: [number, number, number]; eye: [number, number, number]; minDistance: number; maxDistance: number }
}

/** Physics (x, y, z) in metres to the three.js frame in scene units. */
export function toScene(x: number, y: number, z: number, scale: number): [number, number, number] {
  return [x * scale, z * scale, -y * scale]
}

type Launch = {
  id: string
  species: Species
  position: [number, number, number]
  velocity: [number, number, number]
  dt: number
  spacing: number
  capacity: number
  centreSpacing?: number
}

function launch(field: Field, l: Launch): TrackedParticle {
  const state = createState(...l.position, ...l.velocity)
  const qm = l.species.charge / l.species.mass
  staggerVelocity(state, qm, l.dt, field, 0)
  return {
    id: l.id,
    species: l.species,
    state,
    qm,
    dt: l.dt,
    pending: 0,
    time: 0,
    status: 'running',
    stoppedFor: 0,
    trail: new Trail(l.capacity),
    spacing: l.spacing,
    centre: l.centreSpacing ? { trail: new Trail(l.capacity), spacing: l.centreSpacing } : null,
  }
}

/** Velocity with pitch angle (rad) to the unit field direction b, perpendicular part along e. */
function pitchedVelocity(speed: number, angle: number, b: [number, number, number], e: [number, number, number]): [number, number, number] {
  const par = speed * Math.cos(angle)
  const perp = speed * Math.sin(angle)
  return [par * b[0] + perp * e[0], par * b[1] + perp * e[1], par * b[2] + perp * e[2]]
}

function line(points: Array<[number, number, number]>, scale: number): Float32Array {
  const out = new Float32Array(points.length * 3)
  points.forEach(([x, y, z], i) => out.set(toScene(x, y, z, scale), 3 * i))
  return out
}

const SCALE: Record<SceneId, number> = { helix: 100, mirror: 10, torus: 10, tokamak: 1 }

/** Particles for a scene at a given pitch (degrees for helix and mirror, v_par / v for the tokamak). */
export function launchParticles(scene: SceneId, pitch: number, field: Field): Array<TrackedParticle> {
  switch (scene) {
    case 'helix': {
      const { species, speed, B, halfHeight } = HELIX
      const angle = (pitch * Math.PI) / 180
      // Start low for a steep helix, in the middle for a flat circle.
      const z0 = -(halfHeight - 0.01) * Math.cos(angle)
      return [launch(field, { id: 'ion', species, position: [0, 0, z0], velocity: pitchedVelocity(speed, angle, [0, 0, 1], [1, 0, 0]), dt: gyroPeriod(species, B) / 512, spacing: 0.0005, capacity: 3000 })]
    }
    case 'mirror': {
      const { species, energy } = MIRROR
      const angle = (pitch * Math.PI) / 180
      const v = speedFromEnergy(species, energy)
      const dt = gyroPeriod(species, MIRROR.B0 * MIRROR.mirrorRatio) / 40
      return [launch(field, { id: 'ion', species, position: [0, 0, 0], velocity: pitchedVelocity(v, angle, [0, 0, 1], [1, 0, 0]), dt, spacing: 0.003, capacity: 4000 })]
    }
    case 'torus': {
      const params = TEACHING_TORUS
      const Bmax = (params.B0 * params.R0) / (params.R0 - params.a)
      const make = (species: Species, id: string, steps: number, spacing: number) =>
        launch(field, {
          id,
          species,
          position: [params.R0, 0, 0],
          // At (R0, 0, 0) the field points along +y; the perpendicular velocity starts along +x.
          velocity: pitchedVelocity(speedFromEnergy(species, params.energy), Math.acos(params.pitch), [0, 1, 0], [1, 0, 0]),
          dt: gyroPeriod(species, Bmax) / steps,
          spacing,
          capacity: 4000,
        })
      return [make(PROTON, 'ion', 40, 0.004), make(ELECTRON, 'electron', 24, 0.02)]
    }
    case 'tokamak': {
      const params = ITER_LIKE
      const v = speedFromEnergy(ALPHA, params.energy)
      const Bmax = (params.B0 * params.R0) / (params.R0 - params.a)
      const x0 = params.R0 + params.r0
      const out = new Float64Array(6)
      field(x0, 0, 0, 0, out)
      const n = Math.hypot(out[3], out[4], out[5])
      const b: [number, number, number] = [out[3] / n, out[4] / n, out[5] / n]
      return [
        launch(field, {
          id: 'alpha',
          species: ALPHA,
          position: [x0, 0, 0],
          velocity: pitchedVelocity(v, Math.acos(Math.max(-1, Math.min(1, pitch))), b, [1, 0, 0]),
          dt: gyroPeriod(ALPHA, Bmax) / 40,
          spacing: 0.015,
          capacity: 6000,
          centreSpacing: 0.04,
        }),
      ]
    }
  }
}

function sceneField(scene: SceneId): Field {
  switch (scene) {
    case 'helix':
      return uniformField([0, 0, HELIX.B])
    case 'mirror':
      return mirrorField(MIRROR)
    case 'torus':
      return toroidalField(TEACHING_TORUS)
    case 'tokamak':
      return tokamakField(ITER_LIKE)
  }
}

function fieldLinesFor(scene: SceneId, field: Field): Array<Float32Array> {
  const scale = SCALE[scene]
  const lines: Array<Float32Array> = []
  switch (scene) {
    case 'helix': {
      const h = HELIX.halfHeight
      for (const gx of [-0.06, -0.03, 0, 0.03, 0.06]) {
        for (const gy of [-0.06, -0.03, 0, 0.03, 0.06]) {
          if (Math.abs(gx) + Math.abs(gy) > 0.09) continue
          lines.push(line([[gx, gy, -h], [gx, gy, h]], scale))
        }
      }
      break
    }
    case 'mirror': {
      for (const r0 of [0.12, 0.24]) {
        for (let k = 0; k < 8; k++) {
          const phi = (k / 8) * 2 * Math.PI + (r0 > 0.2 ? Math.PI / 8 : 0)
          const pts: Array<[number, number, number]> = []
          for (let i = 0; i <= 80; i++) {
            const z = -MIRROR.halfLength + (2 * MIRROR.halfLength * i) / 80
            const r = mirrorFieldLineRadius(MIRROR, r0, z)
            pts.push([r * Math.cos(phi), r * Math.sin(phi), z])
          }
          lines.push(line(pts, scale))
        }
      }
      break
    }
    case 'torus': {
      const { R0 } = TEACHING_TORUS
      for (const [R, Z] of [
        [R0, 0],
        [R0 + 0.15, 0],
        [R0 - 0.15, 0],
        [R0, 0.15],
        [R0, -0.15],
      ]) {
        const pts: Array<[number, number, number]> = []
        for (let i = 0; i <= 120; i++) {
          const phi = (i / 120) * 2 * Math.PI
          pts.push([R * Math.cos(phi), R * Math.sin(phi), Z])
        }
        lines.push(line(pts, scale))
      }
      break
    }
    case 'tokamak': {
      for (const r of [ITER_LIKE.r0, 1.6]) {
        for (const theta0 of [0, Math.PI]) {
          const pts: Array<[number, number, number]> = []
          traceFieldLine(field, [ITER_LIKE.R0 + r * Math.cos(theta0), 0, r * Math.sin(theta0)], 0.05, 1200, (x, y, z, i) => {
            if (i % 4 === 0) pts.push([x, y, z])
          })
          lines.push(line(pts, scale))
        }
      }
      break
    }
  }
  return lines
}

/** Default views in scene units; each frames the whole apparatus at 1440 x 900 with the panel open. */
const CAMERA: Record<SceneId, Simulation['camera']> = {
  helix: { target: [0, 0, 0], eye: [27, 11, 37], minDistance: 6, maxDistance: 90 },
  mirror: { target: [0, 0, 0], eye: [27, 9, 22], minDistance: 4, maxDistance: 80 },
  torus: { target: [0, -1, 0], eye: [0, 15, 28], minDistance: 3, maxDistance: 70 },
  tokamak: { target: [0, -0.5, 0], eye: [0, 8.5, 17.5], minDistance: 2, maxDistance: 45 },
}

/**
 * Simulated seconds per real second. helix: one gyration (0.328 us) in 2.5 s; mirror:
 * a 45-degree bounce in about 6 s; torus: the ion reaches the wall in about 9 s;
 * tokamak: one banana bounce (18.9 us) in about 6 s.
 */
export const TIME_SCALE: Record<SceneId, number> = {
  helix: gyroPeriod(HELIX.species, HELIX.B) / 2.5,
  mirror: 2e-6,
  torus: 2e-6,
  tokamak: 3e-6,
}

export function createSimulation(scene: SceneId, pitch: number): Simulation {
  const field = sceneField(scene)
  return {
    scene,
    pitch,
    scale: SCALE[scene],
    timeScale: TIME_SCALE[scene],
    particles: launchParticles(scene, pitch, field),
    field,
    fieldLines: fieldLinesFor(scene, field),
    camera: CAMERA[scene],
  }
}

/** Relaunch with a new pitch, keeping the field lines. */
export function relaunch(sim: Simulation, pitch: number): void {
  sim.pitch = pitch
  sim.particles = launchParticles(sim.scene, pitch, sim.field)
}

/** Largest number of Boris steps one particle may take per frame (keeps a slow device responsive). */
export const MAX_STEPS_PER_FRAME = 12_000

/**
 * Advance the simulation by `realSeconds` of wall time. A stopped particle relaunches
 * after `relaunchAfter` real seconds. Returns the Boris steps taken.
 */
export function advance(sim: Simulation, realSeconds: number, relaunchAfter = 1.6): number {
  const wall = Math.min(realSeconds, 0.1)
  let work = 0
  for (let index = 0; index < sim.particles.length; index++) {
    const p = sim.particles[index]
    if (p.status !== 'running') {
      p.stoppedFor += wall
      if (p.stoppedFor >= relaunchAfter) sim.particles[index] = launchParticles(sim.scene, sim.pitch, sim.field)[index]
      continue
    }
    p.pending += wall * sim.timeScale
    let steps = Math.floor(p.pending / p.dt)
    if (steps > MAX_STEPS_PER_FRAME) {
      steps = MAX_STEPS_PER_FRAME
      p.pending = steps * p.dt
    }
    p.pending -= steps * p.dt
    work += stepParticle(sim, p, steps)
  }
  return work
}

const fieldScratch = new Float64Array(6)
const centreScratch = new Float64Array(3)

function stepParticle(sim: Simulation, p: TrackedParticle, steps: number): number {
  const s = p.state
  const spacing2 = p.spacing * p.spacing
  const centre = p.centre
  const centreSpacing2 = centre ? centre.spacing * centre.spacing : 0
  for (let i = 0; i < steps; i++) {
    pushParticle(s, p.qm, p.dt, sim.field, p.time)
    p.time += p.dt
    if (p.trail.distance2(s[0], s[1], s[2]) >= spacing2) p.trail.push(s[0], s[1], s[2])
    if (centre && (i & 7) === 0) {
      sim.field(s[0], s[1], s[2], p.time, fieldScratch)
      guidingCentre(p.qm, s[0], s[1], s[2], s[3], s[4], s[5], fieldScratch[3], fieldScratch[4], fieldScratch[5], centreScratch)
      if (centre.trail.distance2(centreScratch[0], centreScratch[1], centreScratch[2]) >= centreSpacing2) {
        centre.trail.push(centreScratch[0], centreScratch[1], centreScratch[2])
      }
    }
    if (outside(sim.scene, s)) {
      p.status = sim.scene === 'mirror' ? 'escaped' : 'wall'
      p.trail.push(s[0], s[1], s[2])
      return i + 1
    }
    if (sim.scene === 'helix' && s[2] > HELIX.halfHeight) {
      // The field is uniform, so moving the particle and its whole trail back along B
      // changes nothing physical; it keeps the helix continuous and in view.
      const back = -(2 * HELIX.halfHeight - 0.02)
      s[2] += back
      p.trail.shift(0, 0, back)
    }
  }
  return steps
}

function outside(scene: SceneId, s: Float64Array): boolean {
  switch (scene) {
    case 'helix':
      return false
    case 'mirror':
      return Math.abs(s[2]) > MIRROR.halfLength
    case 'torus': {
      const d = Math.hypot(s[0], s[1]) - TEACHING_TORUS.R0
      return d * d + s[2] * s[2] >= TEACHING_TORUS.a * TEACHING_TORUS.a
    }
    case 'tokamak': {
      const d = Math.hypot(s[0], s[1]) - ITER_LIKE.R0
      return d * d + s[2] * s[2] >= ITER_LIKE.a * ITER_LIKE.a
    }
  }
}

/** Run forward without drawing (for "reduce motion": open on a finished picture). */
export function prime(sim: Simulation, realSeconds: number): void {
  for (let t = 0; t < realSeconds; t += 0.05) advance(sim, 0.05, Number.POSITIVE_INFINITY)
}

/** Slow-motion factor: real seconds per simulated second. */
export function slowdown(sim: Simulation): number {
  return 1 / sim.timeScale
}

// Theory numbers for the panel, straight from the physics core.

export function helixTheory(pitchDeg: number) {
  const { species, speed, B } = HELIX
  const angle = (pitchDeg * Math.PI) / 180
  return {
    radius: gyroRadius(species, speed * Math.sin(angle), B),
    period: gyroPeriod(species, B),
    pitchLength: helixPitch(species, speed * Math.cos(angle), B),
    speed,
    B,
  }
}

export function mirrorTheory(pitchDeg: number) {
  const cone = lossConeHalfAngle(MIRROR.mirrorRatio)
  return { cone, leaks: (pitchDeg * Math.PI) / 180 < cone, mirrorRatio: MIRROR.mirrorRatio, B0: MIRROR.B0 }
}

export function torusTheory() {
  const { R0, energy, pitch } = TEACHING_TORUS
  const drift = (species: Species) => {
    const v = speedFromEnergy(species, energy)
    return toroidalDriftVelocity(species, pitch * v, Math.sqrt(1 - pitch * pitch) * v, R0, TEACHING_TORUS)
  }
  return { ion: drift(PROTON), electron: drift(ELECTRON) }
}

export function tokamakTheory(pitch: number) {
  const { r0, energy } = ITER_LIKE
  const v = speedFromEnergy(ALPHA, energy)
  const boundary = trappedPitchBoundary(ITER_LIKE.R0, r0)
  return {
    q: fieldLineSafetyFactor(ITER_LIKE, r0),
    boundary,
    trapped: pitch < boundary,
    width: bananaWidthEstimate(ALPHA, pitch * v, r0, ITER_LIKE),
    bounce: bounceTimeThinOrbit(v, pitch, r0, ITER_LIKE),
    gyroRadius: gyroRadius(ALPHA, Math.sqrt(1 - pitch * pitch) * v, ITER_LIKE.B0),
  }
}
