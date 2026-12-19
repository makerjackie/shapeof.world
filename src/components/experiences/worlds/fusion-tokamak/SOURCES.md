# 人造太阳 `fusion-tokamak` · 来源

状态：制作中的骨架（`publication: 'making'`）。这一页列出世界里每个公式、每个参数的出处，以及哪里是示意。
标注：**一手** = 原文打开读过；**二手** = 转录、转述或搜索摘录；**自推** = 我们自己推导，代码注释和测试里写了推导；**待核对** = 没拿到原文或各方口径冲突。
世界里的数字都由代码算出：物理在 `physics/`，场景参数在 `scenes.ts`，装置参数在 `physics/devices.ts`。测试（`*.test.ts`）把每个公式和理论值对过，阈值写在测试名里。

## 1. 课本

人教社官方电子书有防盗链，没打开。下面的教材内容读的是 enjoyphysics.cn（中学物理教研站）的逐字转录，页码是转录里标的教材页码，属**二手**，正式发布前要对一次纸质书。

| 位置 | 用在哪 | 出处 |
| --- | --- | --- |
| 选择性必修第二册 第一章第 2 节 练习与应用第 3 题（速度选择器，证明 v = E/B）、第 4 题（磁流体发电机） | 速度选择器 `textbook.ts` | <https://enjoyphysics.cn/Article2878> |
| 同上 第 3 节例题（第 16 页）：m = 1.67×10⁻²⁷ kg，q = 1.6×10⁻¹⁹ C，v = 5×10⁵ m/s，B = 0.2 T；答案 r = 2.61×10⁻² m，T = 3.28×10⁻⁷ s，G/F = 1.03×10⁻¹² | 螺旋场景的默认参数；`TEXTBOOK_PARTICLE` 用课本的取整值，所以算出的正好是课本答案 | <https://enjoyphysics.cn/Article2879> |
| 同上 第 3 节练习与应用第 1 题（电子 1.6×10⁶ m/s，B = 2.0×10⁻⁴ T）、第 2 题（质子、氚核、α 的半径比） | `TEXTBOOK_DEFAULTS.uniformElectron`；测试 | 同上 |
| 同上 第 4 节（第 17 至 20 页）：质谱仪 r = (1/B)√(2mU/q)；回旋加速器周期与速度无关；“能量达到 25～30 MeV 后，很难再加速了”（相对论）；练习与应用第 1 题（直径比 1.08∶1） | 质谱仪、回旋加速器 | <https://enjoyphysics.cn/Article2880> |
| 同上 复习与提高 B 组第 5 题（带速度选择器的质谱仪，字母题） | `selectorSpectrometerLanding` | <https://enjoyphysics.cn/Article2881> |
| 选择性必修第三册 第五章第 4 节（第 124、125 页）：几百万开尔文发生核聚变；太阳中心 1.6×10⁷ K；磁约束；“环流器（即 tokamak）是目前性能最好的一种磁约束装置”，配图是中国科学院的 EAST；练习 4（受控热核反应的必要性、可能性和困难） | 课堂讨论第 1、3 题；目录条目来源 | <https://enjoyphysics.cn/Article2592> |
| 环形磁场约束题：R₁ = 0.5 m，R₂ = 1.0 m，B = 1 T，q/m = 4×10⁷ C/kg，答案 1.5×10⁷ m/s 和 1.0×10⁷ m/s | `annularConfinementSpeeds`，Boris 验证 ±1 % | C0 报告 [C11]（<http://gzwl.cooco.net.cn/testdetail/463870/>，二手） |

**默认参数的“题目量级”**：第 4 节的质谱仪和回旋加速器在课本里是字母题，没有数字。所以速度选择器（E = 1×10⁵ V/m，B = 0.1 T，板长 5 cm）、质谱仪（U = 1 kV，B = 0.5 T，加速间隙 1 cm）、回旋加速器（B = 1 T，D 形盒半径 0.5 m，缝隙电压 20 kV，缝宽 2 cm）是我们取的量级示例，不是课本原题，写在 `textbook.ts` 的 `TEXTBOOK_DEFAULTS` 注释里。

## 2. 常数和粒子

