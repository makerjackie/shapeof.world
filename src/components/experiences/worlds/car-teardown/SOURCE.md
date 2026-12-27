# 拆开一辆燃油汽车

[English technical notes and full asset credits](SOURCES.md)

这是一辆虚构的前置后驱双门车。车身与发动机来自两个独立模型。车轮半径、缸径、冲程和连杆长度从网格测得。齿数、气门正时、制动和悬架参数用于代表性教学计算。各系统的参数见 [vehicle-spec.ts](vehicle-spec.ts)，关键尺寸和许可见 [技术说明](SOURCES.md)。

## 画面与声音的来源

| 资源 | 作者与许可 | 在作品中做了什么 |
| --- | --- | --- |
| [CarConcept 车身、内饰和车轮](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept) | Eric Chadwick，© 2024 Darmstadt Graphics Group GmbH，基于 Unity Fan。[CC BY 4.0](https://github.com/KhronosGroup/glTF-Sample-Assets/blob/main/Models/CarConcept/LICENSE.md) | 保留比例，移除徽标和不匹配的原装机构。重新设定车轮轴心，给纵置发动机腾出空间。车身材料栏描述外观。 |
| [直列四缸发动机](https://www.innerscene.com/tools/library/3d-parts/four-cylinder-inline-piston-engine-assembled-bc359a0b) | Innerscene，CC0 | 使用项目已有分件，重建正时传动与教学剖壳，拆分连杆大头，设置运动枢轴。 |
| [Wooden Studio 15](https://polyhaven.com/a/wooden_studio_15) | Alexander Scholten，Poly Haven，[CC0](https://polyhaven.com/license) | 用于表面反射和棚内环境光。 |
| 齿轮、制动、轮胎剖面、转向、悬架、线束与流场 | 项目程序化建模 | 分离距离用于阅读装配关系。零件拆开后仍沿用相同相位。 |
| 发动机及机械声 | 项目自制 Web Audio 合成 | 点火、气门、齿轮、制动、过坎和装配声由模拟状态触发。慢放拉开事件间隔，保留单次冲击音色。未使用车辆录音或配乐。 |

浏览器使用 Three.js 随附的 Draco 与 Basis Universal 解码器。制作目录不重复存放模型二进制。复现时可将项目已有的七个 v2 文件按 [校验清单](assets.sha256) 放入站点的 `public/assets/car-teardown/v2/`，也可以设置版本目录 `VITE_CAR_ASSET_BASE`。

## 读懂这台演示车

**点火与做功**　四缸做功顺序是 1、3、4、2。曲轴转两圈，各缸完成一次四冲程循环。每分钟 800 转时，每秒共点火约 26.7 次。点火提前角随转速从 10° 增大到 32°，并在每分钟 4,000 转后保持不变。这条曲线是教学设定。火焰前沿和进排气颜色展示顺序，无法从颜色读取温度或缸压。可参照[美国能源部的四冲程说明](https://www.energy.gov/cmei/vehicles/articles/internal-combustion-engine-basics)和[电装火花塞手册第 40 页](https://www.denso.com/global/en/products-and-services/automotive-service-parts-and-accessories/plug/pdf/t-manual.pdf#page=40)。

**换挡与差速**　输入齿轮为 22→32 齿。保持 800 转/分，一挡的 15→39 齿轮对使后轮达到 56.75 转/分，三挡的 26→28 齿轮对使后轮达到 137.02 转/分。转速约变为 2.41 倍，同样输入扭矩下的理想放大倍数相应减小。四挡直接接通输入轴与输出轴。倒挡有惰轮。同步器按设定相位动作，特写把换挡动作延长到两秒。差速器壳的转速取两根半轴转速的平均值。参见 [KHK 齿轮速比](https://khkgears.net/new/gear_knowledge/gear-nomenclature/speed-ratio.html)和 [MathWorks 差速器方程](https://www.mathworks.com/help/sdl/ref/differential.html)。

**滚动与转向**　轮胎采用无滑动滚动约束，轮心速度为角速度乘轮胎半径。摄像机跟随轮心，画面里的地面向后移动。驱动时的摩擦力方向以有牵引需求为前提。转向使用理想阿克曼几何，车轮轴线交于同一个瞬时转动中心。演示限制在低速，未计算侧偏或载荷转移。参见 [MIT 刚体运动学第 20 章](https://ocw.mit.edu/courses/8-01sc-classical-mechanics-fall-2016/mit8_01scs22_chapter20.pdf#page=6)。

**制动**　同一油压作用于四轮。浮动卡钳一侧的活塞压住内片，钳体沿导向销滑动，使外片夹紧。刹车片间隙放大 20 倍，亮线显示液压路径。距离从首次踩下踏板算起，包含之后的滑行。固定摩擦系数，最大减速度取 1 g，未模拟 ABS 控制、热衰退和驾驶人反应时间。参见 [Akebono 浮动卡钳说明](https://www.akebono-brake.com/english/product_technology/product/automotive/disc/floating.html)。

**过坎**　前后轴分别求解两自由度四分之一车。轮胎只能向上承受路面的支持力，离地时支持力归零。模型以 1/480 秒为固定步长，在接触状态切换时细分时间步。曲线横轴是实际时间，纵轴为离开静平衡位置的位移。车轮和车身峰值取自前轮处，记录这次过坎期间位移绝对值的最大值。每个固定步长都更新一次峰值，曲线每 8 步取一点。单侧接触约束可参照 [MIT 接触动力学](https://manipulation.mit.edu/clutter.html)。

不同镜头是可单独设置条件的实验。给油改变设定转速，不求解整车加速。脱开的零件仍然同步运动，便于比较相位。拆装次序、间隙、声音强弱与听音位置均有示意成分，无法用于实车维修、噪声评估或制动安全判断。

电气系统的线束分支、端子位置和灯具结构用于说明功能。发电机槽轮和风扇同轴，转速按曲轴带轮与槽轮的半径比 78∶38 计算。画面没有计算电流、电压、过载熔断、起动机啮合或灯具配光。

## 把同一次下坡制动放进剖面

从电车对照进入，或在「两面夹紧」之后进入「谁在推活塞？」。没有踏板记录时采用示范，先滑行 3 秒，再保持 42% 制动请求。点发动机或制动盘可看特写。按住时间滑杆倒拖，比较同一时刻的转速、油压、功率和累计能量。没有使用测得的实车数据。

| 量 | 同坡模型 |
| --- | --- |
| 路段 | 初速 72 km/h，坡度 −6%（高差除以水平距离）。沿路从坡顶量到车中心，停在 136–152 m 内算入区。驶到 210 m 或用满 20 秒也会结束，此时可能仍有动能。 |
| 共同条件 | 两车采用 1,945 kg 总质量，同一折算转动惯量、迎风面积、风阻系数与滚阻系数。轮端制动力请求为 `1,945 × 7.4 × u` N，`u` 从 0 到 1。原液压台架仍采用 1,550 kg，单独的悬架实验采用四个 400 kg 四分之一车。 |
| 传动 | 四挡直连，主减速比 41∶11。齿圈转角为路程除以 0.383759 m，单位为弧度。直行时左右半轴同速，行星齿轮随壳体公转。离合器分离后传动轴仍由车轮带动，发动机停在最后的相位。 |
| 倒拖 | 仅在请求制动且传动轴达到 800 rpm 时接合，断油，无点火与燃烧声。令转速为 `n` rpm，负平均有效压力的绝对值取 `80 + 0.02 n` kPa，乘以 2.49 L 排量再除以 `4π` 得阻力矩，单位 N·m。折至轮端后以上述制动请求封顶，余量分给摩擦制动。忽略离合滑摩、接合瞬态、怠速耗油和附加转动惯量。 |
| 摩擦与温度 | 由四轮摩擦制动力反算共用管路压力。两前盘和两后盘合用 15 kJ/K 热容。初温和环境温度均取 23 °C，散热功率为 `(T − 23) × (0.045 + 0.003 v)` kW，车速 `v` 用 m/s。色标按四盘平均温度映射至 23–60 °C，橙色用于读数，金属不发光。间隙放大 20 倍。 |

**读数如何对账**　踏板每秒取 9 个样本，每次按 2% 分档。物理步长 1/90 秒。各项功用当步力乘实际位移，再除以 3,600 化为 Wh。功率用力乘速度，以 kW 显示。初始动能与重力做功相加，应等于余下动能、滚阻、风阻、倒拖消耗与四盘摩擦生热之和。盘温扣除了散热，累计摩擦生热保留全部做功。燃油车牵引回收为 0 Wh，电车回收数值单独列出。重放会重算踏板对应的完整轨迹，拖回早先时刻不会保留后来产生的热。

**依据和边界**　泵气与摩擦参考 [FHWA-RD-98-030 附录 A 式 A-96](https://rosap.ntl.bts.gov/view/dot/88343/dot_88343_DS1.pdf#page=128)。阻力矩近似取自 [Lee 2009 第 3.3.4 节式 3.27、3.28](https://vtechworks.lib.vt.edu/bitstream/handle/10919/29005/ETD_PhD_Dissertation_Jeongwoo_Lee.pdf#page=43)，排量换为本模型量得的数值。减速断油参考 [Argonne ANL/ESD-19/9 第 4.3.2.5 节](https://downloads.regulations.gov/NHTSA-2018-0067-12631/attachment_2.pdf#page=43)。转速门槛、制动分配、热参数与冷却系数是本实验的示例设定。两车行驶轨迹由同一[纵向模型](../../../../lib/drive-compare/vehicle.ts)与[下坡求解器](../../../../lib/drive-compare/descent.ts)决定，参数依据见[电车说明](../electric-car/SOURCE.md)。

## 在本地检查

在仓库根目录运行 `pnpm world:check --id car-teardown`。项目开发服务器的中文和英文入口为 `/zh/car-teardown` 和 `/car-teardown`。逐步查看时可随时转动模型。暂停后拖动曲轴可以逐度对照，点击冲程名可跳转。运行中的分享链接重放当前实验设置，暂停链接还记录机构姿态和必要的测量值。

下坡专项入口为 `/zh/car-teardown?qa=1&s=step:descent,p:0x27-42,at:3,done:1,look:engine`。改变 `p` 为 `0` 可重放全程滑行，为 `100` 可观察从坡顶即制动。分享保留踏板记录、观察时刻、慢放倍数、导览进度和视角，进入时暂停。先聚焦时间滑杆，按 Home 回坡顶，End 到结束。检查脚本见 [README](README.md)。
