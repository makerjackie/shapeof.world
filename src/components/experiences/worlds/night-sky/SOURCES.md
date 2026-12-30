# 今晚的星空

下列网页、数据及接口均于 2026-12-29 查阅。经度东正，纬度北正，地平方位从真北向东数，角度用度，海拔取 0 米。星历计算、长曝光效果和山景的精度不同。

## 数据与许可

| 用途 | 数值、处理和边界 | 来源与使用条件 |
| --- | --- | --- |
| 恒星坐标、速度、亮度和色指数 | 主表 118,218 条，保留所有给出 V 且 V ≤ 7.20 的 19,054 条，其中 V ≤ 6.50 的 8,874 条。按主表条目计数，复星可能合并，变星取表中星等。ICRS，历元 J1991.25，自行用 μα* 和 μδ，单位毫角秒每儒略年。 | ESA SP-1200 (1997)，[Hipparcos Main Catalogue 字段与参考文献](https://heasarc.gsfc.nasa.gov/W3Browse/all/hipparcos.html)，[NASA HEASARC 原表](https://heasarc.gsfc.nasa.gov/FTP/heasarc/dbase/tdat_files/heasarc_hipparcos.tdat.gz)。 |
| 缺失字段 | 8 条缺精密解仍有表中的位置，19 条缺 B−V。仅用 HD 号对应的亮星补自行与颜色，自行从角秒换为毫角秒。仍有 5 条把未知自行置零，17 条用中性 B−V = 0.50，不冒充观测值。 | Hoffleit 与 Warren (1991)，[Yale Bright Star Catalog 第五版预版](https://heasarc.gsfc.nasa.gov/W3Browse/catalog/bsc5p.html)，[NASA HEASARC 原表](https://heasarc.gsfc.nasa.gov/FTP/heasarc/dbase/tdat_files/heasarc_bsc5p.tdat.gz)。 |
| 银河与暗尘带 | 4096 × 2048 线性 EXR 赤道坐标背景，ICRF/J2000，赤经 0 在中央，向左增加，北在上。选官方已去掉 Hipparcos 和 Tycho 亮星的 Milky Way 层，抑制孤立亮斑、沿纬圈按实际角距滤波消除极区辐射纹，多尺度提取细节、压缩动态范围后转 WebP。坐标按视线反投影到天球。 | Ernie Wright，NASA/Goddard Space Flight Center Scientific Visualization Studio，[Deep Star Maps 2020](https://science.nasa.gov/svs/deep-star-maps-2020/)，[原始银河层](https://assets.science.nasa.gov/content/dam/science/cds/svs/a000000/a004800/a004851/milkyway_2020_4k.exr)。底层主要为 ESA/Gaia/DPAC 的 Gaia DR2，原作者用 UCAC3 补缺。依 [SVS 使用说明](https://science.nasa.gov/svs/svs-faq/) 属公有领域。 |
| 当地日期与观察点 | 取浏览器当地今天 21 时。选取 77 个时区的代表坐标，处理旧时区名，未收录的时区按当晚 UTC 偏移和地区近似。城市只是猜测。仅在自由看的地点面板按下「用我的位置」才请求定位。 | IANA [zone.tab](https://data.iana.org/time-zones/tzdb/zone.tab)，文件头明示公有领域。时区及夏令时规则用浏览器自身数据。 |
| 山野 | 原创 360° 远山与林线，8192 × 640，垂直范围 −5.625° 到 +22.5°。三倍采样，按暮光与月光着色。近树用独立的 1024 × 1024 无损枝叶覆盖图。营地和人按屏幕比例绘制，人高约占 3.8%。 | 本项目程序生成，未用照片、HDRI 或外部模型。是无灯环境示意，不对应城市实际地貌和天气。 |

星表只抽取测量值和标识符，再自行编码。[HEASARC 数据使用说明](https://heasarc.gsfc.nasa.gov/docs/heasarc/data_policy.html) 允许自由使用，列出的受限任务不含这里使用的三份星表。数据由 NASA/GSFC 天体物理科学部的 HEASARC 服务提供。站内资料面板列出星表、银河图与星历署名。

## 天体如何落到屏幕上

- 位置计算使用站内 [Astronomy Engine 2.1.19](https://github.com/cosinekitty/astronomy/blob/master/source/js/README.md)（Don Cross，MIT）。恒星按相对 J1991.25 的儒略年数沿切平面传播，μα* 已含 cos δ，再加地球相对太阳系质心的速度除以光速的一阶周年光行差。忽略视差、径向速度与透视加速度。
- Rotation_EQJ_HOR 合入岁差、章动和格林尼治视恒星时。使用北、西、天顶的右手坐标，方位从北往东为正。见美国海军天文台的[视恒星时](https://aa.usno.navy.mil/faq/GAST)与[地平坐标换算](https://aa.usno.navy.mil/faq/alt_az)。日、月、金木水火土用 Equator 的站心位置，开启光行差，行星亮度用 Illumination。
- [月相](https://science.nasa.gov/moon/moon-phases/)用月心指向太阳和观测者的单位向量夹角 i，亮面比例为 (1 + cos i) / 2。逐像素用太阳方向照亮球面。角半径为 asin(半径 / 站心距离)，月球平均半径 [1,737.4 km](https://ssd.jpl.nasa.gov/sats/phys_par/)，太阳名义半径 [695,700 km，IAU 2015 B3](https://arxiv.org/abs/1605.09788)。只改变整个镜头焦距，月面不单独放大。
- 折射用 [Astronomy Engine 源码](https://github.com/cosinekitty/astronomy/blob/master/source/js/astronomy.ts) 的 normal 模式。可见区 Sæmundsson 公式为 R = 1.02 / (60 tan(h + 10.3 / (h + 5.11)))，h 是几何高度，三角函数按度输入。用折射后高度 a 计算 [Kasten 与 Young (1989)](https://doi.org/10.1364/AO.28.004735) 相对大气质量 `X = 1 / (sin a + 0.50572 × (a + 6.07995)^(-1.6364))`。
- 取 [ESO 拉西拉台址消光表](https://eso.org/sci/observing/tools/Extinction.html) 中 440 nm 的 0.20 与 540 nm 的 0.11 等每大气质量，近似给 V 加 0.11 X，给 B−V 加 0.09 X。用一处晴空台址代表各处无灯的清夜。暮光参考[美国海军天文台的定义](https://aa.usno.navy.mil/faq/RST_defs)（太阳中心 −6°、−12°、−18°）。薄云、气辉、月光散射、星点大小、光晕、显示色和亮度压缩按长曝光效果绘制，不作测光预报。
- [地轴与北极星](https://science.nasa.gov/solar-system/what-is-the-north-star-and-how-do-you-find-it/)并不完全重合。以观测点纬度 φ 定旋转轴 (cos φ, 0, sin φ)，星空按视恒星时差反向转动。按引擎的 0.9972695717592592 平太阳日折合约 86,164.091 秒，读为 23 小时 56 分。通常一夜只能拍到弧线。满圈略去日月与行星，画面提示「这里略去了白天」。拖动期间冻结恒星慢变项，地平折射和消光沿弧线变化。星轨保留较亮的星（约至 5.32 等），近极区放宽到 7.2 等，减轻长时间叠加的过曝。
- 镜头用球极投影。朝向用近似取景点选择，例如猎户腰带 (84°, −1°) 和银河中心 (266.4°, −29°)。屏幕上的恒星仍来自各自的实测坐标。光轴对准天极时，未折射的小圆投成同心圆。低纬和高纬会偏移光轴以保留地平线。

## 关灯时数哪片天

[Unihedron SQM-LL 手册](https://unihedron.com/projects/darksky/cd/SQM-LL/SQM-LL_Users_manual.pdf#page=13) 式 2.3 给出天顶面亮度 μ（每平方角秒星等）与裸眼极限星等的经验换算。

`m_lim = 7.93 − 5 log₁₀(10^(4.316 − μ/5) + 1)`

- [Crumey 2014，Human contrast threshold and astronomical visibility](https://arxiv.org/pdf/1405.4209#page=3) 讨论城市观测的 15 至 19.25 及很暗天空的 21.83。这里选 15.8 与 21.8 作两端，分别约 2.003 与 6.532 等。它们是对照情境，不代表某晚上海的实测亮度，也不预测个体视力。
- [pollution.ts](./pollution.ts) 将天空的光污染横向分 96 区，天光按线性通量混合。各区取前后各 14 区的三角加权平均，另给全城剩余灯比例的平方 3.5% 权重。超出取景框的方向按同一投影归到两端。这是可重复的局部天光示意，未求解城市光源的辐射传输。
- 同一时刻逐条算恒星的站心方位与折射后高度。只计视高度大于 0° 且 `V + 0.11 (X − 1) ≤ m_lim` 的恒星，减 1 是因为基准已经在天顶。取无月晴夜，忽略日光、山和楼遮挡，不含行星。上海 2026-12-29 21:00 从 17 颗到 3,585 颗。[tour.test.ts](./tour.test.ts) 分别用逐星扫描和分区累计核对，并验证逐区灭灯时计数不减。
- 天际线是自绘的虚构城市，4096 × 896，近远建筑按不同尺度排布，冷暖窗灯、设备层、退台、屋顶和立面掩模由固定种子生成。没有使用街景照片、真实城市照度或外部楼模。
- [city.mjs](../../../../../scripts/night-sky/city.mjs) 将遮挡计算留在生成时。楼体写成静态 WebP，另存 13,447 个可见的窗和灯，每盏 6 字节，含坐标、孔径、色温档、强度和随机种子。[窗灯顶点程序](./shaders/windows.vert) 根据手扫到的位置和经过的时间给每盏灯独立延迟，楼体不随开关裁切。减少动态时灯直接熄灭。

## 纬度、季节和长期岁差

- 南行固定在当年 10 月 1 日北京时间 22 时、东经 121.46667°，纬度在 ±90° 间变化。北天极的几何高度等于北纬，北极星有小偏差，还受大气折射影响。赤道附近降低绘制的山口以便看到这段变化，过赤道后逐渐朝南。三处标注用 J2000 近似中心。南十字取 HIP 61084、60718、62434、59747 围成的十字附近（186.6°，−60°），[大麦哲伦云](https://simbad.harvard.edu/simbad/sim-id?Ident=LMC)取（80.9°，−69.75°），[小麦哲伦云](https://simbad.harvard.edu/simbad/sim-id?Ident=SMC)取（13.2°，−72.8°）。两云随 NASA 的背景图一起投影。
- 四季固定在上海当地 21 时，逐日取样，闰年有 366 天。[OrbitModel.tsx](./OrbitModel.tsx) 从黄北极俯看，以同一时刻的地球日心向量给地球照明，将画面中心的观测方向从地平坐标逆转到 J2000 赤道坐标，再投影到黄道面上，画成夜侧的淡金扇形。扇形只示意朝向，开角不代表实际视场。轨道参考圈半径 1 au，地球、太阳与间距不同比例。小屏高度不够时只保留一句解释。南行、四季均省去日月和行星，单独比较恒星。
- 千年固定 J2000 参照系，取 [Vondrák、Capitaine 与 Wallace 2011，A&A 534 A22](https://doi.org/10.1051/0004-6361/201117274) [正文第 5 页](https://www.aanda.org/articles/aa/pdf/2011/10/aa17274-11.pdf#page=5) 式 9 和表 2 的多项式与 14 个周期项求平北天极。轨迹两端是公元前 6000 年和公元 20000 年，按实算位置各自渐隐。实线画从当年到所选年份的最近一段，最多 6,100 年。此处不调用远未来行星星历。星表按自行传播，忽略径向速度、近星的透视加速度、双星轨道和星云变化，越远越粗略。
- [precession.ts](./precession.ts) 和 [tour.test.ts](./tour.test.ts) 给出算法与核对。按整年找这段时间中所选三颗星与北天极的最近角距，右枢 HIP 68756 在公元前 2797 年达到极小值。自动回溯停在公元前 2800 年（天文年 −2799），角距约 0.099°。公元前 2600 年已相隔约 1.12°。勾陈一 HIP 11767 在公元 2102 年约 0.46°，织女一 HIP 91262 在公元 13597 年仍相隔约 5.69°。这是该模型的近似极小值，没有用它推断谁曾看见什么。

## 星官、星座与星名

以 [香港太空馆中国星官](https://hk.space.museum/sc/web/spm/resources/teachers-corner/constellations-and-myths/chinese-starlore.html)、[中西亮星对照](https://hk.space.museum/sc/web/spm/resources/teachers-corner/constellations-and-myths/glossary-of-bright-stars.html)、[星区、星官与星名](https://hk.space.museum/sc/web/spm/resources/teachers-corner/constellations-and-myths/glossary-of-chinese-star-regions-asterisms-and-star-names.html)和[成功大学的中国星名对照](https://sprite.phys.ncku.edu.tw/astrolab/New_page/e_book/history_c/captions/chinese_stars.html)核对星名与西方编号。再用亮星表的 Bayer、Flamsteed 或 HD 号对应 HIP。疑难条目另核 [1938 年《天文年曆》星表第 144、163、179、205、214 项](https://upload.wikimedia.org/wikipedia/commons/2/2c/NTUL-9910001904_%E5%A4%A9%E6%96%87%E5%B9%B4%E6%9B%86_1938.pdf#page=89)及[国家图书馆本第 55 项](https://upload.wikimedia.org/wikipedia/commons/b/b1/NLC416-13jh007496-63612_%E5%A4%A9%E6%96%87%E5%B9%B4%E6%9B%86.pdf#page=87)。δ Vel 取天社三，ε Cen 的古名有出入，保留西方编号。

夏、冬两幕另逐星查对以下资料。只取名称、成员关系和编号等事实。线的走向、跨宿的轻弧和投在天球上的两幅钢笔线描均为本作原创。没有照描原图，也没有读入其他星图软件的线、星名表或素材。

- 高鲁《[星象統箋](https://upload.wikimedia.org/wikipedia/commons/4/4c/SSID-13749246_%E5%9C%8B%E7%AB%8B%E4%B8%AD%E5%A4%AE%E7%A0%94%E7%A9%B6%E9%99%A2%E5%A4%A9%E6%96%87%E7%A0%94%E7%A9%B6%E6%89%80%E5%B0%88%E5%88%8A_%E7%AC%AC%E4%BA%8C%E8%99%9F_%E6%98%9F%E8%B1%A1%E7%B5%B1%E7%AE%8B.pdf#page=5)》，国立中央研究院天文研究所专刊第 2 号，1933 年。查阅扫描件第 5、6、52、59、64、68、70、74、76、120、125、128、131、136 页，复核古名和西方星号。
- 真貝寿明，[星座図の統計比較 (1) 『欽定儀象考成』に描かれた星座](https://www.oit.ac.jp/labs/is/system/shinkai/Papers/20250728_GishouKousei.pdf#page=19)，大阪工业大学，2025 年，附表 A.2。按星名先对西方星号，再按 HIP 查表。第 19 至 22 页第 79、90、97、108、116、118、124 组依次为角亢氐房心尾箕，全取 30 颗。第 22 至 23 页第 139、142、152 组取河鼓二（牛郎）、织女一、天津四。[第 28 至 30 页](https://www.oit.ac.jp/labs/is/system/shinkai/Papers/20250728_GishouKousei.pdf#page=28)第 216、225、240、243、250 组取昴、毕、觜、参、井共 33 颗。
- 有出入的条目按以上现代证认取值。氐宿二取 ι¹ Lib（74392），成功大学对照页作 η Lib。毕宿六、七分别取 θ¹ Tau（20885）、71 Tau（20713），井宿六取 36 Gem（32921）。程序按名字所属的天区和实际投影落点布线，线序不必等于古代编号顺序。
- [patterns.ts](./patterns.ts) 收录 31 组中国星官。四季取其中 23 组，另在七宿之外标三颗夏夜亮星。七宿之间的六段示意弧为 65474 → 69427、69974 → 72622、76333 → 78820、78265 → 80112、81266 → 82396、85927 → 88635。[ink.ts](./ink.ts) 以 J2000 赤经 280°、84° 为各自原点，用十分之一度为单位手绘苍龙和猎人，再用同一镜头投影。斜线分开独立路径。季节为上海 21 时选取的构图时段，低于山口或在视野外时不显示。

| 星官或亮星 | HIP 路径 | 四季参考星 |
| --- | --- | --- |
| 参宿 | 27989 → 26727 → 27366 / 26727 → 26311 → 25930 / 25336 → 25930 → 24436 | 冬 · 26311 |
| 觜宿 | 26176 → 26207 → 26366 → 26176 | 冬 · 26207 |
| 毕宿 | 20889 → 20648 → 20455 → 20205 → 20713 → 20885 → 21421 / 20205 → 18724 | 冬 · 21421 |
| 昴宿 | 17499 → 17531 → 17579 → 17573 → 17608 → 17702 → 17847 | 冬 · 17702 |
| 井宿 | 30343 → 30883 → 31681 → 32362 / 32246 → 32921 → 34088 → 35350 / 30883 → 32921 / 31681 → 34088 | 冬 · 31681 |
| 轩辕 | 46146 → 46750 → 47908 → 48455 → 46771 → 50583 → 49669 → 47508 | 春 · 49669 |
| 太微右垣 | 57757 → 54879 → 54872 | 春 · 57757 |
| 太微左垣 | 60129 → 61941 → 63090 → 63608 → 64241 | 春 · 61941 |
| 轸宿 | 59803 → 59316 → 61359 → 60965 → 59803 | 春 · 60965 |
| 角宿 | 66249 → 65474 | 夏 · 65474 |
| 亢宿 | 70755 → 69701 → 69427 → 69974 | 夏 · 69427 |
| 氐宿 | 72622 → 74785 → 76333 → 74392 → 72622 | 夏 · 74785 |
| 房宿 | 78820 → 78401 → 78265 → 78104 | 夏 · 78401 |
| 心宿 | 80112 → 80763 → 81266 | 夏 · 80763 |
| 尾宿 | 82396 → 82514 → 82729 → 84143 → 86228 → 87073 → 86670 → 85927 → 85696 | 夏 · 86228 |
| 箕宿 | 88635 → 89931 → 90185 → 89642 | 夏 · 89931 |
| 牛郎 | 97649 | 夏 · 97649 |
| 织女 | 91262 | 夏 · 91262 |
| 天津四 | 102098 | 夏 · 102098 |
| 牛宿 | 100345 → 100064 | 秋 · 100345 |
| 虚宿 | 106278 → 104987 | 秋 · 106278 |
| 危宿 | 109074 → 109427 → 107315 | 秋 · 109074 |
| 室宿 | 113963 → 113881 | 秋 · 113963 |
| 壁宿 | 1067 → 677 | 秋 · 1067 |
| 娄宿 | 8832 → 8903 → 9884 | 秋 · 8903 |
| 天仓 | 1562 → 5364 | 秋 · 5364 |
| 南河 | 36188 → 37279 | 仅自由看 |
| 北斗 | 54061 → 53910 → 58001 → 59774 → 54061 / 59774 → 62956 → 65378 → 67301 | 仅自由看 |
| 五车 | 23015 → 24608 → 28360 → 28380 → 25428 → 23015 | 仅自由看 |
| 河鼓 | 98036 → 97649 → 97278 | 仅自由看 |
| 织女 | 91262 → 91919 → 91971 → 91262 | 仅自由看 |
| 天津 | 100453 → 97165 → 99639 → 102098 → 103413 → 104887 → 105138 → 104732 → 102488 → 100453 | 仅自由看 |
| 天市右垣 | 77070 → 79593 → 79882 → 81377 | 仅自由看 |
| 十字架 | 61084 → 60718 / 62434 → 59747 | 仅自由看 |

西方星座用 [IAU 的星座定义和缩写](https://www.iau.org/IAU/Astronomy-FAQs/Constellations.aspx)与[香港太空馆星座名](https://hk.space.museum/sc/web/spm/resources/teachers-corner/constellations-and-myths/glossary-of-western-constellations.html)，按上列两份星表的 Bayer、Flamsteed、HD 与 HIP 对照亮星。共 23 组，其中 18 组参加四季。简线用来认星，天区边界另有定义。自由看按离视线的角距筛选，最多三组。

| 星座 | HIP 路径 | 四季参考星 |
| --- | --- | --- |
| 猎户座 Orion | 26207 → 27989 → 26727 → 27366 / 24436 → 25930 → 25336 → 26207 / 26727 → 26311 → 25930 / 26311 → 26237 → 26241 / 27989 → 28614 → 29038 → 28716 → 27913 / 25336 → 22449 / 22845 → 22509 → 22449 → 22549 → 22797 → 23123 | 冬 · 26311 |
| 金牛座 Taurus | 25428 → 20889 → 20648 → 20455 → 20205 → 20894 → 21421 → 26451 / 20205 → 18724 → 16083 | 冬 · 21421 |
| 双子座 Gemini | 36850 → 34693 → 32246 → 30343 → 29655 / 32246 → 30883 → 31681 / 37826 → 36962 → 35550 → 34088 → 32362 / 35550 → 35350 / 33018 → 34693 → 36046 → 36962 → 37740 | 冬 · 37826 |
| 大犬座 Canis Major | 32349 → 33160 → 34045 → 32349 → 30324 / 32349 → 33152 → 33579 → 32759 / 33152 → 34444 → 35904 / 33579 → 34444 → 33977 → 32349 | 冬 · 32349 |
| 狮子座 Leo | 47908 → 50335 → 50583 → 49583 → 49669 → 54879 → 57632 → 54872 → 50583 / 54879 → 54872 | 春 · 49669 |
| 室女座 Virgo | 57757 → 60129 → 61941 → 65474 → 66249 / 61941 → 63090 → 63608 | 春 · 65474 |
| 乌鸦座 Corvus | 59803 → 59316 → 61359 → 60965 → 59803 | 春 · 60965 |
| 长蛇座 Hydra | 42313 → 42402 → 42799 → 43813 → 43109 → 42313 / 43813 → 45336 → 46390 → 47431 → 48356 → 49841 → 51069 → 52943 | 春 · 46390 |
| 天蝎座 Scorpius | 78820 → 78401 → 78265 → 78104 / 78401 → 80112 → 80763 → 81266 → 82396 → 82514 → 82729 → 84143 → 86228 → 87073 → 86670 → 85927 → 85696 | 夏 · 80763 |
| 人马座 Sagittarius | 88635 → 89931 → 90496 → 92041 → 92855 → 93506 → 90185 → 89931 → 92041 / 88635 → 90185 / 92855 → 93864 → 93506 / 92855 → 93683 → 95168 | 夏 · 89931 |
| 天琴座 Lyra | 91262 → 91919 → 91971 → 91262 / 91971 → 92791 → 93194 → 92420 → 91971 | 夏 · 91262 |
| 天鹰座 Aquila | 98036 → 97649 → 97278 / 93244 → 93747 → 95501 → 99473 → 98036 / 95501 → 97649 / 95501 → 93805 | 夏 · 97649 |
| 天鹅座 Cygnus | 102098 → 100453 → 98110 → 95947 / 94779 → 95853 → 97165 → 100453 → 102488 → 104732 | 夏 · 100453 |
| 摩羯座 Capricornus | 100064 → 100345 → 102978 → 105881 → 107556 → 106985 → 104139 → 100064 | 秋 · 104139 |
| 宝瓶座 Aquarius | 102618 → 106278 → 109074 → 110395 → 110960 → 111497 / 110960 → 112961 → 113136 | 秋 · 109074 |
| 飞马座 Pegasus | 677 → 1067 → 113963 → 113881 → 677 / 113963 → 112029 → 109427 → 107315 | 秋 · 113963 |
| 白羊座 Aries | 8832 → 8903 → 9884 | 秋 · 8903 |
| 鲸鱼座 Cetus | 1562 → 3419 → 8102 → 8645 → 6537 → 5364 → 1562 / 6537 → 12387 → 12706 → 14135 | 秋 · 5364 |
| 小犬座 Canis Minor | 36188 → 37279 | 仅自由看 |
| 天秤座 Libra | 72622 → 74785 → 76333 → 72622 → 73714 | 仅自由看 |
| 大熊座 Ursa Major | 54061 → 53910 → 58001 → 59774 → 54061 / 59774 → 62956 → 65378 → 67301 | 仅自由看 |
| 南十字座 Crux | 61084 → 60718 / 62434 → 59747 | 仅自由看 |
| 仙后座 Cassiopeia | 746 → 3179 → 4427 → 6686 → 8886 | 仅自由看 |

[guideStar.ts](./guideStar.ts) 整理了 250 个 HIP 的中文名。通用名按 [IAU 星名工作组](https://www.iau.org/WG280/WG280/Home.aspx)的[恒星命名表](https://exopla.net/star-names/modern-iau-star-names/)核对 554 个专名，其余尽量用亮星表编号，合计 3,117 条。缺中文名时用 Astronomy Engine 的 Constellation 归属天区，缺西名时用 HD 或 HIP 编号。以上均只取名称、编号、成员关系等事实，未复制原表排版、释文、词源、插图或软件连线资源。

## 自由看的钟和地图

- 年份按延伸公历。界面从公元前 3000 年到公元 5000 年，内部是天文年 −2999 至 5000，0 年对应公元前 1 年。按所选位置算相邻两个当地午夜，包含夏令时切换产生的 23 或 25 小时。选到重叠的钟点优先取第一次，落在春季跳过的一段则顺延。1900 至 2100 年以外，用该地 2026 年 1 月与 7 月偏移较小者代表标准时，不把现代夏令时无限外推。远年代时区仅用于读表。
- 时间带在两个午夜之间取 96 等分，求太阳高度，太阳低于 −2° 时还按月亮的高度与亮面比例估算月光。色标节点和强度为显示选择。日出日落以平海平面为准，取 [USNO 的日面上沿定义](https://aa.usno.navy.mil/faq/RST_defs)和 34′ 标准折射，把常用的 16′ 平均视半径换成当时的站心视半径。二分过零点到半秒以内，显示到分。近极地在相邻样本间另找极值，以免漏掉短暂升落。海拔、地形、实际气象均未知，临界日可能相差多分钟甚至改变是否升落。
- 地球底图由 Reto Stöckli 制作，[NASA Earth Observatory Blue Marble Next Generation 地形版](https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/base-topography/)的 [2004 年 7 月图](https://assets.science.nasa.gov/dynamicimage/assets/science/esd/eo/images/bmng/bmng-topography/july/world.topo.200407.3x5400x2700.jpg?w=1024&h=512&fit=clip)，取 1024 × 512 并压成 WebP。[NASA 媒体使用条款](https://www.nasa.gov/nasa-brand-center/images-and-media/)允许使用 NASA 原创资料，注明来源。使用固定月份的地表纹理，不表示当天云量。选点用正射投影的反解。
- [Natural Earth 1:10m 居民点](https://naturalearth.s3.amazonaws.com/10m_cultural/ne_10m_populated_places.zip)按人口、行政中心和观星地点筛成 1,061 座城，采用其坐标、地名、时区字段，[公有领域](https://www.naturalearthdata.com/about/terms-of-use/)。用 IANA 的 [zone.tab](https://data.iana.org/time-zones/tzdb/zone.tab) 与 [backward](https://data.iana.org/time-zones/tzdb/backward) 核对地区和别名，两文件均明示公有领域。构建时用 macOS Foundation 转简体和拼音，人工校正多音字与部分同名误配。地球选点保留所点经纬度，附近约 0.55° 内有收录城市时借用该城市时区，其他位置按经度每 15° 取最近整小时并在界面注明。另据帕多瓦市政府给出的坐标加入帕多瓦，共 1,062 座。未建行政时区边界模型。
- 定位只在按下对应按钮时向系统请求，采用设备时区。地点搜索、天文计算、点星与声音播放均在本机。分享链接带所选经纬度、时区、UTC 毫秒、方位、仰角、焦距、取景偏移和开关。按 [W3C Device Orientation](https://www.w3.org/TR/orientation-event/) 的 Z、X′、Y″ 顺序求手机后摄法线方向。只在用户启动后请求，信号缺失或被拒绝时回到手拖。手机指南针、磁偏角与设备校准均会影响对准精度。
- 树梢声和关灯开关由 [ambience.ts](./ambience.ts) 播放。首次操作后才载入，跟随站内静音与页面可见性。

## 自由看的五个去处

- [visits.ts](./visits.ts) 用当地钟表生成每次观测。出生夜默认沿用所选地点，也可另选。取出生当晚当地 21 时，不推断出生的具体时刻。日期在本地输入，分享时链接会带上所选时间和位置。
- 悉尼南纬 33.91806°、东经 151.18323°，2027 年 2 月 6 日 21:27（UTC+11，含夏令时）。选猎户过中天附近。南北两地观察方向相反，参宿七比头部的觜宿一更高，和上海冬夜的顺序相反。参见[新南威尔士州教育部门的观星资料，第 23 页](https://schoolsequella.det.nsw.edu.au/file/757400a6-bfa1-4286-80a6-09958dab2ade/1/8351.zip/indigenous-astronomy-guide.pdf#page=23)。在上海与悉尼分别以 HIP 26207 和 24436 的高度核对上下关系。
- 特罗姆瑟北纬 69.63508°、东经 18.99203°，2026 年 12 月 21 日 12:00（UTC+1）。[美国海军天文台当日日月资料](https://aa.usno.navy.mil/api/rstt/oneday?date=2026-12-21&coords=69.63508,18.99203&tz=1)给出全天太阳在地平线下。正午仍有暮光。
- 帕多瓦[市政府地理数据，第 10 页](https://www.comune.padova.it/bandigara/Elaborati%20comuni%20ai%20stralci/APPR_126_IM_relazione_tecnico-specialistica_calcolo.pdf#page=10)给出北纬 45°24′、东经 11°52′。按[帕多瓦大学地理博物馆，第 9 页](https://geografia.musei.unipd.it/wp-content/uploads/2025/10/PDV_Opuscolo-compresso.pdf#page=9)及 [NASA/JPL 对伽利略手记的说明](https://www.jpl.nasa.gov/blog/2010/1/400th-anniversary-of-galileos-discovery)，1610 年 1 月 7 日入夜不久伽利略观察了木星和附近三个光点。以当地 18 点（现代标准时 UTC+1，约 UT1 17 时）重算木星方向。史料没有给出现代钟表时刻。画面不展示望远镜里各卫星的位置。
- 基多南纬 0.21304°、西经 78.502°，2026 年 11 月 9 日 22:00（UTC−5）。[宾州州立大学的天球日周运动说明](https://courses.ems.psu.edu/astro801/content/l1_p3.html)。当地接近赤道，东方的星轨几乎垂直地平线。取此前 40 分钟叠加恒星光，在东向视野内 HIP 30867 的几何高度从 −1.73° 增至 8.22°，方位变化约 0.033°，地平线下的部分不绘出。

[visits.test.ts](./visits.test.ts) 另核五个 [JPL Horizons](https://ssd.jpl.nasa.gov/horizons/) 站心样本。下表给出独立查询结果，单位为度，海拔 0 米，未加折射，逐项容差 0.01°。帕多瓦的月亮照亮 95.56389%。

| 站点与天体 | UT | 方位 | 高度 |
| --- | --- | ---: | ---: |
| [悉尼太阳](https://ssd.jpl.nasa.gov/api/horizons.api?format=json&COMMAND=10&EPHEM_TYPE=OBSERVER&CENTER=coord%40399&SITE_COORD=%27151.18323%2C-33.91806%2C0%27&TLIST=%272027-02-06%2010%3A27%27&QUANTITIES=%274%2C10%27&APPARENT=AIRLESS&CSV_FORMAT=YES) | 2027-02-06 10:27 | 236.425484 | −17.556068 |
| [特罗姆瑟太阳](https://ssd.jpl.nasa.gov/api/horizons.api?format=json&COMMAND=10&EPHEM_TYPE=OBSERVER&CENTER=coord%40399&SITE_COORD=%2718.99203%2C69.63508%2C0%27&TLIST=%272026-12-21%2011%3A00%27&QUANTITIES=%274%2C10%27&APPARENT=AIRLESS&CSV_FORMAT=YES) | 2026-12-21 11:00 | 184.116607 | −3.130311 |
| [帕多瓦木星](https://ssd.jpl.nasa.gov/api/horizons.api?format=json&COMMAND=599&EPHEM_TYPE=OBSERVER&CENTER=coord%40399&SITE_COORD=%2711.86667%2C45.4%2C0%27&TLIST=%271610-01-07%2017%3A00%27&QUANTITIES=%274%2C10%27&APPARENT=AIRLESS&CSV_FORMAT=YES) | 1610-01-07 17:00 | 97.058082 | 38.188764 |
| [帕多瓦月亮](https://ssd.jpl.nasa.gov/api/horizons.api?format=json&COMMAND=301&EPHEM_TYPE=OBSERVER&CENTER=coord%40399&SITE_COORD=%2711.86667%2C45.4%2C0%27&TLIST=%271610-01-07%2017%3A00%27&QUANTITIES=%274%2C10%27&APPARENT=AIRLESS&CSV_FORMAT=YES) | 1610-01-07 17:00 | 89.696323 | 29.104041 |
| [基多太阳](https://ssd.jpl.nasa.gov/api/horizons.api?format=json&COMMAND=10&EPHEM_TYPE=OBSERVER&CENTER=coord%40399&SITE_COORD=%27-78.502%2C-0.21304%2C0%27&TLIST=%272026-11-10%2003%3A00%27&QUANTITIES=%274%2C10%27&APPARENT=AIRLESS&CSV_FORMAT=YES) | 2026-11-10 03:00 | 237.686218 | −56.196970 |

## 从视差到星光出发的年代

- 优先取 van Leeuwen 2007 的 [Hipparcos 新归算](https://heasarc.gsfc.nasa.gov/W3Browse/all/hipnewcat.html)及[数据文件](https://heasarc.gsfc.nasa.gov/FTP/heasarc/dbase/tdat_files/heasarc_hipnewcat.tdat.gz)，缺的 8 条回退主表。每条另存视差、标准误差和 HD 号，8 字节，视差分辨率 0.01 毫角秒，无正视差时存 0。与星名和城市表一样只在自由看加载。
- 由 [ESA 的秒差距定义](https://www.esa.int/pt/articles/about-us/directorates/science/gaia/cosmic-distances)，距离近似为 3261.56 除以视差（毫角秒），单位光年。用选定时刻减去同样多的儒略年，每年 365.25 天，再换公历年份。未建模光行途中恒星的径向位移。卡片星等取星表 V，行星距离取含光行时的站心距离，月面亮度按前述夹角求得，月相名称在主要相位黄经差 ±6° 内近似归类。
- [Bailer-Jones 2015](https://arxiv.org/abs/1507.02105) 讨论直接取视差倒数的局限。这里做显示分档，非概率区间。相对标准误差不超过 20% 的 16,636 条给出约数，大于 20% 且小于 50% 的 1,775 条给视差增减一个标准误差后的粗略范围。其余 643 条不推断距离和年代。双星、变星和亮超巨星可能另有系统误差。
- 朝代参照大都会艺术博物馆[《Words and Images》年代简表](https://resources.metmuseum.org/resources/metpublications/pdf/Words_and_Images_Chinese_Poetry_Calligraphy_and_Painting.pdf#page=14)。只选起讫较清楚的部分朝代。误差两端的年份均严格落在同一时段内才显示名称，跨边界或并立时期只给年代。程序核对用天狼星、参宿五和已知距离的合成测试例，未把举例中的 755 年套在实星上。

## 远年代的约定

1. 依据 [Horizons 手册的时间系统、恒星时与不确定度说明](https://ssd.jpl.nasa.gov/horizons/manual.html)，1962 年前按 UT1，之后按 UTC。程序不另求 UT1−UTC。J−3000 至 J1800 每儒略世纪取一次量 30（TDB−UT）并舍入到 0.01 秒。取样以 JD 2451545.0 为原点，步长 36525 天，观测中心 coord@399，东经 31.134°、北纬 29.979°，目标太阳。忽略毫秒量级 TDB−TT。早期做 Hermite 插值，J1600 至 J1700 混入引擎自带的 Espenak–Meeus 模型。自 2017 年起采用 69.184 秒，不猜未来闰秒。仅在该主题的 [Epoch](./ephemeris.ts) 实例上计算，不更改引擎全局设置。
2. 距 J2000 超过 250 年后，平滑加入 Horizons 与引擎平恒星时公式之差，500 年以上全量使用。保留引擎的分点差、章动与观测者视差。时间和模型要一起指定，尤其古代地球自转未知，公元前 3000 年附近的时钟可差数小时。与指定星历吻合不等于能重建某个真实古夜的当地钟点。
3. 大跨度行星与月球采用 [Astronomy Engine](https://github.com/cosinekitty/astronomy) 作基准，叠加从 [JPL DE441](https://ssd.jpl.nasa.gov/planets/eph_export.html) 几何位置拟合的低频残差。使用 Horizons 公布的数值计算，未打包星历文件或第三方程序。目标 1、2、399、4、5、6 取日心，301 取地心。JD 619295 至 3553000 每 648 天一条。每体 4,528 个时刻，按序每三条留一条共 1,510 条作独立检验。对径向、切向与法向差值作时间幂与轨道谐波的最小二乘拟合，系数以 10⁻¹⁰ au 为单位。观测时刻的地球和光行时回推的行星分别修正，也在 250 至 500 年间过渡。
4. 留出集最大残差长度除以参考向径长度，折为度，月球 0.02151、地球 0.00168、水星 0.01170、金星 0.00246、火星 0.00777、木星 0.02437、土星 0.04452。此项只检验轨道拟合，站心高度方位另外核对。行星的显示颜色是近似值。远古和未来星位、月相与时刻只作估算。

## 独立核对

[model.test.ts](./model.test.ts) 保存每组时间、经纬度、HIP 编号或天体名称与原始参考数，测试离线运行。12 组同地同刻成对对照跨 1901 至 2045 年和南北半球，另核对水星凌日、日食时的月亮以及纽约黄昏的月亮、金星、太阳，共 12 个恒星位置与 17 个太阳系天体位置。高度和方位分别要求误差小于 0.1°，方位按圆周最短差比较。

- 美国海军天文台 [Celestial Navigation](https://aa.usno.navy.mil/data/celnav) 用 UT1，接口经纬度顺序为纬度、经度。[上海样例](https://aa.usno.navy.mil/api/celnav?date=2026-12-29&time=13:00:00&coords=31.23,121.47)中毕宿五 Zn 为 133.805442°，Hc 为 70.025174°，Refr 为 −0.006019°。恒星几何高度对 Hc，折射后对 Hc − Refr。12 例最大差分别低于 0.00008°（方位）、0.00020°（高度）、0.00105°（折射后高度）。
- NASA/JPL [Horizons 接口说明](https://ssd-api.jpl.nasa.gov/doc/horizons.html)及[观测量定义](https://ssd.jpl.nasa.gov/horizons/manual.html)。以地球站点 coord@399 为中心，SITE_COORD 顺序为东经、北纬、千米，取 OBSERVER、AIRLESS 的量 4（方位、高度）和量 10（照亮百分比）。目标号分别为 10、199、299、301、499、599、699。[纽约月牙样例](https://ssd.jpl.nasa.gov/api/horizons.api?format=json&COMMAND=301&EPHEM_TYPE=OBSERVER&CENTER=coord%40399&SITE_COORD=%27-74.00639%2C40.71417%2C0%27&TLIST=%272026-07-18%2001%3A00%27&QUANTITIES=%274%2C10%27&APPARENT=AIRLESS&CSV_FORMAT=YES)亮面为 16.98264%。17 例中方位最大差低于 0.00624°，高度低于 0.0028°。月相样本误差低于 0.003 个百分点。
- Horizons 在 1962 年以前按 UT1，其后按 UTC。程序采用浏览器 Date 读数，不单独改正 UT1−UTC。上述差值只适用于这些样本，不外推到其他年代、极低空或实际气象条件。[camera.test.ts](./camera.test.ts) 另测朝向、拖动、变焦、投影、时区和日期。

再加 52 组独立的 Horizons 高度、方位，连同上文四地五个站心样本，共核对 86 个天体位置。

- 7 组日期各取太阳、月球和水金火木土共 49 个位置，另取北纬 89.9° 的太阳、南纬 89.5° 的月球与布宜诺斯艾利斯附近的火星。长时间范围内 Horizons 不总有行星质心解，故五颗行星统一对照 DE441 的系统质心 1、2、4、5、6。日月为 10、301。使用量 4，AIRLESS，CAL_TYPE=GREGORIAN，TLIST 传入 `Unix 毫秒 / 86400000 + 2440587.5`。下表负年份用天文纪年。每个原始角度均固化在测试里，测例的观测时刻未参与轨道拟合。
- 日期及站点为 −2999-02-25 06:32（−15.86°, 144.93°）、−2599-06-21 02:30（29.979°, 31.134°）、0000-11-08 02:50（−16.40°, −71.53°）、1815-12-10 07:12（70.664°, 23.68°）、2195-07-24 22:03（69.60°, 18.90°）、3901-02-11 00:10（−30.01°, −70.60°）、5000-02-04 12:00（−33.87°, 151.22°）。括号内先纬度后经度。52 组的方位和高度最大绝对差均小于 0.037°，单测门槛为 0.1°。不据此承诺任意日期和近天顶的方位精度。
- [calendar.test.ts](./calendar.test.ts) 对照美国海军天文台 [Complete Sun and Moon Data for One Day](https://aa.usno.navy.mil/data/RS_OneDay)，[上海样例](https://aa.usno.navy.mil/api/rstt/oneday?date=2026-12-29&coords=31.23333,121.46667&tz=8) 06:52 日出、17:00 日落。另外核对悉尼、赤道、纽约两个夏令时切换日及南北极昼夜。平常五个日期的结果与公布时刻同分。[北纬 67.3928°](https://aa.usno.navy.mil/api/rstt/oneday?date=2026-12-21&coords=67.3928,0.56&tz=0)及[北纬 67.397°](https://aa.usno.navy.mil/api/rstt/oneday?date=2026-12-21&coords=67.397,0.56&tz=0)两处冬至短日照按 ±1 分钟核对。

## 取景复核

固定浏览器时区和日期，仍由页面取当地 21 时。上海 2027-01-29 对准猎户腰带，2027-08-01 对准银心，2026-12-29 朝北拖满一圈。纽约 2026-07-17 21 时为次日 01 时 UTC。页面本身没有固定这些日期。

- [冬夜 USNO 表](https://aa.usno.navy.mil/api/celnav?date=2027-01-29&time=13:00:00&coords=31.23333,121.46667)取参宿七、参宿四和天狼星，[夏夜表](https://aa.usno.navy.mil/api/celnav?date=2027-08-01&time=13:00:00&coords=31.23333,121.46667)取大火。金星取纽约的 [JPL 站心位置](https://ssd.jpl.nasa.gov/api/horizons.api?format=json&COMMAND=299&EPHEM_TYPE=OBSERVER&CENTER=coord%40399&SITE_COORD=%27-74.00639%2C40.71417%2C0%27&TLIST=%272026-07-18%2001%3A00%27&QUANTITIES=%274%2C10%27&APPARENT=AIRLESS&CSV_FORMAT=YES)再加折射。
- 参考方向按相机的投影和取景中心换算为屏幕位置，在桌面与手机截图上以半峰值以上的亮度加权求光心。此检查验证坐标到图像的路径，不能替代独立的角度核对。
- 站内各幅封面来自同一渲染器的整圈星轨。北京北纬 39.93084°、东经 116.38634°，2026 年 12 月 29 日 21 时起，朝北叠加一恒星日，略去日月和行星。横图天极在宽度的 64.4%，竖图在 37.6%，高度均为 35%。封面近景单独调节人物与帐篷大小，便于在缩图上辨认。

## 再生成

在仓库根目录运行。下载上文三份 HEASARC TDAT 的 gzip 原件到 `out/raw/` 并保留原名。另放入星名表网页 `iau.html`、NASA 7 月地表图 `marble.jpg`、Natural Earth 压缩包和两份 IANA 文本。银河原图放到 `out/data/`。使用 Node 24、仓库已有的 three 与 astronomy-engine、cwebp、Python 3.10 以上，重建拼音表用 macOS Swift。星历脚本首次访问 JPL，原始响应缓存到本地。网页本身不调用这些数据服务。

```sh
node scripts/night-sky/stars.mjs out/raw/heasarc_hipparcos.tdat.gz out/raw/heasarc_bsc5p.tdat.gz
node scripts/night-sky/star-info.mjs out/raw
python3 scripts/night-sky/places.py out/raw/ne_10m_populated_places.zip out/raw/zone.tab out/raw/backward
node scripts/night-sky/secular.mjs out/ephemeris
node scripts/night-sky/galaxy.mjs out/data/milkyway_2020_4k.exr
node scripts/night-sky/ridge.mjs
node scripts/night-sky/grove.mjs
node scripts/night-sky/city.mjs
cwebp -quiet -q 82 -m 6 out/raw/marble.jpg -o src/components/experiences/worlds/night-sky/art/earth-data.webp
pnpm assets:shrink src/components/experiences/worlds/night-sky/art
pnpm exec vitest run src/components/experiences/worlds/night-sky/
```

星表先按 15 列重排，前六列各作字节差分再整体 gzip 压缩，285,810 字节存成 206,914 字节。[starRows.ts](./starRows.ts) 在读取时无损恢复相同顺序的定长记录，以便和视差表一一对齐。每条记录 15 字节，小端。HIP、赤经和赤纬各 24 位，自行分量各 16 位有符号整数，步长 0.25 毫角秒每年。最后 16 位的低 10 位是 V（0.01 等），高 6 位是 B−V（0.05 等）。[打包脚本](../../../../../scripts/night-sky/stars.mjs)及 [readStar](./model.ts) 给出偏移和量化方式。

## 声音来源

本轮新增的拟音和环境声音由 OpenAI Sound 生成。生成提示词和剪辑区间见 [声音清单](../../../../../scripts/sound/prompts.json) 中的 `night-sky`。成品随站点及离线应用提供，按仓库 `LICENSING.md` 的原创内容条款使用。