CODATA 2022 推荐值，NIST 页面逐个打开核对过（**一手**，2026-12-19）：<https://physics.nist.gov/cuu/Constants/>

| 量 | 值 |
| --- | --- |
| 元电荷 e（定义值） | 1.602176634×10⁻¹⁹ C |
| 电子质量 | 9.1093837139×10⁻³¹ kg |
| 质子质量 | 1.67262192595×10⁻²⁷ kg |
| 氘核质量 | 3.3435837768×10⁻²⁷ kg |
| 氚核质量 | 5.0073567512×10⁻²⁷ kg |
| α 粒子质量 | 6.6446573450×10⁻²⁷ kg |
| 原子质量单位 | 1.66053906892×10⁻²⁷ kg |
| 真空磁导率 μ₀ | 1.25663706127×10⁻⁶ N/A² |
| 1 eV 对应的温度 | 11604.51812 K |

测试用 NIST 的质量比（mₚ/mₑ = 1836.152673426，m_d/mₚ = 1.9990075012699，mₜ/mₚ = 2.99371703403，m_α/mₚ = 3.972599690252）核对这些质量没抄错，相对误差 < 10⁻⁹。
氖同位素（课本提到阿斯顿用质谱仪发现氖 20 和氖 22）：原子质量 19.9924401762 u 和 21.991385114 u，NIST Atomic Weights and Isotopic Compositions（**一手**）<https://physics.nist.gov/cgi-bin/Compositions/stand_alone.pl?ele=Ne>，离子质量减去一个电子。

## 3. 公式

