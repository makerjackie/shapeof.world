/**
 * Deploy-time constants of the unitree_rl_gym G1 walking policy, copied verbatim.
 *
 * Repository: https://github.com/unitreerobotics/unitree_rl_gym (BSD-3-Clause,
 * Copyright (c) 2016-2023 HangZhou YuShu TECHNOLOGY CO.,LTD. ("Unitree Robotics")).
 * Every value cites `file:line` at the pinned commit below. The browser loop must
 * behave exactly like `deploy/deploy_mujoco/deploy_mujoco.py`; tests hold it to the
 * native run recorded in `assets/sim-reference.json`.
 */

export const UPSTREAM_REPOSITORY = 'https://github.com/unitreerobotics/unitree_rl_gym'
export const UPSTREAM_COMMIT = '276801e46c5d433564f24658bac64f254b7d2d4b'

/** Physics step, s. deploy/deploy_mujoco/configs/g1.yaml:8 (`simulation_dt`). */
export const SIMULATION_DT = 0.002
/** Physics steps per policy step. g1.yaml:10 (`control_decimation`); g1.yaml:9 says 0.02 s, 50 Hz. */
export const CONTROL_DECIMATION = 10
/** Policy period, s: 10 x 2 ms = 20 ms, 50 Hz. Training used 4 x 5 ms (g1_config.py:57, legged_robot_config.py:155). */
export const POLICY_DT = SIMULATION_DT * CONTROL_DECIMATION

/** g1.yaml:23 (`num_actions`). */
export const NUM_ACTIONS = 12
/** g1.yaml:24 (`num_obs`); layout in observation.ts. */
export const NUM_OBS = 47

/**
 * Joint and actuator order: resources/robots/g1_description/g1_12dof.xml:153-164.
 * Left leg then right leg; hip pitch, hip roll, hip yaw, knee, ankle pitch, ankle roll.
 */
export const JOINT_NAMES = [
  'left_hip_pitch_joint',
  'left_hip_roll_joint',
  'left_hip_yaw_joint',
  'left_knee_joint',
  'left_ankle_pitch_joint',
  'left_ankle_roll_joint',
  'right_hip_pitch_joint',
  'right_hip_roll_joint',
  'right_hip_yaw_joint',
  'right_knee_joint',
  'right_ankle_pitch_joint',
  'right_ankle_roll_joint',
] as const
export type JointName = (typeof JOINT_NAMES)[number]

/** PD stiffness, N·m/rad. g1.yaml:12 (`kps`); training values g1_config.py:42-47. */
export const KPS: ReadonlyArray<number> = [100, 100, 100, 150, 40, 40, 100, 100, 100, 150, 40, 40]
/** PD damping, N·m·s/rad. g1.yaml:13 (`kds`); training values g1_config.py:48-53. */
export const KDS: ReadonlyArray<number> = [2, 2, 2, 4, 2, 2, 2, 2, 2, 4, 2, 2]
/**
 * Joint targets for a zero action, rad. g1.yaml:15-16 (`default_angles`);
 * training values g1_config.py:6-20.
 */
export const DEFAULT_ANGLES: ReadonlyArray<number> = [-0.1, 0, 0, 0.3, -0.2, 0, -0.1, 0, 0, 0.3, -0.2, 0]
/**
 * Joint torque limits, N·m: `actuatorfrcrange` in g1_12dof.xml:74, 79, 84, 89, 94, 99 (left leg)
 * and 113, 118, 123, 128, 133, 138 (right leg). MuJoCo clamps the applied joint torque to these.
 */
export const TORQUE_LIMITS: ReadonlyArray<number> = [88, 139, 88, 139, 50, 50, 88, 139, 88, 139, 50, 50]

/** Body-frame angular velocity scale. g1.yaml:18 (`ang_vel_scale`); legged_robot_config.py:130. */
export const ANG_VEL_SCALE = 0.25
/** g1.yaml:19 (`dof_pos_scale`); legged_robot_config.py:131. */
export const DOF_POS_SCALE = 1.0
/** g1.yaml:20 (`dof_vel_scale`); legged_robot_config.py:132. */
export const DOF_VEL_SCALE = 0.05
/** Target = action x 0.25 + default angle. g1.yaml:21 (`action_scale`); g1_config.py:54-55. */
export const ACTION_SCALE = 0.25
/** Command scales (vx, vy, yaw rate). g1.yaml:22 (`cmd_scale`); legged_robot.py:458 (lin_vel, lin_vel, ang_vel). */
export const CMD_SCALE: ReadonlyArray<number> = [2.0, 2.0, 0.25]
/** Initial command, m/s, m/s, rad/s. g1.yaml:26 (`cmd_init`). */
export const CMD_INIT: ReadonlyArray<number> = [0.5, 0, 0]
/** Gait clock period, s. Hard-coded in deploy_mujoco.py:105, not in the yaml; training: g1_env.py:58. */
export const GAIT_PERIOD = 0.8

/** Command ranges the policy was trained on: legged_robot_config.py:46-48 (lin_vel_x, lin_vel_y, ang_vel_yaw). */
export const TRAINING_COMMAND_RANGE = { vx: [-1, 1], vy: [-1, 1], wz: [-1, 1] } as const
/** Command limits used on the real robot: deploy/deploy_real/configs/g1.yaml:42 (`max_cmd`). */
export const REAL_ROBOT_MAX_COMMAND: ReadonlyArray<number> = [0.8, 0.5, 1.57]
/**
 * Training turned a target heading into a yaw-rate command:
 * wz = clip(0.5 x wrap(heading_target - heading), -1, 1). legged_robot.py:287-290.
 */
export const HEADING_GAIN = 0.5
export const HEADING_YAW_RATE_LIMIT = 1.0

/**
 * Training pushes: every 5 s the pelvis horizontal velocity is set to a random value
 * within +/-1.5 m/s. g1_config.py:33-35 (`push_robots`, `push_interval_s`, `max_push_vel_xy`).
 */
export const TRAINING_PUSH_INTERVAL_S = 5
export const TRAINING_MAX_PUSH_SPEED = 1.5

/** Training termination: |pitch| > 1.0 rad or |roll| > 0.8 rad. legged_robot.py:122. */
export const TRAINING_MAX_PITCH = 1.0
export const TRAINING_MAX_ROLL = 0.8
