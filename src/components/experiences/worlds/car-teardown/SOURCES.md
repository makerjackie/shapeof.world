# Car teardown: sources, assembly and model limits

这是一辆虚构的前置后驱双门概念车。开场及拆解采用自建车身，其他近景仍采用 CarConcept。发动机采用 Innerscene CAD 分件，运动由本项目计算。它不代表某品牌车辆或可制造设计。长度单位 m；+X 向前、+Y 向上、+Z 向右。参数入口是 `vehicle-spec.ts`，资产安装与 URL 配置在 `asset-config.ts`。

The opening and the seven-system view use original bodywork, running gear and cabin geometry. The detail views still use the attributed v2 assets. Both share the same wheel centres, engine and kinematics. The separation distances are illustrative.

## 开场与七系统拆解用车（v3）

这是为本站设计的虚构双门轿跑。车身曲面、轮组、白车身、内饰与悬架由本站用 Blender 生成，脚本在 `scripts/cars/`。机舱内保留原 Innerscene 直列四缸 CAD（下表）。尺寸用米。拆解间距及引线为示意，不是维修顺序。

以下资料于 2026-12-30 查阅。照片只用于私下检查比例，不进入模型、贴图、站点或交付图。表中实车数值是参照，未代入本站的动力学计算。

| 核对项 | 数值或观察 | 原始资料 |
| --- | --- | --- |
| 前置后驱双门车比例 | Vantage 长 4465、宽 1942（不含镜）、高 1273、轴距 2704、前悬 896、后悬 865 mm。车顶顶点在两轴中点之后，后翼子板在轮拱上方隆起。 | Aston Martin [Vantage Hyper Red，附件 1](https://media.astonmartin.com/vantage-hyper-red-press-kit/?lang=eng) 与[前置后驱布局说明](https://media.astonmartin.com/introducing-new-vantage-engineered-for-real-drivers/?lang=eng) |
| 直四轿跑、制动及悬架 | GR Supra 2.0 为直列四缸，长 4379、宽 1854、高 1292、轴距 2470 mm。前麦弗逊支柱，后五连杆，前后通风制动盘。 | Toyota GB [GR Supra 2.0 规格表](https://media.toyota.co.uk/the-toyota-gr-supra-2-0/) 与[同代外观照片](https://media.toyota.co.uk/images/gr-supra-3-0l-manual-exterior-static-2022-current/) |
| 风挡、座舱与尾门的转折 | 对照侧面、斜前、斜后和高机位照片，检查前轮到 A 柱的距离和座舱在后轮之前的收束。 | Jaguar [2021 F‑TYPE R Coupé 摄影集](https://media.jaguar.com/en-us/image-packs/2021-jaguar-f-type-r-coupe)，仅看轮廓，不据此推断传动方式 |
| 本站的安装尺寸 | 轴距 2799.743、轮距前 1952.168 / 后 1964.218、轮半径 383.759 mm，沿用 v2 的实测几何。轮胎与轮辋无商标或规格标注。 | 下表及 `vehicle-spec.ts` 的 `dimensions`、`wheels`，未用实车比例反推 |
| 钣金缝 | 可见开口标称约 4 mm，按本次造型要求设定。属于设计选择，未找到适用于所有车型的统一标准。 | `scripts/cars/body.py` 的 `GAP`，视角、卷边和曲率会影响投影宽度 |

### 导出实测与装配

2026-12-31 在本地对照 `vehicle-spec.ts`、`asset-config.ts` 和导出的 glTF 位置范围核对。以下为这辆虚构车的尺寸。

| 核对项 | 数值与范围 | 依据 |
| --- | --- | --- |
| 外廓 | 长 4775、宽 2259、高 1418 mm，含外后视镜宽 2534 mm。前悬约 1063、后悬约 912 mm。 | `scripts/cars/build.py` 的 `check_geometry`，其中 `Shell` 的 X 范围为 −2.3122 到 2.4627 m，车高取 `Canopy` 到地面。为保留原有轮距和轮胎，这辆车比表中的实车宽。 |
| 制动盘 | 前 320 × 28 mm，36 条通风筋。后 300 × 12 mm，实心。 | 本站制动系统的示例参数，见 `vehicle-spec.ts`、`brake-render-geometry.ts` 和 `scripts/cars/wheels.py`，与上表实车参照独立。 |
| 四缸机 | 沿用 CAD 原比例，曲轴中心 (1.56, 0.305, 0) m。拆开时沿 +X 移动 1.51 m，细线指回原安装位置。 | 下面的 v2 CAD 测量值，进气口和支座位置见 `scripts/cars/systems.py`。位移是为看清部件设定的展示距离。 |
| 运动范围 | 车身、座椅、悬架、线束及传动外壳在总览采用静止姿态。 | `coupe-layout.test.ts` 以 1% 步长检查同轴拆分、车轮与制动盘的间距、气缸盖与前横梁和横向线束的让位。没有进行每个紧固件的完整干涉分析。 |

曲面、网格、材质、影棚反射、加载静图均为本站原创，许可见 [LICENSING.md](../../../../../LICENSING.md)。无新增第三方内容。使用 [Blender 官方 Python 模块](https://pypi.org/project/bpy/5.3.1/) 离线建模和导出，网页不包含 Blender 程序。外壳采用 Draco，烘焙遮蔽写入顶点色，金属粒、胎肩纹和盘面磨痕由着色器生成，无外部贴图。脚本与校验方法见 [tools/README.md](tools/README.md)。

## Reused assets and licenses

| Asset | Author and primary source | License | Changes and use |
| --- | --- | --- | --- |
| CarConcept | Eric Chadwick, © 2024 Darmstadt Graphics Group GmbH, based on Unity Fan. [Khronos asset](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept), [license](https://github.com/KhronosGroup/glTF-Sample-Assets/blob/main/Models/CarConcept/LICENSE.md) | CC BY 4.0; logos/trademarks are excluded | Preserved native scale and exterior proportions. Converted axes, recentered wheelbase, removed Khronos plates/emblem and branded tyre image, removed placeholder engine, axles and incompatible source brakes. Rigid wheels are aligned to their actual axle; doors, hood, cabin and shell separate in stages. Paint adjusted; Draco geometry and embedded KTX2 retained. |
| Original Concept Car 004 | [Unity Fan / unityfan777](https://sketchfab.com/3d-models/free-concept-car-004-public-domain-cc0-4cba124633eb494eadc3bb0c4660ad7e) | Creator description explicitly declares CC0; platform API metadata previously said Free Standard | Attribution chain only. We use the independently licensed Khronos derivative above; the original download is not included. |
| Four Cylinder Inline Piston Engine — Assembled | [Innerscene](https://www.innerscene.com/tools/library/3d-parts/four-cylinder-inline-piston-engine-assembled-bc359a0b) | CC0, public domain | STEP converted to mesh; 1.5 mm casting bevels, authored material palette, baked source transforms and motion pivots. Removed static cams/springs/belt in favor of calculated profiles, deforming springs and moving timing chain. Added hoses, wiring, coils, mounts, radiator and reservoir. |
| Metal032 | [ambientCG](https://ambientcg.com/view?id=Metal032), [license](https://docs.ambientcg.com/license/) | CC0 | Downloaded for comparison but **not shipped or loaded**. Cast iron, aluminium, steel, rubber and plastic use original numeric materials; the CarConcept surface maps remain part of its CC BY asset. |
| Mesh simplification | [meshoptimizer](https://github.com/zeux/meshoptimizer), Arseny Kapoulkine | MIT. The existing `meshoptimizer/simplifier` produces reduced shadow silhouettes at runtime. Displayed surfaces and picking retain their own geometry. |
| Decoder runtime | Google Draco and Basis Universal, distributed in Three.js | Apache-2.0 | Self-hosted decoder JS/WASM next to assets. Production upload must include the upstream license notices. Three.js MIT; no new runtime package. |

The two in-world loading frames in `art/` show the original v3 coupe. Recreate them with `tools/render-arrival.mjs`. The CarConcept credit above covers the remaining v2 views.

In v2, the central lower dashboard, steering assembly and pedals are translated rearward by 0.48 m as rigid parts to accommodate the longitudinal engine. The silhouette, glazing, seats and vehicle scale are unchanged. A new firewall has an opening for the transmission tunnel. The bay inspection view hides the overhanging canopy glazing so the engine remains visible. This is an authored front-engine conversion, not a claim about the source car's factory arrangement.

本项目增加的软管、附件安装件和防火墙为虚构装配。静态外观不是燃油、冷却或 ECU 仿真。参考图仅供私下对照，未复制其几何或图像。

## Measured geometry and chosen parameters (v2 and shared mechanics)

| Parameter | Value and evidence |
| --- | --- |
| Body native envelope | 4.357386 × 2.542321 × 1.148896 m, including original wheel poses/mirrors; no nonuniform scale |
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

For v2, the core block/head/cover envelope versus every source car triangle is checked during preparation. At this installation no body/hood/dashboard triangle crosses those envelopes after the central controls are moved. This conservative geometry check is not a full collision sweep over every hose, wire or suspension travel.

The body inspection cards isolate complete meshes for the steering wheel, dashboard and footwell. Menu and share targets use the installed GLB's node bounds. Four staggered seat backs are visible in the upholstery meshes grouped by finish. The driver sits on the centre line and the 0 km/h on the dashboard is a fixed texture. Along the car's transverse axis, `InteriorSteeringWheel02` spans about 340 mm and `InteriorPedalBrake` about 160 mm. The clear coat, tinted reflections, seat fabric, rim and rubber roughness are exhibit finishes. Existing texture and mesh data are shared across the views.

## How to read the animation

The same crank angle drives the flywheel, pulley, firing sequence, pins, rods and pistons. The original 45° CAD bind pose has been removed. Each rod keeps 175 mm between its bore centres as the crank turns. The camshafts turn at half speed through the 20 and 40 tooth sprockets. The 260 timing links move with their sprockets. The accessory pulley speed ratio is 78/38.

The first cutaway shows cylinder one with one intake and one exhaust valve for visibility. The bank includes all sixteen valves. Their lift also compresses the springs. The spark starts before top dead centre. The flame front, blue intake stream and exhaust stream illustrate sequence and direction. The 10.5 compression ratio corresponds to a 10.53 mm equivalent flat clearance above the 100 mm stroke. This is an illustrative volume.

Giving gas changes the prescribed engine speed. The road experiments have their own initial conditions. The wheel cutaway uses the wheel centre as a moving reference frame. Its tread and road are tied to the same distance by the no-slip constraint. Forward friction is shown for a driving wheel under traction. The exploded view changes spacing for visibility. It keeps parts in phase while separated, and follows no service sequence.

Web Audio schedules ignition and valve impulses against the same angular clock. A resonant exhaust, mechanical noise, gear mesh, rolling and brake sounds respond to their respective controls. Slow motion separates the impulses while retaining their short attack. These sounds are synthesized for the exhibit. No car recording or music plays. Sound levels, radiation and microphone position are illustrative.

## Part cards

Every inspectable group (106 across seven systems) has a card: name, function, how it works with its neighbours, a typical material (or, for CarConcept parts, the visible finish: the source states no materials), quantity, key data, and the origin of its shape: **CAD mesh** (Innerscene, CC0), **CarConcept mesh** (CC BY 4.0) or **teaching model built from parameters**. Display limits (20× brake gaps, illustrative harness routing, coil shapes, chain links) are printed on the card.

Engine card dimensions are axis-aligned bounds of the installed CAD parts, measured in the engine frame (crank axis at origin) in the running world, 2026-12-20: block 456 × 385 × 244 mm; liner outside diameter 94.9 mm; head gasket 1.5 mm; head height 96.5 mm; cam cover 447 × 231 mm; crankshaft length 588 mm; flywheel 246 mm × 24 mm; piston 88 mm × 54 mm; valve head 23 mm; intake plenum Ø72 × 384 mm; runner outside diameter 40 mm. The timing housing at x = +226…+244 mm is the front (timing) end. Sump depth ≈ 100 mm and length 468 mm follow the sump envelope above. Bore, stroke, rod centres, displacement, valve timing, lift and the 78 / 38 mm accessory pulleys are the values in the tables above. Procedural valve springs (6 turns, Ø15 mm, 2 mm wire, 25 mm installed length at zero lift) and the 260-link chain are illustrative.

Wheel and tyre cards use the measured CarConcept wheel radius 0.383759 m; no tyre size marking is asserted. "How it works with its neighbours" sentences describe the generic arrangement of these assemblies (principle references below); they are not claims about a specific production car.

## Mechanical equations and boundaries

Slider-crank: `s = r cos θ + sqrt(l² − r² sin² θ)`, with cylinder phase `(θ − firingOffset) mod 720`. Valve lift is `L sin²(π(φ−open)/(close−open))` in the open interval. Gas is stroke-colored, not calculated pressure or temperature. The prescribed speed leaves out combustion torque, oil dynamics, heat transfer and emissions.

Five-speed three-shaft gearbox: primary 22→32; first 15→39, second 21→33, third 26→28, fifth 35→19; fourth direct 1:1. Reverse 13→24 idler→36, negative ratio. Final drive 11→41. The primary and forward pairs have 54 teeth in total per mesh. The reverse idler has its own axis and meshes with 13 and 36 teeth, giving sums of 37 and 60. Normal module 2 mm, 20° pressure angle, 22° helix. Working flanks use analytic involutes; bevel/hypoid contact, generated root fillets, friction and load deformation are not manufacturing-grade simulations. Speed matching and dog indexing are prescribed. The cutaway stretches a 0.5 s shift to two seconds. At 800 rpm first gives 56.75 wheel rpm and third 137.02 rpm: **2.414×, +141.4%**. Fourth at 3,000 rpm gives 116.445 km/h with the measured radius. Neutral holds this unloaded output stationary.

Steering uses ideal Ackermann without tyre slip: inner front angle = steering-wheel angle / 15. Wheel path radii determine all four speeds. Cotangent difference = track / wheelbase. At 540° steering: inner angle 36°, rear-centre turning radius 4.8296 m, outer-front turning diameter 12.891 m. Rack/tie-rod poses are illustrative linkages, not a full constrained production linkage. Differential carrier speed = mean of rear wheel speeds; planet spin = half their difference × 16/10.

Hydraulics: pressure = pedal force × 3.5 × 4 / master area (23.8 mm bore). Front/rear piston diameters 57/38 mm. One piston force `F=P A`; rotor torque `2 μ F r`, μ=.40, effective radii .13/.12 m. At 300 N: 94.407 bar, front/rear piston force 24.090/10.707 kN, torque 2,505.41/1,027.86 N·m per rotor. The front piston pushes the inner pad; the floating body slides on guide pins and pulls the outer pad. Clearance/travel is enlarged 20×. The distance counter starts at first pedal application and includes subsequent coasting. The calculation assumes equal pressure, fixed friction and a 1 g adhesion cap. It leaves out thermal fade, fluid and seal compliance, load transfer, ABS control and human reaction time.

Suspension solves a two-degree-of-freedom quarter car with unilateral road contact at each axle: 360 kg sprung / 40 kg unsprung; spring 30 kN/m; tyre 250 kN/m; damping 2,000 / 3,000 / 4,500 N·s/m. Gravity is balanced at the displayed static ride height. A .9 m raised-cosine bump reaches the rear after wheelbase/speed; RK4 steps of 1/480 s are bisected down to 1/15360 s near contact changes. The road can push the tyre but cannot pull it. Peak readouts track absolute front wheel and front body travel every 1/480 s. The plot shows a sample every eight steps, so a narrow peak may fall between plotted points. The upward support force is max(0, 400 g + 250000 (road − wheel)) in SI units. Arms, dampers and fixed-turn springs follow the resulting state, including the exposed brake corner. Both sides share the same motion. Roll, bump stops and spatial multi-link constraints are omitted. Four quarters sum to 1,600 kg, intentionally a separate reference model from the 1,550 kg braking mass.

Body and electrical views describe placement and purpose; no structural stress, crash rating, battery chemistry or electric-current solution is calculated. Source CarConcept material allocation is unknown; old authored safety-cage strength colors are not shown as measured CarConcept metallurgy.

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

Red marks parts that carry the push of the gas. Slate blue marks the same parts when the wheels drive the engine. The colour shows the path, not stress or temperature. Along the drive line all four cylinders take turns firing. The model uses the firing order 1–3–4–2. The studio light is painted by `studio-light.ts`; no environment map is downloaded.

Checked 2026-12-29. Four bores of 89 mm × 100 mm give 2.49 L. First gear is 32/22 × 39/15 = 3.78, and the 41/11 final drive makes 14.1 in total, so 800 rpm at the crank gives 56.8 rpm at the wheels. Third gear totals 5.84 and gives 137.0 rpm. Torque figures ignore losses. An open differential splits the carrier torque equally, hence 7.0× on each half shaft in first gear. One power stroke per cylinder in two turns agrees with [NASA Glenn's four-stroke page](https://www.grc.nasa.gov/www/k-12/airplane/engopt.html). The average of the two axle speeds agrees with [MathWorks, Differential](https://www.mathworks.com/help/sdl/ref/differential.html).

## Principle references

- Heywood, *Internal Combustion Engine Fundamentals*, 2nd ed., 2018: [publisher](https://www.mheducation.com/highered/mhp/product/internal-combustion-engine-fundamentals-2e.html). Four-stroke background; not the source of this model's measured dimensions.
- Naunheimer et al., *Automotive Transmissions*, 2nd ed., 2011: [publisher](https://link.springer.com/book/10.1007/978-3-642-16214-5). Three-shaft transmission background; chosen tooth counts are original.
- [KHK gear dimension reference](https://khkgears.net/new/gear_knowledge/gear_technical_reference/calculation_gear_dimensions.html): involute/helical normal and transverse geometry. No diagrams copied.
- Gillespie, *Fundamentals of Vehicle Dynamics*, 1992: [SAE](https://saemobilus.sae.org/books/fundamentals-vehicle-dynamics-r-114). Steering/suspension background.
- Limpert, *Brake Design and Safety*, 3rd ed., 2011: [SAE](https://saemobilus.sae.org/books/brake-design-safety-third-edition-r-398). Hydraulic braking background. Publisher metadata was consulted; paywalled book contents are not claimed as reviewed.

## Loading and reproduction

The opening requests `/assets/car-teardown/v3/coupe.glb` (1,424,568 bytes). The shared `v2/engine.glb` (685,492 bytes) is prepared after the opening appears, or immediately if requested. The two models total 2,110,060 bytes. The other views retain `v2/car.glb` and the working mechanisms. Both sets use the v2 decoder directory. The Worker maps asset paths to R2.

For a self-contained local preview, mirror the files listed in [assets.sha256](assets.sha256) under the Git-ignored `public/assets/car-teardown/v2/` and check the digests from there. Generate the [v3 model](assets-v3.sha256) in the adjacent `v3/` directory. For different base URLs set `VITE_CAR_ASSET_BASE` (v2) and `VITE_COUPE_ASSET_BASE` (v3) separately. Asset preparation scripts live in [tools](tools/). The model binaries stay out of Git.

The English route is `/car-teardown` and the Chinese route is `/zh/car-teardown`. Running share links start the selected experiment with its settings. Paused links additionally store the pose and instrument readings. [Chinese notes and further primary references](SOURCE.md).
