import { actionToTarget, pdTorque } from './control'
import { rollPitchYaw, wrapAngle, yawOf } from './frames'
import {
  CMD_INIT,
  CONTROL_DECIMATION,
  DEFAULT_ANGLES,
  HEADING_GAIN,
  HEADING_YAW_RATE_LIMIT,
  NUM_ACTIONS,
  NUM_OBS,
  POLICY_DT,
  SIMULATION_DT,
  TRAINING_MAX_PITCH,
  TRAINING_MAX_ROLL,
} from './g1-deploy'
import { buildObservation, gaitPhase } from './observation'
import { compileG1, type G1Ids, type MjData, type MjModel, type Mujoco, type PhysicsSources } from './physics'
import { LstmPolicy } from './policy'
import type { FootContact, Telemetry } from './telemetry'

/** Below this pelvis height the robot counts as down (ours; standing height is about 0.78 m). */
export const FALLEN_PELVIS_HEIGHT = 0.45
/** Mouse drag: horizontal spring from the grabbed point to the cursor, N/m and cap N. */
export const DRAG_STIFFNESS = 600
export const DRAG_MAX_FORCE = 300

export type PushDirection = 'left' | 'right' | 'forward' | 'back'

export type DragState = {
  body: number
  /** Grabbed point in the body frame. */
  local: [number, number, number]
  /** Where the cursor is, world. The spring is horizontal: z is ignored. */
  target: [number, number, number]
}

type Push = { start: number; end: number; fx: number; fy: number }

export type SimStats = {
  physicsSteps: number
  policyCalls: number
  physicsMicros: number
  policyMicros: number
  /** Steps dropped because a frame asked for more than the per-frame cap. */
  droppedSteps: number
  falls: number
}

const now = () => (typeof performance === 'undefined' ? Date.now() : performance.now())

/**
 * The deploy_mujoco.py loop (lines 79-122) as a class, plus the inputs a person can add:
 * a push on the pelvis, a mouse drag on any body, and a heading hold that turns a turn-rate
 * command into the heading-error command the policy was trained with (legged_robot.py:290).
 */
export class HumanoidSim {
  readonly model: MjModel
  readonly data: MjData
  readonly ids: G1Ids
  /** What the user asked for: forward and sideways speed (m/s), turn rate (rad/s). */
  readonly userCommand = Float64Array.from(CMD_INIT)
  /** What the network is given. float32, like the numpy array in deploy_mujoco.py:62. */
  readonly command = Float32Array.from(CMD_INIT)
  /** Turn a turn-rate command into a heading target; off = feed the command through unchanged. */
  headingHold = true
  headingTarget = 0
  stepCounter = 0
  policySteps = 0
  /** Last network output (deploy_mujoco.py:65, 120). */
  readonly action = new Float32Array(NUM_ACTIONS)
  /** PD targets (deploy_mujoco.py:66, 122). */
  readonly target = Float32Array.from(DEFAULT_ANGLES)
  readonly obs = new Float32Array(NUM_OBS)
  fellAt: number | null = null
  drag: DragState | null = null
  readonly dragForce = new Float64Array(3)
  readonly pushForce = new Float64Array(3)
  private push: Push | null = null
  /** The most recent push, kept after it ends so the view can fade its arrow. */
  lastPush: { fx: number; fy: number; startTime: number; endTime: number } | null = null
  private carry = 0
  private readonly rpy = new Float64Array(3)
  private readonly contactBuffer: InstanceType<Mujoco['DoubleBuffer']>
  readonly stats: SimStats = { physicsSteps: 0, policyCalls: 0, physicsMicros: 0, policyMicros: 0, droppedSteps: 0, falls: 0 }

  constructor(
    readonly mujoco: Mujoco,
    sources: PhysicsSources,
    readonly policy: LstmPolicy,
  ) {
    const physics = compileG1(mujoco, sources)
    this.model = physics.model
    this.data = physics.data
    this.ids = physics.ids
    this.contactBuffer = new mujoco.DoubleBuffer(6)
    this.reset()
  }

  /** Back to the XML pose (pelvis 0.793 m, joints at zero), deploy_mujoco.py:64-73. */
  reset() {
    this.mujoco.mj_resetData(this.model, this.data)
    this.mujoco.mj_forward(this.model, this.data)
    this.policy.reset()
    this.action.fill(0)
    this.target.set(DEFAULT_ANGLES)
    this.obs.fill(0)
    this.stepCounter = 0
    this.policySteps = 0
    this.fellAt = null
    this.push = null
    this.lastPush = null
    this.drag = null
    this.carry = 0
    this.headingTarget = 0
    this.command.set(this.userCommand)
    this.pushForce.fill(0)
    this.dragForce.fill(0)
  }

  get time() {
    return this.stepCounter * SIMULATION_DT
  }

  get heading() {
    const q = this.data.qpos
    return yawOf(q[3], q[4], q[5], q[6])
  }

  setCommand(vx: number, vy: number, wz: number) {
    this.userCommand[0] = vx
    this.userCommand[1] = vy
    this.userCommand[2] = wz
  }