| 公式 | 代码 | 出处 |
| --- | --- | --- |
| 洛伦兹力 F = q(E + v×B) | `boris.ts` | 课本第一章第 2 节 |
| r = mv/(qB)，T = 2πm/(qB)，f = qB/(2πm) | `textbook.ts` | 课本第一章第 3 节 |
| 螺距 h = v∥T（沿磁场的分量不受力） | `helixPitch` | 自推（由第 3 节的受力分析直接得到） |
| Boris 推进器：半步电场加速、绕 B 旋转、半步电场加速 | `boris.ts`、`batch.ts` | J. P. Boris, Proc. 4th Conf. Numerical Simulation of Plasmas, NRL, 1970（原文没在线打开，经下两条引用）；C. K. Birdsall, A. B. Langdon, *Plasma Physics via Computer Simulation*, 1991, 4-3 节（没打开，待核对）；H. Qin 等, Phys. Plasmas 20, 084503 (2013)，预印本 <https://bp-pub.pppl.gov/pub_report//2013/PPPL-4872.pdf>（C0 读过） |
| Boris 每步实际转角 2 arctan(ωΔt/2)，离散轨道半径 vΔt/(2 sin(θ/2)) | `borisRotationAngle`、`borisDiscreteOrbit` | 自推（离散旋转的几何）；测试和数值吻合到 10⁻¹² |
| 相对论 Boris（存 u = γv，转角用半步加速后的 γ） | `relativisticBorisStep` | Boris 1970，同上；测试：ω = qB/(γm) |
| 交叉场漂移 v_E = E×B/B²，精确轨道 | `crossedFieldsExact` | 标准结论（F. F. Chen, *Introduction to Plasma Physics and Controlled Fusion*, 3rd ed., Springer 2016, 第 2 章；原书没打开） |
| 速度选择器 v = E/B | `selectorPassSpeed` | 课本第一章第 2 节练习 3 |
| 质谱仪 r = (1/B)√(2mU/q)；带速度选择器时落点 2mE/(qB₁B₂) | `textbook.ts` | 课本第一章第 4 节；复习与提高 B5 |
| 回旋加速器 E_max = q²B²R²/(2m)，圈数 E_max/(2qU) | `textbook.ts` | 课本第一章第 4 节练习 4；圈数自推 |
| 磁矩 μ = mv⊥²/(2B)；损失锥 sin²θc = B_min/B_max；各向同性时漏掉 1 − √(1 − 1/M) | `confinement.ts` | Chen 第 2 章（同上，没打开）；漏掉比例自推（两个锥的立体角） |
| 傍轴磁镜 B_z = B₀(1 + (M−1)z²/L²)，B_r = −(r/2)∂B_z/∂z（散度严格为零） | `mirrorField` | 标准傍轴构造；散度和旋度在测试里数值核对 |
| 圆电流环的精确磁场（完全椭圆积分） | `loopField` | J. Simpson, J. Lane, C. Immer, R. Youngquist, *Simple Analytic Expressions for the Magnetic Field of a Circular Current Loop*, NASA KSC, 2001 <https://ntrs.nasa.gov/api/citations/20010038494/downloads/20010038494.pdf>（有文献说其第 10 式有笔误；我们的实现用轴上公式、远场偶极子、亥姆霍兹线圈中心场和数值散度旋度四项测试核对） |
| 完全椭圆积分（算术几何平均） | `math.ts` | NIST DLMF 19.8 <https://dlmf.nist.gov/19.8>；数值对 Abramowitz & Stegun 表 17.1 |
| 梯度漂移 + 曲率漂移 v_d = (m/(qRB))(v∥² + v⊥²/2)，离子和电子方向相反 | `toroidalDriftVelocity` | Chen 第 2 章（没打开）；C0 报告第 4 节 |
| 导向中心 X = x + m(v×B)/(qB²) | `guidingCentre` | 标准结论 |
| 解析托卡马克场：B_φ = B₀R₀/R，极向场由磁通函数 ψ(r) 给出（ψ′ = B₀r/q(r)），散度严格为零 | `tokamakField` | 构造和 C0 可行性脚本相同；同类做法见 GinyuSpecialForce/tokamak（MIT，<https://github.com/GinyuSpecialForce/tokamak>，只参考思路，没复制代码） |
| 这个场的磁力线安全因子 q(r)/√(1 − (r/R₀)²) | `fieldLineSafetyFactor` | 自推（沿圆磁面积分 B_φ/(RB_p)）；磁力线追踪核对到 10⁻⁵ |
| 正则环向动量 P_φ = mRv_φ + qψ 守恒 | `canonicalToroidalMomentum` | 标准结论（轴对称场） |
| 俘获边界 v∥/v = √(2r/(R₀+r)) | `trappedPitchBoundary` | 自推（B ∝ 1/R，薄轨道） |
| 香蕉宽度 ≈ 2q(r)R·mv∥₀/(ZeB₀r) | `bananaWidthEstimate` | 自推（两次外侧中平面穿越之间 P_φ 守恒，薄轨道线性化） |
| 反弹周期（大环径比）8qR₀K(κ)/(v√(2λε)) | `bounceTimeEstimate` | 自推；和 J. Wesson, *Tokamaks*, 4th ed., OUP 2011, 3.11 节的公式同形（原书没打开，待核对） |
| 反弹周期（这个场的薄轨道精确积分） | `bounceTimeThinOrbit` | 自推（磁面上 |B| ∝ 1/(R₀ + r cos θ)，磁力线每弧度长度为常数 √(q²R₀² + r²)） |
| 电子回旋共振磁场 B = 2πf mₑ/e | `devices.test.ts` | 标准结论 |

## 4. 场景参数

| 场景 | 参数 | 出处 |
| --- | --- | --- |
| 螺旋 | 课本例题的粒子，v = 5×10⁵ m/s，B = 0.2 T，夹角默认 60°（可调 10°～90°） | 课本第一章第 3 节例题；夹角是我们选的 |
| 磁镜 | B₀ = 0.1 T，镜比 4，中心到两端 1 m，1 keV 质子，夹角默认 45° | 示意参数（和 C0 可行性实验相同），不是某台装置 |
| 弯成环 | 环半径 1 m，小半径 0.3 m，环中心磁场 0.1 T，1 keV 质子和电子，v∥/v = 0.7 | **示意尺寸**，为了电子也能实时真算（ITER 尺寸下电子每秒要推 10¹⁰ 步以上）。画面和来源页都写了 |
| 拧起来 | R₀ = 6.2 m，a = 2.0 m，B₀ = 5.3 T（ITER，见第 5 节）；q 从 1（轴上）到 3（边界）；3.5 MeV α 粒子，从 r = 0.8 m 的外侧中平面出发，v∥/v 默认 0.3（可调 0.1～0.95） | 几何和磁场来自 ITER；q 剖面是模型选择，量级和 ITER 常说的边界 q 约 3 相当（待核对）；3.5 MeV 是氘氚聚变产生的 α 粒子能量（标准核数据，待配一手出处） |

