import type { MainModule, MjData, MjModel } from '@mujoco/mujoco'

import { JOINT_NAMES, NUM_ACTIONS, SIMULATION_DT, TORQUE_LIMITS } from './g1-deploy'

export type Mujoco = MainModule
export type { MjData, MjModel }

/** File names inside MuJoCo's virtual file system; scene.physics.xml includes the robot. */
export const SCENE_FILE = 'scene.physics.xml'
export const ROBOT_FILE = 'g1_12dof.physics.xml'

export type PhysicsSources = { scene: string; robot: string }

export type G1Ids = {
  pelvis: number
  /** Left and right ankle roll links: the feet. */
  feet: [number, number]
  /** Joint id of each actuator, in JOINT_NAMES order. */
  joints: Array<number>
  /** dof address of each actuated joint (qvel index). */
  dofs: Array<number>
}

export type G1Physics = { model: MjModel; data: MjData; ids: G1Ids }

/**
 * Compile the physics-only G1 (assets/g1_12dof.physics.xml + scene.physics.xml) and check that it
 * is the model the deploy constants describe: 12 motors in JOINT_NAMES order, torque limits as listed.
 */
export function compileG1(mujoco: Mujoco, sources: PhysicsSources): G1Physics {
  const vfs = new mujoco.MjVFS()
  const encoder = new TextEncoder()
  let model: MjModel
  try {
    vfs.addBuffer(SCENE_FILE, encoder.encode(sources.scene))
    vfs.addBuffer(ROBOT_FILE, encoder.encode(sources.robot))
    model = mujoco.MjModel.from_xml_path(SCENE_FILE, vfs)
  } finally {
    vfs.delete()
  }
  // deploy_mujoco.py:74 sets the step after loading; the XML keeps MuJoCo's default.
  model.opt.timestep = SIMULATION_DT
  const data = new mujoco.MjData(model)
  const body = mujoco.mjtObj.mjOBJ_BODY.value
  const actuator = mujoco.mjtObj.mjOBJ_ACTUATOR.value
  const id = (type: number, name: string) => {
    const value = mujoco.mj_name2id(model, type, name)
    if (value < 0) throw new Error(`G1 model has no ${name}`)
    return value
  }
  if (model.nu !== NUM_ACTIONS) throw new Error(`G1 model has ${model.nu} actuators, expected ${NUM_ACTIONS}`)
  const joints: Array<number> = []
  const dofs: Array<number> = []
  for (let i = 0; i < NUM_ACTIONS; i++) {
    const name = mujoco.mj_id2name(model, actuator, i)
    if (name !== JOINT_NAMES[i]) throw new Error(`actuator ${i} is ${name}, expected ${JOINT_NAMES[i]}`)
    const joint = model.actuator_trnid[2 * i] as number
    if (model.jnt_actfrcrange[2 * joint + 1] !== TORQUE_LIMITS[i]) throw new Error(`${name}: torque limit differs from TORQUE_LIMITS`)
    joints.push(joint)
    dofs.push(model.jnt_dofadr[joint] as number)
  }
  const ids: G1Ids = {
    pelvis: id(body, 'pelvis'),
    feet: [id(body, 'left_ankle_roll_link'), id(body, 'right_ankle_roll_link')],
    joints,
    dofs,
  }
  return { model, data, ids }
}

export function bodyId(mujoco: Mujoco, model: MjModel, name: string) {
  return mujoco.mj_name2id(model, mujoco.mjtObj.mjOBJ_BODY.value, name)
}