  /** Push the pelvis centre of mass with a horizontal world-frame force for `seconds`. */
  pushWorld(fx: number, fy: number, seconds: number) {
    const steps = Math.max(1, Math.round(seconds / SIMULATION_DT))
    this.push = { start: this.stepCounter, end: this.stepCounter + steps, fx, fy }
    this.lastPush = { fx, fy, startTime: this.time, endTime: this.time + steps * SIMULATION_DT }
  }

  /** Push relative to where the robot faces: `left` pushes it toward its own left. */
  pushRelative(direction: PushDirection, newtons: number, seconds: number) {
    const yaw = this.heading
    const angle = yaw + { forward: 0, left: Math.PI / 2, back: Math.PI, right: -Math.PI / 2 }[direction]
    this.pushWorld(newtons * Math.cos(angle), newtons * Math.sin(angle), seconds)
  }

  get pushActive() {
    return this.push !== null && this.stepCounter < this.push.end
  }

  /** One 2 ms physics step; every 10th also runs the network (deploy_mujoco.py:83-122). */
  step() {
    const { mujoco, model } = this
    this.applyExternalForces()
    pdTorque(this.target, this.data.qpos, this.data.qvel, this.data.ctrl)
    mujoco.mj_step(model, this.data)
    this.stepCounter += 1
    if (this.stepCounter % CONTROL_DECIMATION === 0) this.policyStep()
  }

  /**
   * Advance by `seconds` of simulated time in whole 2 ms steps, carrying the remainder.
   * At most `maxSteps` per call so a slow frame cannot snowball; the rest is dropped.
   */
  advance(seconds: number, maxSteps = 50) {
    const want = Math.max(0, seconds) / SIMULATION_DT + this.carry
    let steps = Math.floor(want)
    this.carry = want - steps
    if (steps > maxSteps) {
      this.stats.droppedSteps += steps - maxSteps
      steps = maxSteps
      this.carry = 0
    }
    const started = now()
    const policyBefore = this.stats.policyMicros
    for (let i = 0; i < steps; i++) this.step()
    const elapsed = (now() - started) * 1000
    this.stats.physicsMicros += elapsed - (this.stats.policyMicros - policyBefore)
    this.stats.physicsSteps += steps
    return steps
  }

  private policyStep() {
    const qpos = this.data.qpos
    const qvel = this.data.qvel
    this.command[0] = this.userCommand[0]
    this.command[1] = this.userCommand[1]
    if (this.headingHold) {
      this.headingTarget = wrapAngle(this.headingTarget + this.userCommand[2] * POLICY_DT)
      const error = wrapAngle(this.headingTarget - yawOf(qpos[3], qpos[4], qpos[5], qpos[6]))
      this.command[2] = Math.max(-HEADING_YAW_RATE_LIMIT, Math.min(HEADING_YAW_RATE_LIMIT, this.userCommand[2] + HEADING_GAIN * error))
    } else {
      this.command[2] = this.userCommand[2]
    }
    buildObservation({ qpos, qvel, command: this.command, lastAction: this.action, stepCounter: this.stepCounter }, this.obs)
    const started = now()
    const out = this.policy.step(this.obs)
    this.stats.policyMicros += (now() - started) * 1000
    this.stats.policyCalls += 1
    this.action.set(out)
    actionToTarget(this.action, this.target)
    this.policySteps += 1
    this.checkFall(qpos)
  }

  private checkFall(qpos: ArrayLike<number>) {
    rollPitchYaw(qpos[3], qpos[4], qpos[5], qpos[6], this.rpy)
    const down = Math.abs(this.rpy[0]) > TRAINING_MAX_ROLL || Math.abs(this.rpy[1]) > TRAINING_MAX_PITCH || qpos[2] < FALLEN_PELVIS_HEIGHT
    if (down && this.fellAt === null) {
      this.fellAt = this.time
      this.stats.falls += 1
    }
  }

  get fallen() {
    return this.fellAt !== null
  }

  private applyExternalForces() {
    const xf = this.data.xfrc_applied
    const pelvis = 6 * this.ids.pelvis
    for (let k = 0; k < xf.length; k++) xf[k] = 0
    this.pushForce.fill(0)
    const push = this.push
    if (push && this.stepCounter >= push.start && this.stepCounter < push.end) {
      xf[pelvis] = push.fx
      xf[pelvis + 1] = push.fy
      this.pushForce[0] = push.fx
      this.pushForce[1] = push.fy
    } else if (push && this.stepCounter >= push.end) {
      this.push = null
    }
    this.dragForce.fill(0)
    const drag = this.drag
    if (!drag) return
    const b = drag.body
    const xpos = this.data.xpos, xmat = this.data.xmat, xipos = this.data.xipos
    const [lx, ly, lz] = drag.local
    const p0 = xpos[3 * b] + xmat[9 * b] * lx + xmat[9 * b + 1] * ly + xmat[9 * b + 2] * lz
    const p1 = xpos[3 * b + 1] + xmat[9 * b + 3] * lx + xmat[9 * b + 4] * ly + xmat[9 * b + 5] * lz
    const p2 = xpos[3 * b + 2] + xmat[9 * b + 6] * lx + xmat[9 * b + 7] * ly + xmat[9 * b + 8] * lz
    let fx = DRAG_STIFFNESS * (drag.target[0] - p0)
    let fy = DRAG_STIFFNESS * (drag.target[1] - p1)
    const magnitude = Math.hypot(fx, fy)
    if (magnitude > DRAG_MAX_FORCE) {
      fx *= DRAG_MAX_FORCE / magnitude
      fy *= DRAG_MAX_FORCE / magnitude
    }
    // xfrc_applied acts at the body centre of mass; add the moment of the off-centre grab.
    const rx = p0 - xipos[3 * b], ry = p1 - xipos[3 * b + 1], rz = p2 - xipos[3 * b + 2]
    xf[6 * b] += fx
    xf[6 * b + 1] += fy
    xf[6 * b + 3] += -rz * fy
    xf[6 * b + 4] += rz * fx
    xf[6 * b + 5] += rx * fy - ry * fx
    this.dragForce[0] = fx
    this.dragForce[1] = fy
  }

