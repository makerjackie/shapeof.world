import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import loadMujoco from '@mujoco/mujoco'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import { CONTROL_DECIMATION, SIMULATION_DT, TORQUE_LIMITS } from './sim/g1-deploy'
import type { Mujoco } from './sim/physics'
import { LstmPolicy } from './sim/policy'
import { HumanoidSim } from './sim/simulation'
import { createTelemetry } from './sim/telemetry'

const assets = resolve(import.meta.dirname, 'assets')
const sources = {
  scene: readFileSync(resolve(assets, 'scene.physics.xml'), 'utf8'),
  robot: readFileSync(resolve(assets, 'g1_12dof.physics.xml'), 'utf8'),
}
const weights = readFileSync(resolve(assets, 'g1-policy.bin'))
type Checkpoint = { t: number; steps: number; qpos: Array<number> }
const native = JSON.parse(readFileSync(resolve(assets, 'sim-reference.json'), 'utf8')) as {
  mujoco: string
  walk: { cmd: Array<number>; checkpoints: Array<Checkpoint> }
  push: { cmd: Array<number>; startStep: number; steps: number; forceN: Array<number>; endSteps: number; qposEnd: Array<number> }
  stand: { endSteps: number; qposEnd: Array<number> }
}

/**
 * Browser engine (MuJoCo 4.2.0 WASM, plain-JS policy) against the native run (MuJoCo 4.2.0
 * Python, TorchScript policy) of the same deploy_mujoco.py loop. Float32 (torch) and float64 (JS)
 * policy arithmetic differ by ~1e-6; over seconds of walking that shows up well below a millimetre.
 */
const POSITION_TOLERANCE_M = 0.002

let mujoco: Mujoco
const makeSim = () => new HumanoidSim(mujoco, sources, LstmPolicy.fromBuffer(weights))

beforeAll(async () => {
  mujoco = await loadMujoco()
}, 60_000)

function runSteps(sim: HumanoidSim, steps: number) {
  for (let i = 0; i < steps; i++) sim.step()
}

