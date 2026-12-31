# 闪电怎么找到地面 · 事实、取值和素材

以下链接均于 2026-12-31（北京时间）查阅。只引用事实和计算方法，未复用图、视频、文字段落或代码。数字来自不同观测的统计，不能把典型步长、典型间隔相除当作同一次放电的速度。

## 镜头跟的是哪种闪电

- 多数闪电留在云中。能到地面的闪电里，最常见的是向下发展的负地闪。高塔也可能触发向上的闪电。参见 [NOAA NSSL，Lightning Types](https://www.nssl.noaa.gov/education/svrwx101/lightning/types/)。
- 在这个例子里，负先导向下发展，把负电荷带向地面。临近地面，局部电场增强，多支向上的正先导可以同时出现。两端连通后，回击波沿先导通道向云中传播。说“亮的那一下向上”指强发光区的传播方向，不能把它当作负电荷运动的方向。参见 [NOAA NWS，Negative Flash](https://www.weather.gov/safety/lightning-science-negative-charged-flash)。
- 连接位置一般在物体上方。高速摄影能分辨连接区内向两端发展的波，主回击在较长的下行先导通道中向上传播。这里保留向下方短支扩展的亮光，镜头跟随向上的亮锋。参见 [Tran 与 Rakov，2017，Scientific Reports 7, 15761](https://doi.org/10.1038/s41598-017-14842-7) 和[开放全文](https://par.nsf.gov/servlets/purl/10057666)。

## 时间、尺寸与量级

Rakov 与 Uman 的 [Lightning: Physics and Effects，2003，第 1 章表 1.1](https://assets.cambridge.org/97805210/35415/excerpt/9780521035415_excerpt.pdf) 给的是负地闪典型值。下表另列观测离散度，示例不代表物理上下限。

| 量 | 观测、出处与取法 |
| --- | --- |
| 梯级先导 | 表 1.1 给约 50 m 一步，步间 20–50 μs，平均约 2 × 10⁵ m/s，总历时约 35 ms。[NWS Melbourne](https://www.weather.gov/mlb/what_is_lightning) 描述一步在约 1 μs 内亮起，两步间停约 50 μs。 |
| 高速影像中的短步 | [Syssoev 等，2020，表 1](https://agupubs.onlinelibrary.wiley.com/doi/full/10.1029/2019JD031360) 汇集不同观测。澳大利亚一组步长 7.9–19.8 m，间隔 5–50 μs，速度 4.5–11.2 × 10⁵ m/s。佛罗里达一组 4.8–7.1 m、12.2–40 μs、2.7–6.2 × 10⁵ m/s。这里画的是云底以下的一小段，采用短步。 |
| 从地面向上 | 上述 Tran 与 Rakov 的 4 次观测中，连接先导长约 11–25 m，速度约 1.8–6 × 10⁵ m/s，在下行先导到达离地约百米以内后发生。初始共同流光区约 30–40 m 是其中两例，最后接通过程可达 2.4–3.7 × 10⁶ m/s。另见 [Saba 等，2023，避雷针实拍](https://agupubs.onlinelibrary.wiley.com/doi/full/10.1029/2022JD038082)，多个上行先导可同时竞争。起始高度和相遇高度不能当作固定触发距离。 |
| 回击电流 | 表 1.1 首击峰值约 30 kA，后续约 10–15 kA。[ITU-T K.67（2015）表 2](https://www.itu.int/rec/dologin_pub.asp?id=T-REC-K.67-201512-I%21%21PDF-E&lang=e&type=items) 给出负闪峰值超越概率 95%、50%、5% 三档，首击 14、31、69 kA，后续 5.2、12、29 kA。图像明暗未按电流定标。 |
| 回击速度 | 表 1.1 为 1–2 × 10⁸ m/s。演示取 1 × 10⁸ m/s，即 100 m/μs 或十万 km/s。除以 [NIST 的真空光速 299,792,458 m/s](https://physics.nist.gov/cuu/Constants/Value/c.html) 得 0.334，画同一时间内的两段路程。 |
| 热与粗细 | 表 1.1 给出约 30,000 K，折合 29,727 °C，通道半径约 1–2 cm，故直径约 2–4 cm。不包括电晕和光晕。[七次回击的光谱分析](https://doi.org/10.1029/2018JD028620) 得平均通道温度 21,370–26,500 K，不能把峰值当全程温度。 |
| 对照物 | [NASA，Sun Facts](https://science.nasa.gov/sun/facts/) 给光球层约 5,500 °C。按开尔文算 30,000 ÷ (5,500 + 273.15) ≈ 5.2。[中国人民银行，2019 年版人民币](https://www.pbc.gov.cn/rmyh/2019rmb/RMB2019.pdf) 列一元硬币直径 22.25 mm，图中与 24 mm 的一个示例横截面同尺。 |
| 一次闪电的多次回击 | 表 1.1 常见总数 3–5 次，含首击，典型间隔 60 ms，总长约 200–300 ms，也有单次。多回击可换落点，见 [Rakov，CIGRE TB 549 述评](https://www.acofi.edu.co/womel/wp-content/uploads/2016/04/Vladimir-Rakov.pdf)。[瑞士气象局所载探测综述，第 18 页](https://www.meteoswiss.admin.ch/dam/jcr%3A84878437-7254-4d9f-bf9a-bf85c1b3634c/Status_of_lightning_detection_Performance_and_limitation_of_existing_systems_en.pdf#page=18) 所引观测中，间隔几何均值 60–65 ms，第 5 百分位约 13–16 ms，第 95 百分位约 226–270 ms。 |

## 哪些是模型选择

- 生长依据 [Niemeyer、Pietronero 与 Wiesmann，1984，Phys. Rev. Lett. 52, 1033](https://doi.org/10.1103/PhysRevLett.52.1033) 的介质击穿模型（DBM）。参照 [Kim 与 Lin，2007，Fast Animation of Lightning](https://www.tkim.graphics/FAST_LIGHTNING/lightning_tvcg_2007.pdf) 所述格点方法。独立实现，采用有方向约束的二维近似。
- 每轮在空气域用逐次超松弛迭代更新拉普拉斯场，负通道电位设 0，地面、地物及上行支设 1。候选键权重与局部电场强度的平方成正比，即 `(|Δφ| / Δs)²`，另乘方向连续性权重。只能在活跃端点前方三邻点生长。分支、停步和中止由场强与带种子的随机数共同决定。上行支的起始阈值与推进频率是示意参数。
- 只取进入村庄上空的例子。高空算完后平移整棵通道，使领先端在村中心左右 16 m 内进入近场，未预定落点。首例取种子 210，换路或再次放电会换种子，挪动物体只重算最后 104 m。淡线表示同一摆法最近最多三次已接通的路径，不是概率分布。
- 高空从 1,112 m 到 104 m，84 个垂直步，每步竖直 12 m，带斜向的实际长度约 12–17 m。每步间隔 32–50 μs，最后 1 μs 推进，放慢 1,000 倍。近场网格 2 m，下行每 3 格合显为一级，每格 5.2–7.7 μs。间隙小于 20 m 或迫近地表时切换到末段相接，常规情况两侧各取 3 m/μs，放慢 8,000 倍。最后从接点按主路折线的累计长度除以 100 m/μs 计算回击传播时间，放慢 16 万倍。倍速指自动走时，不计镜头起落、暂停和手动拖动。
- 先导、物体和地表被简化为电极。当先导低至 16 m、裸地比候选上行端都近时，保留落在裸地上的可能。没有三维空间电荷、极性演变、雷电冲击阻抗或建筑防护计算。演示无法给出真实地点的概率、安全距离或防雷设计建议。
- 华北平原夏夜是虚构场景。水塔含顶针 18 m，屋脊 6 m，树高可调 8–28 m，针高 4–24 m，屋顶另加屋脊高度，人高 1.72 m，伞尖高 2.12 m，计算取伞尖。这些均是造景值。画面放大近地、人物和针，压缩高空距离与画面两侧超出地物的范围，光道加粗并加微小曲折。图里的雨、散射、光晕、反射和影子是视觉近似，阴影主光以接点之上沿通道 12 m 的位置为参照，投影到村子后方 4.5 m、高 21–37 m 处。云底、墙面、床单、树和路面分别响应。光退后暗部约 2.9 s 恢复，模拟适应感，不是人眼实测曲线。
- 光敏保护参照 [W3C WCAG 2.2，Three Flashes or Below Threshold](https://www.w3.org/WAI/WCAG22/Understanding/three-flashes-or-below-threshold.html)。首屏预告缓慢闪光，自动演示一秒中的四次回击，时间带放慢 7 倍，减少动态时放慢 24 倍。相邻亮起至少相隔 1.064 s（减少动态时 3.648 s）。手动跳转和重放也共用亮度变化上限，整幅主光从 0 到 1 的单程至少 0.45 s，减少动态时至少 1.45 s。慢亮慢暗，取消云内漂移和镜头推近。未做光敏安全认证。

## 从冰粒到雷声

- [NOAA NSSL，Lightning FAQ](https://www.nssl.noaa.gov/education/svrwx101/lightning/faq/) 与 [NWS JetStream，How Lightning Is Created](https://www.weather.gov/source/zhu/ZHU_Training_Page/lightning_stuff/lightning2/lightning.html) 说明过冷水滴、霰和小冰晶共存时，一次碰撞能转移电荷。轻的冰晶随上升气流上行，较重的霰相对下落。极性受温度、含水量等条件影响，这里取上正下负的常见情形。画面颜色表示电荷符号，21 对碰撞轨迹、背景粒子和累积速度仅做示意，省略下部小正电区等细节。
- 地面感应出异号电荷。强电场可能让头发竖起，见 [NWS Flagstaff](https://www.weather.gov/fgz/Lightning)。头发和草叶的弯曲程度夸张，不能等这些现象出现才避险。
- 第五步的一秒是观察窗，四次亮起取 53、205、408、636 ms，间隔 152、203、228 ms。为便于逐次辨认，选用上表分布中较长的间隔，额外拉宽亮度包络，不代表一次回击持续几百毫秒。第一、二、四次用同一路径。第三次保留上段，从第 40 个高空网格步末开始接入独立生长的下段，平移使接头连续，向下逐步消去偏移。这是换路示例，未求解残余电离或多次回击概率。
- 第三步若算到伞尖，镜头在向下探到约 32 m 或该段进度 79% 时（取早者）停止。后续引向避险，绝不播放人被击中的场面。停止距离只给画面留白，不是安全阈值。第五步没有行人，若另算的那支本会接到行人，则去掉该候选重算，绝不改写第三步的试验结果。
- [俄亥俄州立大学物理讲义，第 13 页](https://www.asc.ohio-state.edu/humanic.1/p1200_lecture24.pdf#page=13) 与 [Lehman College 所载物理教材，第 83 页](https://www.lehman.edu/faculty/anchordoqui/SJ3.pdf#page=83) 给出 20 °C 静止空气约 343 m/s。三秒对应 1,029 m，一公里需约 2.92 s。按 [NWS 雷声说明](https://www.weather.gov/safety/lightning-science-thunder) 与 [NSSL](https://www.nssl.noaa.gov/education/svrwx101/lightning/)，越近越像爆裂声，远处听到延绵的滚雷。计时只能粗估到最近可闻一段的距离，不是落点定位。
- 听者在原点。以接地处为基准，转动本次三维折线的方位，并在高处用同一折线的几何形状生成一段侧向云内延伸。地图与声源使用同一组顶点。图中河流和灯火来自虚构的 7.68 km 见方平原。为显示高度，俯视时向斜上方投影高空部分。白环示意最早可达段发出声球与地面的交线。第一声按听者到所有线段的最短距离除以声速。忽略光行时、放电先后差、温湿度梯度与风。
- 声压合成参考 [Johnson，2013，新墨西哥矿业理工学院](https://www.nmt.edu/academics/ees/theses/2013t_johnson_rl.pdf#page=23)、[Wittenberg University，Digital Simulation of Thunder](https://www.wittenberg.edu/sites/default/files/media/physics/dunkin_sr_pres.pdf#page=1) 与 [AES 雷声合成论文，第 4 页](https://joshreiss.github.io/documents/2021/21101.pdf#page=4)。每个直段按不大于 3 m 的间距分段，独立叠加延迟为三维声程除以 343 的短 N 形声压脉冲，按朝向和距离衰减并混入散射尾声。24 kHz 单声道，逐次计算，软起音、限幅。高频衰减、混响、场景外近雷的音量和时机属声音设计，非实测声压，未模拟地形反射。

## 避险依据

- [美国国家气象局，Lightning Tips](https://www.weather.gov/safety/lightning-tips) 与[避雷误区](https://www.weather.gov/safety/lightning-myths)说明雷雨中户外没有安全点。闻雷立即进有管线或电气设施的坚固建筑，或进入关好车窗的封闭金属硬顶车。远离门窗、管线及插电设备。最后一声雷后至少 30 分钟再外出。不能在室外数雷决定是否避险。
- [NWS 汽车防护](https://www.weather.gov/safety/lightning-cars)解释金属外壳导流，轮胎不是防护原因。[NWS 避雷针](https://www.weather.gov/safety/lightning-rods)说明接地导体提供泄流路径。这里的房屋有接闪和引下装置，非建筑防雷设计图。
- [NWS 受击途径](https://www.weather.gov/safety/lightning-struck)说明树旁侧闪和地电流可从一个接地点经身体到达另一个接地点。水面扩散见 [NOAA Ocean Today](https://oceantoday.noaa.gov/lightning/welcome.html)，水边避险按上列 NWS 提示。电流线、颜色和传播时长是路径示意，不能据图判断安全半径。

## 素材与再生成

- 村庄、人物、树冠、硬顶车、农田、布料、冰晶、闪电和比较图均为本项目原创。没有引入外部摄影、地图、字体文件、模型或现成贴图。运行时几何由本目录下的 TypeScript 生成。原创代码与素材按本仓许可使用。
- 在仓库根运行 `sh scripts/lightning/bake.sh`，用 C++17 与 cwebp 从三维密度场生成三层 WebP。RGB 分别存天空、云内和云下光照的体积分平方根，A 存不透明度。逐层重新配光和错位移动。`sh scripts/lightning/plain.sh` 以固定种子生成俯视地景。站内封面脚本的取景参数为 `s=step:return,t:1,rodX:-9,rodHeight:15`。
- 雨、布料和远处狗叫为本次用 OpenAI Sound 生成的原创音效，未提供外部录音或音乐。剪辑、无缝拼接和电平整理后输出本地 MP3，按项目原创素材使用。针尖嘶声用带通噪声，雷声由上述模型实时合成。无外部素材署名要求。
