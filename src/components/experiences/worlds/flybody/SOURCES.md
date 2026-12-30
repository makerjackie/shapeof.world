# 一只果蝇的脑子

除另有标注，下列网页、论文和数据的核对日期为 2026-12-30。对象是黑腹果蝇（Drosophila melanogaster）。论文只用于核对事实、读数和运动规律，未随项目分发论文、插图、视频或录音。

## 哪段时间叫「快」

| 说法 | 证据和边界 | 出处 |
| --- | --- | --- |
| 逼近物还没碰到果蝇，果蝇已经在为跳跃挪脚和转移重心 | 从圆盘开始向下运动到中足跗节离地，平均 215 ms，标准差 42 ms。最早的准备动作可在离地前约 200 ms 开始。实验没有测到主观察觉的起点，不能推出「从看见手到起飞不到十分之一秒」。手影沿用圆盘逼近的情境，手速、轮廓大小和应对成功率均为示意。 | Card & Dickinson, 2008, [Visually Mediated Motor Planning in the Escape Response of Drosophila](https://doi.org/10.1016/j.cub.2008.07.094)，结果开头、图 1–3，[全文](https://faculty.fiu.edu/~theobald/wp-content/uploads/2016/01/Card-and-Dickinson-2008-Visually-Mediated-Motor-Planning-in-the-Escape-Res.pdf) |
| 向哪边跳，和起跳前重心相对中足的位置有关 | 来物在头前时中足可先往前挪，体重偏后，侧面来物常靠侧倾避开。实测方向有离散，页面取正反方向便于比较。拖动控制来向，准备姿态随手势变化，未给这段交互规定生理时长。 | 同上，图 2–5 |
| 短促逃生在起跳时只部分抬翼，离地后才完全展开 | 以腿开始伸展为基准，抬翼早 1.00 ms，首次下压晚 0.67 ms，伸腿至离地 3.33 ms，均为逃生组中位数。前三个翅拍的平均频率在组内的中位数为 277 Hz。该实验的刺激开始至离地中位数为 190.67 ms，刺激条件和统计口径与上一实验有别。 | Card & Dickinson, 2008, [Performance trade-offs in the flight initiation of Drosophila](https://doi.org/10.1242/jeb.012682)，表 1、图 5、7，[Caltech 全文](https://authors.library.caltech.edu/records/kvj2m-dnq57) |
| 两条巨纤维参与快速逃生，还有别的逃生通路 | 从翅最初抬起到足离地，短、长两群的中心约为 5.4 和 13.2 ms，研究用 7 ms 区分。短模式中仅 5.6% 抬翅超过 45°。抑制两条巨纤维后仍有较长的逃生动作。这里的几毫秒只计最后一段运动。 | von Reyn 等，2014，[A spike-timing mechanism for action selection](https://doi.org/10.1038/nn.3741)，图 1–2，[Janelia 全文](https://www.janelia.org/sites/default/files/Library/nn.3741.pdf) |
| 影像达到触发阈值之后，短促逃生约需 30 ms 离地 | 从逼近物在视网膜上的张角越过阈值起算，短模式离地延迟估计为 30.1 ms，长模式为 45.7 ms。论文对不同逼近条件的行为时刻做线性拟合，以截距外推延迟，未直接测量一只手刚出现到果蝇离地的时间。与 215 ms 的平均值不能相减来分配各段延迟。 | von Reyn 等，2014，图 5a–c 及正文的阈值模型，[论文全文](https://www.janelia.org/sites/default/files/Library/nn.3741.pdf) |
| 逼近信息会在巨纤维上汇合 | LC4 和 LPLC2 是巨纤维的主要直接视觉输入。静态连接图给不出从每一个小眼到肌肉逐段的实测延迟。 | Ache 等，2019，[Neural Basis for Looming Size and Velocity Encoding in the Drosophila Giant Fiber Escape Pathway](https://pubmed.ncbi.nlm.nih.gov/30827912/) |

### 运动如何落到模型上

- `model.ts` 的 `TAKEOFF` 为上述 JEB 图 7 红色均值曲线的近似读数。按坐标轴刻度读取线条中心，离地前后有重叠的位移曲线参考同图速度和两侧趋势估读。以中足跗节最后接触为 0 ms，从开始蹬地的姿态算位移和转角。图中已统一滚转与偏航的首动符号，演示按来向镜像，不能据此推断单只果蝇的滚转方向。分点间线性插值，到离地后 10 ms。以最初 2 ms 的水平、竖直变化量合成，约 0.474 m/s，与文中图 8A 所述 0.48 ± 0.01 m/s 量级相符。未追踪同一只动物的整套动作。
- 慢放计时从 −4.33 ms 到 +2.72 ms，其中 −2.66 ms 首次下压翅膀。300 倍是播放设置，3.33 ms 的伸腿在屏幕上占 999 ms。手势调整姿态、个别足的放开次序、缩腿、翅膀由折叠到展开的幅度和停帧选择均为动画设计。原速开场在手影出现约 215 ms 时起跳，离开视野后的返回是为了再试，未套用起跳数据。没有计算肌力或求解空气动力学。
- 翼的角度来自 Fry、Sayaman 与 Dickinson，2005，[The aerodynamics of hovering flight in Drosophila](https://doi.org/10.1242/jeb.01612)，[Caltech 全文](https://authors.library.caltech.edu/records/1t77q-80135)，图 1C、2、4A 和表 1。6 只自由悬停果蝇均值为 218 ± 7 Hz、振幅 140 ± 10°（标准差）。`WING` 按 1/20 周期读图 4A 实线的划动、偏离和转翅角，首尾循环，读得振幅约 143°。前缘朝上对应转翅角 0°，模型平置的零位需补偿 −90°。以图 2 所示相对体轴倾斜 45° 的平面为参考。将悬停波形按前三拍的逃生频率重定时是近似。翅尖有上下偏离和换向翻转，轨迹随动作而变。
- 平衡棒是特化的后翅，参与对旋转的快速反馈。未找到可支持「去掉任何一侧就一定原地打转」的普适结论。见 Dickinson，1999，[Haltere-mediated equilibrium reflexes of the fruit fly](https://pmc.ncbi.nlm.nih.gov/articles/PMC1692594/) 和 Sherman & Dickinson，2003，[视觉与平衡棒反射的比较](https://pubmed.ncbi.nlm.nih.gov/12477899/)。

## 眼、翅与身体

- 每只复眼约有 750–800 个小眼。见 [Color vision in insects: insights from Drosophila](https://pmc.ncbi.nlm.nih.gov/articles/PMC7069916/)。六边形交替顶点有感觉毛，见 [Dynamic Decapentaplegic signaling regulates patterning and adhesion in the Drosophila pupal retina](https://pmc.ncbi.nlm.nih.gov/articles/PMC2957290/)。`eye.ts` 在两侧曲面各覆盖 784 个小眼中心，边缘有不完整的格子，属于近似排布。每个格子的局部凸面分别反射窗光。刚毛、跗节、爪、腹纹与翅脉形态参照 [An anatomical atlas of Drosophila melanogaster](https://pmc.ncbi.nlm.nih.gov/articles/PMC11457947/)。
- 时间分辨率和空间分辨率是两个指标。临界闪光融合频率取决于光照和判据，光感受器反应也受适应水平、温度影响。没有把融合频率换算成固定「每秒多少帧」或主观时间倍率。见 [Light Adaptation in Drosophila Photoreceptors](https://pmc.ncbi.nlm.nih.gov/articles/PMC2232470/) 与 [Webvision 的时间分辨率章节](https://www.ncbi.nlm.nih.gov/books/NBK11559/)。
- 透明昆虫翅膜有薄膜干涉色，见 Shevtsova 等，2011，[Stable structural color patterns displayed on transparent insect wings](https://pubmed.ncbi.nlm.nih.gov/21199954/)。着色器以两束反射光的相位差近似，用 3 个可见波长、折射率参数 1.56 和程序变化的厚度调色。膜厚、斑纹、刚毛细节和厨房光照没有逐点测量。
- 本模型头壳最前到腹部最后沿体轴约 2.94 mm，翼关节到翼最远点约 2.65 mm。由解码后的网格直接量取，不含触角、腿和附加刚毛。模型论文为 Vaxenburg 等，2025，[Whole-body physics simulation of fruit fly locomotion](https://doi.org/10.1038/s41586-025-09029-4)。毫米数描述所用模型，不能当成物种平均。

## 两只不同的脑

- 全脑数字来自 Dorkenwald 等，2024，Nature，[Neuronal wiring diagram of an adult brain](https://www.nature.com/articles/s41586-024-07558-y)。论文重建一只成年雌性黑腹果蝇脑内的 139,255 个神经元及约 5 × 10⁷ 个化学突触。[FlyWire 数据条款](https://home.flywire.ai/guidelines) 标明公开发布数据为 CC BY-NC 4.0。这里只引用论文统计，未使用其模型、图像、坐标或连线。未用芝麻作尺寸比较。
- 现场线条来自 [MaleCNS v1.0 下载页](https://male-cns.janelia.org/download/) 的雄性标本，[版本日期](https://male-cns.janelia.org/release/) 2026-06-08。沿用旧版同一数据集注释中的 body ID，按视叶局部、视觉投射、中枢、下行四组作展示抽样，分别 396、208、542、54 个，共 1,200 个。分组用于抽样和着色，不代表各类真实比例。ID 固定在 `scripts/flybody/neurons.json`。
- 逐个获取原始 [骨架二进制文件示例](https://storage.googleapis.com/flyem-male-cns/v1.0/segmentation/skeletons-malecns/skeletons-precomputed/11180)，文件名为对应 body ID。坐标从 nm 转为 μm，保留 z 小于 384 μm 的头部路径及少量下行起段。长枝优先，除主干外，长度小于 5 μm 或已取足 115 个点时不再新增分支。折线简化容差 1.18 μm，量化步长 0.8 μm，保留 99,650 段。分枝起点保留源位置，附近主干在简化后可能略有偏差。没有在不同细胞之间补线。
- 第五幕里每条线是一个细胞的简化骨架，亮度和颜色用于分辨前后。和雌性身体的摆放是示意对齐。这里没有标出突触或模拟放电，也没有将这只雄性的样本算入雌性全脑统计。

## 从复眼到中足

| 问题 | 核实结果与演示取舍 | 出处 |
| --- | --- | --- |
| 能把世界看成慢动作吗 | 光线充足时感光细胞能响应更快的明暗变化。细胞的频率响应、行为测得的闪光融合阈值和人对时间的感觉各有定义。黑腹果蝇的数据不能用其他高速飞行蝇种替代。视野的两种回放取同一厨房、同一手形、同一条约 0.365 秒的路径。果蝇视图放慢 7 倍，取 18 个手影位置，约 730 个方向分区采光（以六角格密度 634 ÷ √0.75 估计，边缘有半格）。以上均为演示参数，不代表它看见 18 帧，或视觉比人快 7 倍。 | [Juusola 与 Hardie 的感光适应实验](https://pmc.ncbi.nlm.nih.gov/articles/PMC2232470/)，[不同蝇种的感光响应带宽](https://pmc.ncbi.nlm.nih.gov/articles/PMC4919358/)，[Webvision 时间分辨率](https://www.ncbi.nlm.nih.gov/books/NBK11559/) |
| 哪类视觉输入 | 取与移动暗边有关的 OFF 通路。T5 接收包括 Tm1 在内的多种输入。LPLC2 在不同方向的运动层整合逼近信息，投射到巨纤维。选择一条上游路线展示，不等于沿着一个小眼就能感知完整逼近事件。 | [Shinomiya 等，2014](https://pmc.ncbi.nlm.nih.gov/articles/PMC4031294/)，[Klapoetke 等，2017，Nature](https://www.nature.com/articles/nature24626)，[Ache 等，2019](https://pubmed.ncbi.nlm.nih.gov/30827912/) |
| 亮线通到哪里 | 左右巨纤维从脑下行到胸部，和中足跳肌运动神经元有直接联系。传递含电和化学成分。图中只画到真实骨架末端，动画中的腿由骨骼模型驱动，巨纤维没有伸到脚尖或腹部。 | [GF 与 TTMn 的连接](https://pubmed.ncbi.nlm.nih.gov/10531442/)，[MaleCNS 下载和坐标定义](https://male-cns.janelia.org/download/) |
| 两个读数从哪里起算 | 同一组头部固定实验，以巨纤维的一次放电为零点。中足伸展平均在 0.9 ± 0.2 ms 后，开始飞行平均在 2.0 ± 0.1 ms 后。5 只果蝇的 27 次试验。两数是相对同一个起点的延迟，不能相加。这里的第二个读数指飞行动作起始，不能当成自由飞行离地测量。 | von Reyn 等，2014，[正文、图 4a、c](https://www.janelia.org/sites/default/files/Library/nn.3741.pdf)，[DOI](https://doi.org/10.1038/nn.3741) |
| 为什么有的线旁没有毫秒 | 没有找到同一刺激和同一动物中从光感受到 LPLC2 再到巨纤维的逐站实测延迟。亮点显示先后，未补造数值。巨纤维放电后两个标志时刻按 900 倍慢放分开，表演姿态沿用另一项自由起跳研究的曲线，在两个标志之间重定时。放电前 2.66 秒、飞行动作开始后的定格过程均是叙事时间。 | [von Reyn 等，图 4、5](https://www.janelia.org/sites/default/files/Library/nn.3741.pdf)，[Card 与 Dickinson，图 7](https://doi.org/10.1242/jeb.012682) |

### 核对雄性标本的路径

- [MaleCNS v1.0 数据说明](https://male-cns.janelia.org/download/)，[细胞注释](https://storage.googleapis.com/flyem-male-cns/v1.0/connectome-data/flat-connectome/body-annotations-male-cns-v1.0-minconf-0.5.feather) 与 [已追踪细胞有向连接权重表](https://storage.googleapis.com/flyem-male-cns/v1.0/connectome-data/flat-connectome/connectome-weights-male-cns-v1.0-minconf-0.5-traced-only.feather)。两表的 SHA-256 和英文署名见[数据旁说明](../../../../../public/assets/worlds/flybody/neural/SOURCES.md)。数据按 CC BY 4.0 使用。
- 用 bodyId 关联注释，按 instance 的侧别和 status 核对。取同侧且每一跳权重至少 2 的有向链，顺序为 R1–R6 → L2 → Tm1 → T5（a、b、c、d 之一）→ LPLC2 → DNp01（GF）→ TTMn。按 L2 的两列 assignedOlHex 坐标分散取样，偏好各段权重较高、前五个细胞互不重复的路径。每侧保留 12 条。精确编号、权重和列号在 [circuit.json](../../../../../scripts/flybody/circuit.json) 中。重新扫描原表逐一核对了全部 124 个不同的细胞和 122 对不同的有向连接。六段表中权重范围依次为 3–78、55–165、6–20、4–18、12–64、20–70。权重不表示毫秒、导电率或放电概率。
- 解剖右侧 [DNp01(GF)_R 10001](https://storage.googleapis.com/flyem-male-cns/v1.0/segmentation/skeletons-malecns/skeletons-precomputed/10001) → TTMn_R 800146，表中权重 70。左侧 [DNp01(GF)_L 10010](https://storage.googleapis.com/flyem-male-cns/v1.0/segmentation/skeletons-malecns/skeletons-precomputed/10010) → TTMn_L 804642，权重 20。两根巨纤维分别保留 2,975 和 3,312 个节点，两根运动神经元分别保留 1,596 和 1,205 个节点。均保留所有原始边。视觉段仅保留各细胞最大连通树，裁去部分短于 1.25 μm 的非主干末梢。共 80,057 个点，量化步长 0.125 μm。
- [转换脚本](../../../../../scripts/flybody/circuit.mjs) 保留坐标和父子关系。2026-12-31 改为五列分存，坐标和光点到达时刻存相对父节点的差，再用 gzip 压缩。文件从 587,415 字节降到 225,799 字节，80,057 个节点解码后与上版逐字节一致，校验见 [通路测试](flybody-story.test.ts)。脑内对齐取与脑图相同的坐标原点，颈胸段连续配准到另一只雌性身体，线宽、色彩、显隐和透视均为示意。点击坐标映射到邻近的感光细胞样本。传递用相邻细胞树的邻近点作为视觉交接点，没有使用逐突触坐标。沿所选侧的视觉输入显示到达顺序，再并列点亮左右两条真实下行通路。双侧同时点亮属于演示，不声称单个感光细胞能同时触发两根巨纤维。

## 飞行、反应与声音

- Dickinson 与 Götz，1996，[果蝇的尾流和飞行力](https://authors.library.caltech.edu/records/myzbd-r0604)，[PubMed 摘要](https://pubmed.ncbi.nlm.nih.gov/8831148/)，2026-12-31 复核。系留实验中，下划时两侧流丝一度与身体相连，合成近似倒心形的环。在腹侧翻面附近脱落。这里每拍只放出一环。取自弯曲后翅膜的后缘和翼尖，跟模型共用转轴和角度曲线，至下划末端松开。两侧向内收拢，留下很浅的凹口。脱落后保持当时的朝向，向后、向下漂移并淡出。相位 0.548、环的形状、漂移速度、亮度和宽度是演示设置，未求解流场或涡强。翅膀播放速度从 1/360 到原速，快速时用整拍扫过的面表示运动模糊。
- [Dickinson，1999，平衡反射](https://pmc.ncbi.nlm.nih.gov/articles/PMC1692594/)，[平衡棒输入与飞行中的纠偏](https://pubmed.ncbi.nlm.nih.gov/26113141/)，[平衡棒同步的作用](https://pmc.ncbi.nlm.nih.gov/articles/PMC11338569/)。平衡棒与前翅同频摆动，感受旋转，参与稳定飞行。这里只以明显旋转说明反馈受损的可能后果，单侧失衡角度、转速和复位效果均为示意。
- 反应测试等候 1.10 至 2.55 秒，手影首次绘制帧开始计时，取三次有效输入中最小的整毫秒数。提前触碰重抽，后台和暂停不结算。显示和输入延迟未校准。两条线从同一刻度起画，先画果蝇，再画人的最好一次。长度按时间成比例，展开动画只为方便看清。果蝇用快跳阈值模型的 30.1 ms，显示约 30 ms，用户从画出手影到点击。两者任务、刺激、起算点不同，不等同于人和果蝇神经传导速度之比。回落和搓前足由关节动画表现。
- 本项目使用 Codex Sound 的 generate-audio 为这次演示生成厨房、振翅和触碰原始声音。单独的挥手生成未成功，挥手声在已生成的气流和轻擦声上剪辑、滤波和混合。无外部录音、采样库、配乐。AAC 封装 m4a 共 252,069 字节。厨房循环交叠首尾、固定增益，16.25 s，−33.4 LUFS，LRA 0.5 LU。挥手、轻触、振翅的独立文件解码采样峰值分别为 −9.43、−9.11、−9.28 dBFS。响度按 FFmpeg ebur128 和解码浮点样本核对。数值指素材，现场音量还随远近、慢放、静音和设备而变。
- 取振翅声的稳定谐波作相位参照，重采样至半秒 109 拍，基频 218 Hz，较强的二次谐波 436 Hz。原速起跳开头 3 拍改到 277 Hz，随后恢复 218 Hz。第四幕按时间比例连续调播放率。过慢时基频低于听觉下限，不另叠加伪造的高音。独立的起飞慢镜只听到蹬地声。频率参考见上述两篇 JEB 论文，音色是生成素材，未用它测量真实果蝇。

## 许可和复现

| 文件 | 来源、许可和修改 |
| --- | --- |
| `art/cuticle.bin`、`art/limbs.bin`，以及开场截图中的身体 | HHMI Janelia Research Campus、Google DeepMind，[TuragaLab/flybody 的固定版原始网格及 MJCF](https://github.com/TuragaLab/flybody/tree/d015e9bfe441bd90ae431bac24c55cb74bdbce26/flybody/fruitfly/assets)，[Apache 2.0](https://github.com/TuragaLab/flybody/blob/d015e9bfe441bd90ae431bac24c55cb74bdbce26/LICENSE)，[随附许可](../../../../../public/assets/worlds/flybody/LICENSE)。2026-12-30 由世界的形状重新变换坐标、焊接顶点、简化、烘焙遮蔽并做 meshopt 压缩。镜像配对部件，自建外观、足部逆运动学和翅膜弧度。未引入另行授权的 Figshare 资源或训练权重。 |
| `art/optic.bin`、`art/central.bin`、`art/circuit.bin`、`scripts/flybody/neurons.json`、`scripts/flybody/circuit.json` | FlyEM Project Team, HHMI Janelia Research Campus · University of Cambridge Department of Zoology · MRC Laboratory of Molecular Biology · Google Research。MaleCNS v1.0，[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)，[随附许可](../../../../../public/assets/worlds/flybody/neural/LICENSE.txt)。2026-12-30 由世界的形状按上文裁切、简化和着色。画面信息里另有署名。 |
| `art/kitchen.webp`、`art/window.webp`、`art/sill.webp`、`art/garden.webp`、桃面网格、手影、材质和光照 | 本项目原创，背景用自写薄透镜光线追踪器离线绘制，竖屏窗景不放刀具和桌布，前景由 WebGL 实时生成。没有外部贴图、环境图或摄影素材。 |
| `art/kitchen.m4a`、`art/palm.m4a`、`art/touch.m4a`、`art/flight.m4a` | 为本项目使用 Codex Sound 生成并自行剪辑、混音，按仓库原创内容条款随项目分发。未混入第三方录音。 |

第三方资产各自保留原许可，未声称原作者为本演示背书。新建代码和原创内容遵循仓库 [LICENSING.md](../../../../../LICENSING.md)。从仓库根目录运行 `node scripts/flybody/fly.mjs`、`node scripts/flybody/brain.mjs` 和 `node scripts/flybody/circuit.mjs` 可重建模型与神经骨架。背景生成命令见 `scripts/flybody/kitchen.cpp` 文件头，之后对背景目录运行 `pnpm assets:shrink src/components/experiences/worlds/flybody/art`。上游下载只在制备阶段发生，原始缓存保存在被忽略的 `out/`。