## 5. 装置参数和纪录

全部集中在 `physics/devices.ts`，每个数字旁边写了来源编号和状态（`checked` / `secondary` / `to-verify`）。来源编号沿用 C0 报告（`/reports/fusion-tokamak-c0.md` 第 3 节）：

- EAST：[E1] 等离子体所装置页 <http://www.ipp.cas.cn/dakexuegongcheng/east/>；[E2] Li, Wan 等, Engineering 7(11):1523–1528 (2021) <https://www.engineering.org.cn/engi/EN/10.1016/j.eng.2021.10.004>；[E3] 1066 秒 <https://ipp.cas.cn/xwdt/ttxw/202501/t20250120_410191.html>；[E4] 1.2 亿度 101 秒 <http://www.hf.cas.cn/xwzx/tpxw/202105/t20210528_6043770.html>；[E5] 1056 秒 <https://www.hf.cas.cn/xwzx/tpxw/202112/t20211231_6331695.html>
- ITER：[I1] <https://www.iter.org/facts-figures>；[I2] <https://www.iter.org/machine/magnets>；[I3] <https://www.iter.org/machine/vacuum-vessel>；[I4] <https://www.iter.org/machine/divertor>；[I5] <https://www.iter.org/machine/supporting-systems/external-heating-systems>；[I6] <https://www.iter.org/components?id=0>；[I7] Orlandi 2022 报告 <https://www.nuclearenergy.polimi.it/wp-content/uploads/2022/04/POLIMI-University-@ITER.pdf>；[I8] 2024 新基线 <https://www.iter.org/sites/default/files/media/2024-07/baseline_press_conference_summary_july-2024_b.pdf>；[I10] <https://www.iter.org/node/20687/have-you-ever-wondered-what-its-inside-operating-tokamak>；[I11] <https://www.iter.org/node/20687/how-pump-20-mw-power-1-gram-plasma>
- 其他纪录：[W1] CEA 2026-12-11 <https://www.cea.fr/english/Pages/News/nuclear-fusion-CEA-WEST-tokamak-sets-new-world-record.aspx>；[J3] IPP <https://www.ipp.mpg.de/5405892/jet_rekord_2024>；[H2] HL-3 双亿度 <https://nnsa.mee.gov.cn/ztzl/haqshmhsh/haqrdmyyt/202510/202510/t20251020_1130373.html>；[HH] 能量奇点公告的新闻转述 <https://www.jiemian.com/article/15439390.html>（二手）；[N1] LLNL <https://lmf.llnl.gov/science/achieving-fusion-ignition>

口径冲突，选定的值写在 `devices.ts`：ITER 等离子体体积 840 m³（另有 830、837）；纵场线圈 330 t（事实页写 310 t）；真空室容积 1400 m³（另有约 1330）；EAST 首次等离子体 2006 年 10 月（另有 9 月）。

**纪录一定带口径**（`RECORDS`）：

| 口径 | 数字 | 装置 | 日期 |
| --- | --- | --- | --- |
| 高约束模（H 模）持续时间 | 1066 秒 | EAST | 2025-01-20 |
| 单次放电注入的等离子体能量 | 4.6 GJ，放电 2322 秒 | WEST | 2026-12-10 |
| 长脉冲放电持续时间 | 1056 秒（电子温度近 7000 万度） | EAST | 2021-12-30 |
| 等离子体持续时间（公司宣称，二手） | 19835 秒，电流约 1.87 万安 | HH70 | 2026-12-11 |
| 单次放电的聚变能量 | 69 MJ | JET | 2023-10-03 |
| 托卡马克 Q（聚变功率/外加热功率） | 0.67 | JET | 1997（ITER 页写 1990 年代） |
| 离子温度和电子温度 | 离子 1.17 亿度，电子 1.6 亿度 | HL-3 | 2025-03-28 |
| 激光聚变靶增益（不是托卡马克） | 4.13 | NIF | 2025-04-07 |

