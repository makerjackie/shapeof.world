# 拆开一辆新能源汽车 · Inside an electric car

## 作品与许可

本作交互、曲面车壳、内饰、车架、轮胎、制动器、108 颗电芯、电驱总成、充电桩和行李均由本目录的代码生成。三维坐标以米为单位，电驱加工件以毫米建模后统一缩放。车头为负 X，Y 轴朝上，左右车轮沿 Z 轴分布。地面、远山、棚灯反射、仪表和纹理在浏览器生成。封面取自作品的实时渲染。未使用现成车型、品牌外观、车标、扫描数据、厂商图纸、照片、环境贴图或录音。

代码按仓库的 AGPL-3.0，原创视觉、说明、音效和封面按 CC BY-NC 4.0。沿用项目内的 Three.js、React、Phosphor 图标与 world-kit。第三方资料仅用于核对工作原理与参数量级。

## 结构与工况

- [现代汽车集团 · 纯电平台布局](https://www.hyundaimotorgroup.com/en/story/CONT0000000000089104) 说明平铺电池、紧凑电驱与车内空间的关系。
- [Hyundai Australia · IONIQ 6 Specification Guide，第 2 页](https://www.hyundai.com/content/dam/hyundai/au/en/ecomm/ioniq6v1/IONIQ6_Specification_Guide_version1.pdf#page=2) 和 [厂商技术表](https://www.hyundai.com/eu/dam/downloads/sk/dokumenty-na-stiahnutie/technicke-listy/IONIQ%206%2077%20kWh%204x2%20Ultimate%20Red%20Metallic.pdf#page=1) 仅作同级轿车的长度、轴距、功率与容量量级对照。作品采用独立选定的一组教学参数，未用于拟合任何量产车。
- [橡树岭国家实验室 · 2011 年度报告，印刷页 88](https://info.ornl.gov/sites/publications/files/Pub31483.pdf#page=98) 供 8 极、48 槽永磁同步电机布局参考。[ORNL · 牵引电驱拆解](https://www.osti.gov/servlets/purl/921783#page=20) 供定子、转子和壳体的空间关系参考。
- [Microchip · PMSM 磁场定向控制](https://ww1.microchip.com/downloads/en/DeviceDoc/TB3220-Sensorless-Field-Oriented-Control-of-PMSM-for-Appliances-DS90003220A.pdf#page=2) 对应三相相位、合成旋转磁场与转子关系。[KHK · 斜齿轮](https://khkgears.net/pdf/helical-tech.pdf#page=2) 对应法向模数、端面模数与螺旋角。两对齿轮采用渐开线齿廓，中心距由分度圆确定，齿根、倒角和轴承结构经过简化。数圈演示时断开动力，每 7.2 秒演示一次 9∶1 的机械角位移，中间轴负号表示反转。用户可拖动末级大齿轮或滑杆直接控制位移，停止计入牵引和电能。
- 示意车长 4.80 m、宽 1.92 m、高 1.54 m。滑轨全程 21 cm，后排空间读数是相对于中位的前座位移差。驾驶员 75 kg，三只箱子各约 55 × 36 × 23 cm、18 kg。后续试驾保留行李和座椅位置。其他工况以独立实验开始，避免上一次滑杆设置悄悄改变下一次对比。
- 车壳、座舱、封盖、模组和电驱沿展示轨迹分离。只展示主要部件，省略部分线束、固定件和连接工序。后视镜是带视差的反射示意。蓝、红磁体和箭头用来辨认方向，脉冲表示能量转移，视觉速度与亮度不表示电子漂移速度或场强。三相曲线为归一化基波，场向相对转子理想正交，8 极下 90° 电角对应 22.5° 机械角。
- 气隙从示意基准约 1 mm 放大到约 4 mm。电驱特写按 4% 等效上坡或 6% 等效下坡、24 km/h 匀速展示，以 1/120 时间演示转动，读数和声音按对应实际转速。热实验用 30 倍时钟累计热量和能量，路面与车轮仍以 1 倍运动，避免跳帧。快充在插枪动作完成后按 120 倍时钟积分。满电制动和部分电量制动使用相同起始车速与踏板行程，制动盘摩擦生热累计的是机械摩擦功，不包括回收转换损耗、滚阻和风阻。制动能量条以 100 km/h 的初始动能为分母，包括车身、车轮与转子折算质量，扣掉剩余动能、净回收量、摩擦功的差额列为其他损耗。重新加速后停止本次能量对比。
- 教学分层与透明剖切不代表实车装配或拆装顺序。充电接口不定义市场制式及引脚。请勿据此操作高压部件。

## 整车、电驱与声音

`model.ts` 和 `sound.ts` 是本作原创代码。只引用下列资料的原理，未引入外部代码、音频、数据表、结构图或标志。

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
- 电池、电驱和制动盘各用一个热容，环境 23 °C。电池热源为 I²R，电驱和制动盘分别接收转换损耗与摩擦功率。泵和风扇随负载、温度改变散热。温度着色把 23 至 73 °C 映射到蓝、绿、黄、橙、红五个色标。电芯表面、电驱外壳和制动盘上的颜色对应各自的部件平均温度，超过色标上限后仍按读数显示。颜色是教学伪彩色，未模拟红外成像、局部热点或金属发光。所有尺寸、质量、额定值、热参数、效率及控制曲线均为教学设计值，不能作为实车性能、制动距离、充电时间或维修依据。
- Web Audio 合成转轴、电频、两级啮合阶次、胎噪、风噪、摩擦、冷却风扇、舱内衰减与拆装瞬态。音高跟随计算转速，响度和频谱为听觉示意。仅在用户手势后启用，跟随站点静音、暂停及页面可见性。没有录音、采样或配乐。
