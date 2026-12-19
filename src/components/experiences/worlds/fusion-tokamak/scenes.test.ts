// @vitest-environment node
import { describe, expect, it } from 'vitest'

import {
  MAX_STEPS_PER_FRAME,
  PITCH_RANGE,
  SCENE_IDS,
  TIME_SCALE,
  Trail,
  advance,
  createSimulation,
  helixTheory,
  mirrorTheory,
  tokamakTheory,
  torusTheory,
  toScene,
} from './scenes'

/** Advance a simulation by `seconds` of wall time in 50 ms frames. */
function run(sim: ReturnType<typeof createSimulation>, seconds: number, relaunchAfter = Number.POSITIVE_INFINITY) {
  for (let t = 0; t < seconds - 1e-9; t += 0.05) advance(sim, 0.05, relaunchAfter)
}

describe('scene presets', () => {
  it('build every scene with particles, field lines and a camera', () => {
    for (const id of SCENE_IDS) {
      const sim = createSimulation(id, PITCH_RANGE[id].initial)
      expect(sim.particles.length, id).toBeGreaterThan(0)
      expect(sim.fieldLines.length, id).toBeGreaterThan(0)
      expect(sim.camera.maxDistance, id).toBeGreaterThan(Math.hypot(...sim.camera.eye))
    }
  })

  it('helix uses the textbook example: r = 2.61 cm at 90 degrees, 2.26 cm and 8.20 cm pitch at 60', () => {
    expect(helixTheory(90).radius).toBeCloseTo(2.61e-2, 4)
    expect(helixTheory(60).radius).toBeCloseTo(2.26e-2, 4)
    expect(helixTheory(60).pitchLength).toBeCloseTo(8.2e-2, 4)
    expect(helixTheory(60).period).toBeCloseTo(3.28e-7, 9)
    // One gyration takes 2.5 s on screen: slowed down 7.6 million times.
    expect(1 / TIME_SCALE.helix).toBeCloseTo(7.62e6, -4)
  })

  it('mirror: 45 degrees bounces, 20 degrees leaks (cone half-angle 30)', () => {
    expect(mirrorTheory(45).leaks).toBe(false)
    expect(mirrorTheory(20).leaks).toBe(true)
    const bounce = createSimulation('mirror', 45)
    run(bounce, 12)
    expect(bounce.particles[0].status).toBe('running')
    const leak = createSimulation('mirror', 20)
    run(leak, 6)
    expect(leak.particles[0].status).toBe('escaped')
  })

  it('torus: on screen the ion goes up and the electron goes down (three.js y is physics z)', () => {
    const sim = createSimulation('torus', PITCH_RANGE.torus.initial)
    run(sim, 3)
    const [ion, electron] = sim.particles
    expect(ion.species.chargeNumber).toBe(1)
    expect(electron.species.chargeNumber).toBe(-1)
    expect(ion.state[2]).toBeGreaterThan(0.02)
    expect(electron.state[2]).toBeLessThan(-0.02)
    const theory = torusTheory()
    expect(theory.ion).toBeCloseTo(-theory.electron, 6)
    // Both have run the same simulated time even though the electron takes far smaller steps.
    expect(Math.abs(ion.time - electron.time)).toBeLessThan(2 * ion.dt)
  })

  it('tokamak: pitch 0.3 is trapped with a 0.35 m banana, 0.8 passes; the guiding-centre trail fills in', () => {
    expect(tokamakTheory(0.3).trapped).toBe(true)
    expect(tokamakTheory(0.3).width).toBeCloseTo(0.352, 2)
    expect(tokamakTheory(0.8).trapped).toBe(false)
    const sim = createSimulation('tokamak', 0.3)
    run(sim, 4)
    expect(sim.particles[0].status).toBe('running')
    expect(sim.particles[0].centre?.trail.size).toBeGreaterThan(50)
  })

  it('caps the work per particle per frame (a long frame counts as 0.1 s)', () => {
    const sim = createSimulation('torus', PITCH_RANGE.torus.initial)
    advance(sim, 10)
    const electron = sim.particles[1]
    // 0.1 s would be 19,000 electron steps; the cap keeps it at MAX_STEPS_PER_FRAME.
    expect(Math.round(electron.time / electron.dt)).toBe(MAX_STEPS_PER_FRAME)
  })

  it('relaunches a lost particle after the pause, from t = 0', () => {
    const sim = createSimulation('mirror', 10)
    let escapedAt = -1
    for (let i = 0; i < 200 && escapedAt < 0; i++) {
      advance(sim, 0.05, 1.6)
      if (sim.particles[0].status === 'escaped') escapedAt = sim.particles[0].time
    }
    expect(escapedAt).toBeGreaterThan(0)
    for (let i = 0; i < 33; i++) advance(sim, 0.05, 1.6)
    expect(sim.particles[0].status).toBe('running')
    expect(sim.particles[0].time).toBeLessThan(escapedAt)
  })
})

describe('Trail', () => {
  it('keeps the newest points oldest-first and maps physics (x, y, z) to three.js (x, z, -y)', () => {
    const trail = new Trail(3)
    for (let i = 1; i <= 5; i++) trail.push(i, 10 * i, 100 * i)
    const target = new Float32Array(9)
    expect(trail.writeScene(target, 2)).toBe(3)
    expect(Array.from(target)).toEqual([6, 600, -60, 8, 800, -80, 10, 1000, -100])
    expect(toScene(1, 2, 3, 1)).toEqual([1, 3, -2])
    trail.shift(0, 0, -100)
    trail.writeScene(target, 1)
    expect(Array.from(target.slice(0, 3))).toEqual([3, 200, -30])
    trail.clear()
    expect(trail.size).toBe(0)
    expect(trail.distance2(0, 0, 0)).toBe(Number.POSITIVE_INFINITY)
  })
})
