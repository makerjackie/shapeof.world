# 航运咽喉 · 白天的海图

## 这页怎么算

- 海路是一张网：港口和岔口之间连着一段段航线，七段各站着一道闸门（`tools/legs.mjs`）。关上哪几道，就在剩下的路里重新找最短的一条（`network.ts`）。没有路，就写「到不了」。
- 路程是沿画出来的航线在球面上量的，不是抄来的。对照两组公布的数：UNCTAD《海运述评 2024》深圳到鹿特丹走苏伊士约 10,000 海里，走好望角约 13,000 海里；Port Economics 上海到鹿特丹 10,600 和 13,800 海里。`network.test.ts` 要求量出来的数和它们相差不到 4%。
- 天数按每小时 13.5 海里一直走，不含排队、靠港和减速。这个速度是用 UNCTAD 的 31 天、41 天倒推的（10,000 海里除以 31 天约 13.4 节，13,000 除以 41 约 13.2 节；量出来的绕行路比公布的长约 3%，所以取 13.5）。页面上「晚到 10 天」是两个取整后的天数相减。
- 选路时给巴拿马运河加了 2,500 公里的「麻烦费」：要预约、付费、排队，船闸最长只收 366 米的船，亚欧航线上 400 米的大船进不去。没有这一条，苏伊士一关，上海去欧洲的船会改走巴拿马，和 2024 年实际发生的不一样。它只影响选哪条路，不算进公里数和天数。
- 波罗的海出口指 EIA 说的 Danish Straits：厄勒海峡、大贝尔特和小贝尔特。中文的「丹麦海峡」是格陵兰和冰岛之间的另一条，页面上不用这个名字。
- 这个出口旁边的基尔运河没有画成航线，因为那条线上画的都是大油轮，基尔运河太浅，过不去。卡片里写明了小船可以走。
- 画面 1 秒约等于海上 1 天，凑近时按比例放慢，左下角（手机在右下角上方）的小字会跟着变。船画大了很多倍，每条航线上的船数只示意疏密，不是真实船数。运河和窄海峡也画宽了，不然看不见。闸门一关，离得近的船会赶过去排队，比真实的船快，不然要等很久才排得起来。

## 数字和出处

| 页面上的话 | 数字 | 出处 |
| --- | --- | --- |
| 八成以上坐船 | 按重量计，国际货物贸易的 80% 以上 | [UNCTAD Review of Maritime Transport 2024](https://unctad.org/publication/review-maritime-transport-2024) |
| 每天运多少石油（卡片） | 2025 年上半年，百万桶一天：马六甲 23.2，霍尔木兹 20.9，苏伊士加 SUMED 管道 4.9，波罗的海出口（Danish Straits）4.9，曼德 4.2，土耳其海峡 3.7，巴拿马 2.3（2025 财年） | [EIA World Oil Transit Chokepoints](https://www.eia.gov/international/analysis/special-topics/World_Oil_Transit_Chokepoints)，2026 年 3 月 3 日版，原页读过 |
| 平常全球五分之一的石油过霍尔木兹 | 约占世界石油液体消费的 20% | 同上 |
| 管道只能运走一小部分 | 沙特和阿联酋绕开霍尔木兹的管道约 470 万桶一天，对 2,090 万桶 | 同上 |
| 2024 年很多船真的绕过好望角 | 好望角石油运量 2023 年 620 万桶一天，2024 年 930 万；苏伊士 2023 年 880 万，2025 年上半年 490 万 | 同上 |
| 长赐号，6 天，422 条 | 2021 年 3 月 23 日搁浅，29 日脱浅，422 条船在等，4 月 3 日全部放行 | 苏伊士运河管理局主席的说法，经 [半岛电视台](https://www.aljazeera.com/news/2021/4/3/suez-canal-shipping-backlog-to-end-on-saturday)、[路透社](https://www.cbc.ca/news/world/suez-canal-backlog-ending-1.5974787) 转述。没找到管理局自己的页面，有的报道把 422 说成脱浅后的总通过数 |
| 2 月每天 129 条，3 月 6 条 | 霍尔木兹，2026 年 2 月 1 日至 27 日平均 129 条一天，3 月 1 日至 29 日平均 6 条一天（Clarksons 数据） | UNCTAD《Strait of Hormuz Disruptions: Growth and financial implications》，2026 年 4 月 1 日，[原文 PDF](https://unctad.org/system/files/official-document/osginf2026d2_en.pdf)，[新闻页](https://unctad.org/news/hormuz-disruption-deepens-global-economic-strain-across-trade-prices-and-finance)（2 月写成约 130）。两段都不是整月。12 月 29 日又核对一遍：官网挡住了直接读取，数字来自搜索摘要，和 [Trans.info](https://trans.info/en/hormuz-standstill-trade-466731) 的转述一致。别家数法不同，结果也不同：Clarksons 自己给的平常值约 125，IMF PortWatch 约 88 |
| 31 天变 41 天，晚到 10 天 | 深圳到鹿特丹，走苏伊士约 10,000 海里、31 天，走好望角约 13,000 海里、41 天 | [UNCTAD Review of Maritime Transport 2024，第二章](https://unctad.org/system/files/official-document/rmt2024ch2_en.pdf)，它引的是 Coyne 2024，不是 UNCTAD 自己算的。官网挡住了直接下载，看到的是[全文 PDF](https://unctad.org/system/files/official-document/rmt2024_en.pdf) 的搜索摘要，12 月 29 日又核对一遍，四个数都对。只代表这一条航线，天数是大约值 |
| 路程对照 | 上海到鹿特丹 10,600 和 13,800 海里 | [Port Economics, Management and Policy](https://porteconomicsmanagement.org/pemp/contents/part1/interoceanic-passages/routing-options-shanghai-rotterdam/)，看到的是搜索摘要 |

没有放上页面、但核对时看过的数：巴拿马运河 2023 年大旱，平常每天 36 条，11 月 7 日起 24 条，12 月 22 条，2024 年 1 月 16 日起回到 24 条（[巴拿马运河管理局](https://pancanal.com/en/panama-canal-to-increase-daily-transits-to-24-starting-in-january/)）。IMF PortWatch 的苏伊士日均过船 2023 年 73.7 条，2024 年 39.6 条，是转述的数，它的接口当天一直超额，没能自己取。

旧版写「31 天变 42 天，多走约 6,700 公里」。旧航线穿过了台湾岛，绕行段也偏长，42 天找不到权威出处。现在改成 UNCTAD 有的那一组：深圳到鹿特丹，31 天变 41 天。旧版还说关掉马六甲后去欧洲要绕好望角，实际可以走龙目海峡再进苏伊士，已改。

## 底图

- 海岸线：Natural Earth 1:10m 陆地、小岛和湖泊，公共领域。只画自然海岸，不画任何国界，也不写国名。所以没有边界画法的问题。
- 水深和地形：NOAA NCEI, ETOPO 2022 15 Arc-Second Global Relief Model，公共领域（doi:10.25921/fd45-gt74）。全球一张隔 12 格取一点，七处海峡各一张用原始 15 角秒。
- `art/` 里的灰度图和 `network.json` 由 `tools/bake-chart.mjs` 生成：离岸距离、水深和高度、地形受光。颜色、等深线、岸边细线、纸纹和罗盘都在 `shaders.ts`、`stage.ts` 里现画。不能用于导航。
- 船、闸门、罗盘和图标外的一切图形都是代码画的，没有外来素材。
