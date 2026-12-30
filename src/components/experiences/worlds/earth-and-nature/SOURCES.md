# 雨刻出山谷 · 出处

这个世界里没有第三方素材：地形、颜色、光、雾、雨和界面都由本目录的代码实时生成。
2026-10 之前这里是一套 10 章的地貌课件（作者提供的 GPT 原型，MIT 许可），后来整体重写，旧代码没有保留。
2026-12-28 重做画面，模型加上泥沙沉积、山坡崩塌和岩石软硬。下面的网页都在这一天重新核对过。

## 模型

- 河流功率模型 ∂h/∂t = U − K·A^m·S^n，取 m = 0.5、n = 1；山脉高度存在上限、抬升与侵蚀趋于平衡：
  Whipple, K. X. & Tucker, G. E. (1999). Dynamics of the stream-power river incision model: Implications for height limits of mountain ranges, landscape response timescales, and research needs. *JGR Solid Earth* 104(B8), 17661–17674. https://doi.org/10.1029/1999JB900120
- 泥沙沉积项 G·Qs/A（山脚的冲积扇从这里来）：
  Yuan, X. P., Braun, J., Guerit, L., Rouby, D. & Cordonnier, G. (2019). A new efficient method to solve the stream power law model taking into account sediment deposition. *JGR Earth Surface* 124(6), 1346–1365. https://doi.org/10.1029/2018JF004867
  论文试了 G = 0、0.1、1、10；Guerit 等（2019，*Geology* 47(9), 853–856）从真实的山前河流反推出约 1.6（n = 1）。这里取 1。
- 山坡有一个能站住的最陡角度，再陡就塌：
  Burbank, D. W. et al. (1996). Bedrock incision, rock uplift and threshold hillslopes in the northwestern Himalayas. *Nature* 379, 505–510. https://doi.org/10.1038/379505a0
  论文在喜马拉雅西北部量到的平均坡度约 32° ± 2°，单个山坡多在 20°–45°。这里的临界坡度是 37° 上下浮动三成，按 176 米一格来量。
- 隐式 O(n) 解法（从出海口往上游逐点求解）：
  Braun, J. & Willett, S. D. (2013). A very efficient O(n), implicit and parallel method to solve the stream power equation. *Geomorphology* 180–181, 170–179. https://doi.org/10.1016/j.geomorph.2012.10.008
- 洼地填平与流向排序（priority-flood）：
  Barnes, R., Lehman, C. & Mulla, D. (2014). Priority-flood. *Computers & Geosciences* 62, 117–127. https://doi.org/10.1016/j.cageo.2013.04.024
- 抬升速率的量级：台湾山地的侵蚀速率在几十年到几百万年的尺度上都是每年 3–6 毫米，抬升和它差不多快：
  Dadson, S. J. et al. (2003). Links between erosion, runoff variability and seismicity in the Taiwan orogen. *Nature* 426, 648–651. https://doi.org/10.1038/nature02150

## 参数（`landscape-model.ts`）

| 量 | 取值 | 说明 |
|---|---|---|
| 格子 | 256 × 256，每格 176 m | 地块约 45 km 见方，四周是海 |
| 手下的抬升 | 最快 4 mm/年 | 与活跃造山带同一量级 |
| 区域抬升 | 0.02 mm/年 | 让低地不至于被冲到海平面 |
| K（可蚀性） | 7 × 10⁻⁶ /年，软硬岩石相差几倍 | 文献常见范围内，挑了让一百多万年达到平衡的值 |
| G（沉积） | 1 | |
| 临界坡度 | 0.75（约 37°）± 30% | |
| 硬岩 | K 的 0.12 倍，临界坡度 1.7 倍 | |
| D（坡面扩散） | 0.02 m²/年 | |
| 时间比例 | 按住 1 秒 = 20 万年 | “雨”那一步 1 秒 = 28 万年，“松手以后”1 秒 = 60 万年 |

雨量乘在汇水面积上，所以可蚀性按雨量的平方根变。

## 步骤里的说法

- “山长到头了”：这块地上量到最近 30 万年长高的不到推上去的 15% 才这么说，约 120–150 万年。
- “雨越大，山越矮”：抬升一样快时，侵蚀更容易的山停在更低的高度，这是河流功率模型的直接结果（Whipple & Tucker 1999）。真实的山里雨水是否说了算争论过很久，喜马拉雅的数据支持它：同样的地形，雨多的流域侵蚀更快：
  Adams, B. A. et al. (2020). Climate controls on erosion in tectonically active landscapes. *Science Advances* 6(42), eaaz3166. https://doi.org/10.1126/sciadv.aaz3166
  这篇论文拟合出来的是 n ≈ 2.2、可蚀性和雨量成正比，和这里用的 n = 1、可蚀性按雨量的平方根变不一样。河道的起伏在平衡时按 (U/K)^(1/n) 算，雨量变成三倍，前者剩约 0.61，后者剩约 0.58，相差不大。所以“变矮”靠得住，具体矮多少米只是这个模型的结果。
  Whipple, K. X. (2009). The influence of climate on the tectonic evolution of mountain belts. *Nature Geoscience* 2, 97–104. https://doi.org/10.1038/ngeo413 （综述里也说理论和模型的证据比野外的强）
- “松手以后”：从“下雨”那一步走过来，松的就是刚才那座山；直接打开这一步，先快进推出一座。模型里三百多万年就磨成丘陵，因为没有算地壳减轻以后的回弹。真实的例子是阿巴拉契亚山脉：5 亿到 3 亿年前形成，当年的山峰“大概”和今天从喜马拉雅到阿尔卑斯那一带一样高，此后 3 亿年里慢慢磨矮：
  U.S. National Park Service. Convergent Plate Boundaries—Collisional Mountain Ranges. https://www.nps.gov/subjects/geology/plate-tectonics-collisional-mountain-ranges.htm

## 换算用的数字

- 泰山主峰玉皇顶海拔 1,545 米（新华社等普遍采用的数值）。
- 北京市面积 16,410.54 平方千米（北京统计年鉴）：https://nj.tjj.beijing.gov.cn/nj/main/2006_ch/e/content/V4_03-04.htm

## 开场和画面

- 开场那条山脉也是同一个模型算的：沿一条弯的线抬升 220 万年，打开页面时现算，约两秒。
- 高度在画面上放大到 1.35 倍，读数是真实高度。
- 只给眼睛看、不影响计算和读数的：山坡上比 300 米更细的小冲沟（顺着坡向排开的波纹）；谷底挖回插值垫高的那几十米；平地抹匀；河的宽度比真实的宽，小弯是加上去的；树、草、岩石、碎石和雪按高度和坡度铺，雪线约 2,750 米、林线约 1,750 米，是温带山地的样子；雾、雨丝和光。
- 没有模拟冰川、地壳回弹、海平面和气候的变化。

## 声音来源

本轮新增的拟音和环境声音由 OpenAI Sound 生成。生成提示词和剪辑区间见 [声音清单](../../../../../scripts/sound/prompts.json) 中的 `earth-and-nature`。成品随站点及离线应用提供，按仓库 `LICENSING.md` 的原创内容条款使用。
