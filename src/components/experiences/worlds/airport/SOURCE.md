# 一座国际机场是如何运作的？

湾港国际机场、周围城市、航司、飞机涂装、航班号组合、人物和时刻均为虚构。故事只跟着一只黄箱子，从值机柜台到飞机货舱，共七步。不能据此制定飞行、安保、地勤或放行方案。

## 一只箱子

- 黄箱子在柜台称重，穿过胶帘下到底层分拣线。识别码对应 A12 的那一班，转弯后由滚道送到拖斗，到机位后用皮带装载机送进前货舱。颜色仅供辨认，重量 18.4 kg 为示意。
- 柜台靠着停机坪的落地窗，这是为了把箱子和飞机放进同一个画面。真实机场的值机大厅通常在另一侧。柜台提前多久关由各航空公司规定，本作不给具体数字。
- IATA 第 753 号决议要求会员航空公司在接收、装机、中转交接和交付环节追踪行李。这里合并了多次读码、核对和装载步骤，也略去安检。见[IATA 行李追踪](https://www.iata.org/en/programs/ops-infra/baggage/baggage-tracking/)和[史基浦机场流程介绍](https://www.schiphol.nl/en/you-and-schiphol/the-journey-behind-your-journey-processes-baggage-passengers-cargo/)。
- 机身开口、地板、机舱内部和货舱位置是剖视示意。本次情景中航司决定等这一车行李，未建模甩载、改签、调机和下客等替代决策。

## 尺寸和时序

主要参考为 Airbus [A320 Aircraft Characteristics — Airport and Maintenance Planning，2026 年 7 月版](https://mediaassets.airbus.com/pm_38_916_916266-iujedqawwy.pdf?fileName=aca32001-jul-2026-2.pdf#page=232)。可从[空客文档索引](https://www.aircraft.airbus.com/en/customer-care/fleet-wide-care/airport-operations-and-aircraft-characteristics/aircraft-characteristics)查找后续版本。下列页码按 PDF 阅读器从第 1 页起算。

- §2，页 48–49 及 53–54 等。参考长 37.57 m、翼展 35.80 m、高 11.76 m、机身宽约 3.95 m、轴距 12.64 m、主起落架轮距约 7.59 m。机鼻和尾锥端点取 ±18.8 m。机身局部 +X 指向机鼻，+Z 为右舷，Y 为高。示意前左客门 X=13.76 m、门槛高 3.45 m，前右货门 X=10.64 m、门槛高 1.86 m。真实门槛离地高度受载重和重心等影响。座舱按 25 排、每排 6 人布置，排距 0.84 m 是本作选择。
- §3，页 188。手册指定条件下的参考进近速度为 131.5 kt。风向袋提示风向，速度计算中忽略风的影响，只用于标定跑道场景。起飞滑跑、机翼挠度、扰流板、缝翼、襟翼、轮组、灯光和烟雾随事件驱动，未解算空气动力、制动和发动机参数。扰流板原理见 [FAA Airplane Flying Handbook，第 16 章](https://www.faa.gov/sites/faa.gov/files/regulations_policies/handbooks_manuals/aviation/airplane_handbook/17_afh_ch16.pdf#page=9)。
- §5，页 229–232。采用单廊桥、150 人、44 分钟的参考过站示例。下机 20 人/分钟，17:02 开始，17:09:30 结束。加油的参考时段为第 10 至 26 分钟。登机 12 人/分钟，150 人用 12.5 分钟，另留 2 分钟就座及 1.5 分钟关门撤桥。本例 17:43 客舱门合拢，17:44 廊桥撤完，后者才是客舱就绪时刻。本作品以该示例为基础重新编排了中转装载、清洁、餐食和推出计划。并行作业的前提是符合相应机型、机场和航司的安全程序。
- 机场采用两条平行的虚构 3,000 m × 45 m 跑道，舷侧标志、滑行道中心线、等待标志和灯光参考 FAA AIM [机场标记](https://www.faa.gov/air_traffic/publications/atpubs/aim_html/chap2_section_3.html)和[机场灯光](https://www.faa.gov/air_traffic/publications/atpubs/aim_html/chap2_section_1.html)。方位、间距、助航设施、路网和标志密度均简化。灯光亮度和光晕为确保小屏幕可见而调整。
- 散装皮带装载机从低端到门槛约 7.69 m，取决于本作的门高和停放点。参考 [TLD NBL](https://www.tld-group.com/products/belt-loaders/nbl/) 的车辆结构和可选臂长、[COBUS Vega](https://www.cobus-industries.com/vega/) 的摆渡车尺度。剪式升降平台、牵引车、三节拖斗、油车、软管和其他作业车辆均为本作虚构车型。铰接角按路径历史估算，前后销在每一帧保持连接。牵引杆前叉绕前轮转向轴随动。简化为主轮沿中线，前轮按轴距与转弯半径求转角和里程。前轮落地后开始滚动，起飞离地时轮速逐渐衰减。

## 延误模型

所有数值都是自 17:00 停稳起的分钟数。可以按住行李车或加油车，最多 20 分钟，一次只按一样。按住多久，就晚多久，另一样的 d 取零。下列情景约束由本作设置，详见 model.ts 的 plan、ground、flight 和 minuteAt。

| 里程碑 | 计算 | 基准 |
| --- | --- | --- |
| 可以登机 | max(24，25，26 + 加油延误) + 2 | 17:28 |
| 客舱就绪 | 可以登机 + 150/12 + 2 + 1.5 | 17:44 |
| 货舱就绪 | 38 + 行李延误 | 17:38 |
| 推出 | max(46，客舱就绪，货舱就绪) | 17:46 |
| 离地 | 推出 + 8 | 17:54 |
| 后续航班晚点 | max(0，离地 − 54 − 4) | 0 分钟 |

同样晚 10 分钟，行李让推出晚 2 分钟，加油让推出晚 8 分钟，后续航班分别晚 0 和 4 分钟。下一站有 4 分钟余量，假设航程中不再追回时间。地上的白色轮廓是准点那架飞机，17:46 开始后退，和真飞机用同一条路线。

“加完油才登机”是这一班的排法，不是普遍规定。带旅客加油需要有受过训练的人在固定位置看护等条件，见 [英国民航局 AMC1 CAT.OP.MPA.195](https://regulatorylibrary.caa.co.uk/965-2012/Content/AMC%20GM%202/AMC1%20CAT%20OP%20MPA%20195%20Refuelling.htm)。

太阳从 17:00 的约 14 度降到 18:15 的约 2.5 度，每 6 分钟约 1 度，接近中纬度春季傍晚的下降速度。方位为构图选择。灯在 17:50 以后逐渐亮起。

真实放行还要考虑管制许可、配载、故障、尾流间隔和整座机场的排队。这里展示准备、撤轮挡出位和离地的区别，未复现任何机场的实际算法。参考 EUROCONTROL [机场协同决策](https://www.eurocontrol.int/concept/airport-collaborative-decision-making)和[延误的传播](https://www.eurocontrol.int/publication/eurocontrol-data-snapshot-20-recovering-flights-and-increasing-delays)。

## 镜头、交互与素材

屏幕时钟指向这架飞机的故事时间。镜头会跳过滑行和等待，也会切回相同分钟从别的角度看并行作业。各镜头重新分配了播放时间，按住和等待的两步里，车在路上时每秒约 0.1 至 0.4 分钟，没人按住过时走得更慢，好让人来得及伸手，其余时间每秒 2 至 3 分钟。画面抽取部分人流、车流与行李作为代表，步频和背景交通按观看节奏设置。后侧服务车道以画面中的 6 米/秒行驶，推出时，接近 A12 的车用 3 秒减速，在距机位中线 38 米处停车让行。这是本场景的动画参数。切换夜景只改变照明，不改变排班。

全部飞机、车辆、人物、建筑、地面、地貌、标志及贴图均在本目录以代码生成。没有复制厂商图表、真实航司涂装或使用外部模型、照片和录音。文字贴图使用系统可用字体，不分发第三方字体文件。Web Audio 程序合成发动机、机坪、传送带和事件声，无独立音乐文件。封面来自本世界实时渲染。代码沿用项目 AGPL-3.0-only，原创内容按仓库 LICENSING.md 处理。引用仅作公开事实、量纲、流程和原理参考，不改变原始资料权利。

## 声音来源

本轮新增的拟音和环境声音由 OpenAI Sound 生成。生成提示词和剪辑区间见 [声音清单](../../../../../scripts/sound/prompts.json) 中的 `airport`。成品随站点及离线应用提供，按仓库 `LICENSING.md` 的原创内容条款使用。
