# 雪花为什么都是六个角？

一片雪花的样子，就是它一路飘下来经过的天气。每一片都在访客的设备上现长出来，没有贴图。

## 数字和出处

| 界面里说的 | 出处 |
|---|---|
| 零下 2 度附近是薄片，零下 5 度附近是针和柱子，零下 15 度附近是大星星，更冷又变成小而厚的片和柱 | Libbrecht, *Snow Crystals* (arXiv:1910.06389) 的形态图一节；[SnowCrystals.com](https://www.snowcrystals.com/morphology/morphology.html) |
| 为什么差几度就换长法，还没有完全弄清 | 同上：“Exactly why … is not yet fully understood” |
| 六个角没有商量，只是碰到同样的天气；满街打伞的比方 | Libbrecht, *Snow Crystals*，对称一节 |
| 完整又对称的雪花很少见；也有十二个角的 | Libbrecht, *Snow Crystals*；[SnowCrystals.com](https://snowcrystals.com/science/science.html) |
| 1936 年 3 月 12 日，中谷宇吉郎在北海道大学养出第一片人造雪花；“雪是天上寄来的信” | [中谷宇吉郎雪之科学馆](https://yukinokagakukan.kagashi-ss.com/ukichiro/)（原文：雪は天から送られた手紙である） |
| 韩婴，公元前 135 年：草木的花多五瓣，雪花六瓣，已知最早的记录 | Libbrecht, *Snow Crystals*，历史一节（“The earliest account of which I am aware”） |
| 开普勒 1611 年写《六角雪花》当新年礼物，猜和小球的堆法有关；三百年后 X 光给出答案 | 同上 |
| 云里的小水滴比头发丝细 | 同上：云滴直径约 10 到 20 微米 |
| 一片大雪花约要十万颗云滴；小雪花约 10¹⁸ 个水分子 | 同上 |
| 15 本书的排法一万多亿种 | 15! = 1,307,674,368,000 |
| 一秒扔一个分子，要三百多亿年 | 10¹⁸ 秒 ÷ 31,557,600 = 317 亿年 |
| 39 万个小格子 | 3 × 360 × 361 + 1 = 389,881 |
| 水分子相隔 2.76 埃，四个方向，夹角 109.5 度 | [Chaplin, Hexagonal ice](https://vitroid.github.io/water-science/water/hexagonal_ice.html)；夹角按理想四面体 |
| 冰的折射率 1.31 | 可见光的常用值，见 [Refractive index](https://en.wikipedia.org/wiki/Refractive_index) 的表 |

## 雪花怎么长（算出来的）

- 模型是 Gravner 和 Griffeath 的二维细胞自动机：*Modeling snow crystal growth II: A mesoscopic lattice map with plausible dynamics*, Physica D 237 (2008)，[论文](https://www.math.ucdavis.edu/~gravner/papers/h2l.pdf)。每个格子有四个量：有没有结冰、薄薄的水层、冰、水汽。每一步依次是扩散、冻结、附着、融化。代码在 `grow.ts`，照论文写，没有用别人的代码。先用论文附录里的 15 组参数跑过，都长出了六角片、枝星和羊齿这几类样子，再接上天气。
- 因为六个角的天气一样，只算十二分之一，再对称展开。“各走各的”和“真的雪花”是把六块或十二块分开算再拼起来，拼缝处互相看不见，这是简化。
- 一片雪花的一生定为 30 分钟，每分钟一种天气，写成 60 个字符以内的一串，放在分享链接里。同样的一串在任何设备上长出同一片。
- 一格算作 6 微米，是按常见大小定的（SnowCrystals.com 的图鉴：星形片约 2 毫米，羊齿形最大 10 毫米出头）。一生 30 分钟参照 Fukuta 和 Takahashi 1999 年的冷室实验，最长养到 30 分钟（见 Libbrecht 书）。

## 调出来的和估出来的

- 模型里没有温度。温度和湿度对应哪组参数（`weather.ts`）是对着形态图调的，不是从物理推出来的。
- 针和柱子往两头长的快慢、柱子上长出的盖片（`life.ts`）是单独估的，模型本身是平的。
- 冰的厚度来自模型里每格的冰量，再放大到看得清。

## 光（算出来的，有夸张）

- 每条光线先折射进冰，再从另一面折射出来，最后落在一片画出来的冬日黄昏天空上。天空、树林和太阳都是程序画的。柱子里的光一次次反弹，逐次算。
- 色散放大了四倍。中间那层彩虹色按两束反射光的干涉算颜色，但空隙的位置和厚度是画的。

## 水分子（示意）

- 位置是普通冰（冰 Ih）的真实排法，每个分子给出两个氢、接住两个氢，每条氢键上正好一个氢。小球缩小了，好看清中间的空隙。橙色的六个只是标记。
- 扔分子时，新来的走到能拉住最多邻居的缺口，这是把真实的附着过程简化成一条规则。抖动的快慢和幅度是示意。

## 素材和许可

图和代码由本项目制作，没有用任何雪花照片。`art/chart.webp` 是用同一个模型长出来的 52 片小图（`tools/chart.ts`、`tools/chart.py`）。Libbrecht 的照片有版权，这里没有使用。

## 声音来源

本轮新增的拟音和环境声音由 OpenAI Sound 生成。生成提示词和剪辑区间见 [声音清单](../../../../../scripts/sound/prompts.json) 中的 `snowflake`。成品随站点及离线应用提供，按仓库 `LICENSING.md` 的原创内容条款使用。
