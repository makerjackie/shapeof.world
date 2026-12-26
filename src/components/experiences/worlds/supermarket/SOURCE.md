# 一座大型超市是如何运作的？ / How does a supermarket work?

青禾 MARKET 是虚构门店。作品用一盒巴氏鲜奶解释从收货到收银的流程，用同一批模拟顾客比较经营决定。所有金额、货量、工时、客流和空间布局都是透明的教学假设。它们不能用于估计真实企业的业绩或判定某一批食品合格。

## 依据与使用范围

- [GB 31605—2020《食品冷链物流卫生规范》](https://www.baiyinqu.gov.cn/upfiles/file/20210524/1621848741328870.pdf) 第 3.5、4.2–4.6、6.1、6.4 节。交接时核查包装、温度和记录，按要求贮存并管理批次。演示只展示部分查验，单独一次测温无法证明全程合规。
- [福建省农业农村厅的乳品科普](https://nynct.fj.gov.cn/ztzl/kpxj/ggwssjl/202603/t20260327_7116217.htm)。本例采用标签标注 2–6 °C 的巴氏奶，屏幕中 4 °C 为示意读数。其他品种和包装应看各自标签。
- [苏州市市场监管局临近保质期食品管理指引，附件二](https://www.suzhou.gov.cn/szsrmzf/bmwj/202304/1617500edc474e47a92def492656fc5b.shtml) 提供检查、轮转、撤柜的地方实践例子。[East Herts 食品卫生培训资料](https://www.eastherts.gov.uk/sites/default/files/documents/FS_Foundation_Session_3_-_Training_Programme_and_Slide_notes_upload.pdf#page=92) 说明按日期轮转。模型让到期最早的一批先出库、先销售，闭店撤下今天到期的余货。
- [Reiner、Teller 和 Kotzab，2013，Production and Operations Management](https://onlinelibrary.wiley.com/doi/10.1111/poms.12003) 的超市乳品店内物流研究支持区分收货、后场贮存和在架供应。这里只取流程关系，没有导入研究样本或企业经营数据。
- [Antczak、Weron 和 Zabawa，2020，超市收银排队建模](https://worms.pwr.edu.pl/RePEc/ahh/wpaper/WORMS_20_16.pdf)。参考分时到店、购物量、服务时间与排队决策之间的关系。队长和服务系数均为本作品假设。
- [Lawson 和 Leemis，2017，An R Package for Simulation Education，Winter Simulation Conference](https://www.math.wm.edu/~leemis/2017wsc.pdf#page=8)。用相同的随机输入比较方案，隔离由客流样本变化带来的差别。

## 同一天怎样重放

`model.ts` 用秒、米和整数分计算。营业区间为 08:00–20:00。脚本把零时刻设为开店，所有画面读取同一份离散事件记录，可跳到任意时刻。修改方案后从早上重新计算，再停留在对应的时间。

1. 固定种子 122607，按小时分层生成 37、52、72、82、75、44、46、61、72、105、134、60 人，共 840 人。最后一小时在 19:42 前停止入场。每人的到店时刻、购物单、首选货架、移动速度、浏览时间和付款随机量在开店前固定。改变冷柜位置会改变步行时间和到达队伍的次序。
2. 每人有 43.5% 的机会计划买一盒鲜奶。本次样本有 359 人需要鲜奶。另购 2–20 件常温品，单件 3.20–8.89 元，同一购物篮按一个平均单价和约 68%–84% 进价比例合并记账。其他商品假定供应充足。
3. 早批 A 共 240 盒，柜上 24 盒、库内 216 盒。晚批 B 在 14:00 入库 156 盒。柜容量 24 盒。按 60、30 或 15 分钟的间隔安排巡回，每次在出库时取「16 盒、空位、冷库余量」三者最小值。即使没有空位，巡查看架也计工时。14:00 的收货先于同秒出库，整趟在闭店前完成才发车。
4. 单程距离按通道中心线计，有 8.24、13.34、18.44 米三档。准备 40 秒，推车去程 0.65 米/秒，上架 38 秒，回程 0.9 米/秒，另计 28 秒周转。出库后先计入在途，到架时才可拿取。演示镜头压缩作业时间，不用于计时。
5. 顾客在取奶点无货时记一次缺货，继续购买常温品。拿走的奶计入购物篮，付款时才入账。1–4 条收银通道各可容纳 4 人（含正在结账者）。先选人数最少的一条，同长时选较近的一条。队满弃购，常温品回架，离开温控且无人看管的鲜奶在本例中隔离报损。弃购和缺货分别计数。
6. 每人服务时间为 26 秒加每件 3.55 秒，再加 0–16 秒随机操作时间。已有前客时另需 2.5 秒移位。平均等待从入队计到开始结账，包含零等待，排除未进队者。场上的排队数排除正在结账的人。
7. 每盒售价 9.80 元、成本 6.60 元。收银每台每小时 26 元，补货按同一时薪逐趟计人工。简化结余等于销售额减去已售商品成本、报损鲜奶成本、收银和补货人工。未到期余货结转。未购成的商品没有销售额，也不会再扣一笔“缺货罚金”。未计场租、税费、能耗、设备、移柜和其余岗位成本，不能解释为企业净利润。
8. 每笔事件检查库存守恒。累计收货（含期初）等于冷库、在途、在架、购物篮、已售和报损之和。A/B 方案是两个反事实营业日，与牛奶批次标识无关。基准方案为远端、60 分钟、2 台，导览示例改为近库门、30 分钟、3 台。还可自由选择其余组合。一天的结果只说明该样本和这些假设下的取舍。
9. 日结示例优先选取两次取奶结果不同、均完成付款的晚高峰顾客，便于看出路线和等待差别。这个特意挑选的个例不代表平均值。回放个人经历时按到达冷柜或入队的事件对齐，两次时刻可能不同。在营业时钟上切换 A/B 则对齐钟表时间。收银工资随时钟连续累积。

## 画面、声音与许可

- 店名、品牌、包装插画、价签、货架、建筑、车辆、库存周转箱、人物和手部模型均为本作程序化设计。用 Three.js 几何、实例化、Canvas 2D 字图与自写着色器渲染。未取用第三方商品图片、商标、扫描模型、视频、样本音频或音乐。封面来自本作的实时画面。
- 包装和金属的反射取自程序绘制的棚灯全景。`studio.ts` 按所用 Three.js 版本的 CubeUV 约定，把全景预滤到 10 档粗糙度。镜面反射用 GGX 半程向量采样作近似，未模拟真实光度或冷柜热量。首帧若遇图形上下文中断会保留进度并重试一次。持续中断时取消环境反射、实时阴影和景深，仍可操作和查看账目。
- 声音由 Web Audio 在本地合成，使用噪声、滤波器、衰减振子和短脉冲，按取货、车轮、收货、开台、扫码和打印事件触发。沿用站点静音和暂停控制。浏览器须先获得用户手势许可。
- 依赖沿用仓库中的 Three.js、React 与 Phosphor Icons（MIT），文字使用系统和站点字体。外部资料仅作事实、方法参考和链接，不转载图表、文本或数据文件。
- 倒带用放大至 4 倍的纸盒和高亮路线指示移动。开场是讲解镜头，冷库剖面取下午到货后的批次比例。卖场视图按标示倍速运行。高倍速会越过部分中间动作，密集处做局部间距调整，避让、推车转弯和伸手动作均为示意，不反馈到结算。货架的鲜奶按盒绘制，库内箱数和车上可见包装用来表达装载比例。店内没有求解热传导、变质动力学或完整行人动力学。
- `model.test.ts` 与 `tour.test.ts` 检查 36 种组合的库存与金额、时间边界、排队、跳转、暂停和导览状态。模拟不连接真实门店、支付或个人资料。

## English summary

This fictional market follows one pasteurized milk carton, then replays the same 840 shopping lists from 08:00 to 20:00. Of those shoppers, 359 want one carton. Milk moves from cold storage to the trolley, the shelf, a basket and a completed sale or write-off. A request made at an empty shelf counts as a stockout. The model conserves units at every event. The orange lot expires tonight, the blue lot carries over.

All operating figures are teaching assumptions. The example label specifies 2–6 °C and the display reads 4 °C. A single reading cannot establish the history of a shipment. The sources above inform the process and the simulation methodology. No retailer records are used.

Change the shelf position, restocking interval and number of lanes. Each setting replays identical demand. The mean wait includes immediate service and excludes shoppers who leave without joining. The receipt highlights an illustrative matched shopper, prioritizing changed milk outcomes during the busy shift. This is a selected case, not an average. The individual replay aligns the shelf or queue event, while the day clock compares the same instant. The displayed balance deducts the cost of goods sold, milk write-offs, and checkout and restocking labor. It excludes rent, taxes, energy and other overhead. Only milk is tracked by unit. The other products are grouped into a basket.

All art, models, labels and sound effects were created for this work. The rewind enlarges the carton fourfold. Explanatory shots compress time and crate fill is approximate. Crowds use visual spacing corrections without changing the ledger. Three.js, React and Phosphor Icons follow the project's existing MIT dependencies.
