# 把一座医院变透明

这家医院、A17 代号、临床团队和时刻表都是虚构的。屏幕上的病人、报告、药品、监护读数和胸腔均由程序生成。没有使用患者数据，不能据此诊断、选药或操作医疗设备。检验、影像和取药是三个不同的案例。

## 一份样本和一次报告

- [英国北米德兰兹大学医院的样本接收说明](https://www.uhnm.nhs.uk/hospitals-and-services/pathology/departments/biochemistry/specimen-reception/)介绍人工或气动送检、申请核对、条码追踪和分析仪分配。气动传输是医院可能采用的方式之一。接收端的小型移载夹具为虚构的动作示意，用来区分装载样本的传送筒和检验线上的试管底托。实际装卸、接收和核对方式因医院而异。
- [国家卫生健康委员会 WS/T 804—2022 第 10 节](https://www.nhc.gov.cn/fzs/c100048/202211/e4256c200b2c4c9b99d2763ac971bc1f/files/1733125087879_52534.pdf#page=10)是报告核验和分时记录的依据。这里展示检验信息系统把核验后的结果送回诊室，没有演示检验操作，也不推测具体医院的开放时限。
- [BD 产品页的公开外形尺寸](https://www.bd.com/en-us/products-and-solutions/products/product-page.369714)提供 13 × 75 毫米的量级参照。主线样本管约放大三倍。颜色、标签和发光轨迹只帮助追踪。运营实验的队列图标另行夸张，数量可读优先。

## 扫描仪、断层和胸腔

1. [美国 FDA 的 CT 概述](https://www.fda.gov/radiation-emitting-products/medical-x-ray-imaging/computed-tomography-ct)说明旋转球管、对侧探测器、移动床和断层重建的关系。[西门子医疗公开机型](https://www.siemens-healthineers.com/en-us/computed-tomography/somatom/somatom-go-platform)提供 70 厘米孔径与每圈 0.5 秒的比例参照。作品中每圈 4 秒。外壳展开、可见射线和机内部件位置均为原理示意。
2. [Kak 与 Slaney，第 3 章](https://www.slaney.org/pct/pct-toc.html)是二维滤波反投影的算法依据。投影盘把扇束简化为平行束。程序从原创模型取一幅 128 × 128 灰度截面，沿每个方向把像素贡献线性分配到相邻的接收格，构成投影。滑杆在半圈内选取 1 到 180 个方向，经过离散斜坡滤波和反投影重新计算图像。盘面刻度、可见束和接收端起伏对应同一组方向和投影值。
3. [DICOM 图像平面模块](https://dicom.nema.org/medical/dicom/2023a/output/chtml/part03/sect_C.7.6.2.html)解释位置、方向、层厚和间距。[美国国家心肺血液研究所](https://www.nhlbi.nih.gov/health/lungs/respiratory-system)与 [OpenStax 胸廓章节](https://openstax.org/books/anatomy-and-physiology/pages/7-4-the-thoracic-cage)用于核对解剖关系。横断面从脚向头看，胸骨在图上，患者右侧在图左。
4. 原创网格与 96 个等距平面逐三角形求交，用奇偶扫描线填充各组织。投影计算使用原始合成密度，显示层另加细微颗粒和骨缘对比。灰度小图、堆叠中的切面和完整伪彩胸腔共用几何。三维演示从同一模型取层并恢复可见范围，未把单次二维重建冒充完整临床扫描。层距、密度与颜色均未按临床 HU、剂量或真实层厚校准。

## 药房、运输和床旁设备

- [福建省卫健委的智慧药房案例](https://wjw.fujian.gov.cn/xxgk/gzdt/bmdt/202407/t20240710_6481430.htm)说明机械拣选、输送和药师核对。[新加坡中央医院物流说明](https://www.singhealth.com.sg/news/singapore-health/making-sure-hospital-is-well-supplied)与 [SUNY Upstate 的院内配送车](https://www.upstate.edu/imt/departments/am/tug.php)支持库房、走廊和电梯连接病区的例子。车在病区交接，路线与调度时间为动画设定。
- [英国中央柴郡医院的床边设备说明](https://www.mcht.nhs.uk/our-services/critical-care/technology-and-equipment)和 [美国 FDA 的输液泵说明](https://www.fda.gov/medical-devices/infusion-pumps/what-infusion-pump)支持分别讲解监测和输送。[FDA 脉搏血氧仪科普](https://www.fda.gov/consumers/consumer-updates/pulse-oximeter-basics)介绍指夹利用光估算血氧饱和度和脉率。画面用数学函数合成三条信号，共享的时钟将心电脉冲与短音同步。颜色、数值、时差和声响仅为示意，不能用于判断病情。
- [德尔格手术灯原理资料](https://www.draeger.com/Content/Documents/Products/polaris-pi-dmc-109569-en-us.pdf#page=3)用于说明部分遮挡。演示的两个灯头各抽象为七组光源。将各组中心到台面同一点的线段与圆片求交，逐束统计未遮挡路径。条数不换算为照度，不代表实际产品的灯珠数或补偿性能。

## 改变客流与设备占用

[MIT《城市运筹学》第 4.3 节](https://web.mit.edu/urban_or_book/www/book/chapter4/4.3.html)提供排队等待与服务时间的定义。所有数值、分流规则和能力均为教学假设，不能据此估算真实医院的等待时间。

| 站点 | 到达条件 | 用于模拟的能力 |
| --- | --- | --- |
| 挂号 | 60 分钟内新到的 24 至 132 人 | 两个窗口，每人 0.9 分钟 |
| 检验 | 每 6 人有 3 份申请，挂号后延迟 3 分钟 | 一条线，每 5/3 分钟接收一份 |
| CT | 每 6 人有 1 人检查，挂号后延迟 2 分钟 | 一台，每人占用 4 分钟，按其他预约比例缩减可用能力 |
| 取药 | 半数人收到处方 | 两个窗口，每份 1.6 分钟 |

模拟以固定种子对相邻到达时刻加入扰动，先到先服务。每组另外两人直接问诊。需取药者从挂号、检验或 CT 环节结束到药房的固定延迟分别为 6、12、8 分钟。每站的等待为开始办理时刻减去到站时刻，分母是该站的全部服务对象，包含零等待。每次从空队列算到最后一项服务完成。楼层上增加的排队人或样本表示各站各自的峰值，柱形图比较平均等待。模型省略急诊优先、临时加开、故障与病情差异。导览动画与模拟分钟使用不同时间轴。

在这个模型中，其他预约均匀占用 CT 时间。若占用比例为 b，每位门诊患者对应的有效服务间隔为 4 ÷ (1 − b) 分钟。这是假设可用时间按比例缩短，设备本身的扫描速度不变。超过一小时仍未完成的队列沿用同一比例。

例如，选择每小时 96 人，48 份检验申请进入检验线，另有 16 人去做 CT。把其他预约占比从 0% 调到 55%，这 16 人所需的 64 分钟不变，首小时可用的 CT 时间从 60 分钟降到 27 分钟。按固定种子复算，检验平均等待保持 9.8 分钟，CT 平均等待从 2.5 分钟增至 38.4 分钟。两项都是到站后排队的时间，不含实际办理和检查时间。

## 来源与授权

建筑、街景、人物、设备、车辆、胸腔、标牌、纹理和实时图形均为本作品原创的程序化模型。封面来自作品实机渲染。交互声效由 Web Audio 在用户操作后本地合成，随站点静音及暂停状态变化。没有外部图片、录音、音乐、扫描数据或商标模型。上面的链接用于核对事实和量级。原创代码按本仓库的 AGPL-3.0-only 授权。原创文案与符合条件的原创视觉内容按 CC BY-NC 4.0 授权，详见[项目许可说明](../../../../../LICENSING.md)。Three.js、React 和 Phosphor 等第三方依赖保留各自许可。
