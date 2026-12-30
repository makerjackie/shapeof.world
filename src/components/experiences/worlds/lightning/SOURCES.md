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
- 华北平原夏夜是虚构场景。水塔含顶针 18 m，屋脊 6 m，树高可调 8–28 m，针高 4–24 m，屋顶另加屋脊高度，人物按 1.72 m 参与计算。这些均是造景值。画面放大近地、人物和针，压缩高空距离与画面两侧超出地物的范围，光道加粗并加微小曲折。图里的雨、散射、光晕、反射和影子是视觉近似，阴影主光取连接区上方的一段通道。
- 光敏保护参照 [W3C WCAG 2.2，Three Flashes or Below Threshold](https://www.w3.org/WAI/WCAG22/Understanding/three-flashes-or-below-threshold.html)。首屏预告缓慢闪光，当前只放慢展示一次回击，不原速连闪。大面积亮度包络限制每次完整单向变化至少 0.45 s，减少动态时至少 1.45 s，并缓慢退亮。并非医学安全保证或合规认证。

## 其余步骤的事实边界

- [NSSL，Lightning FAQ](https://www.nssl.noaa.gov/education/svrwx101/lightning/faq/) 描述混合相区内霰和小冰晶碰撞、分离和不同沉降速度造成的电荷分离。电荷符号还受温度等条件影响，云底带负电是本例的简化。
- [NSSL，Lightning Basics](https://www.nssl.noaa.gov/education/svrwx101/lightning/) 和 [NWS，Thunder](https://www.weather.gov/safety/lightning-science-thunder) 支持按约每秒 1/3 km 粗估距离。各段声程不同，最先听到的雷声不一定来自落地点。听雷计时不能作为是否躲避的标准。
- [NWS 安全提示](https://www.weather.gov/safety/lightning-tips)、[避雷误区](https://www.weather.gov/safety/lightning-myths)、[受击途径](https://www.weather.gov/safety/lightning-struck)与[汽车防护](https://www.weather.gov/safety/lightning-cars)说明听见雷声就应进入坚固建筑或关窗的封闭金属硬顶车。车壳可以导流，橡胶轮胎不是保护原因。树下有侧闪、地电流等危险，户外没有安全点，不给树下与空地排绝对名次。

## 素材与再生成

村庄、树冠纹理、农田、布料、雷雨、光道和三个比较图均为项目原创。云在 `scripts/lightning/storm.cpp` 中由三维密度场生成。仓库根运行 `sh scripts/lightning/bake.sh`，用 C++17 编译器和 cwebp 输出三层 WebP。RGB 分别存天空、云内和云下光源的体积分平方根，A 存不透明度。运行时逐层重新配光和错位移动。没有引用外部摄影、地图、字体文件、模型、声音或现成贴图。原创代码与素材沿用仓库许可。
