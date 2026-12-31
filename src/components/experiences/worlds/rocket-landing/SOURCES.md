# 站着回来 · 事实、模型和素材

公开规格、着陆算例与原画面素材的访问日期为 **2026-12-29**。从分离到甲板一节另列访问日期。研究对象是 Falcon 9 同级的可回收一级，带级间段。外观为自建的无标志模型。画面把几组公开条件放进同一个算例，不对应某一次任务的实录。实物数据、论文使用的参数和本页的选择分开列出。

## 公开规格和飞行过程

| 项目 | 采用的事实与边界 | 出处 |
| --- | --- | --- |
| 箭体和发动机 | 直径 3.66 m，两级含整流罩全高 70 m。一级贮箱壁为铝锂合金，搅拌摩擦焊接，级间段为碳复合材料。9 台发动机，中间 1 台、外圈 8 台。4 片栅格舵，4 条折叠腿。 | [制造商用户手册，2025 年 5 月，§2.3、表 2-1](https://www.spacex.com/assets/media/falcon-users-guide-2025-05-09.pdf#page=19) [UG] |
| 一级高度 | 着陆时连级间段高约 160 ft，换算 48.768 m。资料未标出对脚垫和喷管的测量基准。画面分成喷口到顶部 47 m，加脚下净高 1.75 m，合计 48.75 m，分段是建模选择。另有资料列 42.6 m，不拿它当作回收总高。 | [范登堡基地环境评估附录，一级回收尺寸](https://www.vandenberg.spaceforce.mil/Portals/18/documents/Environmental/EIAP-2016-04-1_EA_Falcon9_Boost-back.pdf?ver=ICyyMrxyiTGXagCmf29TXA%3D%3D#page=343) [VAFB]、[FAA 运载火箭资料表，2018，Falcon 9](https://www.faa.gov/about/office_org/headquarters_offices/ast/media/2018_ast_compendium.pdf#page=149) [AST] |
| 起飞质量与外形 | 厂方给出 549,054 kg，算例取整为 549 t。整流罩直径 5.2 m、高 13.1 m。实际搭载质量和任务有关。 | [制造商参数页，Overview 和 Fairing](https://www.spacex.com/vehicles/falcon-9/fairing) [F9] |
| 舵面 | 有钛制和更早的铝制版本。画面选钛制。 | [Spaceflight Now，2017-06-25，引述设计方对更换栅格舵材料的说明](https://spaceflightnow.com/2017/06/25/falcon-9-rocket-launching-sunday-sports-fin-upgrade/) |
| 海平面推力和节流 | 单台额定 845 kN。手册列海平面推力 190,000 至 108,300 lbf，最低约 481.74 kN，为额定推力的 57%。这里使用单机数据。 | [UG §2.3 和表 2-1](https://www.spacex.com/assets/media/falcon-users-guide-2025-05-09.pdf#page=20)、[NIST SP 811 附录 B，pound-force](https://www.nist.gov/pml/special-publication-811/nist-guide-si-appendix-b-conversion-factors/nist-guide-si-appendix-b8) |
| 为什么能翻转 | 分离后靠冷气姿控改变指向。翻转不是瞬间反转速度。 | [范登堡基地环境评估，返回过程](https://www.vandenberg.spaceforce.mil/Portals/18/documents/Environmental/EIAP-2016-04-1_EA_Falcon9_Boost-back.pdf?ver=ICyyMrxyiTGXagCmf29TXA%3D%3D#page=284) |
| 点火和回收 | 再入点燃 3 台。最终着陆用 1 到 3 台，本例只重启中央 1 台。平台有 4 个定位推进器。远程机械装置固定一级，确认安全后人员才上船。结尾是这一时刻，着陆时甲板无人。 | [FAA 最终环境评估，2020，§2.1.2.3，PDF 第 41 至 42 页](https://www.faa.gov/sites/faa.gov/files/space/environmental/nepa_docs/SpaceX_Falcon_Program_Final_EA_and_FONSI.pdf#page=41) [FAA] |
| 一次海上回收的时序 | 2026-08-12 UTC 的 SL-17-49 任务页面列出发射后 2 分 25 秒一级关机、2 分 29 秒分离，5 分 59 秒至 6 分 22 秒再入点火，7 分 56 秒着陆点火，8 分 19 秒着陆。最后一段相隔 23 秒，不能套用到所有任务。 | [任务发布页，Flight Timeline](https://www.spacex.com/launches/sl-17-49) |
| 船 | 早期公开平台长 300 ft、船体宽 100 ft，含两翼甲板宽 170 ft。模型取整为长 91 m、船体宽 30 m、甲板宽 52 m。 | [TechCrunch，2014-11-22，转引设计方的尺寸说明](https://techcrunch.com/2014/11/22/space-x-x-wing-rocket-drone-landing-pads/) [ASDS] |
| 结尾的“以前” | 指这类飞向海上的一级在未能常规回收时的去向。早期有回收尝试，也有其他可回收型号，不能推广成所有火箭都曾一次性使用。 | [NASA，2015-12-28，Falcon 9 First Stage Landing](https://science.nasa.gov/image-article/apod-2015-december-28-falcon-9-first-stage-landing/) |

## 着陆算例

- **质量**　采用 [Aerospace 2025，12(2)，111，表 1](https://www.mdpi.com/2226-4310/12/2/111) [MPC] 的一级干重 25.6 t 和起飞推进剂 395.7 t。这是论文采用的估计值，FAA 资料表没有公布推进剂质量。表中制导研究的推力约束不作为发动机规格。上部组合体用全箭取整质量减去这两项，得 127.7 t。
- **发动机**　[AST](https://www.faa.gov/about/office_org/headquarters_offices/ast/media/2018_ast_compendium.pdf#page=149) 给出一级真空总推力 8,227 kN，除以 9 后取 914 kN。[阿拉巴马大学学位论文，表 2.16](https://ir-api.ua.edu/api/core/bitstreams/cafcf02b-b6e7-47d8-a41b-24b1ba12a154/content#page=94) [UA] 列单台真空 914 kN、真空比冲 311 s、喷口面积 0.68 m²、质量流量 299.7 kg/s。[DLR 收录的回收制导研究，表 5](https://elib.dlr.de/140558/1/Ascent_descent_guidance_for_reusable_rockets.pdf#page=21) [DLR] 列 282 s 和 25,600 kg，282 s 只留作对照。
- **推力随气压变**　令 κ 为额定推进剂流量的比例。用 F = κ F真空 − p A，A = (914000 − 845000) / 101325 ≈ 0.681 m²，额定质量流量为 914000 / (311 × 9.80665) ≈ 299.69 kg/s。这组数推出海平面比冲 287.52 s。海平面最低推力折合 κ ≈ 0.6026，不能把推力百分比当成流量百分比。
- **空气和重力**　[1976 年美国标准大气，NOAA、NASA、美国空军](https://ntrs.nasa.gov/citations/19770009539) [SA] 给出海平面 101325 Pa、288.15 K、标准重力 9.80665 m/s² 和分层递减率。模拟用其低层公式至 86 km。地球取半径 6371 km 的球体，重力按距离平方反比变化。
- **实际数据只约束量级**　[直播遥测汇编](https://github.com/shahar603/Telemetry-Data) [TD] 是从画面读数再处理的公开数据，Unlicense。复核 SAOCOM 1A [事件](https://github.com/shahar603/Telemetry-Data/blob/master/SAOCOM%201A/JSON/events.json)和[逐秒记录](https://github.com/shahar603/Telemetry-Data/blob/master/SAOCOM%201A/JSON/analysed.json)，着陆点火标为 T+436 至 467 s，开始时高度 5.028 km、速率 313.747 m/s。那次落在陆地，示例只借约 5 km 和 31 s 的量级，不从直播末帧推断触地速度。Iridium NEXT 8 的[事件](https://github.com/shahar603/Telemetry-Data/blob/master/Iridium%20NEXT%208/JSON/events.json)和[数据](https://github.com/shahar603/Telemetry-Data/blob/master/Iridium%20NEXT%208/JSON/analysed.json)给出 T+337 至 353 s 再入，高度 45.55 至 31.15 km。旧算例取 45.6 km 作为再入起点。
- **阻力**　按迎风面积、密度、速率平方和马赫数插值曲线计算。无火下降曲线借鉴 [xeroxzen 的两次飞行拟合](https://github.com/xeroxzen/falcon-9-simulator) [F9S]，MIT，只取量级，不复制代码。[NASA 反推研究](https://ntrs.nasa.gov/citations/20170008725) [SRP] 说明喷流会改变激波和气动力。反推时仍保留 25% 阻力是这里的选择，尤其在亚声速段没有测量依据。改动比例会移动最佳点火高度。
- **初始状态**　沿用旧版地心平面质点积分，算至最后一段自由落体，再只积分竖直运动。为形成代表性初态选择 82 km 下游目标、再入最长 22 s、截止速度 450 m/s。该轨迹、返航推力方向和油量都是算例。真实下游距离、飞行次序和各段时长随任务改变。
- **倒推点火**　同一段无动力下落，速度向上为正。单台固定 κ = 0.69，步长 0.02 s，四阶 Runge–Kutta。对每个候选时刻积分至速度归零或高度归零，用带符号的高度误差求根，在末步内先二分求最低点，再沿下降段求触地时刻，避免漏掉同一步内先触地后回升的情况。以旧版到达 5 km 的时刻为基准，约晚 0.248 s 点火。此时距触地约 4917 m、下落约 333.36 m/s、总质量约 33.35 t。燃烧约 30.39 s，落地质量约 27.07 t，剩约 1.47 t 推进剂。最低推力与重力之比从约 1.57 到 1.81。竖直减速到零后若仍点着火就会回升。
- **早、晚、正好**　同一模型提前 0.1 s，在约 14.14 m 处反向。推迟 0.1 s，撞击约 17.49 m/s。零偏差时触地速度约 0。算例假设脚架能承受 3 m/s。若在高度 3²/(2 × 9.80665) ≈ 0.459 m 以内先停住，就关机，按局部恒定重力自由落到甲板，触地速度不超过 3 m/s 才判落稳。更高处停住则保持点火，展示回升。保留理论解精度，只将拖动的时间偏差量化到毫秒，−3 至 +2 ms 内为落稳。这些阈值和时间绝不是实箭容差。真箭能变油门，可行点火时段更宽。见同目录 descent.test.ts、play-mode.test.ts、ignition-window.test.ts 和 landing-burn.test.ts。

## 从分离到甲板

本节新增资料访问于 **2026-12-30**。以下数值供复算。没有找到同一枚一级的姿控喷口脉冲、各舵面完整气动数据库、回收当天海况和飞行软件控制律。仿真中的角速度、舵效、海况和控制律均由本页设定。

### 翻身

[OpenStax《大学物理》卷一第 11.3 节](https://openstax.org/books/university-physics-volume-1/pages/11-3-conservation-of-angular-momentum)给出角动量守恒的条件。[NASA JPL《太空飞行基础》第 11 章](https://science.nasa.gov/learn/basics-of-space-flight/chapter11-2/)和 [NASA Glenn 火箭控制](https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/rocket-control/)解释姿控力矩。该型一级使用冷气的依据见前表 [VAFB]。

`passage.ts` 把固定转动惯量的一级视为平面刚体。没有净外力矩时角速度保持不变。每次点按给一个恒力矩短脉冲，反向施加同等角冲量即可抵消。重叠脉冲分别积分，脉冲之间不加阻尼。每次历时 0.18 秒，改变角速度 ±0.225π 弧度每秒，均以画面时间计。演示按四倍速理解，同向净脉冲最多累计三次。演示转过 2.84 弧度，姿势、约 95 千米的取景高度、地球弧度和可见白气为示意。只演姿态，不根据画面朝向推断速度方向。

### 再入

三台发动机的依据见前表 [FAA]，再入高度量级见 [TD]。`compareEntry` 在同一个模型状态分叉，高度 45,596.53 m，速率 1,092.59 m/s，质量 42,519 kg。沿用上节大气、阻力、重力和质量变化模型，用 0.02 秒一步的平面四阶积分，对照全流量逆速推力与无推力两条轨迹。以高度插值，两次回放均用 5 秒，真实模型耗时不同。

| 到达 38 km | 模型耗时 | 速率 | 热流示意 |
| --- | ---: | ---: | ---: |
| 反推 | 9.53 s | 496.29 m/s | 7.99% |
| 不点火 | 6.85 s | 1,152.33 m/s | 100% |

参考 [Sutton 与 Graves，NASA TR R-376](https://ntrs.nasa.gov/citations/19720003329) 及 [NASA 热防护估算，PDF 第 4 页](https://ntrs.nasa.gov/api/citations/20080013535/downloads/20080013535.pdf#page=4)的驻点对流热流关系。仅借用 √(ρ/R) × V³ 的量纲缩放，约去相同的有效半径 R，基准固定为不点火到达 38 km 时的值。同高度终点之比为 (496.29/1152.33)³。原关系面向钝体高焓气流，本例速度较低，箭底形状和反推流场也与其条件不同。红光仅表示相对气动加热，未计算材料温度、辐射、累积热量或喷流造成的局部热斑。物理限制另见下文 DLR 研究。

### 舵面和落点

[NASA Glenn，火箭气动力](https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/rocket-aerodynamics/)及[升力方程](https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/lift-equation/)给出动压、受力面积、力臂与姿态响应的物理基础。`gridForecast` 取参考轨迹着陆点火前 11 秒，每 0.05 秒取一次中点状态。首个采样点约在 9.35 km、472 m/s。用两片等效舵总面积 2 × 1.5 × 1.2 m²，横向力取动压乘面积乘 0.58 sin(2δ)，舵偏 δ 在 ±27° 以内。横向阻力取动压乘箭体截面积乘横向速率与总速率之比再乘 0.9，方向与横向速度相反。力矩按舵铰至 0.47 倍箭长处的力臂估算，转动惯量近似 mL²/12，角加速度含 −3.8ω − 6.6θ 的阻尼及回复项。反推阶段假设横向速度匀减至零。

初始偏差取 235 m，二分求得约 12.73° 对中。中心误差不超过 14 m 显示对准，给脚架留出余量。倾角在竖屏放大 2 倍，横屏放大 2.42 倍。船放大、圈的水平位移压缩，指示的是预估落点。转向只对一个横向自由度建模，不反馈到下一幕。

### 在起伏的甲板上练习

`practice.ts` 的四次实时下落各自独立。为把一次尝试缩短到几秒，初始脚下净空设为 190 m，向下 12 m/s，总质量 27,900 kg。沿用 [UG] 节流下限和前文竖直动力学，每步 0.02 秒。海面给甲板两项升沉 0.46 sin(a) + 0.19 sin(b) m，其中 a = 0.878t + φ，b = 0.732t + 1.7 − φ，φ 每次增加 1.68 弧度。横摇为 0.017 sin(a + 0.46) + 0.007 cos(1.44t − φ)，纵摇为 0.009 sin(b − 0.78)，角度用弧度。这是指定的周期运动，未解船体与波浪的耦合。

对四个脚垫各自的甲板位置取最高接触面。在一步之内先找相对下落速度为零的时刻，再在下降段求首次接触。按下只点火一次，程序二分选择一个固定流量，目标相对速度 1.25 m/s，达不到时取阀门限值。最小流量仍提前停下则回升，触地相对速度超过 3 m/s 则判撞击。两个光标以 κ = 0.764 反算点火高度，约为脚下 83 m，落在开始后约 3.6 秒。判定只看计算结果。着陆后的支撑、腿压弯、火、倾倒和入水为按撞击速度调时的动作示意，未做结构、燃烧或浮力仿真。三条烟迹的算例仍为固定甲板和固定流量。

### 触地和收尾

`touchdown.ts` 的运动只在积分已经判定落稳后生效。以相对触地速度 v（米每秒）调节动作。箭体相对甲板压下 0.23 + 0.066v 米，甲板下沉 0.11 + 0.024v 米，镜头跟随 0.34 + 0.05v 米，三者分别在接触后 0.184、0.264 和 0.303 秒达到最大位移。回弹后 1.6 秒内平复。落腿主梁长度 L 不变，压缩量 d 使支腿与箭身向上方向夹角的余弦增加 d/L。用甲板法线和四个脚垫的最低点求喷管高度。甲板有倾角时，箭体用 0.32 秒随甲板摆正。减少动态时没有镜头下沉。

上述幅度、阻尼和时间均为本场景的表现设定，未采用实测结构响应，也不参与点火窗口或着陆速度的计算。甲板上的热气和晨光按画面时间变化。站住一幕后留 9.6 秒，其中光照变化和固定、登船、驶离的间隔均压缩示意。已在练习中落稳时，延续触地后的时间。分享链接和减少动态直接显示定格。

### 声音

[NASA Glenn，声速](https://www.grc.nasa.gov/www/k-12/VirtualAero/BottleRocket/airplane/sound.html)给出 a = √(γRT)。`acoustics.ts` 用 [SA] 的气温和声速，将发动机到距着陆中心 18 m 的甲板收音点的直线路径等分 12 段，按中点声速累加传播时间。开场约 15 秒模拟时间，随中段加速播放，低空练习的示范点火约 0.25 秒。忽略风场、折射和多径，声级随距离的变化为听感设计。掠过时的风声与再入气流取近处听点，翻身时外部真空静音。`sound.ts` 用距离、速度和推力控制气流和甲板水雾拟音的音量与频带，触板和金属冷却分开触发。

## 画面约定与许可

- 开场从最后一次点火前 2.45 s 开始。中段播放最高加速到 4 倍，点火和触地附近为原速。上拖提前、下拖延后，归一化位移 u 对应 13u + 167u³ 毫秒。居中一段被放大。烟迹按模拟采样，竖向压缩、横向错开，弯向侧面不表示水平飞行。最后的回升按积分结果绘制。接触或进入上述关机条件即熄火，撞击姿态、空中倾角、脚架提前 6.4 s 用 2.6 s 张开均为示意。
- 几何由本目录的 booster.ts、hardware.ts、rocket-geometry.ts、droneship.ts、recovery.ts 现场生成。级间段取 6.6 m，栅格舵取 1.5 × 1.2 × 0.3 m，腿长取 8.5 m，展开 120°，对脚间距约 18.62 m。船面高出海面 3.2 m，挡墙 7.5 m，人员高约 1.75 m。固定装置以履带底盘和四个支撑点示意，只有结尾定格时在箭下就位。这些局部尺寸均为示意，未找到同一构型完整公开制造图。焊缝、积碳、热斑和色彩为原创程序纹理。
- 羽流随外界气压降低而扩展，明暗、激波间隔和蒸汽量为示意。参照 [FIU，环境压力与喷流形状](https://web.eng.fiu.edu/allstar/rocket3.htm)、[NASA，§8.2 图 8.2-1](https://ntrs.nasa.gov/api/citations/20190001341/downloads/20190001341.pdf#page=76)。[DLR 再入和着陆反推传热研究](https://elib.dlr.de/119265/)指出喷流与来流相互作用，侧壁存在局部热负荷。不能把再入点火简化成火焰隔热。
- 海面沿用本站 GPU 逆 FFT 和深水色散。有效波高设为 0.9 m，太阳方向、雾层、云高、反光和伴飞机位均为取景选择。开场和拖火苗以静止甲板判定触地，实时点火练习另算甲板运动。落水以圆柱和船舷的几何接触限制倒下的姿势，箭身越过平均水面才出现水花，忽略局地小波。
- **唯一外来画面素材**为 Greg Zaal 的 [The Sky Is On Fire](https://polyhaven.com/a/the_sky_is_on_fire)，[Poly Haven CC0](https://polyhaven.com/license)。从 8K HDR 全景截取无建筑的云层，编码为 art/dawn.webp。原片为暮色，这里借云层表现黎明，太阳和水面由程序生成。scripts/rocket-landing/sky.mjs 用于重制，clouds.mjs 自行积分三维密度和光照生成 art/cloud-data.webp，scripts/rocket-landing/weather.mjs 自行生成 art/weather-data.webp 的云量、光照和高云通道。地球边缘、云层俯视和海雾均用程序绘制，未用卫星图像或第三方体积数据。各尺寸封面来自本场景的首帧。
- 甲板火焰和烟雾图集为本站原有的 Blender Mantaflow 与 Cycles 原创输出，使用 public/assets/rocket-landing/vfx/1k 内 6 张 WebP，制作方法及权属见同路径上一级 SOURCES.md 和 tools/vfx/。Three.js 和其几何工具为 MIT，控件图标来自站内 Phosphor（MIT）。页面不嵌入厂方照片、商标、视频或音乐。

## 声音来源

本轮新增的拟音和环境声音由 OpenAI Sound 生成。生成提示词和剪辑区间见 [声音清单](../../../../../scripts/sound/prompts.json) 中的 `rocket-landing`。成品随站点及离线应用提供，按仓库 `LICENSING.md` 的原创内容条款使用。
