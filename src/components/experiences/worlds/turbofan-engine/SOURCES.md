# 一口气 · 资料与建模边界

以下资料均于 **2026-12-30（上海时间）** 查阅。画面参照 GE90-115B 的尺度和结构，去掉了厂名和标志。资料分为原型公开数据、同级发动机研究和本作的建模选择。读数只保留与当下动作有关的部分。

## 原型与剖面

| 画面或说法 | 依据 | 出处 |
| --- | --- | --- |
| 风扇直径约 3.25 米 | 128 英寸 × 0.0254 米/英寸 = 3.2512 米，取的是叶尖直径。短舱外壁比它大。 | [GE Aerospace 发展史，GE90-115B](https://www.geaerospace.com/company/about-us/history) |
| 十份空气，约九份绕过燃烧室 | 标称涵道比 9∶1 是外涵和内涵的空气质量流量之比。外涵份额为 9/(9+1) = 90%。实际比例随工况变化。 | [原型资料](https://www.geaerospace.com/company/about-us/history)、[制造方对分流的说明](https://www.geaerospace.com/news/articles/product-technology/silver-jubilee-trailblazing-ge90-decades-worlds-most-powerful)、[NASA Glenn，Turbofan Engine](https://www.grc.nasa.gov/www/k-12/airplane/aturbf.html) |
| 22 片后掠宽弦风扇叶片 | 深色碳纤维复合材料、聚氨酯涂层及钛前缘。MoMA 单件藏品外包尺寸约 121.9 × 58.4 × 43.2 厘米，供校核比例。 | [MoMA 藏品 93637](https://www.moma.org/collection/works/93637)、[MTU，GE90-110B/-115B](https://www.mtu.de/engines/commercial-aircraft-engines/widebody-jets/ge90-110b/-115b/) |
| 双轴分流、长度及级数 | 整流锥到喷管中心体末端 7,281 毫米。风扇与 4 级低压压气机由 6 级低压涡轮带动。9 级高压压气机由 2 级高压涡轮带动。按表中适用于 -115B 的方括号取值。 | [EASA IM.E.002 第 5 版，第 8 页](https://www.easa.europa.eu/en/downloads/7799/en#page=8)、[NTSB 动力组报告，第 4 页](https://data.ntsb.gov/Docket/Document/docBLOB?FileExtension=.PDF&FileName=Powerplants+Group+Chairman%27s+Factual+Report+with+2+Figures+and+6+Photos-Master.PDF&ID=40412226#page=4) |
| 总压比 42∶1 | 全部压缩部分的总压比，已包含风扇。 | [MTU 技术表](https://www.mtu.de/engines/commercial-aircraft-engines/widebody-jets/ge90-110b/-115b/) |
| 低压轴、高压轴转速 | 100% 的转速基准分别为 2,355 和 9,332 转/分。适航表给出的起飞上限分别为 2,602 和 11,292 转/分。剖面用基准转速，停机手拨另算。 | [EASA IM.E.002，第 12 页及脚注](https://www.easa.europa.eu/en/downloads/7799/en#page=12) |
| 额定推力供比较 | 海平面静止，5 分钟起飞额定值 51,395 daN，即 513.95 kN。与下文的简化计算值分列。 | [EASA IM.E.002，第 9 页](https://www.easa.europa.eu/en/downloads/7799/en#page=9) |
| 分流环、环形气道、两根同心轴、尾锥 | 总体轴向排布参照公开的 GE90 剖面。喷口中心体参照展品，保留末端小开口。 | [NASA，Benefits of Improved HP Turbine Active Clearance Control，图见 PDF 第 4 页](https://ntrs.nasa.gov/api/citations/20080003837/downloads/20080003837.pdf#page=4)、[Future of Flight 展品尾部照片](https://commons.wikimedia.org/wiki/File:2016.10.13.112914_Rear_part_GE90_jet_engine_Future_of_Flight_Center_%26_Boeing_Tour_Everett_Washington.jpg) |
| 双环形燃烧室 | -115B 的公开说明明确有双环。采用同系列资料的 30 组、每组两个旋流器来示意两排入口。未找到足以核定 -115B 各批次喷嘴数量的公开零件图。 | [制造方对 -115B 的说明](https://www.geaerospace.com/news/press-releases/commercial-engines/air-lease-orders-ge90-115b-powered-boeing-777-300ers)、[日本航空机开发协会资料第 7 页图 3.2.1](https://www.iadf.or.jp/document/pdf/17-5-6.pdf#page=7)、[英国 AAIB 9/2018，第 3 页](https://assets.publishing.service.gov.uk/media/5b74230240f0b60c04bb4337/Boeing_777-236_G-VIIJ_09-18.pdf#page=3)、[NASA/TM-2004-212981，第 6 页，-94B](https://ntrs.nasa.gov/api/citations/20040045342/downloads/20040045342.pdf#page=6) |
| 涡轮叶片和冷却 | 单晶高温合金是高温级叶片的一类材料。内部对流和小孔流出的冷气膜帮助金属降温。热气可高于合金熔点，工作中的金属须保持在可承受的温度。没有采用特定牌号的熔点。 | [剑桥大学出版社，The Superalloys 第 3 章](https://www.cambridge.org/core/books/abs/superalloys/singlecrystal-superalloys-for-blade-applications/DA04C9181E89AB5DDB1DC15082022B15)、[NASA 叶片冷却实验](https://www.nasa.gov/special-projects-laboratory-turbine-cooling/)、[高温涡轮冷却说明](https://www.geaerospace.com/news/articles/technology/better-aircraft-starts-better-engine-advanced-turboprop-ge) |
| 停机仍会转和响 | 部分风扇在停机风转时存在叶根与安装槽间的相对运动，能发出敲击声。具体装配和磨损都会影响响声。 | [美国专利 US5354176A，风扇叶片安装结构与停机风转](https://patents.google.com/patent/US5354176A/en) |

## 计算从哪里来

- [克兰菲尔德大学研究论文，表 1](https://dspace.lib.cranfield.ac.uk/bitstream/1826/20456/1/Engine_degradation_and_creep_life_consumption-2023.pdf#page=8)研究同级模型在标准海平面、15 °C、静止条件下的性能。取空气流量 1,641 kg/s、涡轮进口总温 1,730 K、风扇压比 1.58、总压比 42。论文模型的涵道比是 7.1、推力 516 kN。本作按原型的标称涵道比 9 重新算两条气路。1,730 K 是研究模型中的燃气总温，不能当作适航表中的排气温度或叶片金属温度。
- [Applied Sciences 10(24), 9060，表 5](https://www.mdpi.com/2076-3417/10/24/9060)给出另一组研究参数。取风扇效率 0.89、压气机效率 0.88、燃烧效率 0.99、燃烧室总压损失 5% 和燃料低热值 42.8 MJ/kg。该表的涵道比 8.4 和总压比 40 未用于本作。
- [美国标准大气 1976](https://ntrs.nasa.gov/citations/19770009539)给出海平面 288.15 K、101,325 Pa，对流层温度每千米降低 6.5 K，11 千米处 216.65 K。旧版高度和马赫数接口保留在模型里。当前画面固定在海平面静止工况。
- 过程依照 NASA Glenn 的[压气机](https://www.grc.nasa.gov/www/k-12/airplane/compth.html)、[燃烧室](https://www.grc.nasa.gov/www/k-12/airplane/burnth.html)、[涡轮](https://www.grc.nasa.gov/www/k-12/airplane/powtrbth.html)、[喷管](https://www.grc.nasa.gov/www/k-12/airplane/nozzleh.html)和[推力方程](https://www.grc.nasa.gov/www/k-12/airplane/turbth.html)。高压涡轮向高压压气机供功，低压涡轮同时向风扇、增压级供功。燃烧室计入新增的燃料质量与热量。每条喷流的推力等于进出口轴向动量流之差再加出口压差乘面积。
- 本作另作如下简化。取进气总压恢复 0.995、低压增压比 1.70、涡轮等熵效率 0.92、轴系效率 0.99、外涵道总压恢复 0.98、喷管动能效率 0.98。冷、热气的常比热分别为 1,004.5 和 1,150 J/(kg·K)，比热比分别为 1.40 和 1.33。热气常数由比热和比热比推出。级间压比分组等比分配，进气修正、部分负荷转速和压比规律为教学假设。未求解部件特性图、冷却引气、非均匀旋流、瞬态或实机控制律。
- `model.ts` 的上述组合得到内外空气流量 164.1 和 1,476.9 kg/s，燃料约 4.32 kg/s，内外排速约 438 和 276 m/s。两支推力约 73.8 和 407.8 kN，合计 481.6 kN，低于原型额定值约 6.3%。外涵推力占 84.7%，现场取整为约 85%。它只对应这一组模型条件。进气占九成并不等于推力也占九成。
- 依据 [NASA Glenn 的理想气体状态方程](https://www.grc.nasa.gov/www/k-12/airplane/eqstat.html)，固定质量时，按总状态折合的等效体积比为 `(T3/T2)/(P3/P2)`。从风扇入口到高压压气机出口，压比 42、总温从 288.15 K 升至 921.59 K（15 °C 到约 648 °C）。体积约余 7.62%，球径约余 42.4%。把 24 厘米当作起始球径，就得到约 10.2 厘米。24 厘米是便于比较的自选尺度，直接将体积除以 42 会漏掉升温。
- [FAA 航空维修手册，动力装置卷](https://www.faa.gov/regulations_policies/handbooks_manuals/aviation/amt_powerplant_handbook.pdf#page=83)和 [FAA AC 65-9A，第 4 章](https://www.faa.gov/documentLibrary/media/Advisory_Circular/AC_65-9A.pdf#page=85)说明 Jet A 是煤油型涡轮燃料。雾化燃料和压缩空气在[燃烧室](https://www.grc.nasa.gov/www/k-12/VirtualAero/BottleRocket/airplane/burner.html)里混合。按 [H. S. Roberts，GE《Leading Edge》，1992 秋季刊，第 20–21 页](https://www.worldradiohistory.com/Archive-Company-Publications/GE-Monogram/90s/Leading-Edge-1992-Fall.pdf#page=20)介绍的双环设计，低功率外环维持燃烧，加大功率后内环也供油。没有查到 -115B 具体供油曲线。内圈开启区间和大功率时占油量 53% 都是演示参数。
- 冷却参照 [NASA《Turbine Cooling》第 11 章，图 11-11](https://ntrs.nasa.gov/api/citations/19750016669/downloads/19750016669.pdf#page=93)和 [NASA 气膜冷却研究](https://ntrs.nasa.gov/archive/nasa/casi.ntrs.nasa.gov/20000034011.pdf)。压气机抽出的空气比热气冷，沿叶面形成气膜。用 `Taw = Tg − η (Tg − Tc)` 演示气膜降低绝热壁温的作用，热端、冷端分别取循环的燃烧室出口和压气机出口温度。为看清变化，完好时假定局部效率 0.68，完全堵孔时降到 0。没有估测具体合金的失效时间或金属实温。
- [NASA 风扇噪声图 II-9 及说明](https://ntrs.nasa.gov/api/citations/19730003285/downloads/19730003285.pdf#page=20)和[多纯音研究](https://ntrs.nasa.gov/api/citations/19750003121/downloads/19750003121.pdf#page=1)区分叶片通过音与超声速叶尖激波的轴频谐波。按上文基准转速，低压轴每秒转 2,355/60 = 39.25 圈，22 片风扇叶的通过频率为 863.5 Hz。叶尖圆周速度约 401 m/s，以海平面声速约 340 m/s 做音色过渡基准。实际相对马赫数还受进气速度等影响。

## 画面如何对应计算

1. `airway.ts` 在同一套回转剖面上取环面积 `A = π(ro² − ri²)`。入口按等质量通量分配环面积，分流前把分界面平滑接向分流环。各站由总温、总压、该路质量流量和截面解 [NASA 可压缩质量流量方程](https://www.grc.nasa.gov/www/k-12/airplane/mflchk.html)的亚声速根，满足 `ρ A u = ṁ`。有效喷口面积由质量流量及膨胀后的状态回算。喷口外短距离保持出口速度。
2. 金尘显示的是上半个轴向剖面。等份空气对应半径平方的等分。时间按 `120 ∫ dx/u` 累积，轴转速也除以 120。每路可见粒子数正比于空气流量乘通过时间，所以在入口每秒通过的粒子数之比约为 9∶1。选中后只改变照明强调。入口的一小团尘是手指抓取点，亮度、粒径、曝光拖尾和喷嘴外的短程延伸均作示意。
3. 压气机特写去掉了静子和部分机匣。增压级和高压级之间有一段收腰的过渡流道。金色气团沿转子侧面作对照，直径统一放大 1.6 倍，每站的质量相同。拖动速度由手决定。两道喷嘴的供油量之和等于该油门下的模型耗油量。每个喷嘴出口的小段火焰按视线累积亮度和透明度，根部蓝、末端黄橙用于标明火焰方向，并非实测火色或温标。雾化锥、贴近孔口再逐渐汇合的气膜和堵孔后边缘先亮的顺序用于示意，未模拟化学反应或金属导热。
4. 第五幕放大的是高压涡轮叶片。它所在的前段驱动高压压气机，后段低压涡轮驱动风扇和增压级。第六幕的两束尘分别取自外涵、内涵出口的一小扇区，传播时间按 `120 × 距离 / 排速`，数量按该路质量流量乘通过时间，内涵计入燃油。落在同尺寸吊布上的两股风分开显示。布的摆角按 `90° × 推力份额` 示意，外侧约 76°，内侧约 14°。这将整股推力映射为角度，局部风压不能用来直接量整台发动机的推力。
5. 末幕油门推至顶端时，模型设计点的 1,641 kg/s 约合每秒 1.64 吨。油门杆、门帘、水波和转速变化的时间均经艺术处理。机库内运行、喷口挂布和堵孔都是虚拟演示。慢车到停车为简化动作。高速时按同一叶型在正视投影中的角宽，分别计算钛前缘、碳纤维表面和间隙在曝光时间内的占比。取 1/24 秒三角权重，轮毂螺旋也按同一转角积分。这是镜头选择，静止后停止绘制。
6. 停机风转按手势角度和衰减惯性演示。敲击随叶片经过和转速触发。升转和降转用一阶响应，转速控制合成的宽带气流、叶频、压气机啸声与锯齿声。叶根碰撞、起动和收油各用独立拟音，没有使用该型飞机的录音。
7. 除公开主尺寸和级数，局部截面、叶形扭角、各级小叶片数量、装配间隙、管线、气膜孔排列与烧色均为原创示意。剖面红漆表示被切开的实物边缘，保留部分叶片进深以便读形。托架、梯子、工具车与机库属于布景。现场没有给出这些示意尺寸。

## 素材与复现

- 所有场景网格、材质、照明和水迹由本项目生成。运行时由 `geometry.ts`、`engine.ts`、`blades.ts`、`compressor.ts`、`burner.ts`、`cooling.ts`、`wake.ts`、`throttle.ts`、`shutter.ts`、`workshop.ts` 等构造并实例化，无外部模型文件。原创代码与内容遵循仓库根目录的 [LICENSING.md](../../../../../LICENSING.md)。沿用仓内 Three.js、React 和 Phosphor（MIT）。没有需要另行授权或署名的第三方画面、纹理、声音。
- 根目录执行 `node scripts/turbofan-engine/build.mjs` 可用 C++17 和已安装的 Sharp 重建 `art/dawn-data.webp`。自建机库用离线路径追踪渲染，3200 × 1600、每像素 96 个样本，辐亮度按 `log2(1+16L)/8` 编码。背景与金属反射共用这张图。直接光、遮挡与地面反射在运行时计算。
- 上列链接中的图文仅供查证。另观察了两张装机照片的叶片弯曲和整流锥比例（[正面](https://commons.wikimedia.org/wiki/File:Air_France_Boeing_777-300ER_GE90-115B.jpg)、[右侧](https://commons.wikimedia.org/wiki/File:General_Electric_GE90_right_engine_on_a_773ER.jpg)）。未将照片、图纸、厂标或其中任何像素带入项目。

## 声音来源

本轮新增的拟音和环境声音由 OpenAI Sound 生成。生成提示词和剪辑区间见 [声音清单](../../../../../scripts/sound/prompts.json) 中的 `turbofan-engine`。成品随站点及离线应用提供，按仓库 `LICENSING.md` 的原创内容条款使用。
