# rocket-landing

一枚四十多米高的火箭，怎么自己飞回来站住？制作中（`publication: 'making'`）。

打开就是海上平台的着陆：从距触地 5 s 的仰拍开始（竖屏从 2.2 s 前的船尾机位），之后按剪辑表循环最后 20 秒加触地后 4 s（远观 → 箭上 → 仰拍 → 船尾 → 远观）。海报就是这一帧。时间轴能切到整个飞行。

## 文件

| 文件 | 内容 |
| --- | --- |
| `vehicle-spec.ts` | 所有数字和出处注释（待核对 / 示意）。改参数只改这里：箭、发动机、阻力、参考飞行 `MISSION`、海上平台 `DRONESHIP`、海况 `SEA`。 |
| `atmosphere.ts` | 1976 年美国标准大气，0 到 86 km。 |
| `flight-model.ts` | 质点模型：推力（节流、气压）、阻力（马赫数，反推时打折）、重力（高度），一维和二维，固定步长 RK4。 |
| `landing-burn.ts` | 最后十几秒：最小推力推重比、一次点火的最佳点火高度、玩家自己点火的结果（给 C2 的游戏用）。 |
| `mission.ts` | 参考飞行（落向下游海上平台），着陆点火的制导律，每 0.1 s 一个样本；`sampleMission` 插值，`phaseAt` 给阶段。 |
| `rocket-geometry.ts` | 箭体尺寸（纯数字，可测）。 |
| `scene-frame.ts` | 二维飞行到三维场景的坐标换算；平台位置和平台处的太阳方向。 |
| `booster.ts` | 程序建模的一级：发动机、隔热罩、栅格舵、冷气推进器、着陆腿和推杆；GPU 现算的积碳和碳纤维纹理；中性工程标记。 |
| `droneship.ts` | 海上平台：甲板（现算钢板、湿斑、烧痕、靶环）、船体、防爆墙、设备、机器人。 |
| `ocean.ts` | GPU 反向 FFT 波浪和海面材质（天空反射、太阳闪光、白浪、推进器白水）。 |
| `plume.ts` | 光线步进的火焰：主火柱、燃气发生器排气、甲板上铺开的火环。 |
| `particles.ts` | 烟、汽、火团粒子，随模拟时间运动。 |
| `bake.ts` | 一次性的 GPU 工作：天空环境贴图、程序纹理烘焙。 |
| `glsl.ts` | 共享的噪声函数。 |
| `shots.ts` | 四个机位（箭上固定；仰拍、船尾、远观是会跟拍和变焦的“摄影师”）和打开时的剪辑表，和分镜不同处写了原因。 |
| `clouds.ts` | 两层云（约 1.8 km 碎积云、约 9 km 卷云），画在跟着相机的大球上，平台上空留空。示意。 |
| `effects.ts` | 后期：清掉非有限值、太阳光晕和逐机位曝光、箭载镜头的畸变和色差。 |
| `Scene.tsx` | react-three-fiber 场景：大气（给天空把场景抬高约 4 m）、平台、海、箭、羽流、光、机位、后期（清理、空气透视、光晕、泛光、AgX、饱和度、镜头、暗角、SMAA）。 |
| `RocketModel.tsx` | 上升段的二级和整流罩（占位）。 |
| `RocketLanding.tsx` | 页面：读数、时间轴、机位、点火按钮、分享链接、常驻的“教学模型”一行字。 |
| `RocketGuide.tsx` | 可选导览（`GuideTour`）。 |
| `phases.ts` | 九个阶段的中文文案（英文在 `src/i18n/experience-en-overrides/rocket-landing.json`）。 |

## 约定

- 分享链接带 `s=t:<秒>,ph:<阶段>,cam:<机位>,loop:<0|1>`；带时间的链接打开时停在那一刻。机位：`auto`（自动剪辑）、`top`/`onboard`（箭上）、`legs`/`low`（仰拍）、`deck`/`stern`（船尾）、`phone`/`far`（远观）、`orbit`/`free`（自由）。
- `?capture=1` 只留画面和左下角的“教学模型”一行字；加 `rlq=fulldpr` 按设备像素比全分辨率渲染（截海报用）。
- `?rlq=` 是性能排查开关，例如 `?rlq=noshadow,nobloom,noclouds,nosmoke`，见 `Scene.tsx`；`?rlcam=x,y,z,tx,ty,tz,vfov` 在箭体坐标里放一个特写相机（替代“箭上”），见 `shots.ts`。
- 键盘：空格播放/暂停；左右方向键在最后 20 秒里前后一秒（Shift 五秒）、在全程里切阶段；时间轴获得焦点时方向键一秒、Shift 十秒；1 到 5 切机位，0 或 A 回到自动剪辑；R 或 Home 回到开场。
- 画布像素比在启动时定好（桌面最多 1.5、手机 1.15，画布不超过约 220 万像素），运行中不改：改了会让后期缓冲留在旧尺寸。
- 改了界面文字后运行 `ONEWORLD_I18N_IDS=rocket-landing pnpm i18n:experiences` 重新生成英文词典。
