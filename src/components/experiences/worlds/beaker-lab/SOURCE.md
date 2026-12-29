# 烧杯里下雪了 · Snow in a beaker

主线是一只烧杯：倒进去，看它变。六步里有下雪、冒泡、变色三个虚拟实验，另有八组独立计量演示。旧链接里的空白杯、稀释、对照等状态仍能打开。界面报告给定假设下的计算值。画面突出变化的部位和顺序，不能据此推定实物操作方法、危险性、反应时间或实测产率。

## 主导览的教学依据

- [科罗拉多大学博尔德分校 · S130](https://www.colorado.edu/lab/lecture-demo-manual/general-reactions/s130-chemical-rxns-precipitation-cacl2-na2co3-caco3) 给出氯化钙和碳酸钠生成碳酸钙沉淀的反应。净离子式为 Ca²⁺ + CO₃²⁻ → CaCO₃(s)。在这个模型里 Na⁺、Cl⁻ 留在水相。该演示只支持反应选择和计量关系，未提供这里的浓度、平衡产量或时间尺度。
- [美国化学会 · Middle School Chemistry 6.2](https://www.acs.org/middleschoolchemistry/lessonplans/chapter6/lesson2.html) 讨论加料量、限制反应物、醋酸与碳酸氢钠放气及原子守恒。这里采用两种虚拟溶液，省去演示中的泡沫体系。气泡数量不能换算成分子数。
- [PhET · pH Scale](https://phet.colorado.edu/en/simulations/ph-scale) 和[作者的教学指南（亚利桑那州立大学存档）](https://solarspell-dls.sfis.asu.edu/mea/phet/PhET%20Teaching%20Resources/ph-scale-html-guide.pdf) 提供直接操作、稀释、宏微观切换与浓度和物质的量区分的教学参考。此处按醋酸的解离平衡求 pH，未移用该演示的稀释算法。
- [印第安纳大学 · Red Cabbage Juice pH Indicator](https://www.chem.indiana.edu/faculty-research/faculty-resources/chemistry-demos/demo/red-cabbage-juice-ph-indicator/) 说明指示剂随 pH 变色。不同指示剂的颜色和变色范围有别。主导览采用紫甘蓝汁，补充的强酸强碱中和演示采用溴麝香草酚蓝，两者各有自己的颜色序列。

## 主导览的量与状态

`model.ts` 中容量 100 mL，通常从 60 mL、4 mmol/L 起步。初始倍数只改变起始溶质量。各非水加料液设为 30 mmol/L，每倒一份表示 1 mL 虚拟计量份，加入 0.030 mmol 溶质。画面里的水流、瓶子和烧杯都不按此比例绘制，倒一次的份数也只是模型参数，不是实物用量。这些参数用于在有限次操作内跨过名义当量点。体积直接相加，忽略体积收缩、沉淀排液和气体离去造成的液位变化。超容时整份拒绝，浮点余量容差 10⁻⁹ mL。

| 实验 | 起始溶质 | 该实验建模的反应试剂 |
| --- | --- | --- |
| 沉淀 | CaCl₂ | CaCl₂、Na₂CO₃ |
| 放气 | NaHCO₃ | NaHCO₃、CH₃COOH |
| 指示剂 | CH₃COOH | CH₃COOH、NaOH |
| 空白 | NaCl | 无 |

主导览的四个场景都可以加水或 NaCl 溶液。空白杯从已溶解的 NaCl 开始，加水后离子总量不变，浓度降低。没有求解干盐晶格解离过程。超出表中范围的搭配标为「未模拟」，不向账本写入虚构产物。

`inspect` 返回当前各物种的 mmol、相态所对应的量和累计加入量。单独的事件记录保存操作次序、时间和种子。分杯假定包括固体在内均匀取样，两半各得一半物料，先前加入与逸出的历史也各归属一半，杯外气体不重新入杯。转移体积一负一正。对照快照只保留读数和当时的状态，不参加合计。改变初始用量会用相同的加料历史重算另一种起始条件。

## 沉淀与酸碱平衡

`chemistry/equilibrium.ts` 采用 25 °C 低离子强度近似。浓度以 mol/L 计，数值上等于 mmol/mL。以 1 mol/L 为标准态，近似用体积摩尔浓度代替质量摩尔浓度，水和中性物种的活度系数取 1。对带电物种迭代离子强度 I = ½ Σ cᵢzᵢ²，以 Davies 式 log₁₀γᵢ = −0.509 zᵢ²[√I/(1+√I) − 0.3 I] 估计活度系数。实现只面向本作稀溶液范围（I < 0.1 mol/L），忽略特定离子间作用。公式参见 [USGS PHREEQC 3 手册](https://pubs.usgs.gov/tm/06/a43/pdf/tm6-A43.pdf#page=223) 和 [25 °C 系数与公式示例](https://pmc.ncbi.nlm.nih.gov/articles/PMC6829384/)。

- [Plummer & Busenberg, 1982](https://www.usgs.gov/publications/solubilities-calcite-aragonite-and-vaterite-co2-h2o-solutions-between-0-and-90degc-and) 给出 25 °C 方解石 log₁₀ Ksp = −8.480，CaCO₃⁰(aq)、CaHCO₃⁺ 的缔合常数 log₁₀ β 分别为 3.22、1.11。仅用方解石作参考固相，未预测实际沉淀的晶型。
- [PHREEQC 的 phreeqc.dat](https://github.com/phreeqc-dev/phreeqc3/blob/master/database/phreeqc.dat) 中碳酸根接受一个和两个质子的 log₁₀ K 分别为 10.329 和 16.681，因此取 pK₁ = 6.352，pK₂ = 10.329，水的 pKw 取 14.00。水相无机碳包含 CO₂*、HCO₃⁻、CO₃²⁻ 和以上两个钙离子对。CO₂* 合并分子态二氧化碳与水合碳酸。沉淀场景忽略短时与空气交换的无机碳。
- 在每个试探 pH 下，先算游离无机碳的三个分率和两个离子对。未饱和时保留全部物料在水相。若游离离子活度积超过 Ksp，则取满足 a(Ca²⁺)a(CO₃²⁻) = Ksp 的根，扣除水相离子对后得到固体。对电荷差二分求根，再更新活度系数。加水会重新求解，允许部分或全部回溶。沉淀量以钙与总碳酸盐投入量中较小的数值为计量上限，通常略低于它。忽略其他络合、成核势垒和亚稳相。
- [Harned & Ehlers, 1932](https://doi.org/10.1021/ja01343a013) 的 25 °C 醋酸 Ka = 1.754 × 10⁻⁵。主导览的指示剂实验联立醋酸守恒、醋酸解离、水的自解离及电中性求 pH = −log₁₀ a(H₃O⁺)。稀释和加入强碱都重算物种。当量点有醋酸根水解，pH 可大于 7。
- 紫甘蓝汁的颜色序列依据 [Flinn Scientific《Red Cabbage Indicator》（10963，2016）](https://www.flinnsci.com/globalassets/flinn-scientific/all-free-pdfs/dc10963.pdf) 图 1：pH 2 深粉，3 玫红，4 淡紫，5 紫，6 蓝紫，7 蓝，8 蓝绿，9 青绿，10 翠绿，11–12 黄绿。[伊利诺伊大学 Carl R. Woese 研究所的讲义](https://www.igb.illinois.edu/sites/default/files/uploads/Cabbage%20pH%20indicator%20Activity.pdf) 给出较粗的一列（2 红、4 紫、6 紫罗兰、8 蓝、10 蓝绿、12 黄绿），先后一致。显示层在整数 pH 之间做线性 sRGB 插值，pH 2 以下、12 以上取端点。实际色调随提取方式和浓度变化，色值未经光谱校准，只表示先后和色系。紫甘蓝汁按痕量、无扰动的开关处理，开关不改 pH 或质量。

### 读数卡里的两条横线

曲线下的横条共用同一刻度，显示选中那次加料后每种元素的去向。方解石每个化学式单位含 1 个钙和 1 个碳，所以两条实色段等长。斜纹段是各自仍溶在水里的量。钙包括游离 Ca²⁺ 与两个离子对中的钙。无机碳包括 CO₃²⁻、HCO₃⁻、CO₂* 与两个离子对中的碳。每份物料的这两个余额都由上面的平衡解计算。实际分杯后记录按一半归属，饱和比为强度量，均分不改变它。

在自由加料中，提示依据相邻两次平衡的差值，不以第几滴为准。对刚加入的钙或碳酸盐，如果新增固体不超过该份计量上限的 5%，另一种元素的投入量更少且其中至少 98% 已在固体里，界面会提示补充另一种溶质。5% 和 98% 仅用于选择教学提示。点击留样再补充时，先冻结对照，再按当前单份用量、落点投一份。若已有快照或已均分，则保持原对照关系。此处的提示没有改变任何平衡或守恒计算。

Q/Ksp 是每次达到平衡时游离离子活度积 a(Ca²⁺)a(CO₃²⁻) 除以方解石 Ksp。未饱和时比值小于 1。仍有固体时比值为 1，固体多少要另外看物料衡算。该读数不表示接触瞬间的局部过饱和度。默认条件下先加 0.05 mL 虚拟碳酸钠溶液，全部物料仍在水相。再加同样一份，固体约 0.141 mg。统计表中的物种是当前整杯的读数，拖动曲线只回看之前的横条和产量，不改样品。

## 主导览的开放容器与守恒边界

放气实验采用 CH₃COOH + HCO₃⁻ → CH₃COO⁻ + CO₂ + H₂O。用两种投料 mmol 的较小值作为开放体系计量终点。Na⁺ 旁观，碳酸氢根的一个碳进入 CO₂，醋酸中的两个碳仍在溶液中。该实验不计算 pH、缓冲平衡或气泡成核。未参与反应的酸和碳酸氢根按形式组分记账，未建模的微量物种记零。

新生成的 CO₂ 先留在杯中。每个时间段内，杯内未逸出量乘以 exp(−Δt/4 s)，差额转入杯外。4 s 是示意时间常数。放气场景用 `CO2aq` 合记溶解和杯内气泡中的 CO₂，`CO2escaped` 单列杯外的量。[NIST Chemistry WebBook](https://webbook.nist.gov/cgi/cbook.cgi?ID=C124389&Mask=10) 汇列的水中 CO₂ 亨利常数说明实际溶解量还取决于分压和温度。稀溶液可通过表面扩散散气，画面的气泡只标示释放方向和相对强弱。这里没有模拟气液传质、空气回溶或水分蒸发。

`chemistry/ledger.ts` 用 [CIAAW 2024 简明原子量](https://ciaaw.org/abridged-atomic-weights.htm) 换算，CaCO₃ 约 100.086 mg/mmol，CO₂ 约 44.009 mg/mmol。各投料液密度近似为 1.000 g/mL，先扣去溶质求随液体带入的水。输出端由物种重新数 Ca、Na、Cl、C、H、O 和电荷，包含溶剂、生成水、沉淀与逸出物。质量读数不含玻璃杯。只看杯中时，从初始与所有新增溶液质量之和减去已逸出 CO₂ 的质量。计入杯外 CO₂ 后，质量等于初始与全部新增质量之和。

## 主导览可复算的读数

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
- 烧杯、刻度、卷口、试剂瓶、窗光、瓷砖台面、搪瓷盘、折射、高光、云丝、雪片与气泡由原创 Canvas 2D 代码实时绘制，采用轴对称投影、分层透射与反射、局部高度场和云团光学密度近似。水流、沉降厚度、晶粒、雪片、泡沫和气泡经视觉放大，混合、沉降和显色速度服务于观察。加料后的局部显色过渡约 2.3 个模拟秒。搅拌只影响表现。光照、采样、声音和流动不参与平衡计算。
- 本世界的声效由 Web Audio 振荡器和滤波噪声按事件合成。未引入第三方音频、图片、模型、影片或贴图。以上链接用于核实事实、数据和教学依据，未搬用其界面、代码或素材。项目代码与原创内容分别按[仓库许可说明](../../../../../LICENSING.md)处理。

## 独立计量演示 · 八组常见反应

### 课堂探索 · 先预测，再看读数

1. **强酸强碱中和。酸碱恰好等量，pH 都是 7 吗？** 在软件中保留默认初始量，分别查看本组与主导览醋酸杯的第 8 份碱。两杯各自到达当量点，前者 pH 为 7，后者约为 8.12。请用醋酸根水解解释差别。两杯的每份含量和指示剂不同，比较时要看 pH 读数。
2. **蓝色沉淀与红褐色沉淀。同样多的碱，能生成同样多的固体吗？** 两组初始量均选 8 份，在屏幕上把累计加入量调到 12 份。按每个铜离子需 2 个 OH⁻、每个三价铁离子需 3 个 OH⁻ 预测，再核对两种固体的量，依次为 0.060 和 0.040 mmol。
3. **石灰水先浑后清。两杯白色固体一样多，再通一份 CO₂ 后还一样吗？** 初始量选 8 份，比较累计 4 份和 12 份 CO₂ 的状态。两处都有 0.040 mmol 固体。再各前进一份，前者增至 0.050 mmol，后者减至 0.030 mmol。请指出哪一处正生成碳酸氢根。

### 模型与依据

上文的浓度、加水与分杯规则适用于四个主实验。以下八组由 `chemistry/atlas.ts` 独立计算，互不混料。每份代表 0.010 mmol，初始量可为 4、8 或 12 份，累计加入 0–24 份。催化分解除外，预置的微量催化剂固定不变。份数是教学参数，所有操作只在软件内进行。

除强酸强碱的理想 pH 外，这里只算给定反应式的计量上限。反应进度、剩余原料和新生固体以 mmol 计，放出的气体按累计生成量计。固体反应物另列剩余量。水相颜色、固体外观和气泡用于辨认变化，不能据此估算浓度或实测产率。未求解金属离子的水解与络合、固相溶度积、气体溶解度、表面钝化、反应热或速率。原资料仅用于核对现象、化学关系和指示剂区间，无素材或程序移植。

| 情境 | 模型关系与边界 | 事实依据 |
| --- | --- | --- |
| 强酸强碱中和 | H₃O⁺ + OH⁻ → 2H₂O。HCl 与 NaOH 等量时为中性。溴麝香草酚蓝（BTB）在 pH 6.0–7.6 由黄经绿变蓝，区间内做示意插值。 | [UCLA 强酸强碱滴定](https://www.chem.ucla.edu/books/bouchard/CHEM20B-TEXTBOOK.pdf#page=230) · [Sigma 18470 色变范围](https://www.sigmaaldrich.com/US/en/product/sigma/18470) |
| 蓝色沉淀 | Cu²⁺ + 2OH⁻ → Cu(OH)₂(s)。硫酸根留在水相。 | [威斯康星大学麦迪逊分校](https://www2.chem.wisc.edu/deptfiles/genchem/lab/cca/MVHTM/CUSO/CUSONAOH.HTM) |
| 红褐色沉淀 | Fe³⁺ + 3OH⁻ → Fe(OH)₃(s)。以这一化学式简写含水的三价铁沉淀。 | [卡内基梅隆大学与匹兹堡大学](https://www.cmu.edu/cnast/pdfs/pigments-kit-packet.pdf#page=13) |
| 铁置换铜 | Fe(s) + Cu²⁺ → Fe²⁺ + Cu(s)。铜沉积在金属表面。模型只计可反应的铁，不推断镀层厚度。 | [普渡大学](https://chemed.chem.purdue.edu/genchem/demosheets/9.11.html) · [印第安纳大学](https://www.chem.indiana.edu/faculty-research/faculty-resources/chemistry-demos/demo/copper-plating-a-nail/) |
| 碳酸钙遇酸 | CaCO₃(s) + 2H⁺ → Ca²⁺ + CO₂ + H₂O。固体按纯碳酸钙计。以 H₃O⁺ 表示质子时，反应物多计两份水，产物相应有三份水。 | [得克萨斯农工大学计量示例](https://www.chem.tamu.edu/class/fyp/magnuson/ex1-f-f03.pdf#page=5) · [哈佛大学演示](https://courses.seas.harvard.edu/climate/eli/Courses/EPS101/Sources/Acidification/acidification_slides.pdf#page=7) |
| 催化分解 | 2H₂O₂ → 2H₂O + O₂。MnO₂ 作为催化剂，账本固定为 0.001 mmol。改变起始份数不会改变氧气上限。 | [麻省理工学院](https://ocw.mit.edu/courses/res-hs-002-chemistry-behind-the-magic-chemical-demonstrations-for-the-classroom/steaming_gun.pdf#page=3) |
| 石灰水先浑后清 | 先按 Ca²⁺ + 2OH⁻ + CO₂ → CaCO₃(s) + H₂O，再按 CaCO₃(s) + CO₂ + H₂O → Ca²⁺ + 2HCO₃⁻。两步按顺序计量，实际转折点还受传质、pH 与平衡影响。 | [普渡大学](https://chemed.chem.purdue.edu/genchem/demosheets/18.2.html) · [威斯康星大学麦迪逊分校](https://demolab.chem.wisc.edu/aqueous-equilibrium-and-precipitation-reactions-reactions-between-carbon-dioxide-and-limewater/) |
| 白色氯化银 | Ag⁺ + Cl⁻ → AgCl(s)。只看常规稀溶液混合的计量关系，未模拟高氯浓度下络合回溶或光照变化。 | [哈佛大学](https://sciencedemonstrations.fas.harvard.edu/presentations/precipitation-silver-chloride) · [高氯浓度的例外](https://demolab.chem.wisc.edu/general-chemistry-demonstrations-topic-page/aqueous-equilibrium-and-precipitation-reactions-silver-chloride-dissolves-in-excess-chloride-ion/) |

中和支线按理想稀溶液、25 °C、初液 60 mL、每份增加 1 mL 求解。令 Δ 为酸与碱投入量之差除以总液体体积（mmol/mL），联立 [H₃O⁺] − [OH⁻] = Δ 和 [H₃O⁺][OH⁻] = 10⁻¹⁴ 求 pH。水的初始账面浓度取约 55.5 mol/L。其余演示只列反应涉及的水，省略等量进出的溶剂。金属离子及反应式中的固体按形式物种计数。石灰水的 `secondary` 为第二阶段消耗的固体量，`excess` 为两阶段后未消耗的 CO₂。

`chemistry/atlas.test.ts` 对 8 组反应、3 档初始量、25 档加入量共 600 个组合逐一核对化学式、各元素、电荷和非负性，并检查临界点和重放。
