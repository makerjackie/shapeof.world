# 院子里的虫洞

资料访问日期均为 2026-12-30。下面分开列出文献结果、选定的演示参数和近景近似。

## 物理依据

| 画面里的说法 | 数值或条件 | 出处 |
| --- | --- | --- |
| 这是一种假想的可穿越虫洞，尚无观测证据。 | 两处景物都是虚构的。没有用天文照片指认虫洞。 | [NASA Goddard，Cosmicopia，关于虫洞的问答](https://science.gsfc.nasa.gov/attic/cosmicopia.gsfc.nasa.gov/qa_sp_sl.html) |
| 此模型的口是球面，可以从各个方位进入。 | 固定时刻、固定径向坐标 ℓ 的截面是面积 4πr² 的二球面。结论限于这里的球对称模型。 | [James、von Tunzelmann、Franklin、Thorne，Visualizing Interstellar’s Wormhole，2015](https://arxiv.org/pdf/1502.03809)，第 II 节，式 (1)、(2)、(5a–c) |
| 光能穿过喉部，也能被偏折回原来一侧。贴近分界线的光可绕行多圈。 | 下述三参数度规和光线方程。 | [James 等，2015](https://arxiv.org/pdf/1502.03809)，式 (5)、(7)，附录 A 式 (A.4) 至 (A.9) |
| 静止的院子不受这个虫洞的额外潮汐拉扯。 | 本模型的时间项是常数，静止时的潮汐项为零。运动时横向潮汐项仍可非零。没有推断人可以安全通过两米的口。 | [Morris、Thorne，1988](https://doi.org/10.1119/1.15620)，式 (49)、(50) 和附录 A，[论文扫描件](https://pages.jh.edu/rrynasi1/spacetime/eprints/Morris%2BThorne1988WormholesInSpacetime%2BTheirUseForInterstellarTravel.pdf) |
| 用 Ellis 解独立核对偏折角。 | 对从无穷远出发又回到同一侧无穷远的光线，α = 2K(ρ/b) − π，b > ρ。K 的参数在这里按模数写。 | [Nakajima、Asada，Deflection angle of light in an Ellis wormhole geometry，2012](https://arxiv.org/pdf/1204.3710)，式 (9)，文中的 a 对应这里的 ρ |
| 维持这类静态喉部，所需的物质条件很特殊。 | 在论文所述条件下，喉部附近需要违反类光能量条件（null energy condition）。不能由这个静态解推出洞口必然在某个时刻闭合。 | [Hochberg、Visser，Geometric structure of the generic static traversable wormhole throat，1997](https://arxiv.org/abs/gr-qc/9704082) |

## 模型和取值

取光速为 1，沿通行方向的有符号固有距离为 ℓ，院子在负侧，山口在正侧。两个示例共用的线元为

    ds² = −dt² + dℓ² + r(ℓ)² (dθ² + sin²θ dφ²)

- 画面采用 James 等的三参数 Dneg 轮廓。|ℓ| ≤ a 时 r = ρ，外侧取 x = 2(|ℓ| − a)/(πM)，r = ρ + M [x arctan x − ln(1 + x²)/2]。
- 导演稿指定直径约两米，本作取周长半径 ρ = 1 米，球面大圆周长 2π 米。为使洞口轮廓紧凑，设 a = 0.008 米，M = 0.018 米，即等半径段长 2a = 0.016 米，式 (7) 的透镜宽度 W ≈ 1.42953 M ≈ 0.0257 米。M 在这里有长度单位。参数是造景选择，没有观测值。
- Ellis 轮廓 r = √(ℓ² + ρ²) 用作独立算例。代码用 M 为零标记此算例，三参数式的 M → 0 极限并不等于这个解。
- 球对称性允许每条光线单独选赤道面。设入射方向与前轴夹角为 ψ，冲量参数 b = r(ℓ₀) sin ψ，则 (dℓ/dt)² = 1 − b²/r²，dφ/dt = b/r²。从院侧朝洞口发出的光线在 b < ρ 时穿过，b > ρ 时在 r = b 处折返。b = ρ 的临界光线渐近于圆轨道，无远方终点。
- `model.ts` 沿实际路径按段积分 |dφ/dℓ| = b/(r√(r² − b²))。把半径最小处和无穷远之间的距离换元为 [u/(1−u)]²，用高斯求积，喉管内的常数段直接求积。两侧各有 768 个非均匀采样点。沿径向移动时更新偏折表，绕行只旋转观测基底。着色器按像素反查，分界附近再做 16 次径向子采样。
- `model.test.ts` 以算术几何平均计算上述完全椭圆积分，另用四阶 Runge–Kutta 积分 dpℓ/dt = b² r′/r³ 等哈密顿方程。比较有限相机的方向、两端及中点的连续性、偏折表误差。临界线上没有有限角度可供插值，测试单独检查分界。

## 哪些部分是示意

- 相机从 ℓ = −1.85 米移动至 +2.8 米，视点离地 1.33 米，沿半径进入。坐标和取景、动画时长、天气与声音都由作品设定。球心比砖地高 1.33 米，院、屋、树和垭口的比例没有对应的实地测绘。
- 远景使用对应方向的两套原创全景图。近处的椅、树、布和石堆保留三维顶点。用光线的出射渐近线及其距中心的偏移量 b 估计近场交点，反求每个顶点的屏幕位置。在观察者近侧做局部直线近似。近景只绘制主像及第一支倒像，亚像素处按覆盖率估计。倒影、砖面受光与阴影为实时近似。没有求解含建筑、地球和物质源的全局时空，也没有模拟物体受潮汐形变。
- 绕行画面的小圆盘仅示意一个平面口的透视缩短。它与球形虫洞共用雪山，平面口没有引力偏折。

## 素材和复现

院子、雪山、竹椅、石榴树、布条、天气、环境声及开场图均为本作原创。未使用第三方照片、模型、字体文件、录音、音乐或环境光贴图。论文仅用于核对物理，未取用论文插图或电影画面。代码与原创内容按仓库 [LICENSING.md](../../../../../LICENSING.md) 分别授权。

在仓库根目录用 Blender 后台逐一运行，生成的中间图在 `out/work/`。本轮沙箱用 Blender 的官方 bpy 5.3.1 后台模块运行同一批 Cycles 脚本，使用 CPU。树、椅和风中的布由主题的 TypeScript 几何代码实时生成，滴水、蝉鸣、山风和布声由 Web Audio 合成。

```sh
blender -b --python-exit-code 1 -P scripts/equation-wormhole/garden.py
blender -b --python-exit-code 1 -P scripts/equation-wormhole/pass.py
node scripts/equation-wormhole/pack.mjs garden pass
pnpm assets:shrink src/components/experiences/worlds/equation-wormhole/art
```
