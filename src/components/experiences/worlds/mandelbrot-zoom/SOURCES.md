# 一行公式里的海岸

除另注外，资料访问于 2026-12-30。链接用于核对事实和算法，没有复制论文插图、示例代码或渲染图。

## 数学

- [B. B. Mandelbrot (1980), Annals of the New York Academy of Sciences 357, 249–259](https://doi.org/10.1111/j.1749-6632.1980.tb29690.x) 研究复参数下的迭代。原文写成 λz(1 − z)，不是直接写 z² + c。令 w = λ(1/2 − z)，λ ≠ 0 时直接代入得到 w ↦ w² + λ/2 − λ²/4，临界点 1/2 对应 0。
- [A. Douady 与 J. Hubbard，《Orsay 笔记》第一章](https://pi.math.cornell.edu/~hubbard/OrsayEnglish.pdf) 给出参数平面上的集合定义。对 P_c(z) = z² + c，填充 Julia 集连通等价于临界点 0 的轨道有界。参见 [Heiland-Allen 2013，式 (2)](https://mathr.co.uk/mandelbrot/perturbation.pdf) 的轨道定义和 [Wolfram MathWorld，Mandelbrot Set](https://mathworld.wolfram.com/MandelbrotSet.html) 的逃逸判据。
- 取 z₀ = 0，z₁ = c。画面上把珠子放到 c 就是跳完第一步，此后固定加 c。点的位置用复数表示，(x + iy)² = x² − y² + 2ixy。只在 |z| **严格大于** 2 时判定逃逸。若 |c| ≤ 2，则 |z² + c| ≥ |z|² − 2 > |z|，之后无界增长。若 |c| > 2，从第一步起 |z| ≥ |c|，模至少按因子 |c| − 1 增长。等于 2 不够，c = −2 落到 2 后不动。有限次未逃逸不能单独证明有界。
- [M. Shishikura 1998, Annals of Mathematics 147, 225–267，定理 A](https://www.math.stonybrook.edu/~bishop/classes/math627.S22/papers/Shishikura2.pdf) 证明边界的豪斯多夫维数为 2，故一维豪斯多夫测度无穷。这是开篇问题的答案，和任一有限像素图上的轮廓长度不同。
- [Douady 与 Hubbard 1985，On the dynamics of polynomial-like mappings，Small copies of M in M](https://pi.math.cornell.edu/~hubbard/PolyLikeMaps.pdf) 给出小副本和原集合的同胚关系。小岛可以变形，不宜说成精确等比缩小。

## 计算与表现

- [Claude Heiland-Allen 2013，Perturbation techniques applied to the Mandelbrot set](https://mathr.co.uk/mandelbrot/perturbation.pdf) 与 [Deep Zoom §1–2](https://mathr.co.uk/web/deep-zoom.html) 给出参考轨道 Z 和偏移 d 的递推。代入 z = Z + d 和 c = C + δ 得 d′ = 2Zd + d² + δ。参考点只算一次，像素只算偏移。靠近 0 时按 [2022 年的重定基说明](https://mathr.co.uk/blog/2022-02-21_deep_zoom_theory_and_practice_again.html) 把偏移改成像素当前值并回到参考轨道起点，减少相消造成的毛刺。
- 纸张取 [ISO 216:2007 表 1](https://cdn.standards.iteh.ai/samples/36631/c0883203ea25445c9992bb09343620c5/ISO-216-2007.pdf) 的 A4 短边 210 mm，见[剑桥大学的尺寸表](https://www.cl.cam.ac.uk/~mgk25/iso-paper.html)。放大倍数 M 指同一屏幕上相对开场、复平面里单位长度的线性放大。假想纸宽为 0.210 M 米。用 [NASA JPL 天文常数表](https://ssd.jpl.nasa.gov/astro_par.html) 的真空光速 299792458 m/s、儒略年 365.25 日和每日 86400 秒换算光走过这段距离所需的时间。只是长度比喻，不模拟宇宙膨胀。

- [Linas Vepstas，Smooth Shading for the Mandelbrot Exterior](https://linas.org/art-gallery/escape/smooth.html) 的连续逃逸计数为 n + 1 − log₂(log |zₙ|)。本作判定后再走至多 4 次以平滑外侧明暗，不改首次逃逸的步数。另见 [Arnaud Chéritat，Boundary detection methods via distance estimators](https://www.math.univ-toulouse.fr/~cheritat/wiki-draw/index.php/Mandelbrot_set)。把 c 对屏幕平面变量 t 写成 C + st，求导得 D₀ = 0、Dₙ₊₁ = 2zₙDₙ + s。用 |z| log |z| / |D| 作为画面中崖壁和浪花的宽度尺度。它只估计远近，不能当作到集合的精确距离。
- 误差补偿的数学背景见 [Jonathan R. Shewchuk 1997，Adaptive Precision Floating-Point Arithmetic and Fast Robust Predicates for Computational Geometry](https://www.cs.cmu.edu/~quake/robust.html)。停下时对离边界很近或导数曾经很大的未逃逸采样，在 GPU 上用高低两部分重新计算。加法记录舍入余量，乘法把尾数拆开再相乘。按公开算法自行实现，未取用第三方源码。

## 本作的数值与取舍

- 三角和星形选取 P_cⁿ(0) = 0 的近似根，分别从约 −0.123 + 0.745i、−0.50434 + 0.56276i 出发可用牛顿法复算。取 c ≈ −0.12256116687665365 + 0.7448617666197442i，第一次回到 0 是第 3 跳。取 c ≈ −0.504340175446244 + 0.562765761452982i，是第 5 跳。判据为模小于 10⁻¹²，另测了 c = 0 和 −1 的周期 1 和 2。螺旋示例 c = 0.33135 − 0.17023i。飞走示例 c = −0.02 − 0.89i，第 8 跳模约 2.142。
- 轨迹从 c 画起，线段连接相邻迭代值。有限演示通常算到 z₂₈，周期示例重复 3 圈，确认逃逸后可继续画到飞出屏幕。两跳之间的移动、玻璃珠大小、落点光圈与响声是示意。不会由短轨迹断言永不逃逸。
- 音高由完整圈数控制。周期示例按首次回到起点的跳数计圈。螺旋示例按绕吸引不动点 α = (1 − √(1 − 4c))/2 的累积辐角计圈，使用条件是 |2α| < 1，直接由 α = α² + c 和 P′(α) = 2α 得到。玻璃声基频从 876 Hz 起，每圈加 47 Hz，按住放大时只在起点给一声短促的 78 Hz 低音。音高均为听感设定。
- 撒珠时将画面划分成小格，在每格中用固定种子取一个起点。桌面 1440 × 900 共 11782 颗，手机 390 × 844 共 9165 颗。每颗从 z₁ = c 起跳，画出最初几跳。对每个起点另算到第一次逃逸或达到预算，起点亮度按 log₂(1 + 逃逸步数) 单调增加，未逃逸的为黑。撒落顺序、节奏和光晕宽度是表现手法。最后用同一视角的逐像素结果补全起点之间的空隙，再升起地形。
- 参考点和相机位置使用 224 个二进制小数位。s = 1/M，代入偏移递推得到 d ≈ At + Bt² + Dt³，系数从零开始，A′ = 2ZA + s，B′ = 2ZB + A²，D′ = 2ZD + 2AB。这里只在整幅视野的偏移及高阶项都很小时跳过共同的前几步。这里的 D 是三次项系数，与上面的导数分开使用。
- 运动时公共前缀之后通常再算 160 步，小屏 112 步，闪电段 320 步。停下先补到 320 步，再按画幅补到 1152 或 640 步，常规合计上限 2048 步。终点附近按完整的 75 步回归提高预算，上限 128 轮。超采样、重定基和边缘复算减少锯齿及相消误差。边界仍会随浮点精度、取样和预算略有变化。
- 海陆轮廓取自逃逸计算。海拔、岩石的粗糙度和层理、波纹、影子、薄雾、云和日照属于材质与光照设计。镜头不动时停止绘制。连续下潜中，视野完全被前一帧覆盖时，可多用该帧的高度场一次，按当前倍率重算光、法线和水面，松手后在原坐标补足采样。没有播放录好的路径。

## 尺度和地名（2026-12-31 核对）

- [NASA JPL 行星物理参数](https://ssd.jpl.nasa.gov/planets/phys_par.html) 列地球平均半径 6371.0084 km。本作取两倍即 12742.0168 km 作为地球直径。
- [NASA JPL 天文常数](https://ssd.jpl.nasa.gov/astro_par.html) 列 1 au = 149597870700 m（IAU 2012 B1）。用它近似说明地球到太阳的距离，实际距离随公转变化。表中的光速乘以一儒略年给出 1 光年 = 9460730472580800 m。
- 宽度由 0.210 × 10ᵈ 米计算，d 为放大倍数的常用对数。依次用公里、地球直径、日地距离和光年表示，超过百万光年时改说光需要多少年。d = 32 对应 2.10 × 10³¹ m，光横穿约需 2.2197 × 10¹⁵ 年，界面四舍五入至约 2200 万亿年。
- [Wolfram MathWorld，Mandelbrot Set](https://mathworld.wolfram.com/MandelbrotSet.html) 将 −0.75 + 0.1i 附近的螺旋称作 Seahorse Valley。[Elephant Valley](https://mathworld.wolfram.com/ElephantValley.html) 指 0.3 + 0i 附近约 0.1 × 0.1 的范围。画面选用这些区域里的局部。闪电岬、星芒礁、月晕湾、晨光岛和对应英文名均为本作命名，在选景处用星号标出。

## 下潜和小岛（本作计算，2026-12-31）

- 下潜从 d = 3.81 到 32，按住时每秒前进约 1.07 个数量级。在 d = 6.93、11.45、16.56、21.46 附近各用约一秒交叠两个等倍率的实时视野，松手后回到对应的一处。全精度位置在 [mandelbrot-model.ts](./mandelbrot-model.ts)，六个选景的倍率在 [places.ts](./places.ts)。分享保存定点坐标的小数点后 60 位，照片保留至少 7 位，深处保留到 ⌈d⌉ + 6 位。
- 海马谷取 −0.7606989385377825 + 0.08943307927003782i 附近。代码中这个参考点第 258 步逃逸。象鼻谷沿周期 60 的中心加 (0.571 + 0.36i) × 10⁻ᵈ 取景，枝杈沿周期 49 的中心放大。放射状的一段取 −0.5622026215230372 + 0.6428171490727752i 附近满足 Z₉ = −Z₅ 的点，故 Z₁₀ = Z₆。四步导数模约 1.685，局部结构反复展开。
- 最后一段取 C ≈ −1.7806036739622307 − 0.01142191885616396i。周期中心通过牛顿法求 P_cᵖ(0) = 0，迭代导数 V₀ = 0，Vⱼ₊₁ = 2ZⱼVⱼ + 1。对最后的中心 p = 75，按代码里的 60 位坐标计算，前 74 跳离零均超过 0.1，第 75 跳离零小于 10⁻⁴³。终点瞄准 C + (−0.30 − 0.020i) × 10⁻³²。
- 将这 75 步在零点附近展开，P_{C+δ}⁷⁵(z) ≈ Z₇₅ + Uz² + V₇₅δ，其中 U 是 j = 1 至 74 的 2Zⱼ 的乘积。深处仅在 z 足够小时用展开式跳过一轮，其余各跳用扰动递推。代入 w = Uz 得到局部参数 UV₇₅δ。计算得 |UV₇₅| ≈ 1.148105531 × 10³²，−arg(UV₇₅) ≈ 13.61°。对照线用该比例缩放开头的轮廓，保留方向，显示倾角差。
- 晨光到正午、傍晚、深夜、日出的换光区间依次为 d = 5.5–8.1、10.7–14.6、18.5–22.8、30.18–31.98。夜色中的光环按 cos(16 ln(10¹⁶ |z₇₅|)) 显示同一跳离零等距的线。颜色和间隔由本作选定，光环不代表集合边界。

## 素材与许可

- 计算、着色器、噪声、玻璃珠和 Web Audio 合成音效均为本作原创。没有外部照片、采样、模型、HDRI、视频或预先生成的放大帧。宽屏和手机的加载封面由本作实时开场去掉界面后截取，只供站点载入时显示，渲染器不读取封面。
- 软件与原创视觉、文字遵循项目 [LICENSING.md](../../../../../LICENSING.md) 的归属与授权。控件沿用站内 world-kit 和已安装的 [Phosphor Icons](https://github.com/phosphor-icons/react/blob/master/LICENSE)（MIT，Copyright © 2020 Phosphor Icons，许可见 @phosphor-icons/react/LICENSE）。未增加依赖。
