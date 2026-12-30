# 一件 T 恤的钱 / Where a T-shirt's price goes

## 数字

全部来自同一份报告：Fair Wear Foundation，*Climbing the Ladder to Living Wages*，2012 年 8 月，第 16 到 21 页和第 27 页。
<https://api.fairwear.org/wp-content/uploads/2016/06/ClimbingtheLadderReport.pdf>

- **是哪件衣服**：一件用公平贸易棉做的 T 恤，2011 年在印度蒂鲁普尔（Tirupur）的试点里核的价，零售价 29.00 欧元。报告没有写在哪个国家卖，也说明这只是一件衣服，不是行业平均。
- **原来的账**（第 17 页）：工人税前工资 0.18，料子 3.40，工厂日常开支 0.27，工厂毛利 1.15，出厂价 5.00；关税、运输、仓库 2.19，中间商 1.20，品牌毛利 3.61，批发价 12.00；商店 17.00（含店员、房租、商店利润、增值税）。
- **月薪**：厂里最常见的是 3302 卢比（第 16 页）。2011 年的 Asia Floor Wage 是 7967 卢比，多 141%（第 18、27 页）。同一页还列着 2828 到 10000 卢比的其他标准。
- **只涨工资**（第 18、19 页）：工资从 0.18 变成 0.45，零售价 29.27，多 0.27。
- **层层加价**（第 20、21 页）：各家照旧按比例加价，零售价 30.57，多 1.57。工厂毛利 1.24，中间商 1.26，品牌 3.85，商店 17.91。报告把这叫 compounding price escalation。

## 不是报告里的

- “把吊牌往上拉”是假设：只有商店改标价，别人的报价都不变，所以多出来的全归商店。画面上写明了。
- 布的面积按金额算：29 欧元是一整件。工人那条是 0.62%，约 24 平方厘米。剪开后各块之间的缝和位置只为了看清。
- “工厂”那块是出厂价减去工人工资，4.82 欧元。“品牌和路上”是中间商、品牌毛利、关税和运输，7.00 欧元。

## 画面

- T 恤是自己做的：先画裁片，用很粗的布料模拟出软褶，再把罗纹、缝线、针脚当浮雕加上去，从两个方向各打一次光。`art/light-a.webp`、`light-b.webp` 是两次光照，`mask.webp` 是轮廓，`outline.ts` 是同一条轮廓的坐标，用来按面积剪。没有用外来照片、模型或商标。
- 颜色、针织纹、桌布、划粉、影子和剪口都在 `scene.ts` 里实时算。吊牌和皮尺是 SVG 和 CSS。

## English summary

All figures come from one report: Fair Wear Foundation, *Climbing the Ladder to Living Wages*, August 2012, pages 16 to 21 and 27. It is one Fairtrade cotton T-shirt costed in a 2011 pilot in Tirupur, India, sold for €29.00. The country of sale is not named, and it is a single case, not an industry average. Pulling the price tag up is our own assumption that only the shop changes its price. Cloth is cut in proportion to money. The shirt was drawn, simulated and lit for this page; no outside photographs, models or brands were used.

## 声音来源

本轮新增的拟音和环境声音由 OpenAI Sound 生成。生成提示词和剪辑区间见 [声音清单](../../../../../scripts/sound/prompts.json) 中的 `tshirt-world`。成品随站点及离线应用提供，按仓库 `LICENSING.md` 的原创内容条款使用。
