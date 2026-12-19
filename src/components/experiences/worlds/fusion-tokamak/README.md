# fusion-tokamak

一亿度的火球，用什么装？制作中（`publication: 'making'`），现在是**骨架**：物理内核带测试，画面是占位，还没定妆。

打开是“螺旋”：课本例题里的粒子在匀强磁场里画螺旋。底部四个按钮切到“磁镜”“弯成环”“拧起来”。

## 文件

| 文件 | 内容 |
| --- | --- |
| `physics/constants.ts` | SI 常数，CODATA 2022。 |
| `physics/species.ts` | 电子、质子、氘、氚、α（另有 ⁴He⁺、氖离子）；能量和速度换算（非相对论和相对论）；温度和 eV 换算。 |
| `physics/boris.ts` | Boris 推进器（电场 + 磁场），相对论版本，速度的半步错开（`staggerVelocity`）。状态是 `Float64Array [x, y, z, vx, vy, vz]`。 |
| `physics/fields.ts` | 场模型：匀强、傍轴磁镜、圆电流环（精确，椭圆积分）、线圈对、只有环向场、解析托卡马克场（磁通函数，散度严格为零）。 |
| `physics/textbook.ts` | 课本场景：回旋半径和周期、螺距、速度选择器（含交叉场精确解）、质谱仪（真加速间隙）、回旋加速器（含相对论失步）、环形磁场约束题。默认参数 `TEXTBOOK_DEFAULTS`。 |
| `physics/confinement.ts` | 磁矩、损失锥、梯度和曲率漂移、导向中心、俘获边界、香蕉宽度、反弹周期（两种理论）、P_φ、磁力线追踪、安全因子测量、整段轨道诊断 `runTorusOrbit`。 |
| `physics/batch.ts` | 批量推进：类型化数组存一千到一万个粒子，四种场各一个内联循环，带出界判定。 |
| `physics/devices.ts` | EAST、ITER 参数和纪录，每个数字带来源编号和状态。 |
| `physics/bench.ts` | 吞吐量测试，直接用 Node 跑（见下）。 |
| `physics/math.ts` | 椭圆积分、角度归一、可复现的随机数。 |
| `scenes.ts` | 四个场景的参数、实时推进（按真实时间和放慢倍数换算步数，每帧每个粒子最多 12,000 步）、轨迹环形缓冲、磁力线、默认机位、读数用的理论值。不依赖 React。 |
| `Scene.tsx` | react-three-fiber 画布：轨道相机、轨迹线、粒子、磁力线、线圈和真空室占位。 |
| `FusionTokamak.tsx` | 页面：场景切换、夹角滑条、读数、播放暂停、重新发射、复位视角、分享状态、键盘。 |
| `copy.ts` | 中文文案（英文在 `src/i18n/experience-en-overrides/fusion-tokamak.json`）。 |
| `format.ts` | 读数格式（3.28×10⁻⁷ 这种写法，单位自动选 m、cm、mm、μm 和 s、ms、μs、ns）。 |
| `SOURCES.md` | 每个公式、每个参数的出处；示意和放大；临时海报。 |

物理内核（`physics/`）只用带 `.ts` 后缀的相对引用、没有别的依赖，所以 Node 24 能直接运行。

## 约定

- 坐标：物理里 z 朝上；画到 three.js 时按 (x, y, z) → (x, z, −y) 换（一个真转动，手性不变，所以漂移方向在画面上是对的）。长度单位：螺旋 1 格 = 1 cm，磁镜和弯成环 1 格 = 10 cm，拧起来 1 格 = 1 m。
- 分享链接：`s=sc:<场景>,p:<夹角或 v∥/v>`，场景是 `helix`、`mirror`、`torus`、`tokamak`。例如 `?s=sc:tokamak,p:0.8` 打开通行粒子。
- `?capture=1` 只留画面，画布按完整像素比渲染（截海报用）。
- 键盘：1 到 4 切场景，空格播放暂停，R 或 Home 复位视角。
- 系统打开“减少动态效果”时不自动播放：先在后台算 8 秒，停在算好的画面上。

## 怎么跑

- 测试：`pnpm exec vitest run src/components/experiences/worlds/fusion-tokamak/`；快检：`pnpm world:check --id fusion-tokamak`。
- 吞吐量：`node src/components/experiences/worlds/fusion-tokamak/physics/bench.ts`。
- 改了界面文字：`ONEWORLD_I18N_IDS=fusion-tokamak pnpm i18n:experiences`。
