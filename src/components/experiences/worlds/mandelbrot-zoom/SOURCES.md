# 一行公式里的海岸

下列资料访问于 2026-12-30。链接用于核对事实和算法，没有复制论文插图、示例代码或渲染图。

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
- 音高由完整圈数控制。周期示例按首次回到起点的跳数计圈。螺旋示例按绕吸引不动点 α = (1 − √(1 − 4c))/2 的累积辐角计圈，使用条件是 |2α| < 1，直接由 α = α² + c 和 P′(α) = 2α 得到。玻璃声基频从 876 Hz 起，每圈加 47 Hz，底音为固定的 78 Hz，均为听感设定。
- 主航线由本作逐级搜索螺旋附近的候选点选出。放大中心为 −0.7606989385377824767095336964567950106919032245699056 + 0.0894330792700378225970200229860109867471742794061686i。中心点本身在第 258 次迭代逃逸。此处展示的是它附近的结构，停止位置由本关选定。以 M = 10³² 为上限，此时假想纸宽 2.10 × 10³¹ 米，光走完约需 2.22 × 10¹⁵ 儒略年。
- 参考点和相机位置使用 224 个二进制小数位。s = 1/M，代入偏移递推得到 d ≈ At + Bt² + Dt³，系数从零开始，A′ = 2ZA + s，B′ = 2ZB + A²，D′ = 2ZD + 2AB。这里只在整幅视野的偏移及高阶项都很小时跳过共同的前几步。这里的 D 是三次项系数，与上面的导数分开使用。
- 运动时，公共前缀之后在桌面最多再算 160 步，较小窗口 112 步。停下先补到 320 步，再按画幅补到 1152 或 640 步，合计最多 2048 步。超采样、重定基和边缘复算用于减少锯齿及相消误差。边界会随取样、浮点精度和迭代预算有细小变化。
- 海陆轮廓取自逃逸计算。高差、裂隙、波纹、太阳入射角、晨雾和极光色均是光照与材质设计，没有真实的海拔、时区或地理比例。晨光在 10⁴ 到 10¹¹ 倍间过渡到正午，10¹⁹ 到 10²⁷ 倍间过渡到夜色。

## 素材与许可

- 计算、着色器、噪声、玻璃珠和 Web Audio 合成音效均为本作原创。没有外部照片、采样、模型、HDRI、视频或预先生成的放大帧。宽屏和手机的加载封面由本作实时开场去掉界面后截取，只供站点载入时显示，渲染器不读取封面。
- 软件与原创视觉、文字遵循项目 [LICENSING.md](../../../../../LICENSING.md) 的归属与授权。控件沿用站内 world-kit 和已安装的 [Phosphor Icons](https://github.com/phosphor-icons/react/blob/master/LICENSE)（MIT，Copyright © 2020 Phosphor Icons，许可见 @phosphor-icons/react/LICENSE）。未增加依赖。
