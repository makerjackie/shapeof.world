# 过山车为什么不掉下来？

以下网页和论文均于 2026-12-31（上海）查阅。此处模拟一列靠链条提升的无动力列车。园区、车辆外形及线路为原创示意，不复原某一座实车。运动和接触计算见 `model.ts`、`line.ts`、`experiments.ts` 和 `ride.ts`，同目录单元测试可复核。

## 实物参照和历史

- [美国国会图书馆，过山车设计与原始史料](https://blogs.loc.gov/teachers/2020/03/lets-ride-roller-coaster-design-and-primary-sources/)及[美国国会听证附件，脑损伤协会专家组报告，历史年表，印刷页 112](https://www.govinfo.gov/content/pkg/CHRG-108hhrg87483/pdf/CHRG-108hhrg87483.pdf#page=116)记载，纽约科尼岛 Flip Flap 于 1895 年采用小圆环，当时有人投诉颈背受伤。历史回顾不能当作实测载荷或医学因果证据，不引用流传的具体峰值。
- [Pendrill，Rollercoaster loop shapes，2005，图 5 及注 2](https://physics.gu.se/LISEBERG/eng/pe5601.pdf)把回旋线应用归于 Werner Stengel。[六旗魔术山园方](https://www.sixflags.com/magicmountain/attractions/the-new-revolution-classic)记录 Revolution 于 1976 年 5 月 8 日开放。[RCDB 130](https://rcdb.com/130.htm)列出 Schwarzkopf、Stengel、链条提升、全高 113 英尺、最高时速 55 英里、环高 90 英尺。这里取 113 × 0.3048 = 34.4424 米作为首坡轨面高度，取 55 × 0.44704 ≈ 24.59 米每秒作为独立双圈实验的相同入速。后者是借用的速度尺度，查不到该车实际入圈速度。实车的全高、落差、环高不能混用。
- [圣克鲁兹海滩游乐场，Giant Dipper 资料](https://news.beachboardwalk.com/the-giant-dipper-fun-facts/)列出木结构和钢轨的用料、70 英尺主坡、每列 24 人。仅作海滨木钢结构参照。没有将这座木车当作有倒转环的实车。
- [Stopping a Roller Coaster Train，§2 及图 3 附近](https://physics.gu.se/LISEBERG/KANONEN/brake_pe2012.pdf)给出瑞典 Liseberg 的 Kanonen 列车约 7000 千克、长 9.8 米。[Student Investigations of Forces in a Roller Coaster Loop，§2.2](https://physics.gu.se/LISEBERG/eng/pendrill_loop_2013.pdf)讨论长列车的质心，给出 9.784 米的长度。采用 9.8 米、7000 千克的量级，等分为四节，每节占 2.45 米，等质量集中在各节中点。借用列车尺寸，不沿用其发射装置。
- [EP3398667B1，背景与图 1](https://patents.google.com/patent/EP3398667B1/en)说明承重轮、侧导轮、防脱轮及提升原理。[US7131382B2，图中 145 和 147](https://patents.google.com/patent/US7131382B2/en)区分链钩和防倒退棘爪。专利仅作原理资料，不复制图纸、尺寸或具体悬挂设计。高速倒挂时轮轨可提供向心力，慢时防脱轮限制离轨。乘客另靠座椅及压杆约束。

## 力和速度

- [NIST 标准重力](https://physics.nist.gov/cgi-bin/cuu/Value?gn=)给出 g = 9.80665 m/s²。[NASA 大气模型](https://ntrs.nasa.gov/api/citations/20060053240/downloads/20060053240.pdf#page=32)给出海平面标准密度 1.225 kg/m³。
- [Six Flags St. Louis，Physics Day Student Manual，Friction and Air Resistance](https://midamericaadventure.enchantedparks.com/wp-content/uploads/sites/8/2026/04/physics-day-student-manual-st-louis-2024_rev2.pdf#page=22)给出滚阻系数约 0.009 至 0.018、传统车风阻系数估值 0.8 和约 200 毫米承重轮。取滚阻系数 0.014，乘各节法向力绝对值之和。以车体轮廓估算迎风面积 2.55 平方米，按 [NASA 阻力方程](https://www.nasa.gov/aeronautics/aeronautics-stem/bga/drag-equation-kites/)计 ρ Cᴅ A v² / 2。无实车风洞或滚阻实测值。
- [Pendrill 等，Velocity, acceleration, jerk, snap and vibration，2020](https://iopscience.iop.org/article/10.1088/1361-6552/aba732/meta)解释提升、重力换能、损耗与发射式过山车的区别。模型对各节轨道弧长 s 加固定偏移，沿切向的重力加速度为 −g 乘各节坡角正弦的平均值，减去与速度反向的阻力项。以四阶 Runge–Kutta 同时积分速度和位置，步长不超过 1/180 秒。抬高第二坡后从原势能重新放车，避免在运动中抬车做功。忽略车轮转动惯量、空气侧风和车钩伸缩。
- [Jönköping University，Applied Mechanics §8.4](https://mechanics.ju.se/Kinetics/RollerCoaster.html)和 [Pendrill，Roller coaster loop shapes revisited，2016](https://lup.lub.lu.se/search/ws/files/7485137/jubilee.pdf)给出法向力与不同环线。屏幕所示倍数为中点处有符号的支承力除以体重，N/(mg) = cos θ + v² κ/g，θ 为切线仰角，κ 为有符号曲率。正表示座面推人，负表示要由压杆等反向约束。顶端恰好卸载时 v = √(gR)。无阻力的质点过半径 R 的圆环，底顶速率平方相差 4gR，支承力相差 6mg。长车和有损模型不强制该差值。
- 两圈的竖直高度同为 21.5 米（为使两种环形在所选速度下都能通过而选定）。每半圈弧长 L，由 u = s/L 和 κ = π(1 − p + 2pu)/L 积分得形，镜像接合，按等高缩放。p 从 0 到 1，由正圆连续变为一对回旋线。右圈下宽上窄，接直道时曲率为零。现代环还有多段圆弧、等法向加速度等方案。两圈中心线在深度方向错开以便车辆交错通过，计算使用竖直投影，忽略侧向力。捏圈时按 d(v²/2)/ds = a 预估峰值，与逐时积分交叉验证。
- [Matthias Rohde，游乐设施加速度限制的制定，第二版，2024，§7.2.5 图 7.4、表 7.1](https://www.vdv-freizeittechnologie.de/files/bilder-vdv/pdf/Rohde-Accelerationlimits-2nd-edition-2024.pdf)梳理 ASTM F2291 与 EN 13814。以其坐姿竖向基础曲线为例，约 0.2 秒时为 −2 至 +6 g，2 秒时正向上限降至约 4 g，前序负向载荷还会改变条件。这里引用的是公开论文图例，未取得标准全文。[IAAPA 的 G 力说明](https://iaapa.org/safety/ride-safety-report)也强调方向、持续时间等条件。没有适用于所有人的单一舒适或昏厥阈值，不根据瞬时峰值判定安全。

## 本例的计算结果

- 提升只演示末段 13.2 米，拖动和自动上坡均压缩了时间。坡顶定格，放车时取链速 2.6 米每秒。坡底轨面离草地 2.6 米，第二坡可调范围 12 至 34.4424 米，默认 20 米。这些数值、各段间距和局部半径是演示选择。
- 松手后按四节车的平均高度算势能，屏幕读数取列车中点处轨面离地高度，时速取速度绝对值，光带的弧长为速率乘 0.8 秒。等高两坡实验中，谷底附近最快约 87.5 公里每小时，回升到 31.56 米就会折返。过坡后或回落时定格，保留当时的读数。
- 双圈是独立对照实验。两车分别以 24.5872 米每秒到达各自的入口。画面先抓取各自最重的一刻，正圆和水滴的峰值分别为 6.734 和 4.276 倍体重，发生位置不同。一起放车时比较同一时刻的推力，分别在出口定格。弹簧用同一尺度，压缩量随推力增大，在约 6.63 倍体重处压到底。
- 圈顶定格实验可以单独改动车速（4 至 13 米每秒），不再沿整圈积分。水滴顶端半径约 6.778 米，正常过顶时速约 44.5 公里，座位恰好不受压的时速约 29.35 公里。正圆半径 10.75 米，对应临界时速约 36.96 公里。木偶由座垫落到压杆的位移与约 0.27 秒的过渡仅示意接触关系。弹簧及木偶不参与车速积分。

## 座椅与轮组

- [瑞典国家物理教育资源中心，Elements in Roller Coasters，Front and back](https://tivoli.fysik.org/english/attractions/elements/)与 [Pendrill，Physics World，Twists, turns, thrills and spills](https://physicsworld.com/a/twists-turns-thrills-and-spills-the-physics-of-rollercoasters/)讨论列车不同位置的体验。车速由全车共同决定，但瞬时切线角和曲率随座位而异。座椅实验读头车中点，双圈实验读全车中点。第一视角前后相距 3 × 2.45 = 7.35 米，换排不改变重心的运动。
- 座椅实验用 0.46 倍时间跟拍。把坡顶从 18 米抬到 21 米的同时，局部曲率半径从 42 米减至 11 米。每次从同一个提升坡顶重新算过来，车的速度也会随之改变。正向座垫推力最小为零。所需法向力反向时，压杆可以提供约束。座椅弹簧画长 0.199 至 0.534 米，离座间隙最多放大到 0.175 米，只编码接触和轻重。木偶坐姿、头部偏转、围巾形状和压杆接住的过程为动画。
- 轮组根据上文的专利分工建模。管轨外半径 88 毫米，承重轮、导向轮、防脱轮半径依次为 107、78、83 毫米，轴距 1.36 米，均是本例选择。取一组前轴作剖面，在最急的同一凸顶以 0.12 倍时间播放。取消下轮，所需法向力首次反向时记录位置和切向速度，转入仅受重力的抛体运动。相对原轨的法向分离达到 75 毫米即定格。只看接触点附近的一小段，不推演整列车脱轨。装回时约束持续有效。

## 自造轨道与进站

- 五个把手固定在横坐标 0、43、84、124、164 米，轨面高度依次限在 19 至 35、3 至 10、12 至 35、3 至 10、12 至 35 米，每格 0.25 米。横坐标 202 米处接 5 米高的水平轨道。相邻点用共享端点曲率、水平切线的五次多项式连接。曲率限幅使相邻区间的高度单调，横坐标严格递增。这样可以避开地表和交叉，不能据此判断可建造性。三条预设和以上尺寸均为演示选择，见 `line.ts`。
- 预览从坡顶开始，以 1.88 倍时间播放。坐车从链条末段 7.8 米开始，链速 2.6 米每秒，过顶后同一条线路按原速积分。试车中记录头排一路的法向支承力与体重之比。高于 2.10 逐渐染红，2.77 饱和。低于 0.61 逐渐染蓝，0.18 饱和。这些是为了让三条线路容易对照选取的色标，和标准限值无关。回滑约 13 米即停画，保留回滑方向。
- [隆德大学存档，Stopping a Roller Coaster Train，第 2 至 4 页](https://lup.lub.lu.se/search/files/5120751/5051212.pdf#page=4)讨论 Kanonen 的涡流制动及动能转热。本例不拟合实车制动力。列车中点进入水平段 5 米后减速，初速为 v₀，选制动长度 L = 38 米，历时 T = 2L/v₀。令 u = t/T，速度为 v₀(1 − 3u² + 2u³)，积分恰好走过 L，在 x = 245 米的站台停下。线路终止于站台，没有模拟车站调度或闭合返程。黄昏到夜晚的时间压缩，灯串沿途亮起。
- [W3C Device Orientation and Motion](https://www.w3.org/TR/orientation-event/) 给出了设备姿态角定义，[MDN 的 requestPermission 文档](https://developer.mozilla.org/en-US/docs/Web/API/DeviceOrientationEvent/requestPermission_static)说明安全上下文和用户操作要求。仅在手动同意后使用相对朝向。方向信号留在本机，不进入分享链接。分享状态的五个整数表示四分之一米的格数。

## 示意与素材

支架、地貌、车壳及轮组间距为示意，不是建造图。光带显示速度，弹簧显示负载变化，不模拟真实发光、乘客身体或车辆悬架。峰值读数是本例的计算值，不是所引实车的测试数据。

场景几何、木偶、天空、海水、材质和音效均由本项目原创程序生成。棘爪、轮轨、风、海、制动与站台人群声用 Web Audio 生成。封面取自实际开场。无第三方模型、录音、照片或 HDRI。使用站内已有的 Three.js（MIT）和 Phosphor 图标（MIT）。以上网页仅作事实参考。代码与原创内容沿用仓库 LICENSING.md。
