import { describe, expect, it } from 'vitest'

import { actionToTarget, clampTorque, pdTorque } from './sim/control'
import * as deploy from './sim/g1-deploy'
import { buildObservation, gaitPhase, gravityOrientation, OBSERVATION_LAYOUT } from './sim/observation'

// A second, independent transcription of unitree_rl_gym deploy/deploy_mujoco/configs/g1.yaml
// (commit 276801e): lines 8, 10, 12, 13, 15-16, 18-24, 26.
const YAML = {
  simulation_dt: 0.002,
  control_decimation: 10,
  kps: [100, 100, 100, 150, 40, 40, 100, 100, 100, 150, 40, 40],
  kds: [2, 2, 2, 4, 2, 2, 2, 2, 2, 4, 2, 2],
  default_angles: [-0.1, 0.0, 0.0, 0.3, -0.2, 0.0, -0.1, 0.0, 0.0, 0.3, -0.2, 0.0],
  ang_vel_scale: 0.25,
  dof_pos_scale: 1.0,
  dof_vel_scale: 0.05,
  action_scale: 0.25,
  cmd_scale: [2.0, 2.0, 0.25],
  num_actions: 12,
  num_obs: 47,
  cmd_init: [0.5, 0, 0],
}

describe('deploy constants', () => {
  it('match g1.yaml', () => {
    expect(deploy.SIMULATION_DT).toBe(YAML.simulation_dt)
    expect(deploy.CONTROL_DECIMATION).toBe(YAML.control_decimation)
    expect([...deploy.KPS]).toEqual(YAML.kps)
    expect([...deploy.KDS]).toEqual(YAML.kds)
    expect([...deploy.DEFAULT_ANGLES]).toEqual(YAML.default_angles)
    expect(deploy.ANG_VEL_SCALE).toBe(YAML.ang_vel_scale)
    expect(deploy.DOF_POS_SCALE).toBe(YAML.dof_pos_scale)
    expect(deploy.DOF_VEL_SCALE).toBe(YAML.dof_vel_scale)
    expect(deploy.ACTION_SCALE).toBe(YAML.action_scale)
    expect([...deploy.CMD_SCALE]).toEqual(YAML.cmd_scale)
    expect(deploy.NUM_ACTIONS).toBe(YAML.num_actions)
    expect(deploy.NUM_OBS).toBe(YAML.num_obs)
    expect([...deploy.CMD_INIT]).toEqual(YAML.cmd_init)
  })

  it('run physics at 500 Hz and the network at 50 Hz', () => {
    expect(1 / deploy.SIMULATION_DT).toBeCloseTo(500, 9)
    expect(deploy.POLICY_DT).toBeCloseTo(0.02, 12)
    expect(1 / deploy.POLICY_DT).toBeCloseTo(50, 9)
    expect(deploy.GAIT_PERIOD).toBe(0.8) // deploy_mujoco.py:105
  })
})

