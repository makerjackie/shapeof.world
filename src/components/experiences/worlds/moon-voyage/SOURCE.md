# 去月球，一路扔

阿波罗 11 号于 1969 年 7 月 16 日 13:32:00（世界时）从肯尼迪航天中心 39A 发射台起飞。任务时钟在 102:45:39.9 记下静海着陆，在 195:18:35 记下太平洋溅落。镜头延续到指令舱被三只气囊扶正。下文的时刻均以发射为零点。

## 数据

| 用在哪 | 数 | 来源 |
| --- | --- | --- |
| 每次点火、关机、扔掉的时刻 | 见 `ascent.ts`、`mission.ts` 和 `arrival.ts` | [Apollo by the Numbers](https://www.nasa.gov/wp-content/uploads/2023/04/sp-4029.pdf)（NASA SP-4029） 和 [任务报告](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf) MSC-00171 |
| 各级质量和推进剂 | 全重 2,938 吨，燃料和氧化剂约 2,725 吨，占 93% | SP-4029「Ground Ignition Weights」与推进剂表，阿波罗 11 号一栏，由磅换算 |
| 落海时的返回舱 | 4.93 吨 | SP-4029，10,873 磅 |
| 起飞到入轨的高度和速度 | 分级时 66.7 公里、2.4 公里/秒；停泊轨道约 190 公里 | [SP-4029「Ascent Phase」](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11d_Ascent_Phase.htm) |
| 五台 F-1 启动、最大动压、分离、转身对接和出舱 | 以发射场计时零点为基准 | [NASA 阿波罗 11 号时间表](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11i_Timeline.htm) |
| 发射塔、加注臂、发射平台 | 39A 发射台 | [NASA 阿波罗 11 号新闻资料](https://assets.science.nasa.gov/content/dam/science/psd/solar/2023/09/a/Apollo_11.pdf#page=101) |
| 导流槽和甲板喷水 | 槽侧喷嘴提前 10 秒喷水，甲板 29 个喷嘴在离架后喷水 | [阿波罗 11 号新闻资料](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_PressKit.pdf#page=171) |
| 级间辅助发动机 | 一级 8 台反推，二级 4 台沉底、4 台反推，第三级 2 台沉底 | [阿波罗 11 号新闻资料](https://assets.science.nasa.gov/content/dam/science/psd/solar/2023/09/a/Apollo_11.pdf#page=119) |
| 奔月点火 | 2:44:16 到 2:50:03，之后 10.8 公里/秒 | 新闻资料「Translunar Phase」 |
| 去月球的三天 | 起点、终点的位置和速度 | 任务报告表 7-II；中间的路是自己算的，见下 |
| 绕月刹车 | 75:49:50 到 75:55:48，高度由 86.7 海里降到 60.1 海里 | [NASA 月球轨道阶段](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11g_Lunar_Orbit_Phase.htm) |
| 最后十五公里的高度、速度 | 见 `mission.ts` 的 `descent` | 任务报告第 5 节的图表；[月面日志](https://apollojournals.org/alsj/a11/a11.landing.html)里的报数 |
| 落地后还剩多少燃料 | 够飞约 45 秒 | 任务报告 |
| 对话 | 逐句 | 月面日志；中文是自己译的 |
| 登月舱落地能受多大力 | 往下 3 米/秒，横着 1.2 米/秒，坡 12°，脚印范围内高低差 0.61 米 | [NASA TN D-6850](https://ntrs.nasa.gov/citations/19720018253)。原文里往下最快时不许有横着的速度，这里放宽，两项各算各的；倾斜放宽到 11° |
| 登月舱发动机 | 最大推力 43.9 千牛，可调 | SP-4029 与任务报告 |
| 月面起飞、对接、抛离上升级 | 124:22:00.79、128:03:00、130:09:31.2 | NASA 时间表与 [会合照片](https://science.nasa.gov/resource/eagles-return/) |
| 离月点火与中途修正 | 135:23:42.28 至 135:26:13.69，150:29:57.4 起修正 10 秒 | [任务报告表 7-II](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=117) |
| 抛离服务舱与进入大气 | 194:49:12.7、195:03:05.7，进入界面高度 400,000 英尺 | [任务报告表 7-II、7-VII](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=120) |
| 开伞 | 195:12:06.9 展开两顶减速伞，约 3 公里处展开三顶主伞 | [再入和溅落飞行日志](https://www.apollojournals.org/afj/ap11fj/27day9-entry.html) |
| 太平洋回收 | 溅落时舱顶朝下，7 分 40 秒后翻正 | 任务报告第 13 章及 [NASA 回收记录](https://www.nasa.gov/history/50-years-ago-hornet-3-the-recovery-of-apollo-11/) |
| 月面重力 | 1.625 米/秒² | |
| 一罐可乐里可乐占多少 | 约 94% | Don Pettit，The Tyranny of the Rocket Equation，NASA，2012 |
| 海底捞起的发动机部件 | 2013 年，约 4,300 米深 | [NBC News](https://www.nbcnews.com/science/space/amazons-jeff-bezos-confirms-we-got-apollo-11-rocket-engine-f6C10687337)；[打捞队 2013 年 7 月 19 日的记录](https://www.bezosexpeditions.com/updates.html)（2026-12-29 查阅）以编号 2044 确认了阿波罗 11 号第 5 台发动机的推力室 |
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
| `path.json` | 地球和月球之间的去程、回程与天体位置 | 由任务报告的起止条件计算 | `tools/fly_path.py` |

`v1/` 在 `public/assets/moon-voyage/v1/`，不进 git。地球昼夜图、月面全图和星表用的是站里已有的文件，来源见太阳系那一页。土星五号、指令舱、服务舱、发射台、宇航员都是代码画的。各段的长度和直径按 NASA 公布的数字，细部是示意。

高清地图请求失败或超过 1.8 秒，浏览器尝试使用太阳系已有的 `v2/earth-1k.webp`、`v2/earth-clouds-1k.webp`、`v2/moon-1k.webp`。两档均不可用时保留带光照的球体，高清请求成功后恢复细节。轨道近景可省去局部叠图，着陆地形的三个高度文件与登月舱模型必须载入成功。

## 声音

- `launch.mp3` 和 `landing.mp3` 保留原有的 NASA 录音，常速时按演示时钟定位。手动软着陆后接入原录音的接触报告。
- `art/ascent.mp3`、`cabin.mp3`、`engine.mp3` 和 `hardware.mp3` 是用 OpenAI Sound 为本页生成的模拟音效。前三段经裁剪、均衡和首尾交叉淡化。发动机振动混合了滤过的低频轰鸣和机械泵声。最后一个文件包含十个短声，位置见 `soundscape.ts`。均为 48 kHz、96 kbps MP3。
- 点火时听到发射场声响。上升后，视听角度逐渐转入舱内。太空中的喷气、分离和对接，听感按机体传振设计。设备声、无线电噪声及音量变化用于表现任务阶段，未模拟真实声压。拆解声是交互提示。
- `return-sound.ts` 根据再入阶段的气压和速度控制舱内气流与机体振动。开伞、溅落、海浪及机械卡扣用 OpenAI Sound 拟音。太空中的声音保持舱内视角，再入无线电中断时保留气流和舱体声。
- 首次操作后按场景加载。声音沿用全站的静音偏好，独占此页的声音通道。切换到后台、暂停和等待场景加载时停止，恢复后从当前时刻继续。

## 实时重建

浏览器按当前任务时刻生成画面。拖动进度条时，火箭、摆臂、分离件和烟团按同一个时钟重新定位。任务画面不依赖视频文件。封面截自网页。

- 计时零点前 6.4 秒，中央 F-1 首先启动，外围两对随后点燃。推力上升时火箭仍由四个支臂锁住。计时零点后约 0.3 秒支臂放开，约 13.2 秒开始滚转和转弯。
- [NASA 发射日照片](https://www.nasa.gov/wp-content/uploads/static/history/ap11ann/kippsphotos/apollo.html) 中的 S69-38660、S69-39525、S69-39961、S69-39526 用于核对塔架、箭体比例、起飞和越塔视角。塔顶机位和默认机位共用五台发动机、两侧导流烟柱、甲板飞溅与碎冰。越塔后复用同一片云和相机姿态。
- 一级在 162.3 秒分离。二级发动机先点火，192.3 秒才抛掉级间环，197.9 秒抛逃逸塔。549 秒二级连同锥形连接段脱离，552.2 秒第三级点火。
- 奔月加速后，指令舱和服务舱离开第三级。四片适配器舱板飞散，飞船转身对接并拉出登月舱。任务约 100 小时 12 分钟时，鹰号在月球轨道上与哥伦比亚号分离。
- 登月舱上升级从留在静海的下降级上起飞。分离过程使用同一模型的两组网格。隔热材料碎片沿抛物线飞出，外观参照 [阿波罗月面日志的隔热层分析](https://history.nasa.gov/wp-content/uploads/static/history/alsj/WOTM/WOTM-A15BlanketFlight.html)。随后完成会合、对接、抛离上升级、离月点火和回程修正。
- 服务舱分离后，镜头跟随指令舱转向再入姿态。防热盾烧蚀、等离子体、舱顶护盖、减速伞、引导伞、主伞、海水和翻正气囊均由程序绘制。三顶主伞先收口，再展开。
- 从倒数到指令舱扶正，演示共 5 分 07 秒，画面上的任务时钟显示对应的真实任务时刻。各段压缩倍率不同。¼ 倍速只减慢演示，保留字幕，暂时停播原声对话。暂停后可拖动时间和转动镜头。在画布上可以按左右键移动一秒，按住 Shift 每次移动 1/30 秒。

## 算出来的

- 去程和回程均使用地球引力及其 J2 项、月球和太阳引力。用四阶龙格–库塔法推进，再微调初速度，使飞船在报告时刻抵达目标位置。网页在采样点间用位置和速度做三次 Hermite 插值。
- 安装 NumPy 后，在本目录运行 `python3 tools/fly_path.py /tmp/moon-path.json` 重新生成航迹。回程在十秒修正的中点施加一次等效速度改变量。计算值 5.26 英尺/秒，报告为 4.8 英尺/秒。位置数据保留至 0.01 度，简化模型未完全还原修正量。
- 用报告中的其他读数交叉检查。服务舱分离高度算得 1,778.51 海里，报告为 1,778.3 海里。再入速度算得 36,194.25 英尺/秒，报告为 36,194.4 英尺/秒。再入角算得 −6.486°，报告为 −6.48°。
- 太阳、地球、月球的方向按 1969 年 7 月的日期算，所以奔月时正好日出，进月影时正好日食，落月时太阳高 10.6°。
- 进入绕月段后，速度相对月球显示。刹车期间在公布的高度、速度端点间插值，关机后以近月点 60 海里、远月点 169.7 海里的椭圆估算地出时的高度和速度。后续近圆轨道取平均高度 111 公里。
- 地球和月球一样大小比例，大气的颜色按空气散射算，海面反光按太阳的真实方向。
- 从下降途中接手时，沿用该时刻的估算位置、姿态、下降速度和水平速度。燃料从落地时尚可悬停约 45 秒反推。直接进入练习时用固定的 165 米起始状态。每秒执行 120 个物理步，手机和桌面使用同一份碰撞地形。
- 脚下的坡、石头和小坑决定圆圈的红绿。自动着陆在约 28 米以下预估落点，遇到障碍会尝试用摇杆和推力挪到附近的平地。演示和手动操作共用飞行动力学、燃料和接触限制。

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
- 「拆开看」里箱子的大小和位置是大致的，箱子里的颜色只为分清煤油、液氢和液氧。返回舱画的是再入之前的样子，回来时外面烧成了棕色。
- 月轨近旁的姿态、交会相对运动、点火喷流和抛离方向是示意。对接后仪表开始计入指令舱和服务舱的质量，所以总数会上升。
- 任务报告记载再入时遥测记录器没有工作。进入大气后的升力跳跃段按关键读数近似，并无逐秒高度实测值。主伞展开时刻约取 195:13:20，收口阶段约 10 秒。再入颜色参考机组描述，地平线微光参考 [NASA 气辉照片](https://science.nasa.gov/earth/earth-observatory/airglow-over-the-indian-ocean-147367/)。海浪和天气供示意。
- 各镜头间省略了部分时间，绕地球、滑行和绕月都加快了。

## 逐帧核对与重飞

- 发射台与第一级分离前后各有一段任务时间和镜头时间等速的区间。每格 1/30 秒，只在区间内逐格移动。沿用 [NASA SP-4029 任务时序](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11i_Timeline.htm) 的 162.30 秒分离事件。模型在指令帧扣去一级，读数约从 832 吨到 660 吨，随后才看得出缝隙。两帧读数有取整，不能据此反推残余推进剂量。
- 喷口收束、接缝、压紧臂及摆臂邻接关系参考 [Apollo 11 Press Kit](https://assets.science.nasa.gov/content/dam/science/psd/solar/2023/09/a/Apollo_11.pdf#page=113) 和上列发射照片。喷流、反射光与蒸汽强调时序和介质变化，局部构件为辨识而简化，未按工程图复刻。地面收音、舱内声和教学声沿用本作音源及时间轴，未加太空外部传声。
- 飞行沿用 lander.ts 的 120 Hz 积分、地形碰撞、燃料消耗与判据。每 12 步存一次独立状态，另存触地瞬间，保留至多约 24 秒。试飞只在副本上验证开启辅助且无额外输入能否落稳。先试触地前约 8 秒，再每隔 2 秒向前找。若没有验证成功的时刻，只能从接管点重飞，不能据此断言所有控制都无解。
- 手动提示沿用原来的减速距离估计，按 0.95 米/秒² 换算。提示在下降速度接近 0.5 米/秒时松开推力，给发动机响应留余地。这是教学建议，依实际姿态、反应延迟和地形而变。
- 同一段重飞保持起点不变，恢复姿态、速度、剩余燃料、模拟时间、控制器与辅助目标，释放上次的真实按键和手指。细线只画上一趟，未参与飞行。距离为月面局部切平面上的落点间距，速度为接触瞬间，燃料为剩余量。教学辅助使用已知地形，允许随时关闭。分享只带有限的当前状态，无轨迹或录音。
- 新增结构、对照轨迹和控件均为本项目程序绘制，未引入其他媒体或依赖。任务录音和地形的原始出处及使用说明见上。

## 声音来源

本轮新增的拟音和环境声音由 OpenAI Sound 生成。生成提示词和剪辑区间见 [声音清单](../../../../../scripts/sound/prompts.json) 中的 `moon-voyage`。成品随站点及离线应用提供，按仓库 `LICENSING.md` 的原创内容条款使用。
