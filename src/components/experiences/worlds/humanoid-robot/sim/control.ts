import { ACTION_SCALE, DEFAULT_ANGLES, KDS, KPS, NUM_ACTIONS, TORQUE_LIMITS } from './g1-deploy'

const DEFAULT_F32 = Float32Array.from(DEFAULT_ANGLES)

/**
 * Network output to joint targets: target = action x 0.25 + default angle.
 * deploy_mujoco.py:122. Stored as float32 because numpy keeps it float32 there.
 */
export function actionToTarget(action: ArrayLike<number>, out: Float32Array = new Float32Array(NUM_ACTIONS)) {
  for (let j = 0; j < NUM_ACTIONS; j++) out[j] = action[j] * ACTION_SCALE + DEFAULT_F32[j]
  return out
}

/**
 * PD torque for every joint, written into `out` (MuJoCo ctrl):
 * tau = (target - q) x kp + (0 - dq) x kd. deploy_mujoco.py:26-28, called at :84 with a zero
 * target velocity. `qpos` and `qvel` are the full MuJoCo vectors (joints start at 7 and 6).
 * MuJoCo then clamps the applied torque to the joint's actuatorfrcrange (TORQUE_LIMITS).
 */
export function pdTorque(
  target: ArrayLike<number>,
  qpos: ArrayLike<number>,
  qvel: ArrayLike<number>,
  out: { [index: number]: number; length: number },
) {
  for (let j = 0; j < NUM_ACTIONS; j++) {
    out[j] = (target[j] - qpos[7 + j]) * KPS[j] + (0 - qvel[6 + j]) * KDS[j]
  }
  return out
}

/** The torque MuJoCo actually applies to joint j for a commanded value. */
export function clampTorque(j: number, torque: number) {
  const limit = TORQUE_LIMITS[j]
  return Math.max(-limit, Math.min(limit, torque))
}
