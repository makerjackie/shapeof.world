import { NUM_ACTIONS, NUM_OBS, TORQUE_LIMITS } from './g1-deploy'
import { POLICY_SHAPE } from './policy'

/**
 * Everything the see-through layer can read, refreshed by HumanoidSim.readTelemetry().
 * Preallocated: read it every frame without creating garbage. MuJoCo frame (z up, metres).
 * Values are the model's, not measurements of a real robot.
 */
export type Telemetry = {
  /** Simulated time since reset, s. */
  time: number
  /** Physics steps since reset (2 ms each). */
  stepCounter: number
  /** Policy calls since reset (every 10th physics step). */
  policySteps: number
  /** Gait clock in [0, 1), period 0.8 s. */
  phase: number
  /** What the user asked for: forward, sideways (m/s), turn rate (rad/s). */
  userCommand: Float64Array
  /** What the network was given, after the heading hold. */
  command: Float32Array
  pelvisPosition: Float64Array
  /** w, x, y, z. */
  pelvisQuaternion: Float64Array
  /** Roll, pitch, yaw of the pelvis, rad. */
  rollPitchYaw: Float64Array
  /** Pelvis velocity in the world frame, m/s. */
  pelvisVelocity: Float64Array
  /** Pelvis angular velocity in the pelvis frame, rad/s (what the IMU gyro would read). */
  pelvisAngularVelocity: Float64Array
  /** Gravity direction in the pelvis frame (observation 3-5). */
  gravityInPelvis: Float32Array
  /** Whole-robot centre of mass, world. */
  centerOfMass: Float64Array
  /** Joint angles, rad, JOINT_NAMES order. */
  jointAngle: Float64Array
  /** Joint velocities, rad/s. */
  jointVelocity: Float64Array
  /** PD targets from the last policy step, rad. */
  jointTarget: Float32Array
  /** PD torque asked for, N·m (MuJoCo ctrl). */
  jointTorqueCommand: Float64Array
  /** Torque actually applied after the joint limit, N·m (qfrc_actuator). */
  jointTorque: Float64Array
  /** Joint torque limits, N·m. */
  torqueLimit: ReadonlyArray<number>
  /** The 47 network inputs of the last policy step. */
  observation: Float32Array
  /** The 12 network outputs of the last policy step (unscaled). */
  action: Float32Array
  /** The 32 ELU neurons of the last policy step. */
  hidden: Float64Array
  /** LSTM hidden and cell state (64 each). */
  lstmH: Float64Array
  lstmC: Float64Array
  /** Total ground force on each foot (left, right), world frame, N: x, y, z. */
  footForce: [Float64Array, Float64Array]
  /** Force currently pushed onto the pelvis by a push button, world, N. */
  pushForce: Float64Array
  /** Simulated time the last push ended, or null. */
  lastPushEnd: number | null
  /** Force currently applied by a mouse drag, world, N. */
  dragForce: Float64Array
  fallen: boolean
  /** Simulated time of the first fall since reset, or null. */
  fellAt: number | null
}

export function createTelemetry(): Telemetry {
  return {
    time: 0,
    stepCounter: 0,
    policySteps: 0,
    phase: 0,
    userCommand: new Float64Array(3),
    command: new Float32Array(3),
    pelvisPosition: new Float64Array(3),
    pelvisQuaternion: new Float64Array(4),
    rollPitchYaw: new Float64Array(3),
    pelvisVelocity: new Float64Array(3),
    pelvisAngularVelocity: new Float64Array(3),
    gravityInPelvis: new Float32Array(3),
    centerOfMass: new Float64Array(3),
    jointAngle: new Float64Array(NUM_ACTIONS),
    jointVelocity: new Float64Array(NUM_ACTIONS),
    jointTarget: new Float32Array(NUM_ACTIONS),
    jointTorqueCommand: new Float64Array(NUM_ACTIONS),
    jointTorque: new Float64Array(NUM_ACTIONS),
    torqueLimit: TORQUE_LIMITS,
    observation: new Float32Array(NUM_OBS),
    action: new Float32Array(NUM_ACTIONS),
    hidden: new Float64Array(POLICY_SHAPE.hidden),
    lstmH: new Float64Array(POLICY_SHAPE.lstm),
    lstmC: new Float64Array(POLICY_SHAPE.lstm),
    footForce: [new Float64Array(3), new Float64Array(3)],
    pushForce: new Float64Array(3),
    lastPushEnd: null,
    dragForce: new Float64Array(3),
    fallen: false,
    fellAt: null,
  }
}

/** One contact point of a foot with the floor, for drawing force arrows. */
export type FootContact = {
  foot: 0 | 1
  /** Contact point, world. */
  position: [number, number, number]
  /** Force of the floor on the foot, world, N. */
  force: [number, number, number]
}