describe('observation layout', () => {
  it('is 47 contiguous numbers in the deploy_mujoco.py order', () => {
    let offset = 0
    for (const block of OBSERVATION_LAYOUT) {
      expect(block.offset, block.key).toBe(offset)
      offset += block.size
    }
    expect(offset).toBe(47)
    expect(OBSERVATION_LAYOUT.map((block) => block.key)).toEqual([
      'angularVelocity', 'gravity', 'command', 'jointAngle', 'jointVelocity', 'lastAction', 'phase',
    ])
  })

  it('projects gravity into the pelvis frame like get_gravity_orientation', () => {
    const out = new Float64Array(3)
    expect([...gravityOrientation(1, 0, 0, 0, out)].map((v) => v + 0)).toEqual([0, 0, -1]) // + 0 folds -0
    const pitch = 0.3 // nose down about +y
    gravityOrientation(Math.cos(pitch / 2), 0, Math.sin(pitch / 2), 0, out)
    expect(out[0]).toBeCloseTo(Math.sin(pitch), 12)
    expect(out[1]).toBeCloseTo(0, 12)
    expect(out[2]).toBeCloseTo(-Math.cos(pitch), 12)
  })

  it('keeps the 0.8 s gait clock on the physics step counter', () => {
    expect(gaitPhase(0)).toBe(0)
    expect(gaitPhase(10)).toBeCloseTo(0.025, 12)
    expect(gaitPhase(200)).toBeCloseTo(0.5, 12)
    // Same float64 expression as Python: (counter * dt) % period / period.
    for (const counter of [7, 390, 401, 12345]) expect(gaitPhase(counter)).toBe(((counter * 0.002) % 0.8) / 0.8)
  })

  it('scales every block as deploy_mujoco.py does and stores float32', () => {
    const qpos = new Float64Array(19)
    const qvel = new Float64Array(18)
    qpos[3] = 1
    for (let j = 0; j < 12; j++) {
      qpos[7 + j] = 0.01 * (j + 1)
      qvel[6 + j] = 0.5 * (j - 6)
    }
    qvel[3] = 0.4
    qvel[4] = -0.8
    qvel[5] = 1.2
    const command = Float32Array.from([0.5, -0.2, 0.3])
    const lastAction = Float32Array.from({ length: 12 }, (_, j) => (j - 5) / 7)
    const obs = buildObservation({ qpos, qvel, command, lastAction, stepCounter: 100 })
    expect(obs).toBeInstanceOf(Float32Array)
    expect(obs.length).toBe(47)
    expect([...obs.subarray(0, 3)]).toEqual([0.1, -0.2, 0.3].map(Math.fround))
    expect([...obs.subarray(3, 6)].map((v) => v + 0)).toEqual([0, 0, -1])
    expect([...obs.subarray(6, 9)]).toEqual([0.5, -0.2, 0.3].map((v, k) => Math.fround(Math.fround(v) * [2, 2, 0.25][k])))
    for (let j = 0; j < 12; j++) {
      expect(obs[9 + j]).toBe(Math.fround(0.01 * (j + 1) - Math.fround(YAML.default_angles[j])))
      expect(obs[21 + j]).toBe(Math.fround(0.5 * (j - 6) * 0.05))
      expect(obs[33 + j]).toBe(lastAction[j])
    }
    const phase = ((100 * 0.002) % 0.8) / 0.8
    expect(obs[45]).toBe(Math.fround(Math.sin(2 * Math.PI * phase)))
    expect(obs[46]).toBe(Math.fround(Math.cos(2 * Math.PI * phase)))
  })
})

describe('action to PD target and torque', () => {
  it('turns a zero action into the default pose', () => {
    expect([...actionToTarget(new Float32Array(12))]).toEqual(YAML.default_angles.map(Math.fround))
  })

  it('scales the action by 0.25 around the default angle (deploy_mujoco.py:122)', () => {
    const action = new Float32Array(12)
    action[3] = 1 // left knee
    action[6] = -2 // right hip pitch
    const target = actionToTarget(action)
    expect(target[3]).toBe(Math.fround(0.25 + Math.fround(0.3)))
    expect(target[3]).toBeCloseTo(0.55, 6)
    expect(target[6]).toBeCloseTo(-0.6, 6)
  })

  it('computes tau = (target - q) kp - dq kd', () => {
    const target = actionToTarget(Float32Array.from({ length: 12 }, (_, j) => (j === 3 ? 1 : 0)))
    const qpos = new Float64Array(19)
    const qvel = new Float64Array(18)
    qpos.set(YAML.default_angles.map(Math.fround), 7)
    qpos[7 + 3] = 0.3
    const ctrl = new Float64Array(12)
    pdTorque(target, qpos, qvel, ctrl)
    expect(ctrl[3]).toBeCloseTo(150 * 0.25, 5) // knee: 37.5 N·m
    for (let j = 0; j < 12; j++) if (j !== 3) expect(ctrl[j]).toBeCloseTo(0, 6)
    qvel[6 + 3] = 1
    pdTorque(target, qpos, qvel, ctrl)
    expect(ctrl[3]).toBeCloseTo(37.5 - 4, 5)
  })

  it('clamps to the joint torque limits from g1_12dof.xml', () => {
    expect([...deploy.TORQUE_LIMITS]).toEqual([88, 139, 88, 139, 50, 50, 88, 139, 88, 139, 50, 50])
    expect(clampTorque(3, 500)).toBe(139)
    expect(clampTorque(4, -500)).toBe(-50)
    expect(clampTorque(0, 10)).toBe(10)
  })
})
