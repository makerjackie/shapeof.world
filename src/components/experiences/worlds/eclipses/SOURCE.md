# 日食和月食

## 数据

| 用在哪 | 数 | 来源 |
| --- | --- | --- |
| 七次日食的影子（2009、2024、2026、2027、2028、2030、2035） | 贝塞尔根数 | [NASA 日食网站](https://eclipse.gsfc.nasa.gov/SEbeselm/besselian.html)。Eclipse Predictions by Fred Espenak, NASA's GSFC |
| 核对 2027 年 8 月 2 日 | 中心线位置、宽度、全黑时长、太阳高度 | [路径表](https://eclipse.gsfc.nasa.gov/SEpath/SEpath2001/SE2027Aug02Tpath.html)，见 `besselian.test.ts` |
| 核对 2024 年 4 月 8 日、2026 年 8 月 12 日 | 食甚时刻、食分、宽度、太阳高度 | [2024 路径表](https://eclipse.gsfc.nasa.gov/SEpath/SEpath2001/SE2024Apr08Tpath.html)、[2026 路径表](https://eclipse.gsfc.nasa.gov/SEpath/SEpath2001/SE2026Aug12Tpath.html) |
| 2027 年新月、2028 年满月离影子多远 | 太阳和月亮的位置 | [Astronomy Engine](https://github.com/cosinekitty/astronomy)（MIT），日月食的日期和种类与 NASA 十年表一致 |
| 地球影子的大小 | 赤道半径 × 0.99834 ×（1 + 1/85），丹戎的规则 | [NASA 月食总表](https://eclipse.gsfc.nasa.gov/LEcat5/LE2001-2100.html)，2021 到 2030 年 22 次月食的食分都差不到 0.001 |
| 2028 年 12 月 31 日月全食 | 食甚 16:53:15 TD（约 16:52:03 UT），全食 71 分，偏食 209 分 | [NASA 月食十年表](https://eclipse.gsfc.nasa.gov/LEdecade/LEdecade2021.html) |
| 月亮边缘的起伏 | 2048 个高度，每级 60 米 | LOLA LDEM_16，NASA / GSFC / MIT，`tools/limb.py` 生成 `limb.ts` |

2027 年 7 月 18 日有一次极浅的半影月食，半影食分只有 0.0014，肉眼看不出。NASA 总表里算一次，这里也算一次。“满月”那一幕放的是 2028 年，那年三次。

NASA 用的月亮半径在全食里取得稍小（照顾谷底漏光），所以这里的贝利珠和 NASA 的食既、生光时刻会差几秒。

## 第三方图片

都是 NASA 影像，注明来源即可使用。路径从 `public/assets/` 算起。

| 文件 | 画面 | 作者 | 原始页面 | 改动 |
| --- | --- | --- | --- | --- |
| `solar-system/earth-bmng-4k.webp` | 地球昼面 | Reto Stöckli、Robert Simmon，NASA 戈达德航天中心 | [Blue Marble](https://science.nasa.gov/earth/earth-observatory/the-blue-marble-true-color-global-imagery-at-1km-resolution/) | 缩小 |
| `solar-system/earth-night.webp` | 夜晚灯光，2016 年 | Joshua Stevens，NASA 地球观测站；数据 Miguel Román | [Black Marble](https://science.nasa.gov/earth/earth-observatory/night-light-maps-open-up-new-applications-90008/) | 缩小 |
| `earth-spin-orbit/clouds-nasa-2k.webp` | 云，2002 年拼合 | Reto Stöckli，NASA 戈达德航天中心 | [Blue Marble: Clouds](https://science.nasa.gov/svs/blue-marble-2002/) | 没改 |
| `solar-system/moon-lroc-2k.webp` | 月面 | Ernie Wright（USRA），NASA 科学可视化工作室；数据来自亚利桑那州立大学 LROC 团队 | [CGI Moon Kit](https://science.nasa.gov/svs/cgi-moon-kit/) | 加深颜色和对比 |
| `solar-system/v2/stars.bin` | 亮星位置和颜色 | 耶鲁亮星表第五版 | [BSC5](http://tdc-www.harvard.edu/catalogs/bsc5.html) | 只留位置、亮度、颜色 |

## 自己生成的

- `corona.webp`：日冕和日珥。先编一个太阳磁场，按势场外推，沿几十万条磁力线累加亮度（`tools/corona.py`、`tools/corona2.py`）。不是照片，也不是对 2027 年的预测。
- `moon-ground.webp`：月面地形，月球北极附近朝地球看（`tools/lunar_ground.py`）。山和大坑来自 NASA 激光测高 [LOLA LDEM_80N_20M](https://imbrium.mit.edu/DATA/LOLA_GDR/POLAR/IMG/LDEM_80N_20M.LBL)，每格 20 米；比它还小的坑是按数量规律添上去的。光画得比真实的高一些、偏右一些，好看清地形。高度数据里有一个错点，画出来像一根针，用旁边的地面盖掉了。
- 天空、海、山、沙漠、太阳黑子由着色器现算。`sound.ts` 随遮蔽程度调节海岸浪声，全食出入点各响一声。

## 示意

- 抬头看时日月放大：电脑 14 倍，手机 17 倍。望远镜里是真实比例。
- 天空只算一次散射，加一点估出来的多次散射。人眼在暗处的适应也是估的，所以全黑时比照片里亮一些。时间过得比真实快四倍以上时，多过去的时间也算给眼睛去适应。
- 月食的红色由光线擦过大气时的折射、散射和臭氧吸收估算，没有当天的云和灰尘。红圈画粗，城市灯光调亮。站在月亮上看时，太阳什么时候被挡住按月亮正中间算；地球画得靠近地平线，好和地面放在一起。
- 选别的日食或地点时，仍用 2027 年塔里法看到的那条月亮边缘。

## 同一年的两条路（2026-12-29 核对）

- [NASA 月相表](https://eclipse.gsfc.nasa.gov/phase/phases2001.html)列出 2027 年 13 次新月、2028 年 13 次满月。[日食十年表](https://eclipse.gsfc.nasa.gov/SEdecade/SEdecade2021.html)中 2027 年 2 月 6 日日环食、8 月 2 日日全食，分别在第 2 和第 8 次新月。[月食十年表](https://eclipse.gsfc.nasa.gov/LEdecade/LEdecade2021.html)中 2028 年 1 月 12 日和 7 月 6 日是月偏食，12 月 31 日是月全食。日期取世界时。
- [NASA 对月球轨道的说明](https://eclipse.gsfc.nasa.gov/SEhelp/moonorbit.html)给出轨道相对黄道面约 5.1° 的倾角。「放平试试」是几何假设。沿用 2027 年每次新月的顺序、月地距离和黄经，把月球黄纬设成 0 后重新算影锥，13 次都能碰到地球。两幅图以真实轨道每次最近接近的时刻为显示和计数分界。测试见 `tilt.test.ts`。

## 声音来源

本轮新增的拟音和环境声音由 OpenAI Sound 生成。生成提示词和剪辑区间见 [声音清单](../../../../../scripts/sound/prompts.json) 中的 `eclipses`。成品随站点及离线应用提供，按仓库 `LICENSING.md` 的原创内容条款使用。
