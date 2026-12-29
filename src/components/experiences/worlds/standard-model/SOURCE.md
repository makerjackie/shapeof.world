# 你的体重，从哪儿来？

一句话：一台浴室体重秤停在 60 公斤，镜头从脚背一口气钻到一个质子里；把质子里的能量拿走，秤上只剩 0.67 公斤。

## 0.67 公斤怎么算

算的是“把零件一颗颗单独称，再加起来”：身体里每个质子、中子的三颗价夸克，加上所有电子。

- 夸克：上夸克 2.16 ± 0.07 MeV，下夸克 4.70 ± 0.07 MeV（MS-bar，2 GeV，90% 置信度）。PDG 2025，<https://pdg.lbl.gov/2025/tables/rpp2025-sum-quarks.pdf>。质子 uud 合 9.02 MeV，中子 udd 合 11.56 MeV。
- 质子 938.272 MeV，中子 939.565 MeV，电子 0.511 MeV。CODATA 2022，<https://physics.nist.gov/cuu/Constants/>。
- 身体的成分按质量：氧 65%、碳 18.5%、氢 9.5%、氮 3.2%、钙 1.5%、磷 1.0%、钾 0.4%、硫 0.3%、钠 0.2%、氯 0.2%、镁 0.1%。OpenStax《Anatomy and Physiology 2e》2.1 节，<https://openstax.org/books/anatomy-and-physiology-2e/pages/2-1-elements-and-atoms-the-building-blocks-of-matter>。
- 结果约 1.12%，60 公斤里约 0.67 公斤；不算电子约 0.66 公斤。算式在 `weight/weight-model.ts`，有测试。

### 条件，和它不等于什么

- 夸克和电子有质量，来自希格斯场。这里说的“能量”是剩下的部分，不是说夸克没有质量，也不是说重量是假的：能量按 E = mc² 就有这么重。
- 0.67 公斤不是“夸克质量变成零以后质子剩多少”的反面。夸克质量还会通过质子里不断冒出又消失的夸克对起作用，这一份在格点计算里是 9%，不是 1%。所以信息卡里两个数都写了，并说明为什么不同。
- 反过来，就算上、下、奇夸克的质量全是零，质子还会剩下九成以上的质量。
- 拿走能量在现实中做不到：夸克不能单独存在，去掉能量质子就不在了。画面上写着“这是设想”。

### 质子质量的四份

Yang 等，2018，《物理评论快报》121，212001（<https://doi.org/10.1103/PhysRevLett.121.212001>，<https://arxiv.org/abs/1808.08677>），格点 QCD，MS-bar，2 GeV：

| 份 | 占比 | 误差 |
|---|---|---|
| 夸克的能量 | 32% | (4)(4) |
| 胶子场的能量 | 36% | (5)(4) |
| 迹反常（四分之一） | 23% | (1)(1)，由求和规则推出 |
| 上、下、奇夸克的质量项（夸克凝聚） | 9% | (2)(1) |

怎么分取决于约定和能标，别的分法也成立。解读参考 Walker-Loud，2018，<https://physics.aps.org/articles/v11/118>；Wilczek，2012，《Origins of Mass》，<https://arxiv.org/abs/1206.7114>（普通物质的质量主要来自色胶子场的反作用）。

## 一路上的说法

- 约三十万亿个人体细胞：Sender 等，2016，<https://doi.org/10.1371/journal.pbio.1002533>。
- 表皮一两个月换一遍：成年人实测约 39 到 75 天，因人、因部位而不同，综述见 <https://arxiv.org/abs/1312.1401>。常说的“28 天”偏短。
- 细胞里数量最多的分子是水；成年人身体约六成是水：USGS，<https://www.usgs.gov/water-science-school/science/water-you-water-and-human-body>。
- 细胞里挤满蛋白质，每立方微米几百万个：Milo 与 Phillips，《Cell Biology by the Numbers》，<https://book.bionumbers.org/how-many-proteins-are-in-a-cell/>。
- 氧原子的范德华直径约 0.304 纳米，氧-16 原子核带边约 7 飞米，相差约四万三千倍。105 米的球场对应约 2.4 毫米，一粒芝麻。
- 氧-16 里八颗电子的质量占整个原子约 0.03%。
- 质子的电荷半径 0.84 飞米。

## 哪些是示意

- 质子里面：三颗小夸克、绳一样的亮带和翻涌的光团都是示意，画面上写明。真的夸克量不出大小，也没有看得见的颜色；胶子场没有样子。画面只表达三件事：三颗夸克很小、它们之间全是场、场一刻不停。
- 拿走能量时三颗夸克落在秤上，是把“只剩零件”画出来。
- 原子核里质子和中子的位置和颜色是示意，大小和个数是真的。
- 原子外面的电子云按“越往外越稀”画，不是某一条波函数。
- 皮肤到水分子的画面是自己建模渲的，尺寸按真实大小，个体是编的。

## 画面从哪里来

- 浴室、秤、水瓶、皮肤、细胞、分子：自己用 Blender 建模和渲染，脚本在 `tools/bath.py`、`tools/micro.py`。
- 脚和腿的网格：MakeHuman 基础人体，CC0，<https://github.com/makehumancommunity/makehuman>（`LICENSE.ASSETS.md`）。
- 指针、原子、原子核、质子：页面上实时画，`weight/shaders.ts`。
- 声音：页面上实时合成，`weight/hum.ts`。

## 粒子墙

墙上 17 张，12 张是实拍或当年的实验图，1 张是真实数据画的，4 张是自己画的示意图。2026 年 12 月 29 日逐张核对过：打开维基共享的文件页读许可模板，把原图和墙上的图并排比过，确认是同一张；除剪裁和缩小外没有改动。

