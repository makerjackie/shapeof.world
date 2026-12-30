# 拆开一辆新能源汽车 · Inside an electric car

## 作品与许可

四门车壳、玻璃、灯组与座舱由本站的 [Blender 脚本](../../../../../scripts/cars/sedan.py) 生成，随车身一起导出尾门、充电口与座椅滑轨等活动件。[重建与校验方法](tools/README.md)包括剖面数据。车架、轮胎、制动器、108 颗电芯、电驱总成、充电桩、行李和动态仪表仍由本目录的程序实时生成。三维坐标以米为单位，电驱加工件以毫米建模后统一缩放。车头为负 X，Y 轴朝上，左右车轮沿 Z 轴分布。地面、远山、棚灯反射、仪表和纹理在浏览器生成。封面取自作品的实时渲染。未使用现成车型、品牌外观、车标、扫描数据、厂商图纸、照片、环境贴图或实车录音。

代码按仓库的 AGPL-3.0，原创视觉、说明、音效和封面按 CC BY-NC 4.0。沿用项目内的 Three.js、React、Phosphor 图标与 world-kit。第三方资料仅用于核对工作原理与参数量级。

## 下坡到站 · 同一条制动曲线

[路面、取景、材质与声效](./ROAD-SCENE.md) 与动力学分开。模型文件在 [drive-compare](../../../../lib/drive-compare)。三个主题共用物理模型和少量输入参数，各自负责渲染。交互参考 [Bartosz Ciechanowski 的机械剖面](https://ciechanow.ski/internal-combustion-engine/) 与 [NASA Eyes](https://eyes.nasa.gov/) 的多视角观察。这里用同一条制动曲线做两次重放。现场只显示当前回收量，点开能量账本可以看两行同步的读数。未引入参考站点的素材、代码或音频。

### 判定与时间

路长 210 m，坡度为 −6%，沿路量距。两台试验车都按 1,945 kg、相同的等效转动惯量、迎风面积、风阻系数、滚阻系数和初速 72 km/h 计算。停止且车身中心在闭区间 [136, 152] m 才算停稳。越过 210 m 时若仍在动就结束，剩余动能仍在账内。20 s 内未停稳也不算停车。这里不计松电门自动制动，零输入可以滑行。制动力是 0 至 1 的请求乘以车重和 7.4 m/s²。模型假设轮胎与制动盘能提供所需制动力，没有模拟路面附着、ABS、制动衰退、侧向运动和驾驶者反应，不能用于真实驾驶。

制动力度以 2% 为一格，每秒采样 9 次，物理模型每秒积分 90 次。手势松开后保持选定的力度。变速播放、相机转动、切换电量和拖回旧时刻不会给车增加功或改变采样频率。实心小车按中心位置放大示意。力度改变时，空心标记在独立副本中沿用同一离散模型预估停车点。预估保留当前采样到下一次有效制动之间的延迟，并假设后续保持该力度，直到真实停车才判定结果。回放画的是制动请求，不导出车速、位置、能量或个人数据。分享参数 p 按百分数记录，在数值后加 x 和持续采样数，末档保持至终点。快速往返时只保留最多 180 个有效选择，用不超过三段的短字符串编码。旧平路满电试验仍用原来的 brake 步骤，和这项下坡实验相互独立。

[两次下坡的初始电量、踏板记录和核算](SOURCES.md)包括旧链接使用的 98% 起步条件。

### 两本账

初始动能包括四个车轮和电机折算到地面的惯量。重力做功按质量 × 重力加速度 × 垂直下降高度计算，垂直高度为沿路距离乘坡角的正弦绝对值。以牛顿乘米计算的功除以 3,600 得 Wh。每段末速度最低为零，最后一段只积到真实停车位移。路阻、机械制动和转换损耗分别积分，核对时不以差额填充损耗。

- 电车的输入是初始动能、下降释放的势能和电池另支出的能量。去向包括剩余动能、电池化学储能的正增量、盘上摩擦功、风阻和滚阻、齿轮与电机与逆变器与电池的损耗、车载用电。同一段内的正负化学能变化分列，正值为屏幕的回收 Wh，两者相减才是净增量。盘温按四盘共用 15 kJ/K 热容和车速相关散热计算，累计生热量含已经散走的热。显示四舍五入后各项之和可能相差零点几 Wh。
- 发电制动受转矩、功率、低速和热状态限制。教学曲线从 90% 到 99.8% 线性削减上限，−8 °C 至 16 °C 线性恢复，38 °C 至 55 °C 线性削减，另有电机和电池过热保护。两次电池初温均为 26 °C，电池页可单改初温或初始电量。电池页按第一次达到最大轮端制动请求功率的时刻比较，不用各车各自回充功率的最高点。请求低于两条上限时无需用摩擦差异作解释。此曲线独立于外接直流快充曲线。
- 从电车到燃油车以及返回，均保留当前时刻和所观察的电量档位，用相同坡段输入重新计算读数。从电车到电池页则聚焦整个输入中轮端制动功率第一次达到最大的时刻。
- 燃油车没有牵引电池回收。路面轨迹相同，发动机吸功与摩擦功合起来取代了电机制动和电车摩擦功。四挡直连，主减速比 41∶11，轮胎半径 383.759 mm。在请求制动且曲轴至少 800 rpm 时，无喷油倒拖。其余时刻脱开离合器，将曲轴理想化为停转。未计算怠速用油、同步冲击、传动损耗和额外转动惯量。按 [Jeongwoo Lee，2009，式 3.27–3.28](https://vtechworks.lib.vt.edu/bitstream/handle/10919/29005/ETD_PhD_Dissertation_Jeongwoo_Lee.pdf#page=43) 的近似，取负平均有效压力绝对值为 0.02 × rpm + 80 kPa，乘四缸示意排量（缸径 89 mm、行程 100 mm，约 2.49 L），除以 4π 得 N·m。将该值按主减速比和半径换算为力，并以总请求为上限。它只代表本实验选取的一条倒拖曲线。

固定起点滑行 3 s 再制动 42%，两车都停在 149.23 m。初始动能 111.85 Wh，释放势能 47.37 Wh。62% 和 98% 起步分别回收 81.98 与 14.75 Wh，盘上分别生热 55.04 与 130.04 Wh。燃油车发动机吸收 4.25 Wh，摩擦功 142.56 Wh。另一种可行选择是滑行 2 s 后制动 34%，停车点约 149.20 m，62% 起步回收 101.85 Wh。时机和力度一起决定结果，不能据此推断任何档位或时机总能回收更多。

## 结构与工况

- [现代汽车集团 · 纯电平台布局](https://www.hyundaimotorgroup.com/en/story/CONT0000000000089104) 说明平铺电池、紧凑电驱与车内空间的关系。
- [Hyundai Australia · IONIQ 6 Specification Guide，第 2 页](https://www.hyundai.com/content/dam/hyundai/au/en/ecomm/ioniq6v1/IONIQ6_Specification_Guide_version1.pdf#page=2) 和 [厂商技术表](https://www.hyundai.com/eu/dam/downloads/sk/dokumenty-na-stiahnutie/technicke-listy/IONIQ%206%2077%20kWh%204x2%20Ultimate%20Red%20Metallic.pdf#page=1) 仅作同级轿车的长度、轴距、功率与容量量级对照。作品采用独立选定的一组教学参数，未用于拟合任何量产车。
- [橡树岭国家实验室 · 2011 年度报告，印刷页 88](https://info.ornl.gov/sites/publications/files/Pub31483.pdf#page=98) 供 8 极、48 槽永磁同步电机布局参考。[ORNL · 牵引电驱拆解](https://www.osti.gov/servlets/purl/921783#page=20) 供定子、转子和壳体的空间关系参考。
- [Microchip · PMSM 磁场定向控制](https://ww1.microchip.com/downloads/en/DeviceDoc/TB3220-Sensorless-Field-Oriented-Control-of-PMSM-for-Appliances-DS90003220A.pdf#page=2) 对应三相相位、合成旋转磁场与转子关系。[KHK · 斜齿轮](https://khkgears.net/pdf/helical-tech.pdf#page=2) 对应法向模数、端面模数与螺旋角。两对齿轮采用渐开线齿廓，中心距由分度圆确定，齿根、倒角和轴承结构经过简化。数圈演示时断开动力，每 7.2 秒演示一次 9∶1 的机械角位移，反转的中间轴按圈数的绝对值显示，方向写在读数名里。用户可拖动末级大齿轮或滑杆直接控制位移，停止计入牵引和电能。
- 示意车长 4.80 m、宽 1.92 m、高 1.54 m。滑轨全程 21 cm，后排空间读数是相对于中位的前座位移差。驾驶员 75 kg，三只箱子各约 55 × 36 × 23 cm、18 kg。后续试驾保留行李和座椅位置。其他工况以独立实验开始，避免上一次滑杆设置悄悄改变下一次对比。
- 车壳、座舱、封盖、模组和电驱沿展示轨迹分离。只展示主要部件，省略部分线束、固定件和连接工序。后视镜是带视差的反射示意。蓝、红磁体和箭头用来辨认方向，移动短线表示能量转移，视觉速度与颜色深浅不表示电子漂移速度或场强。三相曲线为归一化基波，场向相对转子理想正交，8 极下 90° 电角对应 22.5° 机械角。
- 气隙从示意基准约 1 mm 放大到约 4 mm。电驱特写按 4% 等效上坡或 6% 等效下坡、24 km/h 匀速展示，以 1/120 时间演示转动，读数和声音按对应实际转速。热实验用 30 倍时钟累计热量和能量，路面与车轮仍以 1 倍运动，避免跳帧。快充在插枪动作完成后按 120 倍时钟积分。满电制动和部分电量制动使用相同起始车速与踏板行程，制动盘摩擦生热累计的是机械摩擦功，不包括回收转换损耗、滚阻和风阻。制动能量条以 100 km/h 的初始动能为分母，包括车身、车轮与转子折算质量，扣掉剩余动能、净回收量、摩擦功的差额列为其他损耗。重新加速后停止本次能量对比。
- 教学分层与透明剖切不代表实车装配或拆装顺序。充电接口不定义市场制式及引脚。请勿据此操作高压部件。

## 整车、电驱与声音

`model.ts` 转出共用的 `drive-compare/vehicle.ts`。车辆模型与 `sound.ts` 均为本作原创代码。只引用下列资料的原理，未引入资料中的代码、音频、数据表、结构图或标志。

### 科学依据

- [美国能源部 AFDC · 纯电汽车部件 / All-electric vehicle components](https://afdc.energy.gov/vehicles/how-do-all-electric-cars-work) — 动力电池、电控、电机、充电和热管理的职责。Traction, charging and thermal system roles.
- [MathWorks · 纵向车身动力学 / Vehicle Body 1DOF Longitudinal](https://www.mathworks.com/help/vdynblks/ref/vehiclebody1doflongitudinal.html) — 车轮牵引、气动阻力和重力沿坡面分量。Traction, aerodynamic drag and force on a grade.
- [MathWorks · 永磁同步电机 / PMSM model, p. 10](https://www.mathworks.com/content/dam/mathworks/mathworks-dot-com/solutions/automotive/files/mac2017/deriving-fast-accurate-pmsm-motor-model-from-finite-element-analysis.pdf#page=10) — 极对数、电角速度及转矩与电流的关系。Pole pairs, electrical speed and torque-producing current.
- [MathWorks · 电池等效电路 / Battery Equivalent Circuit](https://www.mathworks.com/help/simscape-battery/ref/batteryequivalentcircuit.html) — 开路电压、欧姆损耗和集中热容。Open-circuit voltage, resistive loss and lumped thermal mass.
- [Tesla · 制动与停车 / Braking and Stopping](https://www.tesla.com/ownersmanual/model3/en_us/GUID-3DFFB071-C0F6-474D-8A45-17BE1A006365.html) — 低温、高电量时回收受限，摩擦制动补足减速度的一种实例。One example of friction blending when a cold or full pack limits regeneration.
- [美国能源部 Better Buildings · 充电曲线 / Typical EV Battery Charging Cycle, p. 30](https://betterbuildingssolutioncenter.energy.gov/sites/default/files/slides/Selecting%20and%20Connecting%20EV%20Chargers%20-%20Slides.pdf#page=30) — 电量、温度和设备限制充电功率，末段降功率。State of charge, temperature, equipment limits and taper.
- [CALSTART / AFDC · 直流快充 / DC fast charging, p. 14](https://afdc.energy.gov/files/u/publication/CalStartBestPracticesWPCharging.pdf#page=14) — 快充桩在车外完成交直流转换，直流绕过车载交流充电机。Off-board DC conversion bypasses the onboard AC charger.

### 计算口径及示意边界

- 虚构后驱家用车，整备质量 1,870 kg，滚动半径 0.36 m，轴距 2.90 m。单电机峰值 180 kW、340 N·m，回收轴功率上限 72 kW、转矩上限 150 N·m。轮胎无滑转，两级 20∶60 齿轮串联。电机转速为轮速的 9 倍，转子每圈电角走 4 圈。理想正交电流随转矩反向，回收时电机轴仍向前转。未模拟弱磁、开关纹波或有限元磁场。
- 坡度按高差除以水平距离计。道路阻力由重力分量、滚阻和空气阻力相加。载重改变质量和坡阻，惯性另计车轮和转子折算质量。速度由合力积分，能量按力乘实际位移计算，停车不会反转。巡航自动补偿阻力。前向简化模型不含滚回、轮胎滑移、ABS、侧倾或碰撞，载重改变相当于另一次实验。
- 电池为 12 模组，每组 9 只 3.7 V、188 Ah 方形电芯串联。标称 399.6 V、75.1248 kWh。开路电压线性近似为每芯 3.28 至 4.12 V，以串联内阻近似端电压变化。荷电状态按电流积分，储能按开路电压对电荷积分。电池端功率放电为正，充电为负。回收电量扣除传动、电机、逆变器、附件和内阻损耗，摩擦制动单列为热。
- 模型选择松电门自动减速，脚刹增加制动需求。低速、低温、高电量或超过电机能力时，摩擦制动补足。仅在静止时接通直流快充，桩端峰值 150 kW，模型在 80% 开始降功率。真实车辆的阈值、策略和电池曲线因车而异。
- 电池、电驱和制动盘各用一个热容，环境 23 °C。电池热源为 I²R，电驱和制动盘分别接收转换损耗与摩擦功率。泵和风扇随负载、温度改变散热。温度着色把 23 至 73 °C 映射到蓝、灰蓝、赭黄、橙、红五个色标。电芯表面、电驱外壳和制动盘上的颜色对应各自的部件平均温度，超过色标上限后仍按读数显示。颜色是教学伪彩色，未模拟红外成像、局部热点或金属发光。所有尺寸、质量、额定值、热参数、效率及控制曲线均为教学设计值，不能作为实车性能、制动距离、充电时间或维修依据。
- 转轴、电频与两级啮合阶次按计算转速实时合成。摩擦和散热风扇由负荷控制。胎噪随车速、观察位置变化，拆装、插枪和啮合按接触时刻触发拟音。响度与频谱为示意。

## 声音来源

本轮新增的拟音和环境声音由 OpenAI Sound 生成。生成提示词和剪辑区间见 [声音清单](../../../../../scripts/sound/prompts.json) 中的 `electric-car`。成品随站点及离线应用提供，按仓库 `LICENSING.md` 的原创内容条款使用。
