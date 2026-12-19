import {
  ANG_VEL_SCALE,
  CMD_SCALE,
  DEFAULT_ANGLES,
  DOF_POS_SCALE,
  DOF_VEL_SCALE,
  GAIT_PERIOD,
  NUM_ACTIONS,
  NUM_OBS,
  SIMULATION_DT,
} from './g1-deploy'

/**
 * The 47 numbers the network sees, in order. deploy_mujoco.py:111-117 writes them;
 * training builds the same vector in legged_gym/envs/g1/g1_env.py:73-81.
 * `scale` is what the raw quantity is multiplied by before it goes in.
 */
export const OBSERVATION_LAYOUT = [
  { key: 'angularVelocity', offset: 0, size: 3, unit: 'rad/s', scale: [ANG_VEL_SCALE], source: 'deploy_mujoco.py:98,103,111' },
  { key: 'gravity', offset: 3, size: 3, unit: '1', scale: [1], source: 'deploy_mujoco.py:11-23,102,112' },
  { key: 'command', offset: 6, size: 3, unit: 'm/s, m/s, rad/s', scale: CMD_SCALE, source: 'deploy_mujoco.py:113' },
  { key: 'jointAngle', offset: 9, size: NUM_ACTIONS, unit: 'rad, minus the default angle', scale: [DOF_POS_SCALE], source: 'deploy_mujoco.py:95,100,114' },
  { key: 'jointVelocity', offset: 21, size: NUM_ACTIONS, unit: 'rad/s', scale: [DOF_VEL_SCALE], source: 'deploy_mujoco.py:96,101,115' },
  { key: 'lastAction', offset: 33, size: NUM_ACTIONS, unit: '1', scale: [1], source: 'deploy_mujoco.py:116' },
  { key: 'phase', offset: 45, size: 2, unit: 'sin, cos', scale: [1], source: 'deploy_mujoco.py:105-109,117' },
] as const

export type ObservationKey = (typeof OBSERVATION_LAYOUT)[number]['key']

const DEFAULT_F32 = Float32Array.from(DEFAULT_ANGLES)

/**
 * Gravity direction in the pelvis frame from the pelvis quaternion (w, x, y, z).
 * deploy_mujoco.py:11-23, `get_gravity_orientation`.
 */
export function gravityOrientation(qw: number, qx: number, qy: number, qz: number, out: Float32Array | Float64Array, offset = 0) {
  out[offset] = 2 * (-qz * qx + qw * qy)
  out[offset + 1] = -2 * (qz * qy + qw * qx)
  out[offset + 2] = 1 - 2 * (qw * qw + qz * qz)
  return out
}

/**
 * Gait clock in [0, 1): (physics steps since reset x 2 ms) mod 0.8 s / 0.8 s.
 * deploy_mujoco.py:105-107. The counter has already been incremented for the step just taken.
 */
export function gaitPhase(stepCounter: number) {
  const count = stepCounter * SIMULATION_DT
  return (count % GAIT_PERIOD) / GAIT_PERIOD
}

export type ObservationInput = {
  /** MuJoCo qpos: 3 position, 4 quaternion (w, x, y, z), 12 joint angles. */
  qpos: ArrayLike<number>
  /** MuJoCo qvel: 3 linear, 3 angular (pelvis frame), 12 joint velocities. */
  qvel: ArrayLike<number>
  /** The command the network is given: vx, vy (m/s), yaw rate (rad/s). */
  command: ArrayLike<number>
  /** The previous network output, unscaled. */
  lastAction: ArrayLike<number>
  /** Physics steps since reset, after the current step. */
  stepCounter: number
}

/**
 * Fill `out` (float32, like the numpy buffer in deploy_mujoco.py:67) with the observation.
 * Mirrors deploy_mujoco.py:95-117 line for line.
 */
export function buildObservation(input: ObservationInput, out: Float32Array = new Float32Array(NUM_OBS)) {
  if (out.length !== NUM_OBS) throw new Error(`observation buffer must hold ${NUM_OBS} values`)
  const { qpos, qvel, command, lastAction } = input
  out[0] = qvel[3] * ANG_VEL_SCALE
  out[1] = qvel[4] * ANG_VEL_SCALE
  out[2] = qvel[5] * ANG_VEL_SCALE
  gravityOrientation(qpos[3], qpos[4], qpos[5], qpos[6], out, 3)
  out[6] = command[0] * CMD_SCALE[0]
  out[7] = command[1] * CMD_SCALE[1]
  out[8] = command[2] * CMD_SCALE[2]
  for (let j = 0; j < NUM_ACTIONS; j++) {
    out[9 + j] = (qpos[7 + j] - DEFAULT_F32[j]) * DOF_POS_SCALE
    out[9 + NUM_ACTIONS + j] = qvel[6 + j] * DOF_VEL_SCALE
    out[9 + 2 * NUM_ACTIONS + j] = lastAction[j]
  }
  const phase = gaitPhase(input.stepCounter)
  out[9 + 3 * NUM_ACTIONS] = Math.sin(2 * Math.PI * phase)
  out[9 + 3 * NUM_ACTIONS + 1] = Math.cos(2 * Math.PI * phase)
  return out
}
