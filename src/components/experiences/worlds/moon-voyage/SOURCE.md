# 去月球，一路扔

原型：阿波罗 11 号，1969 年 7 月 16 日 13:32:00（世界时）从肯尼迪航天中心 39A 发射台起飞，出发后 102 小时 45 分 40 秒落在静海。飞船位置、太阳、地球和月球的方向都按这条任务时钟走。

## 数据

| 用在哪 | 数 | 来源 |
| --- | --- | --- |
| 每次点火、关机、扔掉的时刻 | 见 `mission.ts` | [Apollo by the Numbers](https://www.nasa.gov/wp-content/uploads/2023/04/sp-4029.pdf)（NASA SP-4029）；[任务报告](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf) MSC-00171 |
| 各级重量和燃料 | 全重 2,938 吨，燃料 2,725 吨，占 93% | SP-4029「Ground Ignition Weights」与推进剂表，阿波罗 11 号一栏，由磅换算 |
| 落海时的返回舱 | 4.93 吨 | SP-4029，10,873 磅 |
| 起飞到入轨的高度和速度 | 分级时 66.7 公里、2.4 公里/秒；停泊轨道约 190 公里 | SP-4029「Ascent Phase」 |
| 奔月点火 | 2:44:16 到 2:50:03，之后 10.8 公里/秒 | 同上「Translunar Phase」 |
| 去月球的三天 | 起点、终点的位置和速度 | 任务报告表 7-II；中间的路是自己算的，见下 |
| 绕月刹车 | 75:49:50 到 75:55:48 | 任务报告 |
| 最后十五公里的高度、速度 | 见 `mission.ts` 的 `descent` | 任务报告第 5 节的图表；[月面日志](https://apollojournals.org/alsj/a11/a11.landing.html)里的报数 |
| 落地后还剩多少燃料 | 够飞约 45 秒 | 任务报告 |
| 对话 | 逐句 | 月面日志；中文是自己译的 |
| 登月舱落地能受多大力 | 往下 3 米/秒，横着 1.2 米/秒，坡 12°，脚印范围内高低差 0.61 米 | [NASA TN D-6850](https://ntrs.nasa.gov/citations/19720018253)。原文里往下最快时不许有横着的速度，这里放宽，两项各算各的；倾斜放宽到 11° |
| 登月舱发动机 | 最大推力 43.9 千牛，可调 | SP-4029 与任务报告 |
| 月面重力 | 1.625 米/秒² | |
| 一罐可乐里可乐占多少 | 约 94% | Don Pettit，The Tyranny of the Rocket Equation，NASA，2012 |
| 海底捞起的发动机 | 2013 年，约 4,300 米深 | [NBC News](https://www.nbcnews.com/science/space/amazons-jeff-bezos-confirms-we-got-apollo-11-rocket-engine-f6C10687337)；能确认属于阿波罗 11 号的是一台推力室 |
| 返回舱在哪 | 美国国家航空航天博物馆 | [馆藏页](https://airandspace.si.edu/collection-objects/command-module-apollo-11/nasm_A19700102000) |

## 素材

都是 NASA 的公开素材，可自由使用，不代表 NASA 认可本站。

| 文件 | 内容 | 来源 | 工具 |
| --- | --- | --- | --- |
| `art/eagle.bin` | 登月舱 | [NASA 3D Resources](https://github.com/nasa/NASA-3D-Resources) 的 Apollo Lunar Module，Michael D. Carbajal 制作；减面、去贴图、重新上色 | `pack_lm.py` |
| `art/site.bin` | 落点周围 2 公里，每 2 米一个高度 | LROC 窄角相机 [NAC_DTM_APOLLO11](https://data.lroc.im-ldi.com/lroc/view_rdr/NAC_DTM_APOLLO11)，NASA/GSFC/亚利桑那州立大学 | `bake_ground.py` |
| `art/near.bin`、`art/plain.bin` | 静海更远处的地形 | [SLDEM2015](https://doi.org/10.1016/j.icarus.2015.07.039)，LOLA 与月亮女神号，NASA/GSFC/MIT/JAXA | `bake_ground.py` |
| `v1/rise.bin`、`v1/back.bin` | 轨道底下的月面起伏 | LOLA LDEM_64，NASA/GSFC/MIT | `bake_ground.py` |
| `v1/rise-land.webp`、`v1/back-land.webp` | 轨道底下的月面明暗 | [LROC 广角相机拼图](https://astrogeology.usgs.gov/search/map/moon_lro_lroc_wac_global_morphology_mosaic_100m)，NASA/GSFC/亚利桑那州立大学。只留细节，光照方向翻成一致 | `fetch_wac.py` |
| `v1/clouds.webp` | 地球的云 | Blue Marble: Clouds，Reto Stöckli，NASA 戈达德 | `bake_earth.py` |
| `v1/florida.webp`、`v1/canary.webp` | 佛罗里达和加那利群岛的近景 | Terra MODIS，2019 年 7 月 16 日，NASA GIBS / [Worldview](https://worldview.earthdata.nasa.gov/) | `bake_earth.py` |
| `art/launch.mp3` | 发射倒数，解说 Jack King | NASA 公开录音「Apollo 11 countdown」，剪短、降噪 | `cut_audio.sh` |
| `art/landing.mp3` | 最后四十秒到「鹰着陆了」 | NASA 影片 [HQ-194](https://images.nasa.gov/details/KSC-19690716-MH-NAS01-0001-The_Flight_of_Apollo_11_The_Eagle_Has_Landed_HS_from_Film_JSC-DVC_1928)（1969），剪短、降噪。影片本身剪掉了一些停顿，画面里的时钟跟着它走 | `cut_audio.sh` |
| `path.json` | 去月球的路 | 自己算 | `fly_path.py` |

`v1/` 在 `public/assets/moon-voyage/v1/`，不进 git。地球昼夜图、月面全图和星表用的是站里已有的文件，来源见太阳系那一页。土星五号、指令舱、服务舱、发射台、宇航员都是代码画的：各段的长度和直径按 NASA 公布的数字，细部是示意。

## 算出来的

- 去月球的路：从任务报告的起点出发，算上地球（连同它的扁）、月球和太阳的引力，微调初速，让飞船在报告的时刻到报告的地方。地球越来越小、月亮越来越大，大小都是真的。
- 太阳、地球、月球的方向按 1969 年 7 月的日期算，所以奔月时正好日出，进月影时正好日食，落月时太阳高 10.6°。
- 地球和月球一样大小比例，大气的颜色按空气散射算，海面反光按太阳的真实方向。
- 亲手落：重量、推力、烧掉的燃料都按登月舱的数字一步步算。接手的地方是阿姆斯特朗接手的高度和速度。
- 能不能落：脚下的坡、石头、画出来的小坑，都算进圈的红绿。

## 示意

- 起飞的火、烟、冰，分级时的碎片和喷气是画的；真实的分级烟雾更乱。
- 云是 2002 年发布的合成图，不是 1969 年那天的云。佛罗里达的近景是 2019 年的，那时已有现代的城市和航天中心。
- 发射台只画了火箭、塔和台子，没有画全。
- 落点两公里内是真地形，两米以下的小坑、所有石头是按常见的样子撒上去的，不是当年那几块。
- 真实着陆时灰尘更早、更多，舷窗里几乎看不清地面；这里画淡了，好让你看见脚下。
- 从远处看月亮，坑和山的坡画陡了 2.2 倍，明暗交界的地方才看得清。
- 登月舱外面的金色和黑色按照片画，没有逐块对过。
- 亲手落时，飞船松手会自己站直、慢慢停住横飞，比真的好开。
- 「拆开看」里箱子的大小和位置是大致的，箱子里的颜色只为分清三种燃料。返回舱画的是再入之前的样子，回来时外面烧成了棕色。
- 镜头之间跳过了时间；绕地球、滑行、绕月都加快了。