  /** Fill the see-through telemetry. Cheap enough for every frame. */
  readTelemetry(t: Telemetry) {
    const { mujoco, model, data, ids } = this
    const qpos = data.qpos, qvel = data.qvel, ctrl = data.ctrl, qfrc = data.qfrc_actuator
    t.time = this.time
    t.stepCounter = this.stepCounter
    t.policySteps = this.policySteps
    t.phase = gaitPhase(this.stepCounter)
    t.userCommand.set(this.userCommand)
    t.command.set(this.command)
    for (let k = 0; k < 3; k++) {
      t.pelvisPosition[k] = qpos[k]
      t.pelvisVelocity[k] = qvel[k]
      t.pelvisAngularVelocity[k] = qvel[3 + k]
      t.gravityInPelvis[k] = this.obs[3 + k]
    }
    for (let k = 0; k < 4; k++) t.pelvisQuaternion[k] = qpos[3 + k]
    rollPitchYaw(qpos[3], qpos[4], qpos[5], qpos[6], t.rollPitchYaw)
    const com = data.subtree_com
    for (let k = 0; k < 3; k++) t.centerOfMass[k] = com[3 * ids.pelvis + k]
    for (let j = 0; j < NUM_ACTIONS; j++) {
      t.jointAngle[j] = qpos[7 + j]
      t.jointVelocity[j] = qvel[6 + j]
      t.jointTorqueCommand[j] = ctrl[j]
      t.jointTorque[j] = qfrc[ids.dofs[j]]
    }
    t.jointTarget.set(this.target)
    t.observation.set(this.obs)
    t.action.set(this.action)
    t.hidden.set(this.policy.hidden)
    t.lstmH.set(this.policy.h)
    t.lstmC.set(this.policy.c)
    // cfrc_ext needs the post-constraint pass; it only fills outputs and does not change the next step.
    mujoco.mj_rnePostConstraint(model, data)
    const ext = data.cfrc_ext
    for (let f = 0; f < 2; f++) {
      const b = ids.feet[f]
      for (let k = 0; k < 3; k++) t.footForce[f][k] = ext[6 * b + 3 + k]
    }
    t.pushForce.set(this.pushForce)
    t.lastPushEnd = this.lastPush ? this.lastPush.endTime : null
    t.dragForce.set(this.dragForce)
    t.fallen = this.fallen
    t.fellAt = this.fellAt
    return t
  }

  /** Every foot-floor contact with its point and force, world frame (allocates; for drawing arrows). */
  readFootContacts(): Array<FootContact> {
    const { mujoco, model, data, ids } = this
    const out: Array<FootContact> = []
    const ncon = data.ncon
    if (ncon === 0) return out
    const contacts = data.contact
    try {
      for (let i = 0; i < ncon; i++) {
        const c = contacts.get(i)
        if (!c) continue
        try {
          const b1 = model.geom_bodyid[c.geom1] as number, b2 = model.geom_bodyid[c.geom2] as number
          const onLeft = b1 === ids.feet[0] || b2 === ids.feet[0]
          if (!onLeft && b1 !== ids.feet[1] && b2 !== ids.feet[1]) continue
          const foot: 0 | 1 = onLeft ? 0 : 1
          mujoco.mj_contactForce(model, data, i, this.contactBuffer)
          const f = this.contactBuffer.GetView() as Float64Array
          const fr = c.frame as ArrayLike<number>
          // Contact frame rows: normal, tangent 1, tangent 2. The force acts on geom2 along +normal.
          const sign = b2 === ids.feet[foot] ? 1 : -1
          const world: [number, number, number] = [0, 1, 2].map((a) => sign * (f[0] * fr[a] + f[1] * fr[3 + a] + f[2] * fr[6 + a])) as [number, number, number]
          const pos = c.pos as ArrayLike<number>
          out.push({ foot, position: [pos[0], pos[1], pos[2]], force: world })
        } finally {
          c.delete()
        }
      }
    } finally {
      contacts.delete()
    }
    return out
  }

  dispose() {
    this.contactBuffer.delete()
    this.data.delete()
    this.model.delete()
  }
}
