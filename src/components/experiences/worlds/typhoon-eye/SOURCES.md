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

上下改 5 K 是阈值敏感性检查。云层重叠、阈值、取样时间和色表分级都会影响结果。直径显示到百公里。

## 球面上的尺

城市点取自联合国地名专家组 UNGEGN 的 World Geographical Names 数据库。只取坐标，不取任何地图或边界。

| 端点 | 北纬 | 东经 |
| --- | ---: | ---: |
| [北京](https://ungegn.un.org/dashboard/cities/details?id=130) | 39.9248428735° | 116.326721268° |
| [上海](https://ungegn.un.org/dashboard/cities/details?id=2332) | 31.23° | 121.47° |

在半径 6,371 公里的球上，两地单位向量夹角乘半径得到大圆短弧 **1,072.383 公里**。这是球面距离，与公路或铁路里程不同。两端点随一次刚体旋转一起移动。镜头有透视，端点挪到风眼附近后投影长度随之改变。

## 地球与近景如何对上

- [NASA Worldview，2010-10-17](https://worldview.earthdata.nasa.gov/?v=85,-37,174,65&t=2010-10-17-T03%3A00%3A00Z&l=MODIS_Terra_CorrectedReflectance_TrueColor,MODIS_Aqua_CorrectedReflectance_TrueColor) 经 [GIBS 快照服务](https://wvs.earthdata.nasa.gov/api/v1/snapshot?REQUEST=GetSnapshot&TIME=2010-10-17&BBOX=-90,-180,90,180&CRS=EPSG:4326&LAYERS=MODIS_Terra_CorrectedReflectance_TrueColor&WRAP=day&FORMAT=image/png&WIDTH=5120&HEIGHT=2560)取得。全球经纬图 5120 × 2560，另取南纬 6° 至北纬 42°、东经 102° 至 150° 的西太平洋局部 3072 × 3072。源图层、参数和处理代码见 [tools/globe.py](./tools/globe.py)。
- 两幅图都以 Terra 的 [MODIS 真彩色](https://www.earthdata.nasa.gov/s3fs-public/2022-02/MODIS_True_Color.pdf)为主，轨道空隙以同日 Aqua 真彩色补齐。利用亮度、饱和度与同星白天 31 波段亮温估计云的遮盖，压低暖海反光。白天两星都未拍到的菱形缝隙和北极低照度区，取同日 Terra、Aqua 夜间 31 波段亮温估计云量，沿接缝渐变。局部图沿用全球图的缺测填补。两星[过赤道的地方时约为 10:30、13:30](https://weather.ndc.nasa.gov/sport/modis/modis.html)，合成图表达同一天的分布，各地并非同一瞬间。
- 地表取 [NASA Earth Observatory 的 Blue Marble Next Generation](https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/)，GIBS 图层 `BlueMarble_NextGeneration`，用作无云底图。它是多时相合成地表，不对应 2010 年这一天。没有加载边界、地名瓦片或行政区图层。
- 眼心沿用 [原始图集取样坐标](./tools/bake.py)，北纬 18.694°、东经 126.833°。全球底图和云层做以眼心为中心的兰伯特方位等面积投影，只存转动范围内可能看见的部分。局部图用经纬度投影。近处的 `wide.webp`、`storm.webp`、`near.webp` 和体积云的云顶高度场直接从旧渲染器取得，旋转沿用其时钟和风场。相机最终看向风眼上空 9 公里处，与原俯瞰相同。
- 开场距地表 20,000 公里是镜头设计。球形地球、照明、蓝色大气边缘、云顶起伏、加速的云运动和风声渐入均为模拟。为让远景能看见直径约 26 公里的风眼，半径最少显示约 2 个渲染像素，近景恢复原有比例。云盘测量与京沪尺不放大。

## 复算和许可

在空的临时目录用带有 NumPy、SciPy、Pillow 的 Python 运行 `python -B /path/to/typhoon-eye/tools/globe.py`，需要 curl。脚本复用 [bt.py](./tools/bt.py) 及 NASA 色表，打印上表并输出五张 WebP。首图左侧上下各 320 × 320，右侧西太平洋云图 640 × 640，球面地表、云量图各 1408 × 1408，太平洋局部云量图 1536 × 1536。`storm-data.webp` 将[已发布的原始云场](https://shapeof.world/assets/typhoon-eye/v1/storm.webp)的云量、高度分开缩小到各 320 × 320，约 5 公里一格。慢网时用它接到近景，原图到达后换成相同坐标下的细节。原始卫星文件不随网站分发。发布前按站点规则检查压缩。

卫星资料署名 **NASA EOSDIS GIBS / Worldview、Terra 与 Aqua MODIS**，地表署名 **NASA Earth Observatory / Blue Marble Next Generation**。据 [NASA 影像使用说明](https://www.nasa.gov/nasa-brand-center/images-and-media/)及 [Blue Marble 发布说明](https://science.nasa.gov/earth/earth-observatory/history-of-the-blue-marble/)，本作取用 NASA 公开科学数据自行计算纹理，作注明出处的科普信息展示，可用于商业出版，不含标志、人物或另标权利的第三方素材，不暗示 NASA 背书。城市坐标为公开事实。开场未添加外部模型、音乐或音效。

## 对位复核与封面

在以眼心为原点、向东和向南为正的平面，以 2 公里为步长取样。把距眼心 35 至 565 公里的图像按同一高度 12 公里的球壳重投影到该网格。原云场的两半各跨 1,600 公里，原远景图覆盖东经 82° 至 172°、南纬 27° 至北纬 63°。比较各图的云量，先做标准差 4 公里的高斯滤波，涉及全球或原远景图时改为 8 公里，再沿两轴各平移最多 28 公里，检查归一化互相关。原云场与内嵌预览在零位移处相关系数约 0.9995。原远景、全球和原云场各自与西太平洋局部图的峰值位置，每轴与零相差不超过一个采样间隔。这项检查只验证图层坐标，不能据此判断卫星原始观测的精度。

加载用的宽图和手机图取开场原位。目录、货架和分享图取同一次俯冲进度 0.405 处，保留左侧地球弧边。重拍时先运行 `pnpm posters typhoon-eye --query 's=mode:globe,dive:0.405'`，留出 `thumb`、`orb`、`card`、`social` 四个目录中该主题的图片，再用 `pnpm posters typhoon-eye` 拍开场，放回上述四张，最后按站内规则压缩。
