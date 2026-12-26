# 一座国际机场是如何运作的？

湾港国际机场、周围城市、航司、飞机涂装、航班号组合、人物和时刻均为虚构。故事只跟踪一次到港到离港的周转。不能据此制定飞行、安保、地勤或放行方案。

## 三条路线

- BY 217 沿 09L 进近、接地、滑行至 A12。相同的飞机接着执飞 BY 218。
- 阿遥从另一架已经停靠 A11 的飞机转机，走过候机厅和 A12 的一座廊桥。这里假设同一行程、国际转国际、行李直挂到目的地。证件、边检、转机安检等手续因路线而异，未在画面中逐一展开。见[樟宜机场中转指南](https://www.changiairport.com/en/fly/transit-guide.html)。
- 黄色箱子进入下层分拣线，识别码对应 BY 218，转弯后由滚道送至拖斗，抵达 A12 后通过装载机进入前货舱。颜色仅供辨认。IATA 第 753 号决议要求会员航空公司在接收、装机、转机交接和交付环节追踪行李。这里合并了多次读码、核对和装载步骤。见[IATA 行李追踪](https://www.iata.org/en/programs/ops-infra/baggage/baggage-tracking/)和[史基浦机场流程介绍](https://www.schiphol.nl/en/you-and-schiphol/the-journey-behind-your-journey-processes-baggage-passengers-cargo/)。
- 旅客 1F 和这只箱子的相对位置为叙事安排。机身开口、地板、机舱内部和货舱位置是剖视示意，货物没有按座位号装载的规则。在本次情景中，航司决定等这只箱子，未建模甩载、改签、调机和下客等替代决策。

## 尺寸和时序

主要参考为 Airbus [A320 Aircraft Characteristics — Airport and Maintenance Planning，2026 年 7 月版](https://mediaassets.airbus.com/pm_38_916_916266-iujedqawwy.pdf?fileName=aca32001-jul-2026-2.pdf#page=232)。可从[空客文档索引](https://www.aircraft.airbus.com/en/customer-care/fleet-wide-care/airport-operations-and-aircraft-characteristics/aircraft-characteristics)查找后续版本。下列页码按 PDF 阅读器从第 1 页起算。

- §2，页 48–49 及 53–54 等。参考长 37.57 m、翼展 35.80 m、高 11.76 m、机身宽约 3.95 m、轴距 12.64 m、主起落架轮距约 7.59 m。机鼻和尾锥端点取 ±18.8 m。机身局部 +X 指向机鼻，+Z 为右舷，Y 为高。示意前左客门 X=13.76 m、门槛高 3.45 m，前右货门 X=10.64 m、门槛高 1.86 m。真实门槛离地高度受载重和重心等影响。座舱按 25 排、每排 6 人布置，排距 0.84 m 是本作选择。
- §3，页 188。手册指定条件下的参考进近速度为 131.5 kt。风向袋提示风向，速度计算中忽略风的影响，取 68 m/s。开场 204 m 航段约 3 s，以 25 s 播放，约放慢 8.3 倍。接地后以连续的简化减速曲线进入弯道。起飞滑跑、机翼挠度、扰流板、缝翼、襟翼、轮组、灯光和烟雾随事件驱动，未解算空气动力、制动和发动机参数。扰流板原理见 [FAA Airplane Flying Handbook，第 16 章](https://www.faa.gov/sites/faa.gov/files/regulations_policies/handbooks_manuals/aviation/airplane_handbook/17_afh_ch16.pdf#page=9)。
- §5，页 229–232。采用单廊桥、150 人、44 分钟的参考过站示例。下机 20 人/分钟，17:02 开始，17:09:30 结束。加油的参考时段为第 10 至 26 分钟。登机 12 人/分钟，150 人用 12.5 分钟，另留 2 分钟就座及 1.5 分钟关门撤桥。本例 17:43 客舱门合拢，17:44 廊桥撤完，后者才是客舱就绪时刻。本作品以该示例为基础重新编排了中转装载、清洁、餐食和推出计划。并行作业的前提是符合相应机型、机场和航司的安全程序。
- 机场采用两条平行的虚构 3,000 m × 45 m 跑道，舷侧标志、滑行道中心线、等待标志和灯光参考 FAA AIM [机场标记](https://www.faa.gov/air_traffic/publications/atpubs/aim_html/chap2_section_3.html)和[机场灯光](https://www.faa.gov/air_traffic/publications/atpubs/aim_html/chap2_section_1.html)。方位、间距、助航设施、路网和标志密度均简化。灯光亮度和光晕为确保小屏幕可见而调整。
- 散装皮带装载机从低端到门槛约 7.69 m，取决于本作的门高和停放点。参考 [TLD NBL](https://www.tld-group.com/products/belt-loaders/nbl/) 的车辆结构和可选臂长、[COBUS Vega](https://www.cobus-industries.com/vega/) 的摆渡车尺度。剪式升降平台、牵引车、三节拖斗、油车、软管和其他作业车辆均为本作虚构车型。铰接角按路径历史估算，前后销在每一帧保持连接。牵引杆前叉绕前轮转向轴随动。简化为主轮沿中线，前轮按轴距与转弯半径求转角和里程。前轮落地后开始滚动，起飞离地时轮速逐渐衰减。

## 延误模型

所有数值都是自 17:00 停稳起的分钟数。可把行李、清洁或加油中的一项推迟 0 至 20 分钟，并独立切换前机影响。只在选中项上加 d，另外两项的 d 取零。下列情景约束由本作设置，详见 model.ts 的 plan、ground、flight 和 minuteAt。

| 里程碑 | 计算 | 基准 |
| --- | --- | --- |
| 可以登机 | max(24 + 清洁延误，25，26 + 加油延误) + 2 | 17:28 |
| 客舱就绪 | 可以登机 + 150/12 + 2 + 1.5 | 17:44 |
| 货舱就绪 | 38 + 行李延误 | 17:38 |
| 推出 | max(46，客舱就绪，货舱就绪) | 17:46 |
| 离地 | max(推出 + 8，54 + 前机影响) | 17:54 |
| 后续航班晚点 | max(0，离地 − 54 − 4) | 0 分钟 |

选中项能被过站余量吸收的时间为 d − (推出 − 46)。同样迟 10 分钟，行李、清洁、加油分别导致推出晚 2、6、8 分钟，后续航班晚 0、2、4 分钟。前机影响取 0 或 3 分钟，按最早离地时刻处理。例如行李晚 10 分钟且前机多占 3 分钟，推出晚 2 分钟，到跑道仅再等 1 分钟，合计离地晚 3 分钟。下一站有 4 分钟余量，假设航程中不再追回时间。

真实放行还要考虑管制许可、配载、故障、尾流间隔和整座机场的排队。这里展示准备、撤轮挡出位和离地的区别，未复现任何机场的实际算法。参考 EUROCONTROL [机场协同决策](https://www.eurocontrol.int/concept/airport-collaborative-decision-making)和[延误的传播](https://www.eurocontrol.int/publication/eurocontrol-data-snapshot-20-recovering-flights-and-increasing-delays)。

## 镜头、交互与素材

屏幕时钟指向这架飞机的故事时间。镜头会跳过滑行和等待，也会切回相同分钟从别的角度看并行作业。各镜头重新分配了播放时间，例如 12.5 分钟登机用约 13 秒概括，约加速 58 倍。画面抽取部分人流、车流与行李作为代表，步频和背景交通按观看节奏设置。后侧服务车道以画面中的 6 米/秒行驶，接近 A12 的摆渡车用 3 秒减速，在距机位中线 38 米处停车让行。这是本场景的动画参数。切换夜景只改变照明，不改变排班。

全部飞机、车辆、人物、建筑、地面、地貌、标志、贴图及声音均在本目录以代码生成。没有复制厂商图表、真实航司涂装或使用外部模型、照片和录音。文字贴图使用系统可用字体，不分发第三方字体文件。Web Audio 程序合成发动机、机坪、传送带和事件声，无独立音乐文件。封面来自本世界实时渲染。代码沿用项目 AGPL-3.0-only，原创内容按仓库 LICENSING.md 处理。引用仅作公开事实、量纲、流程和原理参考，不改变原始资料权利。
