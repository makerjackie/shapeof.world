# 去月球，一路扔

原型：阿波罗 11 号，1969 年 7 月 16 日 13:32:00（世界时）从肯尼迪航天中心 39A 发射台起飞，出发后 102 小时 45 分 40 秒落在静海。飞船位置、太阳、地球和月球的方向都按这条任务时钟走。

## 数据

| 用在哪 | 数 | 来源 |
| --- | --- | --- |
| 每次点火、关机、扔掉的时刻 | 见 `ascent.ts` 和 `mission.ts` | [Apollo by the Numbers](https://www.nasa.gov/wp-content/uploads/2023/04/sp-4029.pdf)（NASA SP-4029）；[任务报告](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf) MSC-00171 |
| 各级重量和燃料 | 全重 2,938 吨，燃料 2,725 吨，占 93% | SP-4029「Ground Ignition Weights」与推进剂表，阿波罗 11 号一栏，由磅换算 |
| 落海时的返回舱 | 4.93 吨 | SP-4029，10,873 磅 |
| 起飞到入轨的高度和速度 | 分级时 66.7 公里、2.4 公里/秒；停泊轨道约 190 公里 | [SP-4029「Ascent Phase」](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11d_Ascent_Phase.htm) |
| 五台 F-1 启动、最大动压、分离、转身对接和出舱 | 以发射场计时零点为基准 | [NASA 阿波罗 11 号时间表](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11i_Timeline.htm) |
| 发射塔、加注臂、发射平台 | 39A 发射台 | [NASA 阿波罗 11 号新闻资料](https://assets.science.nasa.gov/content/dam/science/psd/solar/2023/09/a/Apollo_11.pdf#page=101) |
| 奔月点火 | 2:44:16 到 2:50:03，之后 10.8 公里/秒 | 同上「Translunar Phase」 |
| 去月球的三天 | 起点、终点的位置和速度 | 任务报告表 7-II；中间的路是自己算的，见下 |
| 绕月刹车 | 75:49:50 到 75:55:48，高度由 86.7 海里降到 60.1 海里 | [NASA 月球轨道阶段](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11g_Lunar_Orbit_Phase.htm) |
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

下表列出历史录音、模型和地形等资料。使用 NASA 公开素材不代表 NASA 认可本站。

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

## 声音

- `launch.mp3` 和 `landing.mp3` 保留原有的 NASA 录音，常速时按演示时钟定位。手动软着陆后接入原录音的接触报告。
- `art/ascent.mp3`、`cabin.mp3`、`engine.mp3` 和 `hardware.mp3` 是用 OpenAI Sound 为本页生成的模拟音效。前三段经裁剪、均衡和首尾交叉淡化。发动机振动混合了滤过的低频轰鸣和机械泵声。最后一个文件包含十个短声，位置见 `soundscape.ts`。均为 48 kHz、96 kbps MP3。
- 点火时听到发射场声响。上升后，视听角度逐渐转入舱内。太空中的喷气、分离和对接，听感按机体传振设计。设备声、无线电噪声及音量变化用于表现任务阶段，未模拟真实声压。拆解声是交互提示。
- 首次操作后按场景加载。声音沿用全站的静音偏好，独占此页的声音通道。切换到后台、暂停和等待场景加载时停止，恢复后从当前时刻继续。

## 实时重建

浏览器按当前任务时刻生成画面。拖动进度条时，火箭、摆臂、分离件和烟团按同一个时钟重新定位。任务画面不依赖视频文件。封面截自网页。

- 计时零点前 6.4 秒，中央 F-1 首先启动，外围两对随后点燃。推力上升时火箭仍由四个支臂锁住。计时零点后约 0.3 秒支臂放开，约 13.2 秒开始滚转和转弯。
- 一级在 162.3 秒分离。二级发动机先点火，192.3 秒才抛掉级间环，197.9 秒抛逃逸塔。549 秒二级连同锥形连接段脱离，552.2 秒第三级点火。
- 奔月加速后，指令舱和服务舱离开第三级。四片适配器舱板飞散，飞船转身对接并拉出登月舱。任务约 100 小时 12 分钟时，鹰号在月球轨道上与哥伦比亚号分离。
- 全程演示约 3 分 37 秒，画面上的任务时钟显示对应的真实任务时刻。各段压缩倍率不同。¼ 倍速只减慢演示，保留字幕，暂时停播原声对话。暂停后可拖动时间和转动镜头。在画布上可以按左右键移动一秒，按住 Shift 每次移动 1/30 秒。

## 算出来的

- 去月球的路：从任务报告的起点出发，算上地球（连同它的扁）、月球和太阳的引力，微调初速，让飞船在报告的时刻到报告的地方。地球越来越小、月亮越来越大，大小都是真的。
- 太阳、地球、月球的方向按 1969 年 7 月的日期算，所以奔月时正好日出，进月影时正好日食，落月时太阳高 10.6°。
- 进入绕月段后，速度相对月球显示。刹车期间在公布的高度、速度端点间插值，关机后以近月点 60 海里、远月点 169.7 海里的椭圆估算地出时的高度和速度。后续近圆轨道取平均高度 111 公里。
- 地球和月球一样大小比例，大气的颜色按空气散射算，海面反光按太阳的真实方向。
- 亲手落：重量、推力、烧掉的燃料都按登月舱的数字一步步算。接手的地方是阿姆斯特朗接手的高度和速度。
- 能不能落：脚下的坡、石头、画出来的小坑，都算进圈的红绿。

## 示意

- 上升段用任务报告的关键时刻、高度和速度插值。飞行姿态、发动机起动的组间延迟、分离后各部件的相对速度和翻滚角度是示意。上升初期显示相对地面的速度，入轨后用地心惯性系速度。
- 尾焰、热浪、排气、结冰碎片和分离喷气由着色器和粒子生成。可见的跨声速凝结云取决于实际空气湿度。这里只演示形成条件，未做流体力学求解。
- 云是 2002 年发布的合成图，不是 1969 年那天的云。佛罗里达的近景是 2019 年的，那时已有现代的城市和航天中心。
- 参考 [NASA 发射日照片](https://www.nasa.gov/history/50-years-ago-the-journey-to-the-moon-begins/)，39A 发射台重建了发射平台、塔架、摆臂、压紧臂、尾部服务塔和部分管线。远处的海岸、道路、建筑和储罐位置做了简化。
- 落点周围约 2 公里用实测地形。小于两米的坑和散落的月岩由程序生成，位置仅作示意。月岩按地形网格贴地并沿太阳方向投影。手机和桌面保留相同的着陆障碍，手机少画部分碎石。
- 真实着陆时灰尘更早、更多，舷窗里几乎看不清地面；这里画淡了，好让你看见脚下。
- 从远处看月亮，坑和山的坡画陡了 2.2 倍，明暗交界的地方才看得清。
- 登月舱使用 NASA 简化模型，用代码补上前窗、舱门、对接通道和隔热层。外观参考 [AS11-40-5927](https://eol.jsc.nasa.gov/SearchPhotos/photo.pl?frame=5927&mission=AS11&roll=40)，未逐块匹配隔热毯。
- 亲手落时，飞船松手会自己站直、慢慢停住横飞，比真的好开。
- 「拆开看」里箱子的大小和位置是大致的，箱子里的颜色只为分清三种燃料。返回舱画的是再入之前的样子，回来时外面烧成了棕色。
- 镜头之间跳过了时间；绕地球、滑行、绕月都加快了。
