# 把一座医院变透明

老周、这家医院、所有来看病的人和时刻表都是虚构的。监护读数、药品和胸腔由程序生成，没有使用患者数据，不能据此诊断、选药或操作医疗设备。画面里写着「老周和这家医院都是虚构的」，说明卡里写着模型缩小到多少。

## 主线：急诊为什么堵

一句话：看完病、要住院的人上不了楼，就占着急诊的诊床，后来的人只能坐着等。

- [英国皇家急诊医学院《急诊拥挤：概览与工具包》，2015 年 12 月](https://rcem.ac.uk/wp-content/uploads/2021/10/ED_Crowding_Overview_and_Toolkit_Dec2015.pdf)（已读原文）。第 9 页：“The most common cause of crowding is exit block.” 出口堵塞指急诊已经评估完的人，因为下游没有空位而离不开急诊，最常见的原因是医院缺床位。同一份文件还说，急诊加大面积短期能缓解，但出口仍堵时“the bigger department will become a bigger crowded department”；主因是出口堵塞时，改善分诊和快速评估“only marginal benefit”。这三句对应「放急诊」「先抽血」两种改法的结果。
- [英国皇家急诊医学院 2025 年急诊拥挤指引](https://rcem.ac.uk/wp-content/uploads/2025/04/Emergency-Department-Crowding.pdf)（已读原文）。急诊流出受阻“overwhelmingly”是缺少住院床位；接收急诊的医院床位使用率应在 85% 左右。
- [Jones 等，Emergency Medicine Journal 2022;39(3)](https://doi.org/10.1136/emermed-2021-211572)，依据[研究新闻稿](https://www.eurekalert.org/news-releases/940252)引用。英格兰 2016 至 2018 年 5,249,891 次急诊入院，到急诊 5 小时后仍未住上院，30 天内死亡的风险随时间大致直线上升。观察性研究，画面里写明是相关，不等于因果。
- [Forster 等，Academic Emergency Medicine 2003;10(2):127-133](https://doi.org/10.1111/j.1553-2712.2003.tb00029.x)（原文页打不开，只看到检索结果里的摘录，没有核对全文）。一家 500 床教学医院，床位使用率每高 10 个百分点，住院病人在急诊多停留约 18 分钟。也有研究没有重复出这个关系，所以画面不引用具体数字。
- [Rowe 等，Academic Emergency Medicine 2011;18(12):1349-57](https://onlinelibrary.wiley.com/doi/abs/10.1111/j.1553-2712.2011.01081.x)（原文页打不开，只看到检索结果里的摘录，没有核对全文）。分诊护士先开检查，一项随机试验里平均早离开约 37 分钟，纳入研究少、质量弱。画面只演示「早知道结果，没早上楼」，不引用这个数字。

## 分诊

[北京市卫生健康委《北京市加强急诊预检分诊分级工作方案》，2019 年](https://wjw.beijing.gov.cn/zwgk_20040/ylws/201912/t20191216_1242338.html)（已读原文）。一级濒危，马上抢救。二级危重，10 分钟内得到救治，类似心脏病的胸痛属于这一级。三级急症，排在四级前面，等过 30 分钟要再评估；血氧饱和度 90% 到 94% 并且呼吸急促属于这一级。四级非急症，按到达顺序。老周发烧、气喘，据此定为三级。各地分级和时限会有不同。

## 这一夜是算出来的

`night/model.ts` 从 16:05 起逐分钟推演到次日 14:00，画面、时间线和句子里的数字都来自同一次计算，没有另写结果。

| 项目 | 设定（全部虚构） |
| --- | --- |
| 地方 | 6 张急诊诊床，12 张病床，傍晚只空一张 |
| 来的人 | 39 人，到达时刻、级别、检查和住院与否固定。5 种情形里来的是同一批人 |
| 分诊台 | 每人 6 分钟，之后坐下候诊 |
| 诊床 | 先看级别，同级先到先看。用过后 10 分钟整理 |
| 检查 | 抽血结果 40 到 85 分钟，CT 一台，每次 25 分钟 |
| 住院 | 定下住院后等空床，先定的先上，交接 15 分钟 |
| 病床 | 次日 10:15 到 13:00 有 5 人出院，腾出的床 40 分钟后可用 |

- 五种情形：照旧；急诊多一张诊床；楼上多一张病床；分诊时就抽血；不分级，先来先看。每次只改一样。
- 老周 19:20 到。照旧时他等诊床不到 1 小时，等病床 12 个多小时。具体数字见 `night/night.test.ts` 对每句话的核对。
- 没有算进去的：医生和护士人手、抢救室、转院、病情变化、专科病床不能混用、有人等不及离开。「放急诊」在这里把候诊时间减了一半多，真实医院还要配人手。
- 老周的结论只对这一夜成立。换一晚，换一家医院，堵点可能在别处。

## 建筑

`scripts/hospital/` 是建模和打光脚本。剖面楼宽 24 米、深 6.4 米，六层，用 Blender 的 Cycles 把六组灯分开烘焙：急诊、病房、护士站、手术室、辅助用房、天空。网页里按时刻调六组灯的亮度和颜色。层高、房间数和相邻关系为了一眼看懂而压缩，真实急诊的抢救室、隔离间和污物通道没有画。人是比例模型，不画五官。红色只给老周和他的路线。

血样沿虚线上楼，只有结果回来。[英国北米德兰兹大学医院的样本接收说明](https://www.uhnm.nhs.uk/hospitals-and-services/pathology/departments/biochemistry/specimen-reception/)介绍专人或气动送检、申请核对、条码追踪和分析仪分配。管道走向是示意。

## 房间里

检验科、CT 室、药房、病房和手术室沿用原来的机器模型，换成石膏、浅木和钢的颜色。

- 检验科：依据上面的样本接收说明，以及[国家卫生健康委员会 WS/T 804—2022 第 10 节](https://www.nhc.gov.cn/fzs/c100048/202211/e4256c200b2c4c9b99d2763ac971bc1f/files/1733125087879_52534.pdf#page=10)的报告核验和分时记录。[BD 产品页](https://www.bd.com/en-us/products-and-solutions/products/product-page.369714)提供 13 × 75 毫米的量级参照，主线样本管约放大三倍。管上的 A17 是虚构代号。

### CT、断层和胸腔

1. [美国 FDA 的 CT 概述](https://www.fda.gov/radiation-emitting-products/medical-x-ray-imaging/computed-tomography-ct)说明旋转球管、对侧探测器、移动床和断层重建的关系。[西门子医疗公开机型](https://www.siemens-healthineers.com/en-us/computed-tomography/somatom/somatom-go-platform)提供 70 厘米孔径与每圈 0.5 秒的比例参照。作品中每圈 4 秒。外壳展开、可见射线和机内部件位置均为原理示意。
2. [Kak 与 Slaney，第 3 章](https://www.slaney.org/pct/pct-toc.html)是二维滤波反投影的算法依据。投影盘把扇束简化为平行束。程序从原创模型取一幅 128 × 128 灰度截面，沿每个方向把像素贡献线性分配到相邻的接收格，构成投影。滑杆在半圈内选取 1 到 180 个方向，经过离散斜坡滤波和反投影重新计算图像。盘面刻度、可见束和接收端起伏对应同一组方向和投影值。
3. [DICOM 图像平面模块](https://dicom.nema.org/medical/dicom/2023a/output/chtml/part03/sect_C.7.6.2.html)解释位置、方向、层厚和间距。[美国国家心肺血液研究所](https://www.nhlbi.nih.gov/health/lungs/respiratory-system)与 [OpenStax 胸廓章节](https://openstax.org/books/anatomy-and-physiology/pages/7-4-the-thoracic-cage)用于核对解剖关系。横断面从脚向头看，胸骨在图上，患者右侧在图左。
4. 原创网格与 96 个等距平面逐三角形求交，用奇偶扫描线填充各组织。投影计算使用原始合成密度，显示层另加细微颗粒和骨缘对比。灰度小图、堆叠中的切面和完整伪彩胸腔共用几何。三维演示从同一模型取层并恢复可见范围，未把单次二维重建冒充完整临床扫描。层距、密度与颜色均未按临床 HU、剂量或真实层厚校准。

### 药房和床旁设备

- [福建省卫健委的智慧药房案例](https://wjw.fujian.gov.cn/xxgk/gzdt/bmdt/202407/t20240710_6481430.htm)说明机械拣选、输送和药师核对。药盒、机械臂和窗口布局为原创示意。
- [英国中央柴郡医院的床边设备说明](https://www.mcht.nhs.uk/our-services/critical-care/technology-and-equipment)和 [美国 FDA 的输液泵说明](https://www.fda.gov/medical-devices/infusion-pumps/what-infusion-pump)支持分别讲解监测和输送。[FDA 脉搏血氧仪科普](https://www.fda.gov/consumers/consumer-updates/pulse-oximeter-basics)介绍指夹利用光估算血氧饱和度和脉率。画面用数学函数合成三条信号，共享的时钟将心电脉冲与短音同步。颜色、数值、时差和声响仅为示意，不能用于判断病情。
- [德尔格手术灯原理资料](https://www.draeger.com/Content/Documents/Products/polaris-pi-dmc-109569-en-us.pdf#page=3)用于说明部分遮挡。演示的两个灯头各抽象为七组光源。将各组中心到台面同一点的线段与圆片求交，逐束统计未遮挡路径。条数不换算为照度，不代表实际产品的灯珠数或补偿性能。

## 来源与授权

建筑、人物、设备、胸腔、纹理、烘焙光照和实时图形均为本作品原创，由本仓库脚本生成。封面来自作品实机渲染。交互声效由 Web Audio 在用户操作后本地合成，随站点静音及暂停状态变化。没有外部图片、录音、音乐、扫描数据或商标模型。上面的链接用于核对事实和量级。原创代码按本仓库的 AGPL-3.0-only 授权。原创文案与符合条件的原创视觉内容按 CC BY-NC 4.0 授权，详见[项目许可说明](../../../../../LICENSING.md)。Three.js、React 和 Phosphor 等第三方依赖保留各自许可。
