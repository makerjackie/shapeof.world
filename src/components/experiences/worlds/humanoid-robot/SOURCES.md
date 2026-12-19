# 人形机器人 · 来源

状态：世界骨架（2026-12-20）。物理、模型、网络、推理已接通，画面是占位。第三方许可和改动见 `NOTICE.md`。

**说清楚这是什么**：依据宇树（Unitree）在 unitree_rl_gym 里公开的 G1 模型和预训练行走策略，在浏览器里用 MuJoCo 仿真。是开源示例策略在仿真里走路，不是真机录像，也不是 G1 出厂的运动控制程序（那是宇树另一套不公开的程序）。非宇树官方作品，未经宇树认可或背书。

## 一手资料

| 键 | 资料 | 用在哪 |
| --- | --- | --- |
| [RLG] | unitreerobotics/unitree_rl_gym，commit `276801e46c5d433564f24658bac64f254b7d2d4b`（2025-07-25），BSD-3-Clause。<https://github.com/unitreerobotics/unitree_rl_gym> | 机器人模型、预训练策略、部署配置和部署循环。下表逐项写到文件和行。 |
| [MJ] | MuJoCo 4.2.0，Google DeepMind，Apache-2.0。<https://github.com/google-deepmind/mujoco>；网页绑定 npm `@mujoco/mujoco` 4.2.0：<https://github.com/google-deepmind/mujoco/tree/4.2.0/wasm> | 物理引擎。官方说明写着绑定“仍在开发中”（wasm/README.md 开头），所以固定版本。 |
| [RSL] | leggedrobotics/rsl_rl v1.0.2，`rsl_rl/modules/actor_critic_recurrent.py`。<https://github.com/leggedrobotics/rsl_rl/blob/v1.0.2/rsl_rl/modules/actor_critic_recurrent.py> | 网络结构（LSTM 记忆层接全连接层）。只作结构参照，不用其代码。 |
| [LG] | Rudin, Hoeller, Reist, Hutter, *Learning to Walk in Minutes Using Massively Parallel Deep Reinforcement Learning*, CoRL 2021。<https://arxiv.org/abs/2109.11978> | unitree_rl_gym 基于的 legged_gym 训练框架。 |

## 控制回路：逐项对源码

文件都在 [RLG]。`sim/g1-deploy.ts` 里每个常数旁写着同样的出处；测试 `observation-model.test.ts` 再抄一遍对照。

| 量 | 值 | 出处 |
| --- | --- | --- |
| 物理步长 | 0.002 s（500 Hz） | `deploy/deploy_mujoco/configs/g1.yaml:8`；`deploy_mujoco.py:74` 载入后设置 |
| 网络多久算一次 | 每 10 个物理步，0.02 s（50 Hz） | `g1.yaml:9-10`；`deploy_mujoco.py:91` |
| 训练时 | 物理 0.005 s，每 4 步算一次网络，同样 50 Hz | `legged_gym/envs/base/legged_robot_config.py:155`；`legged_gym/envs/g1/g1_config.py:57` |
| 关节顺序 | 左腿后右腿；髋俯仰、髋滚转、髋偏航、膝、踝俯仰、踝滚转 | `resources/robots/g1_description/g1_12dof.xml:153-164` |
| PD 刚度 kp | 100, 100, 100, 150, 40, 40（左右相同），N·m/rad | `g1.yaml:12`；训练值 `g1_config.py:42-47` |
| PD 阻尼 kd | 2, 2, 2, 4, 2, 2，N·m·s/rad | `g1.yaml:13`；训练值 `g1_config.py:48-53` |
| PD 公式 | 力矩 =（目标角 − 关节角）× kp +（0 − 关节角速度）× kd，每个物理步算一次 | `deploy_mujoco.py:26-28, 84-85` |
| 力矩上限 | 髋俯仰 88、髋滚转 139、髋偏航 88、膝 139、踝 50、50 N·m（MuJoCo 按它截断） | `g1_12dof.xml:74, 79, 84, 89, 94, 99, 113, 118, 123, 128, 133, 138`（`actuatorfrcrange`） |
| 默认角（动作为 0 时的目标） | 髋俯仰 −0.1、膝 0.3、踝俯仰 −0.2 rad，其余 0 | `g1.yaml:15-16`；`g1_config.py:6-20` |
| 动作换算 | 目标角 = 网络输出 × 0.25 + 默认角 | `g1.yaml:21`；`deploy_mujoco.py:122`；`g1_config.py:54-55` |
| 观测 0-2 | 骨盆角速度（骨盆坐标）× 0.25 | `g1.yaml:18`；`deploy_mujoco.py:98, 103, 111` |
| 观测 3-5 | 重力方向在骨盆坐标里的投影 | `deploy_mujoco.py:11-23, 102, 112` |
| 观测 6-8 | 速度命令（前后、左右、转向）×（2, 2, 0.25） | `g1.yaml:22`；`deploy_mujoco.py:113`；`legged_robot.py:458` |
| 观测 9-20 | 关节角 − 默认角（× 1） | `g1.yaml:19`；`deploy_mujoco.py:95, 100, 114` |
| 观测 21-32 | 关节角速度 × 0.05 | `g1.yaml:20`；`deploy_mujoco.py:96, 101, 115` |
| 观测 33-44 | 上一步的网络输出 | `deploy_mujoco.py:116` |
| 观测 45-46 | 步态相位的 sin、cos；相位 =（物理步数 × 0.002 s）mod 0.8 s ÷ 0.8 s | `deploy_mujoco.py:105-109, 117`；训练 `g1_env.py:58-60, 71-81` |
| 网络结构 | 47 → LSTM 64 单元 1 层 → 全连接 32（ELU）→ 12；共 31,404 个参数（推算：LSTM 28,928，全连接 2,476） | `g1_config.py:92-100`；[RSL] |
| 起始姿态 | XML 默认：骨盆高 0.793 m，关节角全 0 | `g1_12dof.xml:40` |
| 模型总质量 | 32.107 kg（各刚体相加，推算） | `g1_12dof.xml` 各 `inertial` |

