# 冷空气来了：来源与做法

2026-12-28 重做。原来的 FrontScope-Launch-Kit 界面、三维地形和课程面板全部拆掉，旧代码在 Git 历史里。旧链接只有网址，没有状态参数，仍打开开场。

## 数字从哪来

| 画面里的说法 | 用的数 | 出处 |
| --- | --- | --- |
| 冷锋坡度 1:50 | 0.02 | Met Office Factsheet 10, p. 22: “The average slope of a cold-frontal surface is about 1 in 50” |
| 暖锋坡度 1:150 | 0.0067 | 同上 p. 24: “The average slope of a warm-frontal surface is about 1 in 150”；科普中国《暖锋》：“约在 1/150 左右” |
| 冷锋走 45 km/h | 25–30 mph 换算 40–48 km/h | FAA Aviation Weather Handbook, FAA-H-8083-28B, 11.3.2 |
| 暖锋走 30 km/h | 10–25 mph 换算 16–40 km/h | 同上 11.3.1 |
| 冷锋的雨带约 170 km，约 4 小时 | 锋前 10 km 到锋后 160 km | Met Office Factsheet 10, p. 22：雨可伸展到锋前或锋后 100–200 km。时间是雨带宽度除以速度 |
| 暖锋的雨带约 320 km，约 11 小时 | 锋前 320 km 到锋线 | 同上 p. 25：小雨约在锋前 200–400 km 开始；科普中国：一般 300–400 km |
| 暖锋的云伸到锋前约 800 km | 860 km 处淡出 | 同上 p. 25: “Leading edge of upper cloud about 800km ahead of surface front”；p. 31：卷层云可到 600 英里 |
| 云序：卷云、卷层云、高层云、雨层云 | `weather()`、`skyAt()` | RMetS《Weather systems over the UK》第 4、5 页；科普中国《暖锋》 |
| 卷云比雨早约半天 | 约 12 小时；模型里从 640 km 到 320 km，约 11 小时 | RMetS 第 4 页: “cirrus (wispy) cloud approximately 12 hours before the frontal precipitation” |
| 冷锋后天晴、有零散小积云 | | RMetS 第 6 页 |
| 光环离太阳 22° | 22° | 卷层云的 22° 晕，六棱冰晶的最小偏向角 |

- Met Office：<https://www.metoffice.gov.uk/binaries/content/assets/metofficegovuk/pdf/research/library-and-archive/library/publications/factsheets/factsheet_10-air-masses-and-weather-fronts_2023.pdf>
- FAA：<https://www.faa.gov/sites/faa.gov/files/FAA-H-8083-28B.pdf>
- Royal Meteorological Society：<http://www.met.reading.ac.uk/~sgs02rpa/CONTED/WEATHER04_MIDLAT_RMetS.pdf>
- 科普中国《暖锋》：<https://www.kepuchina.cn/article/articleinfo?business_type=100&ar_id=339275>

## 哪些是示意

- 竖直方向放大 40 倍（`LIFT`），所有屏幕都一样，画面里写明。不放大的话，1:50 的坡看上去就是平的。
- 云、雨、锋面的高度和宽度按上面的比例画。房子、树、山和云的花纹不按比例。
- 27° 降到 17°、9° 升到 18° 是举例。每次降多少、升多少都不同；有的冷锋只下一阵雨，有的不下。
- 冷锋靠近地面的“鼻子”画得更陡，这是地面摩擦造成的，具体形状是示意。
- 窗口里的距离是真实比例。冷锋到来前的最后一小时放得慢一些，好看清楚。
- 冷暖锋两边的左右方向固定：冷空气总在左边。冷锋往右走，暖锋往左走，这样两种锋面可以用同一幅风景比较。
- 光环说明高处有卷层云，不等于一定会下雨。

## 画面怎么做的

- 云是体积云：`shaders.ts` 里沿视线一步步走进一块三维噪声，再朝太阳走几步算明暗，程序是自己写的。慢的电脑自动少算一些云的像素，不减内容。
- 山谷由 `tools/valley.py` 在 Blender 里从头生成（田、河、树、房子都是脚本画的，没有外来模型和贴图），同一个镜头渲染四遍：晴天、阴天、窗里的灯、远近。网页按每一处头顶的云来混合。`strip` 是横剖面用的长卷，`view` 是同一个小镇从窗口看出去。
- 声音用噪声现场合成，跟着网站的声音开关走。