describe('MuJoCo G1 in the browser engine', () => {
  it('compiles the physics-only model with the deploy step and the training mass', () => {
    const sim = makeSim()
    expect(native.mujoco).toBe('4.2.0')
    expect(sim.model.opt.timestep).toBe(SIMULATION_DT)
    expect(sim.model.nu).toBe(12)
    expect(sim.model.nmesh).toBe(0)
    expect(sim.model.body_subtreemass[0]).toBeCloseTo(32.1069, 4)
    expect(sim.data.qpos[2]).toBeCloseTo(0.793, 6)
    sim.dispose()
  })

  it('steps physics every 2 ms and runs the network on every 10th step', () => {
    const sim = makeSim()
    const calls: Array<number> = []
    const original = sim.policy.step.bind(sim.policy)
    vi.spyOn(sim.policy, 'step').mockImplementation((obs) => {
      calls.push(sim.stepCounter)
      return original(obs)
    })
    runSteps(sim, 95)
    expect(sim.data.time).toBeCloseTo(95 * SIMULATION_DT, 9)
    expect(calls).toEqual([10, 20, 30, 40, 50, 60, 70, 80, 90])
    expect(sim.policySteps).toBe(Math.floor(95 / CONTROL_DECIMATION))
    // advance() works in whole steps and carries the remainder.
    sim.advance(0.0155)
    expect(sim.stepCounter).toBe(102)
    sim.advance(0.0005)
    expect(sim.stepCounter).toBe(103)
    sim.dispose()
  })

  it('walks like the native deploy_mujoco.py run (pelvis within 2 mm at 1-4 s)', () => {
    const sim = makeSim()
    sim.headingHold = false // deploy_mujoco.py feeds the command straight through
    sim.setCommand(native.walk.cmd[0], native.walk.cmd[1], native.walk.cmd[2])
    sim.reset()
    for (const checkpoint of native.walk.checkpoints) {
      runSteps(sim, checkpoint.steps - sim.stepCounter)
      for (let k = 0; k < 3; k++) {
        expect(Math.abs(sim.data.qpos[k] - checkpoint.qpos[k]), `t=${checkpoint.t} axis ${k}`).toBeLessThan(POSITION_TOLERANCE_M)
      }
      for (let j = 0; j < 12; j++) expect(Math.abs(sim.data.qpos[7 + j] - checkpoint.qpos[7 + j])).toBeLessThan(0.01)
    }
    expect(sim.fallen).toBe(false)
    sim.dispose()
  })

  it('takes a 100 N, 0.2 s side push like the native run and stays up', () => {
    const sim = makeSim()
    sim.headingHold = false
    sim.setCommand(native.push.cmd[0], native.push.cmd[1], native.push.cmd[2])
    sim.reset()
    runSteps(sim, native.push.startStep)
    sim.pushWorld(native.push.forceN[0], native.push.forceN[1], native.push.steps * SIMULATION_DT)
    runSteps(sim, native.push.endSteps - native.push.startStep)
    for (let k = 0; k < 3; k++) expect(Math.abs(sim.data.qpos[k] - native.push.qposEnd[k])).toBeLessThan(POSITION_TOLERANCE_M)
    expect(native.push.qposEnd[1]).toBeGreaterThan(0.5) // it really was shoved sideways
    expect(sim.fallen).toBe(false)
    sim.dispose()
  })

  it('stands on its feet: ground force matches body weight, contacts agree with cfrc_ext', () => {
    const sim = makeSim()
    sim.setCommand(0, 0, 0)
    sim.reset()
    runSteps(sim, 1000)
    const telemetry = createTelemetry()
    let sum = 0
    let samples = 0
    for (let i = 0; i < 500; i++) {
      sim.step()
      sim.readTelemetry(telemetry)
      sum += telemetry.footForce[0][2] + telemetry.footForce[1][2]
      samples += 1
    }
    const weight = sim.model.body_subtreemass[0] * 9.81
    expect(sum / samples).toBeGreaterThan(weight * 0.95)
    expect(sum / samples).toBeLessThan(weight * 1.05)
    const contacts = sim.readFootContacts()
    expect(contacts.length).toBeGreaterThan(0)
    for (const foot of [0, 1] as const) {
      const z = contacts.filter((c) => c.foot === foot).reduce((total, c) => total + c.force[2], 0)
      expect(Math.abs(z - telemetry.footForce[foot][2])).toBeLessThan(1)
    }
    expect(Math.abs(sim.data.qpos[2] - native.stand.qposEnd[2])).toBeLessThan(0.05)
    sim.dispose()
  })

  it('reports applied joint torque clamped to the joint limits', () => {
    const sim = makeSim()
    sim.reset()
    sim.target.fill(3) // far outside every target: the PD asks for far more than the motors give
    sim.step()
    const telemetry = sim.readTelemetry(createTelemetry())
    for (let j = 0; j < 12; j++) {
      expect(Math.abs(telemetry.jointTorqueCommand[j])).toBeGreaterThan(TORQUE_LIMITS[j])
      expect(Math.abs(telemetry.jointTorque[j])).toBeLessThanOrEqual(TORQUE_LIMITS[j] + 1e-9)
      expect(Math.abs(telemetry.jointTorque[j])).toBeCloseTo(TORQUE_LIMITS[j], 6)
    }
    sim.dispose()
  })

  it('walks 10 s with the heading hold and keeps its heading', () => {
    const sim = makeSim()
    sim.setCommand(0.5, 0, 0)
    sim.reset()
    runSteps(sim, 5000)
    expect(sim.fallen).toBe(false)
    expect(Math.abs(sim.heading)).toBeLessThan(0.1)
    expect(sim.data.qpos[0]).toBeGreaterThan(3.5)
    sim.dispose()
  })

  it('is knocked over by a push far beyond training (400 N for 0.3 s)', () => {
    const sim = makeSim()
    sim.setCommand(0.5, 0, 0)
    sim.reset()
    runSteps(sim, 1000)
    sim.pushRelative('left', 400, 0.3)
    runSteps(sim, 1500)
    expect(sim.fallen).toBe(true)
    expect(sim.stats.falls).toBe(1)
    sim.dispose()
  })
})
