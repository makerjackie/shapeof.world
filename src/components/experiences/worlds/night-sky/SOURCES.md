# 今晚的星空 · 开场与光轨

下列网页、数据及接口均于 2026-12-29 查阅。经度东正，纬度北正，地平方位从真北向东数，角度用度，海拔取 0 米。星历计算、长曝光效果和山景的精度不同。

## 数据与许可

| 用途 | 数值、处理和边界 | 来源与使用条件 |
| --- | --- | --- |
| 恒星坐标、速度、亮度和色指数 | 主表 118,218 条，保留所有给出 V 且 V ≤ 7.20 的 19,054 条，其中 V ≤ 6.50 的 8,874 条。按主表条目计数，复星可能合并，变星取表中星等。ICRS，历元 J1991.25，自行用 μα* 和 μδ，单位毫角秒每儒略年。 | ESA SP-1200 (1997)，[Hipparcos Main Catalogue 字段与参考文献](https://heasarc.gsfc.nasa.gov/W3Browse/all/hipparcos.html)，[NASA HEASARC 原表](https://heasarc.gsfc.nasa.gov/FTP/heasarc/dbase/tdat_files/heasarc_hipparcos.tdat.gz)。 |
| 缺失字段 | 8 条缺精密解仍有表中的位置，19 条缺 B−V。仅用 HD 号对应的亮星补自行与颜色，自行从角秒换为毫角秒。仍有 5 条把未知自行置零，17 条用中性 B−V = 0.50，不冒充观测值。 | Hoffleit 与 Warren (1991)，[Yale Bright Star Catalog 第五版预版](https://heasarc.gsfc.nasa.gov/W3Browse/catalog/bsc5p.html)，[NASA HEASARC 原表](https://heasarc.gsfc.nasa.gov/FTP/heasarc/dbase/tdat_files/heasarc_bsc5p.tdat.gz)。 |
| 银河与暗尘带 | 4096 × 2048 线性 EXR 赤道坐标背景，ICRF/J2000，赤经 0 在中央，向左增加，北在上。选官方已去掉 Hipparcos 和 Tycho 亮星的 Milky Way 层，抑制孤立亮斑、多尺度提取细节、压缩动态范围后转 WebP。坐标按视线反投影到天球。 | Ernie Wright，NASA/Goddard Space Flight Center Scientific Visualization Studio，[Deep Star Maps 2020](https://science.nasa.gov/svs/deep-star-maps-2020/)，[原始银河层](https://assets.science.nasa.gov/content/dam/science/cds/svs/a000000/a004800/a004851/milkyway_2020_4k.exr)。底层主要为 ESA/Gaia/DPAC 的 Gaia DR2，原作者用 UCAC3 补缺。依 [SVS 使用说明](https://science.nasa.gov/svs/svs-faq/) 属公有领域。 |
| 当地日期与观察点 | 取浏览器当地今天 21 时。选取 77 个时区的代表坐标，处理旧时区名，未收录的时区按当晚 UTC 偏移和地区近似。城市只是猜测，未调用定位。 | IANA [zone.tab](https://data.iana.org/time-zones/tzdb/zone.tab)，文件头明示公有领域。时区及夏令时规则用浏览器自身数据。 |
| 山野 | 原创 360° 远山、树线与松针覆盖图，8192 × 640，垂直范围 −5.625° 到 +22.5°。三倍采样，运行时按暮光与月光着色。 | 本项目程序生成，未用照片、HDRI 或外部模型。是无灯环境示意，不对应城市实际地貌和天气。 |

两份星表只抽取数值并自行编码。[HEASARC 数据使用说明](https://heasarc.gsfc.nasa.gov/docs/heasarc/data_policy.html) 允许自由使用，列出的受限任务不含这两份星表。数据由 NASA/GSFC 天体物理科学部的 HEASARC 服务提供。站内资料面板列出星表、银河图与星历署名。

## 天体如何落到屏幕上

- 位置计算使用站内 [Astronomy Engine 2.1.19](https://github.com/cosinekitty/astronomy/blob/master/source/js/README.md)（Don Cross，MIT）。恒星按相对 J1991.25 的儒略年数沿切平面传播，μα* 已含 cos δ，再加地球相对太阳系质心的速度除以光速的一阶周年光行差。忽略视差、径向速度与透视加速度。
- Rotation_EQJ_HOR 合入岁差、章动和格林尼治视恒星时。使用北、西、天顶的右手坐标，方位从北往东为正。见美国海军天文台的[视恒星时](https://aa.usno.navy.mil/faq/GAST)与[地平坐标换算](https://aa.usno.navy.mil/faq/alt_az)。日、月、金木水火土用 Equator 的站心位置，开启光行差，行星亮度用 Illumination。
- [月相](https://science.nasa.gov/moon/moon-phases/)用月心指向太阳和观测者的单位向量夹角 i，亮面比例为 (1 + cos i) / 2。逐像素用太阳方向照亮球面。角半径为 asin(半径 / 站心距离)，月球平均半径 [1,737.4 km](https://ssd.jpl.nasa.gov/sats/phys_par/)，太阳名义半径 [695,700 km，IAU 2015 B3](https://www.iau.org/static/resolutions/IAU2015_English.pdf)。只改变整个镜头焦距，月面不单独放大。
- 折射用 [Astronomy Engine 源码](https://github.com/cosinekitty/astronomy/blob/master/source/js/astronomy.ts) 的 normal 模式。可见区 Sæmundsson 公式为 R = 1.02 / (60 tan(h + 10.3 / (h + 5.11)))，h 是几何高度，三角函数按度输入。用折射后高度 a 计算 [Kasten 与 Young (1989)](https://doi.org/10.1364/AO.28.004735) 相对大气质量 `X = 1 / (sin a + 0.50572 × (a + 6.07995)^(-1.6364))`。
- 取 [ESO 拉西拉台址消光表](https://eso.org/sci/observing/tools/Extinction.html) 中 440 nm 的 0.20 与 540 nm 的 0.11 等每大气质量，近似给 V 加 0.11 X，给 B−V 加 0.09 X。用一处晴空台址代表各处无灯的清夜。暮光参考[美国海军天文台的定义](https://aa.usno.navy.mil/faq/RST_defs)（太阳中心 −6°、−12°、−18°）。薄云、气辉、月光散射、星点大小、光晕、显示色和亮度压缩按长曝光效果绘制，不作测光预报。
- [地轴与北极星](https://science.nasa.gov/solar-system/what-is-the-north-star-and-how-do-you-find-it/)并不完全重合。以观测点纬度 φ 定旋转轴 (cos φ, 0, sin φ)，星空按视恒星时差反向转动。按引擎的 0.9972695717592592 平太阳日折合约 86,164.091 秒，读为 23 小时 56 分。通常一夜只能拍到弧线，满圈略去日月与行星，现场注明。拖动期间冻结恒星慢变项，地平折射和消光沿弧线变化。星轨保留较亮的星（约至 5.32 等），近极区放宽到 7.2 等，减轻长时间叠加的过曝。
- 镜头用球极投影。朝向用近似取景点选择，例如猎户腰带 (84°, −1°) 和银河中心 (266.4°, −29°)。屏幕上的恒星仍来自各自的实测坐标。光轴对准天极时，未折射的小圆投成同心圆。低纬和高纬会偏移光轴以保留地平线。

## 独立核对

[model.test.ts](./model.test.ts) 保存每组时间、经纬度、HIP 编号或天体名称与原始参考数，测试离线运行。12 组同地同刻成对对照跨 1901 至 2045 年和南北半球，另核对水星凌日、日食时的月亮以及纽约黄昏的月亮、金星、太阳，共 12 个恒星位置与 17 个太阳系天体位置。高度和方位分别要求误差小于 0.1°，方位按圆周最短差比较。

- 美国海军天文台 [Celestial Navigation](https://aa.usno.navy.mil/data/celnav) 用 UT1，接口经纬度顺序为纬度、经度。[上海样例](https://aa.usno.navy.mil/api/celnav?date=2026-12-29&time=13:00:00&coords=31.23,121.47)中毕宿五 Zn 为 133.805442°，Hc 为 70.025174°，Refr 为 −0.006019°。恒星几何高度对 Hc，折射后对 Hc − Refr。12 例最大差分别低于 0.00008°（方位）、0.00020°（高度）、0.00105°（折射后高度）。
- NASA/JPL [Horizons 接口说明](https://ssd-api.jpl.nasa.gov/doc/horizons.html)及[观测量定义](https://ssd.jpl.nasa.gov/horizons/manual.html)。以地球站点 coord@399 为中心，SITE_COORD 顺序为东经、北纬、千米，取 OBSERVER、AIRLESS 的量 4（方位、高度）和量 10（照亮百分比）。目标号分别为 10、199、299、301、499、599、699。[纽约月牙样例](https://ssd.jpl.nasa.gov/api/horizons.api?format=json&COMMAND=301&EPHEM_TYPE=OBSERVER&CENTER=coord%40399&SITE_COORD=%27-74.00639%2C40.71417%2C0%27&TLIST=%272026-07-18%2001%3A00%27&QUANTITIES=%274%2C10%27&APPARENT=AIRLESS&CSV_FORMAT=YES)亮面为 16.98264%。17 例中方位最大差低于 0.00624°，高度低于 0.00276°。月相样本误差低于 0.003 个百分点。
- Horizons 在 1962 年以前按 UT1，其后按 UTC。程序采用浏览器 Date 读数，不单独改正 UT1−UTC。上述差值只适用于这些样本，不外推到其他年代、极低空或实际气象条件。[camera.test.ts](./camera.test.ts) 另测朝向、拖动、变焦、投影、时区和日期。

## 第一关取景复核

固定浏览器时区和日期，仍由页面取当地 21 时。上海 2027-01-29 对准猎户腰带，2027-08-01 对准银心，2026-12-29 朝北拖满一圈。纽约 2026-07-17 21 时为次日 01 时 UTC。页面本身没有固定这些日期。

- [冬夜 USNO 表](https://aa.usno.navy.mil/api/celnav?date=2027-01-29&time=13:00:00&coords=31.23333,121.46667)取参宿七、参宿四和天狼星，[夏夜表](https://aa.usno.navy.mil/api/celnav?date=2027-08-01&time=13:00:00&coords=31.23333,121.46667)取大火。金星取纽约的 [JPL 站心位置](https://ssd.jpl.nasa.gov/api/horizons.api?format=json&COMMAND=299&EPHEM_TYPE=OBSERVER&CENTER=coord%40399&SITE_COORD=%27-74.00639%2C40.71417%2C0%27&TLIST=%272026-07-18%2001%3A00%27&QUANTITIES=%274%2C10%27&APPARENT=AIRLESS&CSV_FORMAT=YES)再加折射。
- 参考方向按相机的投影和取景中心换算为屏幕位置，在桌面与手机截图上以半峰值以上的亮度加权求光心。此检查验证坐标到图像的路径，不能替代独立的角度核对。站内预览图来自同一夏夜开场，隐藏界面后按模板尺寸输出。

## 再生成

从上表下载两个 TDAT 压缩包和银河 EXR，以如下文件名放在本地 out/data 中。仓库根目录运行，使用站内 three 的 EXRLoader 和本机 cwebp。

```sh
node scripts/night-sky/stars.mjs out/data/hipparcos.tdat.gz out/data/bsc5.tdat.gz
node scripts/night-sky/galaxy.mjs out/data/milkyway_2020_4k.exr
node scripts/night-sky/ridge.mjs
pnpm assets:shrink src/components/experiences/worlds/night-sky/art
pnpm exec vitest run src/components/experiences/worlds/night-sky/
```

每条星表记录 15 字节，小端。HIP、赤经和赤纬各 24 位，自行分量各 16 位有符号整数，步长 0.25 毫角秒每年。最后 16 位的低 10 位是 V（0.01 等），高 6 位是 B−V（0.05 等）。[打包脚本](../../../../../scripts/night-sky/stars.mjs)及 [readStar](./model.ts) 给出偏移和量化方式。