| 粒子 | 文件和原始出处 | 作者 | 许可，和依据 |
|---|---|---|---|
| 上夸克 | HD.6B.235，约 1973 年，费米实验室 30 英寸气泡室。[Flickr 11069100644](https://www.flickr.com/photos/departmentofenergy/11069100644/) | U.S. Department of Energy | 公有领域。能源部自己在 Flickr 上标的是 United States Government Work，维基共享的机器人复核过；模板 PD-USGov-DOE |
| 下夸克 | 270 007 005，D0 探测器。[Flickr 18199230875](https://www.flickr.com/photos/departmentofenergy/18199230875/) | 同上 | 同上 |
| 底夸克 | 270 010 005，CDF 探测器。[Flickr 18172727566](https://www.flickr.com/photos/departmentofenergy/18172727566/) | 同上 | 同上 |
| 胶子 | 270 008 005，CDF 探测器。[Flickr 18200405261](https://www.flickr.com/photos/departmentofenergy/18200405261/) | 同上 | 同上 |
| 光子 | 270 006 005，CDF 探测器。[Flickr 18199235825](https://www.flickr.com/photos/departmentofenergy/18199235825/) | 同上 | 同上 |
| μ 子 | HD.6D.638，布鲁克海文的火花室。[Flickr 13472281385](https://www.flickr.com/photos/departmentofenergy/13472281385/) | 同上 | 同上 |
| 奇夸克 | Bubble Chamber-172A，1959 年 7 月 8 日，剪掉了图注。[国家档案馆 22122732](https://catalog.archives.gov/id/22122732) | Lawrence Berkeley National Laboratory | 公有领域。国家档案馆标 No Copyright, United States；模板 PD-US |
| 电子 | Bubble Chamber-315A，1957 年 8 月 26 日。[国家档案馆 22123398](https://catalog.archives.gov/id/22123398) | 同上 | 公有领域。国家档案馆标 No Copyright, United States；模板 PD-USGov-DOE |
| W | Bubble Chamber-985A，没有日期，剪掉了图注。[国家档案馆 22123156](https://catalog.archives.gov/id/22123156) | 同上 | 同上 |
| μ 中微子 | 1962 年 6 月的 Nevis 报告《Observation of High Energy Neutrino Reactions and the Existence of Two Kinds of Neutrinos》。[HathiTrust 102766520](https://catalog.hathitrust.org/Record/102766520) | Nevis Laboratories, Columbia University | 公有领域。维基共享的说明是 1978 年以前在美国发表、没有版权声明（模板 PD-US-no notice）；报告原件没有亲自翻过，旁证是 HathiTrust 对它开放全文 |
| Z | Gargamelle 气泡室里的轻子事例，1973 年。[CERN 39468](https://cds.cern.ch/record/39468) | CERN | CC BY 4.0，CERN 的记录页自己这样写（官网防机器人，读的是[互联网档案馆 2022 年的存档](https://web.archive.org/web/20220707040343/http://cds.cern.ch/record/39468)） |
| 希格斯 | CMS 2012 年双光子候选事例，三维图。[CERN 1606503](https://cds.cern.ch/record/1606503) | T. McCauley、L. Taylor，CMS Collaboration, CERN | CC BY-SA 4.0，CERN 的记录页自己这样写（[2023 年的存档](https://web.archive.org/web/20230519095530/http://cds.cern.ch/record/1606503)）。维基共享写的是 3.0，以 CERN 为准。`wall/prints/higgs.webp` 是剪裁过的，同样按 CC BY-SA 4.0 提供 |
| 粲夸克 | CMS 2010 年的双 μ 子事例，由 `tools/prints.py` 画成。[CERN 开放数据 700](https://opendata.cern.ch/record/700) | CMS Collaboration | 数据 CC0 1.0，记录页写明；图是自己画的 |
| 顶夸克、τ 子、电子中微子、τ 中微子 | 按探测器会记下的样子画，`tools/prints.py`，页面上写明是示意图 | 自己 | 自己的作品 |

页面上点开一张，能看到作者、原页面和许可；知识共享的几张另外链到许可全文，剪裁过的写明有剪裁。

- 能源部和伯克利实验室的图，权利说明讲的都是美国法律。国家档案馆的说法也只到“在美国没有版权”，别的国家没有逐国核实。
- 顶夸克：维基共享上有一张 CDF 事例，许可一栏只写“US gov”，查不到能源部自己发布的原页面，而 Fermilab 由承包商运营，依据不牢，没有用。上面几张费米实验室的图不一样，是能源部自己发布并标明的。
- CERN 的通用媒体条款（<https://copyright.web.cern.ch/>）只允许教育和资讯用途，要署名，不许转给第三方，也不许用在广告里或让人以为 CERN 背书。这个条件配不上可以再分发的代码仓库，所以墙上只用单独标了知识共享许可的两张（Gargamelle、希格斯），都署名并链到原页面。以后要加 CERN 的照片，也先看那一张有没有单独的许可。

墙上的说法：

- 太阳中微子约每平方厘米每秒六百多亿颗；海平面 μ 子约每平方厘米每分钟一颗，手掌按一百平方厘米算：PDG 2024 宇宙线综述，<https://pdg.lbl.gov/2024/reviews/rpp2024-rev-cosmic-rays.pdf>。
- 1962 年双中微子实验用约 13 米厚的钢（来自拆掉的军舰）挡住别的粒子：<https://www.nobelprize.org/prizes/physics/1988/press-release/>。
- 2000 年 DONUT 公布四个 τ 中微子事例：<https://arxiv.org/abs/hep-ex/0012035>。
- 1973 年 Gargamelle 的中性流：<https://home.cern/science/experiments/gargamelle>。
- 其余质量、寿命、年份见 `museum-data/` 和 `particle-dossiers.ts`。
