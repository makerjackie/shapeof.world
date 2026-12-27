# 烧杯里下雪了 · Snow in a beaker

这是四个有边界的虚拟实验。界面报告给定假设下的计算值。画面突出变化的部位和顺序，不能据此推定实物操作方法、危险性、反应时间或实测产率。

## 教学依据

- [科罗拉多大学博尔德分校 · S130](https://www.colorado.edu/lab/lecture-demo-manual/general-reactions/s130-chemical-rxns-precipitation-cacl2-na2co3-caco3) 给出氯化钙和碳酸钠生成碳酸钙沉淀的反应。净离子式为 Ca²⁺ + CO₃²⁻ → CaCO₃(s)。在这个模型里 Na⁺、Cl⁻ 留在水相。该演示只支持反应选择和计量关系，未提供这里的浓度、平衡产量或时间尺度。
- [美国化学会 · Middle School Chemistry 6.2](https://www.acs.org/middleschoolchemistry/lessonplans/chapter6/lesson2.html) 讨论加料量、限制反应物、醋酸与碳酸氢钠放气及原子守恒。这里采用两种虚拟溶液，省去演示中的泡沫体系。气泡数量不能换算成分子数。
- [PhET · pH Scale](https://phet.colorado.edu/en/simulations/ph-scale) 和[作者的教学指南（亚利桑那州立大学存档）](https://solarspell-dls.sfis.asu.edu/mea/phet/PhET%20Teaching%20Resources/ph-scale-html-guide.pdf) 提供直接操作、稀释、宏微观切换与浓度和物质的量区分的教学参考。此处按醋酸的解离平衡求 pH，未移用该演示的稀释算法。
- [印第安纳大学 · Red Cabbage Juice pH Indicator](https://www.chem.indiana.edu/faculty-research/faculty-resources/chemistry-demos/demo/red-cabbage-juice-ph-indicator/) 说明指示剂随 pH 变色。不同指示剂的颜色和变色范围有别。本作使用下列甲基红数据，没有把紫甘蓝演示当作校准色表。

## 量与状态

`model.ts` 中容量 100 mL，通常从 60 mL、4 mmol/L 起步。初始倍数只改变起始溶质量。各非水加料液设为 30 mmol/L，标准的一滴表示 1 mL 虚拟计量份，加入 0.030 mmol 溶质，滴管外观不按此比例绘制。这些参数用于在有限次操作内跨过名义当量点。体积直接相加，忽略体积收缩、沉淀排液和气体离去造成的液位变化。超容时整份拒绝，浮点余量容差 10⁻⁹ mL。

| 实验 | 起始溶质 | 该实验建模的反应试剂 |
| --- | --- | --- |
| 沉淀 | CaCl₂ | CaCl₂、Na₂CO₃ |
| 放气 | NaHCO₃ | NaHCO₃、CH₃COOH |
| 指示剂 | CH₃COOH | CH₃COOH、NaOH |
| 空白 | NaCl | 无 |

所有场景都可以加水或 NaCl 溶液。空白杯从已溶解的 NaCl 开始，加水后离子总量不变，浓度降低。没有求解干盐晶格解离过程。超出表中范围的搭配标为「未模拟」，不向账本写入虚构产物。

`inspect` 返回当前各物种的 mmol、相态所对应的量和累计加入量。单独的事件记录保存操作次序、时间和种子。分杯假定包括固体在内均匀取样，两半各得一半物料，先前加入与逸出的历史也各归属一半，杯外气体不重新入杯。转移体积一负一正。对照快照只保留读数和当时的状态，不参加合计。改变初始用量会用相同的加料历史重算另一种起始条件。

## 沉淀与酸碱平衡

`chemistry/equilibrium.ts` 采用 25 °C 低离子强度近似。浓度以 mol/L 计，数值上等于 mmol/mL。以 1 mol/L 为标准态，近似用体积摩尔浓度代替质量摩尔浓度，水和中性物种的活度系数取 1。对带电物种迭代离子强度 I = ½ Σ cᵢzᵢ²，以 Davies 式 log₁₀γᵢ = −0.509 zᵢ²[√I/(1+√I) − 0.3 I] 估计活度系数。实现只面向本作稀溶液范围（I < 0.1 mol/L），忽略特定离子间作用。公式参见 [USGS PHREEQC 3 手册](https://pubs.usgs.gov/tm/06/a43/pdf/tm6-A43.pdf#page=223) 和 [25 °C 系数与公式示例](https://pmc.ncbi.nlm.nih.gov/articles/PMC6829384/)。

- [Plummer & Busenberg, 1982](https://www.usgs.gov/publications/solubilities-calcite-aragonite-and-vaterite-co2-h2o-solutions-between-0-and-90degc-and) 给出 25 °C 方解石 log₁₀ Ksp = −8.480，CaCO₃⁰(aq)、CaHCO₃⁺ 的缔合常数 log₁₀ β 分别为 3.22、1.11。仅用方解石作参考固相，未预测实际沉淀的晶型。
- [PHREEQC 的 phreeqc.dat](https://github.com/phreeqc-dev/phreeqc3/blob/master/database/phreeqc.dat) 中碳酸根接受一个和两个质子的 log₁₀ K 分别为 10.329 和 16.681，因此取 pK₁ = 6.352，pK₂ = 10.329，水的 pKw 取 14.00。水相无机碳包含 CO₂*、HCO₃⁻、CO₃²⁻ 和以上两个钙离子对。CO₂* 合并分子态二氧化碳与水合碳酸。沉淀场景忽略短时与空气交换的无机碳。
- 在每个试探 pH 下，先算游离无机碳的三个分率和两个离子对。未饱和时保留全部物料在水相。若游离离子活度积超过 Ksp，则取满足 a(Ca²⁺)a(CO₃²⁻) = Ksp 的根，扣除水相离子对后得到固体。对电荷差二分求根，再更新活度系数。加水会重新求解，允许部分或全部回溶。沉淀量以钙与总碳酸盐投入量中较小的数值为计量上限，通常略低于它。忽略其他络合、成核势垒和亚稳相。
- [Harned & Ehlers, 1932](https://doi.org/10.1021/ja01343a013) 的 25 °C 醋酸 Ka = 1.754 × 10⁻⁵。指示剂实验联立醋酸守恒、醋酸解离、水的自解离及电中性求 pH = −log₁₀ a(H₃O⁺)。稀释和加入强碱都重算物种。当量点有醋酸根水解，pH 可大于 7。
- [Merck / Supelco 1.06076 甲基红](https://www.sigmaaldrich.com/US/en/product/mm/106076) 标示 pH 4.4–6.0 由红到黄。显示层在端点之间经橙色做分段 sRGB 插值。甲基红按痕量无扰动的可见性开关处理，开关不改 pH 或质量。色值未经光谱校准，黄色也可能对应微酸性，读数应看 pH。

## 开放容器与守恒边界

放气实验采用 CH₃COOH + HCO₃⁻ → CH₃COO⁻ + CO₂ + H₂O。用两种投料 mmol 的较小值作为开放体系计量终点。Na⁺ 旁观，碳酸氢根的一个碳进入 CO₂，醋酸中的两个碳仍在溶液中。该实验不计算 pH、缓冲平衡或气泡成核。未参与反应的酸和碳酸氢根按形式组分记账，未建模的微量物种记零。

新生成的 CO₂ 先留在杯中。每个时间段内，杯内未逸出量乘以 exp(−Δt/4 s)，差额转入杯外。4 s 是示意时间常数。放气场景用 `CO2aq` 合记溶解和杯内气泡中的 CO₂，`CO2escaped` 单列杯外的量。[NIST Chemistry WebBook](https://webbook.nist.gov/cgi/cbook.cgi?ID=C124389&Mask=10) 汇列的水中 CO₂ 亨利常数说明实际溶解量还取决于分压和温度。稀溶液可通过表面扩散散气，画面的气泡只标示释放方向和相对强弱。这里没有模拟气液传质、空气回溶或水分蒸发。

`chemistry/ledger.ts` 用 [CIAAW 2024 简明原子量](https://ciaaw.org/abridged-atomic-weights.htm) 换算，CaCO₃ 约 100.086 mg/mmol，CO₂ 约 44.009 mg/mmol。各投料液密度近似为 1.000 g/mL，先扣去溶质求随液体带入的水。输出端由物种重新数 Ca、Na、Cl、C、H、O 和电荷，包含溶剂、生成水、沉淀与逸出物。质量读数不含玻璃杯。只看杯中时，从初始与所有新增溶液质量之和减去已逸出 CO₂ 的质量。计入杯外 CO₂ 后，质量恢复为初始与全部新增质量之和。

## 可复算的读数

下表为默认起始量下分别向各杯加入标准计量份的模型输出。多列小数仅供数值回归，不能解读为实验精度。CO₂ 一列是累计生成量，已逸出部分仍计在内。

| 加入份数 | CaCO₃ 固体 / mg | 生成 CO₂ / mmol | 指示剂杯 pH |
| ---: | ---: | ---: | ---: |
| 0 | 0 | 0 | 3.59160 |
| 1 | 2.83246 | 0.030 | 3.99539 |
| 4 | 11.78205 | 0.120 | 4.74380 |
| 6 | 17.68984 | 0.180 | 5.21236 |
| 8 | 23.02066 | 0.240 | 8.12497 |
| 9 | 23.78934 | 0.240 | 10.60891 |
| 12 | 23.93417 | 0.240 | 11.18900 |
| 16 | 23.95187 | 0.240 | 11.46289 |

例如放气杯加入一份后，初始 60 g 与新增 1 g 共含 0.300 mmol 碳原子。经 4 个模拟秒，0.030/e mmol CO₂ 留在杯中，其余在杯外。等这份 CO₂ 基本逸尽，杯中质量约 60.99868 g，计入杯外仍为 61 g。

在仓库根目录运行 `pnpm exec vitest run src/components/experiences/worlds/beaker-lab/model.test.ts`。测试从最终物种反算活度积、解离常数、离子对和质量，核对电荷与各元素，覆盖高低用量、空杯、极稀溶液、少量多次、拒绝溢出、分杯和重放。守恒容差用于检查浮点误差。

## 画面、声音与许可

- [Graf (1961)，威斯康星大学矿物与分子虚拟博物馆所列方解石数据](https://soilsfacstaff.cals.wisc.edu/facstaff/barak/virtual_museum/calcite/calcite_data.html) 给出 R-3c 六方表示，a = b = 4.9900 Å，c = 17.0615 Å，γ = 120°，氧位点 x = 0.2578。微观镜头由这些数值计算中心钙周围的小片段。[普渡大学 VSEPR 教学资料](https://chemed.chem.purdue.edu/genchem/topicreview/bp/ch8/vsepr.html) 支持 CO₂ 直线形、CO₃²⁻ 平面三角形及水分子折线形。连线示意连接或近邻，未求电子结构和共振键级。
- 微观回放按对应物种和产物是否存在选取代表性例子，可突出痕量离子。画出的粒子数不代表真实分子数、物质的量或浓度比例。离子配色、球半径、距离、轨迹、晶体范围和进程时长均为示意。微观进度不改变烧杯时钟或反应量。
- 烧杯、刻度、卷口、滴管、折射、高光、台面、云丝与气泡由原创 Canvas 2D 代码实时绘制，采用轴对称投影、分层透射与反射、局部高度场和云团光学密度近似。液滴、沉降厚度、晶粒和气泡经视觉放大，混合、沉降和显色速度服务于观察。加料后的局部显色过渡约 2.3 个模拟秒。搅拌只影响表现。光照、采样、声音和流动不参与平衡计算。
- 本世界的声效由 Web Audio 振荡器和滤波噪声按事件合成。未引入第三方音频、图片、模型、影片或贴图。以上链接用于核实事实、数据和教学依据，未搬用其界面、代码或素材。项目代码与原创内容分别按[仓库许可说明](../../../../../LICENSING.md)处理。