## 6. “一亿度”说的是谁的温度

一句话“一亿度的火球，用什么装？”里的“一亿度”指**离子温度**的量级：聚变反应率由离子温度决定，一亿开尔文对应 kT ≈ 8.6 keV（`species.ts`，按 CODATA 1 eV = 11604.518 K）。在这个量级上摄氏度和开尔文只差 0.0003 %，不区分。

纪录里的温度各自写明是谁的：HL-3 2025-03-28 是离子 1.17 亿度、电子 1.6 亿度；EAST 2021-12-30 是电子温度近 7000 万度；EAST 2021-05-28 的 1.2 亿度和 1.6 亿度、2025-01-20 的“亿度千秒”、WEST 的“芯部约 4000 万度”，官方稿都没有说明是电子还是离子温度，世界里照写“没有说明”。ITER 的目标“1.5 亿摄氏度”[I1] 也没写是谁的温度。

## 7. 示意、放大和伪彩

- **时间**：四个场景都放慢了，倍数一直显示在读数里：螺旋 7.6×10⁶ 倍（一圈 0.328 μs 播 2.5 秒）；磁镜 5.0×10⁵ 倍；弯成环 5.0×10⁵ 倍；拧起来 3.3×10⁵ 倍（一次香蕉反弹 18.9 μs 播约 6 秒）。
- **长度**：四个场景都按真实比例画，没有放大。“弯成环”是示意尺寸的小装置（环半径 1 m），不是 ITER。“拧起来”里 α 粒子的回旋半径（约 5 cm）和香蕉宽度（约 0.37 m）都是 ITER 尺寸下的真实大小。**以后如果画 10 keV 氘的香蕉（只有 2.7 cm 宽）并且放大，画面上必须写出放大倍数。**
- **颜色**：粒子和磁力线的颜色都是区分用的伪彩。骨架里还没有画等离子体本身；以后画的时候，边缘的淡红光可以按 ITER 的说法 [I10] 画，芯部的颜色必须标“伪彩，表示温度”。
- **电子**：“弯成环”里电子的回旋半径不到 1 mm，画面上看不出它的螺旋，只看得见它沿磁场跑和往下漂。
- **只算单个粒子**：没有粒子之间的电场，所以电荷分开以后的 E×B 整体外推、湍流、不稳定性都没有算。
- **托卡马克磁场**：圆截面的解析场，不是用平衡方程求出来的真实位形，没有 X 点、没有纵场线圈的波纹。
- **磁镜**：傍轴近似，离轴越远越不准；两端的线圈是示意，真实两线圈的场可以用 `loopField`/`coilPairField` 算。

## 8. 临时海报

`public/assets/posters/` 下的五张海报（主图、桌面、手机、缩略图、分享卡）是**临时海报**：从“拧起来”场景直接截的（`?capture=1&s=sc:tokamak,p:0.3`，等 16 秒），定妆后要换。截图和转换脚本在 M1 mini 的 `~/code/sow-machines/scratch/fusion-tokamak/`（`poster-*.json`、`make-posters.sh`）。

## 9. 代码和许可

世界里的代码都是本项目自己写的，没有复制第三方代码，所以没有 `NOTICE.md`。用到的库都是仓库里已有的依赖：three、@react-three/fiber、@react-three/drei。

## 10. 和 C0 报告不一样的地方

- **α 粒子的反弹周期**：C0 报告写约 6.5 μs、“2 ms 内 283 个反弹周期（566 次反射）”。那是直接数 v∥ 的变号次数，反射点附近 v∥ 会随回旋来回抖过零，一次反射被数成了好几次。现在要求两次反向之间 |v∥| 超过 5 % 的速度，测得 **18.9 μs**，2 ms 内 106 个周期；薄轨道理论值 18.3 μs（差 3 %），大环径比公式 17.0 μs。10 keV 氘同理：C0 写约 76 μs，现在测得 244 μs，理论 243 μs。
- **磁镜漏掉的比例**：换了随机数种子，4000 个粒子漏掉 14.2 %（C0 是 12.65 %），理论 13.4 %，都在统计误差（±0.54 %）的 3 倍以内。