## 本作品加的东西（不是上游的）

| 东西 | 做法 | 依据 |
| --- | --- | --- |
| 保持朝向 | 用户给转向速度；程序把它积分成目标朝向，给网络的转向命令 = 用户转向速度 + 0.5 ×（目标朝向 − 实际朝向），限在 ±1 rad/s | 和训练时的朝向命令同一形式：`legged_robot.py:287-290`（增益 0.5，限幅 ±1）。不加的话原版策略每秒偏 0.5° 到 1.2°（C0 实测） |
| 推一把 | 在骨盆质心上加水平力，默认 100 N、0.2 s（冲量 20 N·s），方向按机器人朝向 | MuJoCo `xfrc_applied`。训练时的推法不一样：每 5 s 把骨盆水平速度直接改成 ±1.5 m/s 内的随机值（`g1_config.py:33-35`，`legged_robot.py:369-377`） |
| 鼠标拖拽 | 抓住的点和光标之间一根水平弹簧，600 N/m，最大 300 N | 本作品取值 |
| 摔倒判据 | 骨盆侧倾超过 0.8 rad、俯仰超过 1.0 rad，或骨盆低于 0.45 m | 前两条取自训练的终止条件 `legged_robot.py:122`；高度一条是本作品加的 |
| 碰撞体 | 物理模型删掉所有网格，在躯干、头、大腿、小腿加 6 个简单形状，只为摔倒后能躺在地上 | 走路时着地的只有每只脚 4 个 5 mm 小球（`g1_12dof.xml:101-104, 140-143`）。原生对照：删网格前后行走 10 s 骨盆位置完全相同（`assets/manifest.json` 的 `checks`） |
| 渲染网格 | 减面到 8%（每块至少 1,000 个三角形），共 65,594 个三角形；位置 16 位量化 | `tools/export_g1_assets.py` |
| 厂商标志 | `logo_link` 网格不导出、不渲染 | 测试 `visual-model.test.ts` |

## 和原生对照（测试守着）

- 网络：纯 JS 实现和原 TorchScript 模块（转换之前）对同一组输入，最大误差 3.6×10⁻⁷（40 步真实观测）和 2.3×10⁻⁶（16 步随机输入）。测试阈值 1×10⁻⁴。
- 物理：浏览器用的 MuJoCo 4.2.0 WebAssembly 和原生 Python MuJoCo 4.2.0 跑同一个部署循环，0.5 m/s 行走 4 s，骨盆位置差小于 0.001 mm；侧推 100 N、0.2 s 后同样。测试阈值 2 mm。

## 模型数字和厂商标称不一样

画面里的数字一律是“模型数字”。官网标称另写，不混用（C0 调研报告 2.3 节）：

| 量 | 模型（本世界用的） | 宇树官网标称 |
| --- | --- | --- |
| 膝关节最大力矩 | 139 N·m（`g1_12dof.xml:89`） | 90 N·m（G1）、120 N·m（G1 EDU），<https://www.unitree.com/cn/g1> |
| 质量 | 32.1 kg（推算） | 约 35 kg |

## 待核对、没做

- 训练用的 `g1_12dof.urdf` 里的力矩上限没逐项打开核对（训练按它截断）。
- 透视层、拆关节、讲训练的内容还没做，数字到时逐条补出处。
