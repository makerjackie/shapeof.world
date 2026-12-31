# 蝴蝶效应

## 故事里哪些有据

| 画面上的说法 | 依据 |
| --- | --- |
| 洛伦茨照旧打印纸敲进一行数，去喝咖啡，约一小时后回来，机器已算完约两个月的天气 | 他自己的回忆，*The Essence of Chaos*（1993）第 134 页，全段引在 Motter 与 Campbell《[Chaos at Fifty](https://arxiv.org/pdf/1306.5777)》（Physics Today，2013） |
| 差别“每四天左右翻一倍”，在“第二个月的某处”再也看不出相像；打印纸为省地方只留三位小数 | 同上 |
| 1961 年那套算的是十二个量，机器是皇家麦克比 LGP-30 | 同上 |
| 0.506127 与 0.506，“1961 年冬天” | 格雷克《混沌》（1987）；[MIT Technology Review 2011](https://www.technologyreview.com/2011/02/22/196987/when-the-butterfly-effect-took-flight/)、[APS News 2003](https://www.aps.org/apsnews/2003/01/lorenz-butterfly-effect-1961) 照此转述。[AIP 的气候史](https://history.aip.org/climate/chaos.htm) 写的是 1961 年、六位小数只印三位 |
| 画面上的三方程模型 | Lorenz，[Deterministic Nonperiodic Flow](https://journals.ametsoc.org/abstract/journals/atsc/20/2/1520-0469_1963_020_0130_dnf_2_0_co_2.xml)（1963） |

没把握、所以没有写成事实的：

- 洛伦茨那段回忆里没有 0.506127，也没有日期。他 1960 年在东京的会上已提过舍入误差的影响，所以真正发生的时间可能更早。信息卡里说明了这一点。
- 1961 年那次的十二个起始值没有留下记录。0.506127 之后的数字、另外两个起始值（1.4 和 16.0）都是我们定的。
- 那台机器用打字头在纸上印符号，点与点之间靠手画线相连。画面直接画成连续的墨线，是示意。
- 蝴蝶的比喻来自他 1972 年 12 月 29 日的演讲题目，题目由 Philip Merilees 拟定。早先他用的是海鸥。演讲里他说，如果扇一下翅膀能引起龙卷风，也同样能阻止一场；小扰动不会让龙卷风变多或变少，顶多改变先后；题目里的问题他留着没答。原文见 [Ghys（2013）](https://perso.ens-lyon.fr/ghys/articles/lorenzparadigm-english.pdf) 引文和[教材重印的全文](https://static.gymportalen.dk/sites/lru.dk/files/lru/132_kap6_lorenz_artikel_the_butterfly_effect.pdf)。也有人说名字来自吸引子像蝴蝶，两种说法都有人讲，所以画面上只写比喻的出处。
- 线的高低是方程里的 X：对流翻滚的快慢，正负是方向（Motter 与 Campbell 文末 Box 1）。

## 预报的数字

- 一次算 51 遍：[ECMWF 资料页](https://www.ecmwf.int/en/about/media-centre/focus/2017/fact-sheet-ensemble-weather-forecasting)（1 个对照加 50 个扰动）。往后 15 天：[ECMWF 产品目录 Set III](https://www.ecmwf.int/en/forecasts/datasets/set-iii)。
- 中纬度每天的天气：现在约能报 10 天；起点误差缩小到十分之一，最多再多 5 天。Zhang 等，[What Is the Predictability Limit of Midlatitude Weather?](https://doi.org/10.1175/JAS-D-18-0269.1)（2019）摘要。也有研究认为极限还可以再往后，所以写“研究估计”。
- 大尺度误差约三天翻一倍：洛伦茨 1972 年演讲，见 [ECMWF 讲义](https://events.ecmwf.int/event/405/contributions/4498/attachments/2507/4691/AntjeWeisheimer_IntroChaos_PredictabilityLimits_2024long.pdf)。

## 线是怎么算的

- 1963 年的三个方程，σ=10，ρ=28，β=8/3。`lorenz.ts` 用成对的双精度数（约 32 位有效数字）和 22 阶泰勒级数求解，所以同一个起点每次都给出同一串数，抄到第 12 位才分开也不是计算误差造成的。
- 模型时间换成天：差别按 e^(0.9056 t) 变大，每 0.765 个时间单位翻一倍。取洛伦茨说的“四天一倍”，一个单位等于 5.23 天。预报那一步取“三天一倍”，一个单位等于 3.92 天。这只是换算，模型里没有真正的天气。
- “分开”指两条线的 x 相差超过 2，而 x 的摆动范围约 40。抄 3 到 12 位，分开的日子依次是 46、64、73、85、97、109、121、133、150、161 天，平均每位多 12.7 天，理论值 ln10 / 0.9056 折 13.3 天。
- 不同的起点，间隔会忽长忽短。第六位以后的数字是从约 2400 个随机候选里挑的，挑的是间隔比较均匀的一个，好让规律一眼看得出。规律本身对任何起点都成立。
- 预报那一步：从同一条线上的某一天出发，三个量各加一点随机偏差（标准差 0.22），算 51 遍、15 天。中间三分之二的线散开超过 6，就算报不准了。
- 蝴蝶的后半段用普通双精度接着算，只画形状，不再比较两条线。

- 纸边的走纸孔照通用的连续打印纸画，孔距半英寸，不是照那台机器的原件。

## 旧链接

`old-links.ts` 保留了旧版的四种经典形状和按种子生成的形状（方法来自 Sprott 的 *Strange Attractors*），只用来打开以前分享出去的链接。

## 图片、字体和声音

- `desk-wide.webp`、`desk-tall.webp`：用 Blender Cycles 自己建模渲染，脚本是 `plate/desk.py`，没有外来模型、贴图或照片。打字机照 LGP-30 所配 Flexowriter 一类机器的样子简化，不是复原。
- `typewriter.woff2`：Courier Prime Bold，© 2015 The Courier Prime Project Authors，SIL Open Font License 1.1，许可全文见 `typewriter-OFL.txt`。只留了拉丁字符。
- `sound.ts` 按打印和走纸的时刻触发拟音。

## 声音来源

本轮新增的拟音和环境声音由 OpenAI Sound 生成。生成提示词和剪辑区间见 [声音清单](../../../../../scripts/sound/prompts.json) 中的 `butterfly-effect`。成品随站点及离线应用提供，按仓库 `LICENSING.md` 的原创内容条款使用。
