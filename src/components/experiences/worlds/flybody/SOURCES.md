# 一只果蝇的脑子

下列网页、论文和数据均于 2026-12-30 核对。对象是黑腹果蝇（Drosophila melanogaster）。论文只用于核对事实、读数和运动规律，未随项目分发论文、插图、视频或录音。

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
- 声音由 Web Audio 合成。原速起跳的基频按上文首三拍 277 Hz、之后 218 Hz 切换，音色、声像和固定增益的厨房底噪为设计。慢放 300 倍后基频不足 1 Hz，省去这段翅声。未使用录音或音乐。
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
- 图中每条线是一个细胞的简化骨架，亮度和颜色用于分辨前后。和雌性身体的摆放是示意对齐。这里没有标出突触或模拟放电，也没有将这只雄性的样本算入雌性全脑统计。

## 许可和复现

| 文件 | 来源、许可和修改 |
| --- | --- |
| `art/cuticle.bin`、`art/limbs.bin`，以及开场截图中的身体 | HHMI Janelia Research Campus、Google DeepMind，[TuragaLab/flybody 的固定版原始网格及 MJCF](https://github.com/TuragaLab/flybody/tree/d015e9bfe441bd90ae431bac24c55cb74bdbce26/flybody/fruitfly/assets)，[Apache 2.0](https://github.com/TuragaLab/flybody/blob/d015e9bfe441bd90ae431bac24c55cb74bdbce26/LICENSE)，[随附许可](../../../../../public/assets/worlds/flybody/LICENSE)。2026-12-30 由世界的形状重新变换坐标、焊接顶点、简化、烘焙遮蔽并做 meshopt 压缩。镜像配对部件，自建外观、足部逆运动学和翅膜弧度。未引入另行授权的 Figshare 资源或训练权重。 |
| `art/optic.bin`、`art/central.bin`、`scripts/flybody/neurons.json` | FlyEM Project Team, HHMI Janelia Research Campus · University of Cambridge Department of Zoology · MRC Laboratory of Molecular Biology · Google Research。MaleCNS v1.0，[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)，[随附许可](../../../../../public/assets/worlds/flybody/neural/LICENSE.txt)。2026-12-30 由世界的形状按上文裁切、简化和着色。画面信息里另有署名。 |
| `art/kitchen.webp`、桃面网格、手影、材质和光照 | 本项目原创，背景用自写薄透镜光线追踪器离线绘制，前景由 WebGL 实时生成。没有外部贴图、环境图或摄影素材。 |

第三方资产各自保留原许可，未声称原作者为本演示背书。新建代码和原创内容遵循仓库 [LICENSING.md](../../../../../LICENSING.md)。从仓库根目录运行 `node scripts/flybody/fly.mjs` 和 `node scripts/flybody/brain.mjs` 可重建模型与神经骨架。背景生成命令见 `scripts/flybody/kitchen.cpp` 文件头。上游下载只在制备阶段发生，原始缓存保存在被忽略的 `out/`。
