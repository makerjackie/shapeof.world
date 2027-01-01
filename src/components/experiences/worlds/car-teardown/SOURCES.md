# Car teardown: sources, assembly and model limits

这是一辆虚构的前置后驱双门概念车。所有镜头共用本站自建车身和车轮，发动机采用 Innerscene CAD 分件。它不代表某品牌车辆或可制造设计。长度单位 m。+X 向前、+Y 向上、+Z 向右。计算参数见 `vehicle-spec.ts`，安装和资源入口见 `asset-config.ts`。

The full journey uses one original coupe, its wheels and the existing Innerscene engine. The split distances are illustrative. The experimental rigs retain their original physical dimensions.

## 完整轿跑与七系统拆解（v4）

这是为本站设计的虚构双门轿跑。车身曲面、轮组、白车身、内饰与悬架由本站用 Blender 生成，脚本在 `scripts/cars/`。机舱内保留原 Innerscene 直列四缸 CAD（下表）。尺寸用米。拆解间距及引线为示意，不是维修顺序。

以下资料于 2026-12-30 查阅。照片只用于私下检查比例，不进入模型、贴图、站点或交付图。表中实车数值是参照，未代入本站的动力学计算。

| 核对项 | 数值或观察 | 原始资料 |
| --- | --- | --- |
| 前置后驱双门车比例 | Vantage 长 4465、宽 1942（不含镜）、高 1273、轴距 2704、前悬 896、后悬 865 mm。车顶顶点在两轴中点之后，后翼子板在轮拱上方隆起。 | Aston Martin [Vantage Hyper Red，附件 1](https://media.astonmartin.com/vantage-hyper-red-press-kit/?lang=eng) 与[前置后驱布局说明](https://media.astonmartin.com/introducing-new-vantage-engineered-for-real-drivers/?lang=eng) |
| 直四轿跑、制动及悬架 | GR Supra 2.0 为直列四缸，长 4379、宽 1854、高 1292、轴距 2470 mm。前麦弗逊支柱，后五连杆，前后通风制动盘。 | Toyota GB [GR Supra 2.0 规格表](https://media.toyota.co.uk/the-toyota-gr-supra-2-0/) 与[同代外观照片](https://media.toyota.co.uk/images/gr-supra-3-0l-manual-exterior-static-2022-current/) |
| 风挡、座舱与尾门的转折 | 对照侧面、斜前、斜后和高机位照片，检查前轮到 A 柱的距离和座舱在后轮之前的收束。 | Jaguar [2021 F‑TYPE R Coupé 摄影集](https://media.jaguar.com/en-us/image-packs/2021-jaguar-f-type-r-coupe)，仅看轮廓，不据此推断传动方式 |
| 本站的安装尺寸 | 轴距 2799.743、轮半径 383.759 mm。原独立实验台轮距前 1952.168、后 1964.218 mm。轿跑车身和车轮横向站位用原值 × 0.836，前 1632.012、后 1642.086 mm。未改变阿克曼转向等计算。 | 原实验数据见下表及 `vehicle-spec.ts`。展示变换见 `fit_station`、`coupe-layout.ts`。制动盘直径和厚度单独保留 |
| 钣金缝 | 可见开口标称约 4 mm，按本次造型要求设定。属于设计选择，未找到适用于所有车型的统一标准。 | `scripts/cars/body.py` 的 `GAP`，视角、卷边和曲率会影响投影宽度 |

### 导出实测与装配

2026-12-31 在本地对照 `vehicle-spec.ts`、`asset-config.ts` 和导出的 glTF 位置范围核对。以下为这辆虚构车的尺寸。

| 核对项 | 数值与范围 | 依据 |
| --- | --- | --- |
| 外廓 | 长 4758.75、宽 1901.31、高 1357.35 mm，含外后视镜宽 2118.13 mm。前悬约 1048、后悬约 911 mm。 | `scripts/cars/build.py` 的 `check_geometry`。外壳 X 范围 −2.31130 到 2.44745 m，车高取车顶到地面，镜宽取两个镜壳的侧界。 |
| 制动盘 | 前 320 × 28 mm，36 条通风筋。后 300 × 12 mm，实心。 | 本站制动系统的示例参数，见 `vehicle-spec.ts`、`brake-render-geometry.ts` 和 `scripts/cars/wheels.py`，与上表实车参照独立。 |
| 四缸机 | 沿用 CAD 原比例，曲轴中心 (1.56, 0.305, 0) m。拆开时沿 +X 移动 1.51 m，细线指回原安装位置。 | 下面的 v2 CAD 测量值，进气口和支座位置见 `scripts/cars/systems.py`。位移是为看清部件设定的展示距离。 |
| 运动范围 | 车身、座椅、悬架、线束及传动外壳在总览采用静止姿态。 | `coupe-layout.test.ts` 以 1% 步长检查同轴拆分、车轮与制动盘的间距、气缸盖与前横梁和横向线束的让位。没有进行每个紧固件的完整干涉分析。 |

曲面、网格、材质、影棚反射、加载静图均为本站原创，许可见 [LICENSING.md](../../../../../LICENSING.md)。无新增第三方内容。使用 [Blender 官方 Python 模块](https://pypi.org/project/bpy/5.3.1/) 离线建模和导出，网页不包含 Blender 程序。外壳采用 Draco，烘焙遮蔽写入顶点色，金属粒、胎肩纹和盘面磨痕由着色器生成，无外部贴图。脚本与校验方法见 [tools/README.md](tools/README.md)。

## Reused assets and licenses

| Asset | Author and primary source | License | Changes and use |
| --- | --- | --- | --- |
| Earlier dimensional reference | Eric Chadwick, © 2024 Darmstadt Graphics Group GmbH, based on Unity Fan. [Khronos CarConcept](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept), [CC BY 4.0](https://github.com/KhronosGroup/glTF-Sample-Assets/blob/main/Models/CarConcept/LICENSE.md) | Historical measurements only | The v2 wheelbase, rolling radius and rig track survive as numerical inputs. No source mesh, material, logo or image is included in the v4 car. |
| Four Cylinder Inline Piston Engine — Assembled | [Innerscene](https://www.innerscene.com/tools/library/3d-parts/four-cylinder-inline-piston-engine-assembled-bc359a0b) | CC0, public domain | STEP converted to mesh; 1.5 mm casting bevels, authored material palette, baked source transforms and motion pivots. Removed static cams/springs/belt in favor of calculated profiles, deforming springs and moving timing chain. Added hoses, wiring, coils, mounts, radiator and reservoir. |
| Mesh simplification | [meshoptimizer](https://github.com/zeux/meshoptimizer), Arseny Kapoulkine | MIT | The existing simplifier produces shadow silhouettes at runtime. Displayed surfaces and picking retain full geometry. |
| Decoder runtime | Google Draco, distributed in Three.js | Apache-2.0 | Existing self-hosted JS/WASM. Keep the upstream license notices. Three.js uses the MIT license. |

The two loading frames in `art/` show the v4 coupe. Recreate them with `tools/render-arrival.mjs`.

The new body is lofted in three views. Untrimmed derivatives determine the panel normals. The shell and doors return into a physical recess. The spare green vertex channel encodes distance to these edges over 130 mm to filter the projected line. `../../automotive/paint.ts` evaluates a dedicated studio environment at the reflected ray, with a dark middle band and light floor. These are authored rendering choices.

本项目增加的软管、附件安装件和防火墙为虚构装配。静态外观不是燃油、冷却或 ECU 仿真。参考图仅供私下对照，未复制其几何或图像。

## Dimensions of the shared experimental rigs and CAD

| Parameter | Value and evidence |
| --- | --- |
| Original rig reference | 4.357386 × 2.542321 × 1.148896 m, historical bounds in `vehicle-spec.ts`. For the new car use the v4 envelope above. |
| Wheelbase / axle X | 2.799743 m / ±1.3998715 m |
| Front / rear track | 1.952168 / 1.964218 m |
| Wheel radius | 0.383759 m, measured geometry; used by speed, steering and brake models. Legacy 235/40 R19 constructor data is not asserted as this concept's tyre marking. |
| Engine / crank origin | X = 1.56, Y = 0.305, Z = 0; longitudinal |
| Bore / stroke / rod centres | 89 / 100 / 175 mm, measured CAD; 50 mm crank throw |
| Cylinder pitch / cylinder 1 X | 96 mm / 1.704 m |
| Displacement | π/4 × .089² × .100 × 4 = 2,488.45554 cc; UI rounds to 2.5 L |
| Compression ratio | 10.5:1, illustrative gas-volume choice; not inferred from mesh |
| Idle / limit | 800 / 6,500 rpm, chosen representative values |
| Firing order | 1–3–4–2; firing TDC at 0°, 180°, 360°, 540° |
| Intake / exhaust timing | 350–590° / 130–370° after firing TDC; peak lift 9.5 / 9.0 mm |
| Cam / crank | 1:2; 17 mm base circle; ideal radial follower profiles computed from the valve lift law |
| Ignition | 10° at 800 rpm, linear to 32° at 4,000 rpm; illustrative 20° flash |
| Main sump envelope | X 1.326–1.794, Y .080–.181, Z ±.127 m |
| Enclosure upper envelope | Cover reaches Y .721 m; original mounting frame crossbars X 1.12 / 1.98, side rails Z ±.36 |
| Mass / weight distribution | 1,550 kg / 52% front, representative choices, not measured asset properties |

The clearance and projection checks cover the major exterior and engine assemblies. Small fittings, hoses and moving suspension components have not undergone a complete collision sweep.

The driver sits on the centre line among four staggered seats. The card targets use individual GLB assemblies. The measured transverse spans of `Handwheel` and `BrakePedal` are 334.76 and 160.01 mm. The side glazing consists of two movable and two fixed panes, plus front and rear screens. The front-hinged hood opens above the fixed lamps.

## How to read the animation

The same crank angle drives the flywheel, pulley, firing sequence, pins, rods and pistons. The original 45° CAD bind pose has been removed. Each rod keeps 175 mm between its bore centres as the crank turns. The camshafts turn at half speed through the 20 and 40 tooth sprockets. The 260 timing links move with their sprockets. The accessory pulley speed ratio is 78/38.

The first cutaway shows cylinder one with one intake and one exhaust valve for visibility. The bank includes all sixteen valves. Their lift also compresses the springs. The spark starts before top dead centre. The flame front, blue intake stream and exhaust stream illustrate sequence and direction. The 10.5 compression ratio corresponds to a 10.53 mm equivalent flat clearance above the 100 mm stroke. This is an illustrative volume.

Giving gas changes the prescribed engine speed. The road experiments have their own initial conditions. The wheel cutaway uses the wheel centre as a moving reference frame. Its tread and road are tied to the same distance by the no-slip constraint. Forward friction is shown for a driving wheel under traction. The exploded view changes spacing for visibility. It keeps parts in phase while separated, and follows no service sequence.

Web Audio schedules ignition and valve impulses against the same angular clock. A resonant exhaust, mechanical noise, gear mesh, rolling and brake sounds respond to their respective controls. Slow motion separates the impulses while retaining their short attack. Panel fasteners and gear detents use OpenAI Sound cues at their travel limits. Engine frequency and valve timing follow the model. Sound levels, radiation and microphone position are illustrative.

## Part cards

The part cards identify Innerscene CAD, original coupe meshes and procedural teaching models separately. The cards state display exaggerations such as the 20× running clearances at the brakes.

Engine card dimensions are axis-aligned bounds of the installed CAD parts, measured in the engine frame (crank axis at origin) in the running world, 2026-12-20: block 456 × 385 × 244 mm; liner outside diameter 94.9 mm; head gasket 1.5 mm; head height 96.5 mm; cam cover 447 × 231 mm; crankshaft length 588 mm; flywheel 246 mm × 24 mm; piston 88 mm × 54 mm; valve head 23 mm; intake plenum Ø72 × 384 mm; runner outside diameter 40 mm. The timing housing at x = +226…+244 mm is the front (timing) end. Sump depth ≈ 100 mm and length 468 mm follow the sump envelope above. Bore, stroke, rod centres, displacement, valve timing, lift and the 78 / 38 mm accessory pulleys are the values in the tables above. Procedural valve springs (6 turns, Ø15 mm, 2 mm wire, 25 mm installed length at zero lift) and the 260-link chain are illustrative.

Wheel and tyre cards use the original rig wheel radius 0.383759 m; no tyre size marking is asserted. "How it works with its neighbours" sentences describe the generic arrangement of these assemblies (principle references below); they are not claims about a specific production car.

## Mechanical equations and boundaries

Slider-crank: `s = r cos θ + sqrt(l² − r² sin² θ)`, with cylinder phase `(θ − firingOffset) mod 720`. Valve lift is `L sin²(π(φ−open)/(close−open))` in the open interval. Gas is stroke-colored, not calculated pressure or temperature. The prescribed speed leaves out combustion torque, oil dynamics, heat transfer and emissions.

Five-speed three-shaft gearbox: primary 22→32; first 15→39, second 21→33, third 26→28, fifth 35→19; fourth direct 1:1. Reverse 13→24 idler→36, negative ratio. Final drive 11→41. The primary and forward pairs have 54 teeth in total per mesh. The reverse idler has its own axis and meshes with 13 and 36 teeth, giving sums of 37 and 60. Normal module 2 mm, 20° pressure angle, 22° helix. Working flanks use analytic involutes; bevel/hypoid contact, generated root fillets, friction and load deformation are not manufacturing-grade simulations. Speed matching and dog indexing are prescribed. The cutaway stretches a 0.5 s shift to two seconds. At 800 rpm first gives 56.75 wheel rpm and third 137.02 rpm: **2.414×, +141.4%**. Fourth at 3,000 rpm gives 116.445 km/h with the measured radius. Neutral holds this unloaded output stationary.

Steering uses ideal Ackermann without tyre slip: inner front angle = steering-wheel angle / 15. Wheel path radii determine all four speeds. Cotangent difference = track / wheelbase. At 540° steering: inner angle 36°, rear-centre turning radius 4.8296 m, outer-front turning diameter 12.891 m. Rack/tie-rod poses are illustrative linkages, not a full constrained production linkage. Differential carrier speed = mean of rear wheel speeds; planet spin = half their difference × 16/10.

Hydraulics: pressure = pedal force × 3.5 × 4 / master area (23.8 mm bore). Front/rear piston diameters 57/38 mm. One piston force `F=P A`; rotor torque `2 μ F r`, μ=.40, effective radii .13/.12 m. At 300 N: 94.407 bar, front/rear piston force 24.090/10.707 kN, torque 2,505.41/1,027.86 N·m per rotor. The front piston pushes the inner pad; the floating body slides on guide pins and pulls the outer pad. Clearance/travel is enlarged 20×. The distance counter starts at first pedal application and includes subsequent coasting. The calculation assumes equal pressure, fixed friction and a 1 g adhesion cap. It leaves out thermal fade, fluid and seal compliance, load transfer, ABS control and human reaction time.

Suspension solves a two-degree-of-freedom quarter car with unilateral road contact at each axle: 360 kg sprung / 40 kg unsprung; spring 30 kN/m; tyre 250 kN/m; damping 2,000 / 3,000 / 4,500 N·s/m. Gravity is balanced at the displayed static ride height. A .9 m raised-cosine bump reaches the rear after wheelbase/speed; RK4 steps of 1/480 s are bisected down to 1/15360 s near contact changes. The road can push the tyre but cannot pull it. Peak readouts track absolute front wheel and front body travel every 1/480 s. The plot shows a sample every eight steps, so a narrow peak may fall between plotted points. The upward support force is max(0, 400 g + 250000 (road − wheel)) in SI units. Arms, dampers and fixed-turn springs follow the resulting state, including the exposed brake corner. Both sides share the same motion. Roll, bump stops and spatial multi-link constraints are omitted. Four quarters sum to 1,600 kg, intentionally a separate reference model from the 1,550 kg braking mass.

Body and electrical views describe placement and purpose. The illustrative structure does not simulate stresses, crash ratings, battery chemistry or current.

Harness branches, connector positions and lamp optics illustrate function. The alternator fan shares the pulley axis and uses a crank-to-pulley radius ratio of 78∶38. The scene does not solve the electrical circuit, fuse trip curves, starter engagement or lamp photometry.

## Matched downhill replay

The two cars start at 72 km/h on a −6% grade. Measure along the grade from the crest to the centre of the car. A stop in 136–152 m counts. The trace ends on stopping, reaching 210 m or completing 20 s. The 1,945 kg loaded mass, equivalent rotating mass, road loads and total requested tyre force are identical across powertrains. The separate hydraulic bench retains 1,550 kg. See the [common longitudinal model](../../../../lib/drive-compare/vehicle.ts), [solver](../../../../lib/drive-compare/descent.ts) and [EV notes](../electric-car/SOURCE.md).

For a request `u` in [0, 1], compute `F = 1945 × 7.4 × u` N. Fourth is direct. The final ratio is 41/11. The rolling radius of this cutaway is 0.383759 m. Straight travel gives equal half-shaft speeds. The spider gears orbit and have zero spin relative to the carrier. With positive demand and a prop shaft at or above 800 rpm, the wheels drive the crank with fuel cut. The absolute negative mean effective pressure is `80 + 0.02 n` kPa at `n` rpm. Multiply by the model's displacement in litres and divide by `4π` for torque in N·m. The tyre force due to this torque is capped at F. On release or below threshold the ideal clutch opens, the crank stops at its last angle and the output train keeps turning with the wheels. This example omits slip transients, idle fuel and extra inertia at engagement. Engine motoring makes no ignition sound.

Friction brakes make up the balance. The existing caliper geometry gives a common equivalent line pressure. Aggregate heat capacity is 15 kJ/K across all four discs. Both initial and ambient temperatures are 23 °C. The cooling law is `(T − 23) × (0.045 + 0.003 v)` kW with `v` in m/s. Red is a 23–60 °C false colour scale for the four-disc mean. Clearance is enlarged 20×. Temperature reflects cooling while friction work counts all heat generated.

Requests use 2% increments at 9 Hz. Physics advances at 90 Hz. Work in Wh is the sum of force times actual travel in each step divided by 3,600. Initial kinetic energy plus the work of gravity equals kinetic energy left, drag, rolling resistance, engine absorption and friction heat. The gasoline rig recovers zero traction energy. The EV result is an independent comparison. The model starts at 62% by default. Original near-full links select 98% and the new full-battery run selects 100%. These are controlled conditions, not measured limits. The same choices and braking trace are verified in `descent.test.ts` (2026-12-29). Scrubbing looks up an earlier frame in the recomputed trace. At slow speeds the gears and crank interpolate travel between adjacent frames before wrapping any angles.

Two near wheels are removed to expose the rotors and calipers. Independent front uprights connect to a static cradle. Rear shafts enter the differential. Blue marks the path of engine braking, while the copper gears orbit with the carrier. The short arrows in the caliper section indicate clamping forces. Pedal angle represents total demand. Line pressure represents only the friction share. There is no load transfer or post-stop holding pressure. The reference EV starts at 26 °C. Its default initial charge is 62%. Links from the EV retain both the cursor and the selected initial charge (62%, 98% on earlier links, or 100%). Both references have the same mechanical trajectory.

The two disc readings use the same time and the same four-rotor heat capacity. Gasoline disc heat less electric disc heat equals EV wheel work entering regeneration less engine braking work. The independent EV-side check adds conversion and auxiliary energy to net battery gain (recovered less consumed). Each displayed value rounds separately to 0.1 Wh. Mean rotor temperature in °C also accounts for cooling.

Pumping and friction follow the interpretation in [FHWA-RD-98-030, Appendix A, eq. A-96](https://rosap.ntl.bts.gov/view/dot/88343/dot_88343_DS1.pdf#page=128). The torque approximation adapts [Lee, 2009, §3.3.4, eqs. 3.27–28](https://vtechworks.lib.vt.edu/bitstream/handle/10919/29005/ETD_PhD_Dissertation_Jeongwoo_Lee.pdf#page=43) to the measured 2.49 L displacement. For deceleration fuel cutoff see [Argonne ANL/ESD-19/9, §4.3.2.5](https://downloads.regulations.gov/NHTSA-2018-0067-12631/attachment_2.pdf#page=43). The engagement threshold, brake blending, thermal mass and cooling law are illustrative choices. All existing geometry, textures and synthetic audio retain their respective licences.

## Colour of force, and a check of the numbers

Red marks parts that carry the push of the gas. Slate blue marks the same parts when the wheels drive the engine. The colour shows the path, not stress or temperature. Along the drive line all four cylinders take turns firing. The model uses the firing order 1–3–4–2. The studio light is painted by `../../automotive/studio-light.ts`; no environment map is downloaded.

Checked 2026-12-29. Four bores of 89 mm × 100 mm give 2.49 L. First gear is 32/22 × 39/15 = 3.78, and the 41/11 final drive makes 14.1 in total, so 800 rpm at the crank gives 56.8 rpm at the wheels. Third gear totals 5.84 and gives 137.0 rpm. Torque figures ignore losses. An open differential splits the carrier torque equally, hence 7.0× on each half shaft in first gear. One power stroke per cylinder in two turns agrees with [NASA Glenn's four-stroke page](https://www.grc.nasa.gov/www/k-12/airplane/engopt.html). The average of the two axle speeds agrees with [MathWorks, Differential](https://www.mathworks.com/help/sdl/ref/differential.html).

## Principle references

- Heywood, *Internal Combustion Engine Fundamentals*, 2nd ed., 2018: [publisher](https://www.mheducation.com/highered/mhp/product/internal-combustion-engine-fundamentals-2e.html). Four-stroke background; not the source of this model's measured dimensions.
- Naunheimer et al., *Automotive Transmissions*, 2nd ed., 2011: [publisher](https://link.springer.com/book/10.1007/978-3-642-16214-5). Three-shaft transmission background; chosen tooth counts are original.
- [KHK gear dimension reference](https://khkgears.net/new/gear_knowledge/gear_technical_reference/calculation_gear_dimensions.html): involute/helical normal and transverse geometry. No diagrams copied.
- Gillespie, *Fundamentals of Vehicle Dynamics*, 1992: [SAE](https://saemobilus.sae.org/books/fundamentals-vehicle-dynamics-r-114). Steering/suspension background.
- Limpert, *Brake Design and Safety*, 3rd ed., 2011: [SAE](https://saemobilus.sae.org/books/brake-design-safety-third-edition-r-398). Hydraulic braking background. Publisher metadata was consulted; paywalled book contents are not claimed as reviewed.

## Loading and reproduction

The opening requests `/assets/car-teardown/v4/coupe.glb` (1,730,392 bytes) and the shared `v2/engine.glb` (685,492 bytes) together. Total 2,415,884 bytes. They share the v2 Draco decoder. All body inspections, moving wheel rigs, teardown and reassembly reuse this coupe. The suspension cutaway adds a deformable tyre section around the same rim.

For a self-contained local preview, mirror the files listed in [assets.sha256](assets.sha256) under the Git-ignored `public/assets/car-teardown/v2/` and check the digests from there. Generate the [v4 model](assets-v4.sha256) in the adjacent `v4/` directory. For different base URLs set `VITE_CAR_ASSET_BASE` (v2) and `VITE_COUPE_ASSET_BASE` (v4) separately. Asset preparation scripts live in [tools](tools/). The model binaries stay out of Git.

The English route is `/car-teardown` and the Chinese route is `/zh/car-teardown`. Running share links start the selected experiment with its settings. Paused links additionally store the pose and instrument readings. [Chinese notes and further primary references](SOURCE.md).

## 声音来源

录音素材由 OpenAI Sound 生成，包括本步的重件落座和玻璃轻放。螺母、薄板、玻璃短促余振和橡胶碰地由 [碰撞声](free/sound.ts) 实时合成。生成提示词和剪辑区间见 [声音清单](../../../../../scripts/sound/prompts.json) 中的 `car-teardown`。成品随站点及离线应用提供，按仓库 `LICENSING.md` 的原创内容条款使用。

## 随便拆的装配依据

下列手册及本地文件均于 2027-01-01 核对。手册用于核对部件的连接、拆卸和避让。表中先后约束取自[本车装配表](free/inventory.ts)，实车有多种作业顺序。电动车资料只用于这些共用结构，没有移用其动力系统、车身尺寸或外形。本站的四座双门车是虚构设计。这里用一个拖动代替工具、断电、拆线、拆卡扣、托举和多人配合，不能用作维修指南。

| 手抓的件 | 必须先拿掉的件 | 回装时的约束 | 实物依据及示意的边界 |
| --- | --- | --- | --- |
| 每轮五颗螺母，四组 | 无。自动支承车身后才允许脱离 | 对应车轮在位 | [Mazda3 2026 更换车轮](https://www.mazdausa.com/static/manuals/2026/mazda3/contents/68080200.html)、[Model 3 车轮总成，拆卸 2–4、安装 1–2](https://service.tesla.com/docs/BodyRepair/Body_Repair_Procedures/Model_3/HTML/en-us/GUID-0B862D15-7178-4435-AEF2-0B40B8BEE686.html)。先松、支承、再卸螺母，随后取轮。后者有五颗螺母与交叉紧固次序。螺母成组，未模拟扭矩。 |
| 左前、右前、左后、右后轮 | 同一轮的五颗螺母 | 内衬、卡钳在位，装轮后再装螺母 | 同上。螺柱和制动盘留在车上，四个轮位独立。 |
| 引擎盖 | 无 | 蓄电池、空滤及两侧板在位 | [Model 3 引擎盖，拆卸 2–4](https://service.tesla.com/docs/BodyRepair/Body_Repair_Procedures/Model_3/HTML/en-us/GUID-22BBCF17-45F4-4451-A201-521669EE147E.html)。实物由铰链连接，需要另有人托住。本步仅展示移开盖板后露出的机舱。 |
| 左右门总成 | 无 | 同侧座椅、玻璃、外镜、车顶、同侧板在位 | [Model S 前门，拆卸 5–6](https://service.tesla.com/docs/BodyRepair/Body_Repair_Procedures/Model_S/HTML/en-us/GUID-05138147-CD2D-4BFE-8D7B-790D03E31CDD.html)。连接由铰链和紧固件承担。玻璃、外镜和内饰此处随门走。 |
| 左、右侧座 | 同侧门 | 座舱底板已回装，若任一中座在外，另一侧须保留出入口 | [Model 3 前排座椅，拆卸和安装](https://service.tesla.com/docs/Model3/ServiceManual/en-us/GUID-F35C5EC0-2817-4EB9-9898-377A193456D9.html)。座椅有导轨紧固件与电气接头，搬运经门洞。实车可开门作业，本模型用移走门总成表示腾出通道。 |
| 中置驾驶座、后中座 | 至少移走一把侧座及其同侧门 | 座舱底板已回装，可经任一仍敞开的通道放回 | 中置布局和侧向让位见 [座舱建模](../../../../../scripts/cars/cabin.py) 与 [通道表](free/inventory.ts)。这是本车的几何简化，两个中座彼此独立。 |
| 前、后保险杠外罩 | 无 | 前罩等前灯、散热器在位，后罩等两侧板在位 | [Model 3 前罩，拆卸 7、16](https://service.tesla.com/docs/BodyRepair/Body_Repair_Procedures/Model_3/HTML/en-us/GUID-7A57FF6F-1E44-4F2F-BB2A-7180C7182DFA.html) 及 [后罩，拆卸 6、11](https://service.tesla.com/docs/Model3/ServiceManual/2024/en-us/GUID-F402B391-CAB6-4A94-9251-8308FAD67585.html)。取下的是外罩及其饰件。省略轮拱内衬、卡扣与线束的单独松脱，防撞梁留车。 |
| 门玻璃、外镜各二 | 对应车门 | 门仍在地上，先装回门上 | [Model 3 门玻璃](https://service.tesla.com/docs/Model3/ServiceManual/2024/en-au/air/GUID-B53E192A-B7E8-4964-AC28-040717777204.html)、[外镜](https://service.tesla.com/docs/BodyRepair/Body_Repair_Procedures/Model_3/HTML/en-us/GUID-C6F4A0B4-0BCF-420D-BCF5-54A40ECE862B.html)。实物有升降器夹具及门饰板检修口。先拆门方便在地上看清玻璃与门的关系，实车检修并不要求卸整扇门。 |
| 尾盖、四盏灯 | 尾盖无，前灯等前罩，尾灯等尾盖 | 灯先于罩或盖，侧板先于同侧灯 | [前灯](https://service.tesla.com/docs/BodyRepair/Body_Repair_Procedures/Model_3_2024/HTML/en-us/GUID-81A9DF0E-95F8-4812-8AEE-6165CC44085F.html)、[尾灯](https://service.tesla.com/docs/Model3/ServiceManual/en-us/GUID-E88BE7DF-537C-45D9-B35D-48DF509F0536.html)。实车可打开尾盖接近后灯，本站用整盖移开表示让出通道。 |
| 两只雨刷、前风挡、后风挡、后侧小窗 | 前风挡等两只雨刷，其余无 | 车顶先于固定玻璃，方向盘先于前风挡 | [前风挡步骤 5](https://service.tesla.com/docs/Model3/ServiceManual/2024/en-au/air/GUID-77A19293-AC1D-4DE3-8398-A934A422899C.html)、[后风挡总成](https://service.tesla.com/docs/Model3/ServiceManual/2024/en-us/GUID-05219A37-6CF0-4A38-AF42-567170C2A27A.html)、[后侧固定窗](https://service.tesla.com/docs/Model3/ServiceManual/2024/en-us/GUID-DA3186AC-495F-4827-8DCC-604214DF960A.html)。省略切胶、清胶、定位和固化。 |
| 各轮内衬、卡钳、刹车盘、悬架 | 内衬、卡钳等车轮，盘等卡钳，悬架等盘和内衬 | 先回悬架，再还内衬及盘，卡钳后于盘。侧板先于相邻内衬 | [轮拱内衬步骤 2](https://service.tesla.com/docs/Model3/ServiceManual/2024/en-au/air/GUID-0E559B86-3C41-4D62-8B20-6F70032A9BA4.html)、[前刹车盘步骤 5、8–10](https://service.tesla.com/docs/Model3/ServiceManual/en-us/GUID-6AFE68E6-6461-4661-A5FD-F40D90EF5209.html)、[减振器](https://service.tesla.com/docs/Model3/ServiceManual/2024/en-us/GUID-98975E70-BB90-41DD-8677-AEFD0F1FDE1A.html)。查到的前刹车工艺是暂挂卡钳、让开盘面，未要求拆断制动管。本车四角都把避让画成移走整个卡钳。 |
| 方向盘、仪表台、油门和刹车踏板、转向机构 | 先开前风挡通道，依次移走方向盘、仪表台，两个踏板和转向机构才露出 | 踏板与转向柱须装在座舱底板上，先于仪表台 | [转向柱拆卸步骤 2–8](https://service.tesla.com/docs/Model3/ServiceManual/2024/en-us/GUID-093EE245-9235-485E-A7D6-FB9DDCF4DCA6.html)有控制模块、仪表台下部和遮板。整个仪表台与前风挡依次移走是给本车中置驾驶席留出俯视操作面。 |
| 蓄电池、空滤、线束、散热器、发动机 | 电池及空滤等机盖，线束等电池，散热器等前罩。发动机等空滤、线束、散热器 | 按相反顺序。发动机与变速箱接合处以独立支撑和解开螺栓表示 | [Mazda MX-5 发动机拆装，步骤 1、9–13、16、19–20](https://www.mx5manual.com/page.html?docid=SM352681)列出电源、线束、进气和冷却管的处置。手册经下方取出动力总成，本车向上展示并把解开管线简化为取走相连部件。未找到这辆虚构车的实测拆卸力。 |
| 车顶、左右侧板 | 车顶等两门和四块固定玻璃。各侧板等同侧门、机盖、后罩、同侧两灯及两处内衬 | 车顶先装在座舱底板上，侧板可独立回装 | [车身建模](../../../../../scripts/cars/body.py)、[蒙皮分割](free/partition.ts)。保留承力件 `Cell`，把焊接和胶合看成可逆的分界，不代表量产车可徒手掀顶。 |
| 座舱底板、传动轴、差速器含半轴、变速箱 | 底板等车顶、四座、两踏板和转向机构，轴等底板，差速器和变速箱等轴 | 两端装好再连接轴，盖回通道 | [MX-5 变速箱](https://www.mx5manual.com/page.html?docid=SM353149)、[传动轴与滑动叉、配对法兰](https://www.mx5manual.com/page.html?docid=SM352908)。轴连接两端，拆底板是从上看清传动轴的展示顺序。 |

### v4 清点、许可和演示参数

[校验清单](assets-v4.sha256) 对应的 `coupe.glb` 有 43 个顶层节点、38 个网格定义、39 个材质。按每个节点所用图元的索引访问器 `count / 3` 汇总，共 201 批、351,402 个三角形，共用网格按出现次数计。节点和操作组不一一对应。下表为对本地文件的核对，日期同上。

| v4 节点或系统 | 拆分和内侧处理 | 桌面抓取组 |
| --- | --- | ---: |
| 轮、轮心及机盖 | 轮辋内筒、胎肩、机盖内板和压筋保留。重作通孔法兰、留车螺柱和六角通孔螺母 | 9 |
| 门、门玻璃、外镜、座椅、前后罩 | 门内板、拉手、铰链及窗台，四座含底面与导轨。沿灯下轮廓切罩，补内翻边及固定舌，保留格栅背壳、扩散器 | 12 |
| 尾盖、灯、雨刷和固定玻璃 | 四灯各带灯体，前后风挡和两块后侧窗有磨边，后窗灯座归顶框 | 11 |
| 轮拱、制动和悬架 | 逐角取内衬、卡钳、带孔盘和带螺柱的悬架。前支柱上端在 (1.349, 0.845, ±0.664) m 附近向下修正 46 mm，避开机盖内板 | 16 |
| 驾驶舱与传动 | 方向盘、仪表台、两个踏板、转向机构、传动轴、差速器和变速箱。保留转向节叉，补柱套和夹耳 | 8 |
| 机舱 | 蓄电池、进气、线束、散热器和发动机。电池托盘从轮罩下移至右纵梁内肩，方便抓住接线盒。补支架、端子线、风扇框、管路、皮带、轮毂、线夹和落地线束 | 5 |
| 上车身及底板 | 顶框、左右翼子板连门槛、座舱底板。冲压梁、轮罩支撑、动力总成支点留下，补固定耳和拉带 | 4 |

合计 **65 组**，其中四组各五颗螺母，另留一副骨架。触屏窄边小于 710 CSS 像素时为 **33 组**。门带窗和镜，前罩带前灯和散热器，后罩带后灯，尾盖带后窗，顶框带雨刷、前风挡和后侧窗。仪表台带方向盘及踏板，蓄电池带线束，轴带差速器，各轮位的内衬、盘、钳、悬架合组。每组落地后各件仍分开放置。

- [车轮孔位](../../../../../scripts/cars/wheels.py) 与 [横向缩放](../../../../../scripts/cars/build.py) 给出五孔半径 55 mm、相位 0.25 + π/5 弧度，间隔 72°。轮半径 383.759 mm，胎肩半宽约 119.55 mm（143 × 0.836）。[侧倒](free/motion.ts) 以胎肩截面旋转后对地支撑高度的最大值为下限，沿 +X 滚动的角位移为 −路程 / 半径。
- 本作设计值包括支承升高 72 mm、车门示意开启 6°、替换玻璃边深 5.5 mm、钣金翻边深 11 mm、收齐后螺母中心距 47 mm。五颗始终原尺寸。落点按 10 mm 取整，俯视包围矩形间至少留 50 mm，工作区为 17.2 × 14.7 m。落地时间按 [NIST SP 811 附录 B 的标准重力](https://tsapps.nist.gov/publication/get_pdf.cfm?pub_id=200349#page=69) 9.80665 m/s² 取 9.81 估算后限幅。质量感、回弹、线束弯曲与碰撞声为拟合，没有实车质量或声级读数。
- [状态校验](free/layout.test.ts) 在两张图中把备选出口也计为有向边，验证无环。任一合法状态中，按拓扑序最靠前的未拆组一定可取，逆序最靠后的已拆组一定可装。另用固定种子随机走两组各 15,000 条路径、反向逐件回装。在 512 个中途状态下切换操作方向和屏幕分组，分别走到全拆、全装，检查每条提示都能立即执行。另验落地包围范围和分享往返。本模型未做运动中全三角网格连续碰撞求解。
- [建模脚本](../../../../../scripts/cars/)、[分件](free/model.ts)、[五金件](free/hardware.ts)、[翻边与机件](free/details.ts)、[机舱](free/bay.ts)、[地面](free/floor.ts) 均为本站原创，沿用上表的 Innerscene CC0 发动机铸件。实物资料仅作核对，未引入手册图片、录音或第三方贴图。新声音的制作和使用见本页声音来源。
