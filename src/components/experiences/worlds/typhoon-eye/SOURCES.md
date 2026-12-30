# 从地球看台风鲇鱼

下列数据下载、页面查阅和计算日期均为 **2026-12-31（北京时间）**。原有云场、风眼、飞行、剖面与声音的出处见 [SOURCE.md](./SOURCE.md)。开场复用同一个台风和同一套坐标。

## 云盘有多大

**约 900 公里**是把这团相连的高冷云铺成等面积圆所得的直径。云盘有螺旋臂，换一个方向量，宽度也会变。这里没有用这个值推算风圈或灾害范围。

1. 取 [NASA GIBS / Worldview Snapshots，2010-10-17 Terra MODIS 第 31 波段白天亮温](https://wvs.earthdata.nasa.gov/api/v1/snapshot?REQUEST=GetSnapshot&TIME=2010-10-17&BBOX=10,118,28,136&CRS=EPSG:4326&LAYERS=MODIS_Terra_Brightness_Temp_Band31_Day&WRAP=day&FORMAT=image/png&WIDTH=2304&HEIGHT=2304)。范围为北纬 10° 到 28°、东经 118° 到 136°，经纬度网格 2304 × 2304，步长 1/128°。**量面积只用这张图**，不混入另一过境时刻、后期补缝、可见光亮度或动画。
2. 用 [GIBS 官方色表](https://gibs.earthdata.nasa.gov/colormaps/v1.3/MODIS_Brightness_Temp_Band31.xml)反查最近 RGB 对应温度区间的中点。剔除透明度小于 128/255 或 RGB 欧氏距离大于 12 的像元。用的是公布的分级图，保留小数只为复算。
3. 取亮温不高于 **235 K** 的相连区域。阈值参考 [Journal of Climate，2017，热带对流云盾的识别方法](https://journals.ametsoc.org/view/journals/clim/30/11/jcli-d-16-0556.1.xml)。这是本图对高冷云的操作定义，台风并没有一条公认的云盘边界。风眼比眼墙暖，从眼心向南 35 格的眼墙像元开始，零起算第 1226 行、第 1130 列，取八邻域连通分量。保留相连的云臂，排除独立云团与暖洞。检查分量未碰到裁图边缘或缺测区。
4. 每格按球面面积 `R² Δλ (sin φ北 − sin φ南)` 加总，角度以弧度计。以 `2√(面积/π)` 换算平面等面积圆直径。半径取 [NASA Goddard 给出的地球平均半径](https://pwg.gsfc.nasa.gov/stargaze/SplanetsA.htm) 6,371 公里。

| 亮温上限 | 连通像元数 | 面积（平方公里） | 等面积直径（公里） |
| --- | ---: | ---: | ---: |
| 230 K | 820,077 | 586,031.38 | 863.805 |
| 235 K | 892,541 | 637,770.75 | 901.130 |
| 240 K | 983,833 | 702,686.54 | 945.880 |

上下改 5 K 是阈值敏感性检查。云层重叠、阈值、取样时间和色表分级都会影响结果。直径显示到百公里。开场的“能盖住”表示同样面积，不能把 900 公里理解成穿过风眼的东西向实测宽度。举例说，第 1191 行的纬度为 18.69140625°，在该行上按最西与最东相连云格的外缘、沿纬圈量，跨度约 842 公里。

## 球面上的尺

城市点取自联合国地名专家组 UNGEGN 的 World Geographical Names 数据库。只取坐标，不取任何地图或边界。

| 端点 | 北纬 | 东经 |
| --- | ---: | ---: |
| [北京](https://ungegn.un.org/dashboard/cities/details?id=130) | 39.9248428735° | 116.326721268° |
| [上海](https://ungegn.un.org/dashboard/cities/details?id=2332) | 31.23° | 121.47° |

在半径 6,371 公里的球上，两地单位向量夹角乘半径得到大圆短弧 **1,072.383 公里**。这是球面距离，与公路或铁路里程不同。两端点随一次刚体旋转一起移动。镜头有透视，端点挪到风眼附近后投影长度随之改变。

## 地球与近景如何对上

- [NASA Worldview，2010-10-17](https://worldview.earthdata.nasa.gov/?v=85,-37,174,65&t=2010-10-17-T03%3A00%3A00Z&l=MODIS_Terra_CorrectedReflectance_TrueColor,MODIS_Aqua_CorrectedReflectance_TrueColor) 经 [GIBS 快照服务](https://wvs.earthdata.nasa.gov/api/v1/snapshot?REQUEST=GetSnapshot&TIME=2010-10-17&BBOX=-90,-180,90,180&CRS=EPSG:4326&LAYERS=MODIS_Terra_CorrectedReflectance_TrueColor&WRAP=day&FORMAT=image/png&WIDTH=5120&HEIGHT=2560)取得。全球经纬图 5120 × 2560，另取南纬 6° 至北纬 42°、东经 102° 至 150° 的西太平洋局部 3072 × 3072。源图层、参数和处理代码见 [tools/globe.py](./tools/globe.py)。
- 两幅图都以 Terra 的 [MODIS 真彩色](https://www.earthdata.nasa.gov/s3fs-public/2022-02/MODIS_True_Color.pdf)为主，轨道空隙以同日 Aqua 真彩色补齐。利用亮度、饱和度与同星白天 31 波段亮温估计云的遮盖，压低暖海反光。白天两星都未拍到的缝隙用同日红外亮温估计云量，处理方法见下。两星[过赤道的地方时约为 10:30、13:30](https://weather.ndc.nasa.gov/sport/modis/modis.html)，合成图表达同一天的分布，各地并非同一瞬间。
- 地表取 [NASA Earth Observatory 的 Blue Marble Next Generation](https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/)，GIBS 图层 `BlueMarble_NextGeneration`，用作无云底图。它是多时相合成地表，不对应 2010 年这一天。没有加载边界、地名瓦片或行政区图层。
- 眼心沿用 [原始图集取样坐标](./tools/bake.py)，北纬 18.694°、东经 126.833°。全球底图和云层做以眼心为中心的兰伯特方位等面积投影，只存转动范围内可能看见的部分。局部图用经纬度投影。近处的 `wide.webp`、`storm.webp`、`near.webp` 和体积云的云顶高度场直接从旧渲染器取得，旋转沿用其时钟和风场。相机最终看向风眼上空 9 公里处，与原俯瞰相同。
- 开场距地表 20,000 公里是镜头设计。球形地球、照明、蓝色大气边缘、云顶起伏、加速的云运动和风声渐入均为模拟。为让远景能看见直径约 26 公里的风眼，半径最少显示约 2 个渲染像素，近景恢复原有比例。云盘测量与京沪尺不放大。

### 俯冲和东南云臂

- 点「开始」后相机走完整段约 2.8 秒。进度 0.485 至 0.842，卫星云图与体积云共用同一相机和风场，逐渐交接。为把东南方向的长云臂留在镜头里，中途稍微放宽视角，最后仍回到原来的俯瞰机位。风眼上空 9 公里处为视线目标，视点距目标桌面 421 公里、竖屏 526 公里。时间、姿态和光线均为镜头设计。
- [镜头回归测试](./orbit.test.ts)沿东南云臂选三处取景点。按向东、向南的公里数给出坐标 (415, 65)、(300, 45)、(165, 61)。按 `round((0.5 + 坐标 / 1600) × 1536)` 取原云场右半图的列、行，灰度值乘以 18/255，得估计云顶高度约 13、11、15 公里。它们只用于检查构图。
- 在原始 `storm.webp` 中读取可见光云量和由红外反推的高度，沿相连的高冷云保留卷云，减弱暖区里原先按规则螺旋生成的云带。云尾远端靠近后自然出画。内侧云丝的浓淡参考同一方向再向外 275 公里处的云量与高度，取约 22 公里范围的低频纹理。只改变模拟云丝与雨带的强弱，卫星底图、风眼及云顶观测的位置不动。单幅观测无法复原当时三维的云和风，详见 [shaders.ts](./shaders.ts) 和 [orbit.ts](./orbit.ts)。

## 同日观测如何接缝

- 对照开场和中段的相机射线，在 12 公里高的球壳上反算位置。开场右上角的缺口在北纬约 41°、180° 经线一带。两幅白天真彩在这里都有数据，但经线两侧云带没有接上。跨经线取连续的同日红外场，从两侧各约 0.4° 到 8.9° 逐渐恢复真彩。
- 俯冲四成处，菲律宾以西约北纬 10.5°、东经 116.8°，以东约北纬 11.7°、东经 142.1°，以及向南延伸的断边，落在过境空隙及其边缘。两幅图都按到缺测边缘的距离，在有观测的一侧渐变。Aqua 过渡宽度 3.5°。Terra 通常为 2.85°，在鲇鱼附近两星都有白天资料的地方缩窄到 0.75°，保留与近景一致的 Terra 云丝。以眼心为原点，经度差乘以眼心纬度的余弦，从距离约 5.3° 到 8.8° 逐渐恢复常规宽度。交叠处用两次观测的云量差调整权重，亮的云丝可以延伸到相邻条带里。透明像元和缺测黑边不算晴空。
- 西太平洋优先用 [NOAA NCEI 当天 03 UTC 的 GridSat-B1 文件](https://www.ncei.noaa.gov/data/geostationary-ir-channel-brightness-temperature-gridsat-b1/access/2010/GRIDSAT-B1.2010.10.17.03.v02r01.nc)补缺。这一时段更接近鲇鱼白天过境时刻。取 `irwin_cdr`，按文件的比例和偏移还原开尔文温度。[产品说明](https://www.ncei.noaa.gov/products/gridded-geostationary-brightness-temperature)给出 0.07° 等角网格，文件坐标始自南纬 70°、西经 180°。剔除填充值、超出文件有效范围 140 至 375 K 的数据，以及 `satid_ir` 与相邻九行中值不同的零星异源扫描线。短缺口按邻近有效观测加权插值，资料不足时退到同日 Terra、Aqua 夜间第 31 波段。局部图使用本区域 3072 × 3072 的白天与夜间资料。远离西太平洋的缺口和北极低照度处仍用 MODIS 夜间资料。
- 红外转明暗的曲线参考当地白天 MODIS 有效区内每 5 K 一段的云量分布。过渡宽度、权重、曲线和光照属于画面处理。红外不能直接恢复彩色或云的透明度。**所有补缝只用在演示贴图，均不参与面积与风眼测量**。
- 补充资料署名为 Knapp, Kenneth R. 与 NOAA CDR Program（2014），[GridSat-B1 Infrared Channel Brightness Temperature, Version 2](https://doi.org/10.7289/V59P2ZKR)，NOAA NCEI，取 2010-10-17 03 UTC 西太平洋。方法见 [Knapp 等，2011](https://doi.org/10.1175/2011BAMS3039.1)。访问日期 2026-12-31。文件全局属性 `license` 明示 “No constraints on data access or use.”。站内资料页列有署名。

## 复算和许可

在空的临时目录用带有 NumPy、SciPy、Pillow、h5py 的 Python 运行 `python -B /path/to/typhoon-eye/tools/globe.py`，需要 curl。脚本复用 [bt.py](./tools/bt.py) 及 NASA 色表，打印上表并输出五张 WebP。首图左侧上下各 320 × 320，右侧西太平洋云图 640 × 640，球面地表、云量图各 1408 × 1408，太平洋局部云量图 1536 × 1536。`storm-data.webp` 将[已发布的原始云场](https://shapeof.world/assets/typhoon-eye/v1/storm.webp)的云量、高度分开缩小到各 320 × 320，约 5 公里一格。慢网时用它接到近景，原图到达后换成相同坐标下的细节。原始卫星文件不随网站分发。发布前按站点规则检查压缩。

卫星资料署名 **NASA EOSDIS GIBS / Worldview、Terra 与 Aqua MODIS**，地表署名 **NASA Earth Observatory / Blue Marble Next Generation**。据 [NASA 影像使用说明](https://www.nasa.gov/nasa-brand-center/images-and-media/)及 [Blue Marble 发布说明](https://science.nasa.gov/earth/earth-observatory/history-of-the-blue-marble/)，本作取用 NASA 公开科学数据自行计算纹理，作注明出处的科普信息展示，可用于商业出版，不含标志、人物或另标权利的第三方素材，不暗示 NASA 背书。城市坐标为公开事实。开场未添加外部模型、音乐或音效。

## 对位复核与封面

在以眼心为原点、向东和向南为正的平面，以 2 公里为步长取样。把距眼心 35 至 565 公里的图像按同一高度 12 公里的球壳重投影到该网格。原云场的两半各跨 1,600 公里，原远景图覆盖东经 82° 至 172°、南纬 27° 至北纬 63°。比较各图的云量，先做标准差 4 公里的高斯滤波，涉及全球或原远景图时改为 8 公里，再沿两轴各平移最多 28 公里，检查归一化互相关。原云场与内嵌预览在零位移处相关系数约 0.9995。更新后原远景、全球和原云场各自与西太平洋局部图的峰值位移（向东、向南，公里）分别为 (0, 0)、(−2, −2)、(2, 0)，各轴与零相差不超过一个采样间隔。这项检查只验证图层坐标，不能据此判断卫星原始观测的精度。

加载用的宽图和手机图取开场原位。目录、货架和分享图取同一次俯冲进度 0.405 处，保留左侧地球弧边。重拍时先运行 `pnpm posters typhoon-eye --query 's=mode:globe,dive:0.405'`，留出 `thumb`、`orb`、`card`、`social` 四个目录中该主题的图片，再用 `pnpm posters typhoon-eye` 拍开场，放回上述四张，最后按站内规则压缩。
