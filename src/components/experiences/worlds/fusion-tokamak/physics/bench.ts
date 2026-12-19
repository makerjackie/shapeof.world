/**
 * Throughput of the batch Boris pusher, in particle-steps per second.
 *
 * Plain Node, no build step (type stripping):
 *   node src/components/experiences/worlds/fusion-tokamak/physics/bench.ts [--json]
 *
 * Particles are 3.5 MeV alphas (or 1 keV protons in the mirror) spread over the
 * volume, 40 steps per gyration at the strongest field. Not part of the app bundle
 * and not a test: timings depend on the machine and on what else it is running.
 */
import { ParticleBatch, pushBatch, type BatchFieldModel, type LossBoundary } from './batch.ts'
import { ALPHA_MASS, ELEMENTARY_CHARGE, KEV, MEV, PROTON_MASS } from './constants.ts'

type Case = { name: string; field: BatchFieldModel; boundary: LossBoundary; mass: number; charge: number; energy: number; bMax: number }

const ITER_LIKE = { R0: 6.2, a: 2.0, B0: 5.3, q0: 1, qa: 3 }
const cases: Array<Case> = [
  {
    name: 'uniform B',
    field: { kind: 'uniform', ex: 0, ey: 0, ez: 0, bx: 0, by: 0, bz: 0.2 },
    boundary: { kind: 'none' },
    mass: PROTON_MASS,
    charge: ELEMENTARY_CHARGE,
    energy: 1 * KEV,
    bMax: 0.2,
  },
  {
    name: 'mirror + loss test',
    field: { kind: 'mirror', B0: 0.1, mirrorRatio: 4, halfLength: 1 },
    boundary: { kind: 'mirror-ends', halfLength: 1e9 },
    mass: PROTON_MASS,
    charge: ELEMENTARY_CHARGE,
    energy: 1 * KEV,
    bMax: 0.4,
  },
  {
    name: 'toroidal only',
    field: { kind: 'toroidal', R0: 6.2, B0: 5.3 },
    boundary: { kind: 'none' },
    mass: ALPHA_MASS,
    charge: 2 * ELEMENTARY_CHARGE,
    energy: 3.5 * MEV,
    bMax: 7.82,
  },
  {
    name: 'tokamak',
    field: { kind: 'tokamak', ...ITER_LIKE },
    boundary: { kind: 'none' },
    mass: ALPHA_MASS,
    charge: 2 * ELEMENTARY_CHARGE,
    energy: 3.5 * MEV,
    bMax: 7.82,
  },
  {
    name: 'tokamak + wall test',
    field: { kind: 'tokamak', ...ITER_LIKE },
    boundary: { kind: 'torus-wall', R0: 6.2, a: 1e9 },
    mass: ALPHA_MASS,
    charge: 2 * ELEMENTARY_CHARGE,
    energy: 3.5 * MEV,
    bMax: 7.82,
  },
]

function fill(batch: ParticleBatch, c: Case, n: number) {
  batch.clear()
  const v = Math.sqrt((2 * c.energy) / c.mass)
  const qm = c.charge / c.mass
  const torus = c.field.kind === 'toroidal' || c.field.kind === 'tokamak'
  for (let i = 0; i < n; i++) {
    const r = 1.5 * Math.sqrt((i + 0.5) / n)
    const angle = i * 2.399963
    const x = torus ? 6.2 + r * Math.cos(angle) : 0.01 * Math.cos(angle)
    const z = torus ? r * Math.sin(angle) : 0.2 * Math.sin(angle)
    batch.add(x, 0, z, 0.6 * v * Math.cos(i), 0.6 * v * Math.sin(i), 0.53 * v, qm)
  }
  return (2 * Math.PI) / (Math.abs(qm) * c.bMax) / 40
}

function measure(c: Case, n: number, steps: number) {
  const batch = new ParticleBatch(n)
  const dt = fill(batch, c, n)
  // Warm up the JIT on this exact loop, then refill so every run starts alike.
  pushBatch(batch, c.field, dt, Math.max(10, Math.floor(steps / 20)), 0, c.boundary)
  fill(batch, c, n)
  const started = performance.now()
  const work = pushBatch(batch, c.field, dt, steps, 0, c.boundary)
  const ms = performance.now() - started
  return { case: c.name, particles: n, steps, ms: Math.round(ms), millionStepsPerSecond: Math.round(work / ms / 100) / 10 }
}

const results = []
for (const c of cases) {
  for (const [n, steps] of [
    [1_000, 20_000],
    [10_000, 2_000],
  ]) {
    results.push(measure(c, n, steps))
  }
}

if (process.argv.includes('--json')) console.log(JSON.stringify({ node: process.version, results }, null, 2))
else {
  console.log(`node ${process.version}`)
  for (const r of results) {
    console.log(`${r.case.padEnd(22)} N=${String(r.particles).padStart(6)} steps=${String(r.steps).padStart(6)}  ${String(r.ms).padStart(6)} ms  ${r.millionStepsPerSecond} M particle-steps/s`)
  }
}
