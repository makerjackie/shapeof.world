# 看清一个黑洞

素材与许可复核：**2026-12-23**。四个视角是同一个不自转的黑洞，光线全部在浏览器里算，没有预先算好的画面或数据表。

## 模型

长度以黑洞半径 r_s = 2GM/c² 为 1，光速为 1。盘在一个平面上，从上方看逆时针转。

| 用在哪 | 数 | 来源 |
| --- | --- | --- |
| 光线怎样弯 | 不自转黑洞（史瓦西）外的光线方程，逐步积分 | Carroll 讲义第 7 章，[gr-qc/9712019](https://arxiv.org/abs/gr-qc/9712019) |
| 盘的内缘 3 r_s | 再往里没有稳定的圆轨道 | 同上，式 7.55 |
| 盘的外缘 12 r_s | 示意。再宽，近端就会挡住脚下那道弧 | |
| 盘上气体的速度 | 圆轨道速度，内缘处约为光速的一半 | 同上 |
| 一边亮一边暗 | 频率变为 g 倍，亮度变为 g⁴ 倍，颜色按变化后的温度取 | 同上；[James 等（2015）](https://arxiv.org/abs/1502.03808) |
| 模糊的程度 | 高斯，等效 20 微角秒（M87 的影子约 42 微角秒） | [EHT（2019）](https://arxiv.org/abs/1906.11238) |
| 模糊画面的配色 | 由黑到红、橙、黄的常用渐变 | 示意 |
| 影子是黑洞的 2.6 倍宽 | 3√3/2 | 同上 |
| 飞船旁的黑洞质量 | 65 亿个太阳，r_s 约 192 亿公里 | 同上。恒星法和气体法得到的更小 |
| 悬停的体重 | GM/r² ÷ √(1 − r_s/r) | Carroll 第 7 章 |
| 悬停的时间快慢 | 1 ÷ √(1 − r_s/r) | 同上，式 7.61 |
| 熄火与飞越 | 自由下落的轨道方程，四阶龙格库塔积分 | 同上 |
| 在快船上看出去 | 光行差：前方的景物往一起挤 | 狭义相对论 |

- 「让光走直线」是把黑洞的质量连续减到 0，盘和镜头不动。每一帧都单独求解，没有把两张图混在一起。黑洞越轻，气体转得越慢，所以最后盘的左右一样亮。盘的大小没有跟着变。
- 「没有气体」用的是同一个方程的精确积分（椭圆积分），逐角度列表后查用。「把黑洞拿走」也是减质量。
- 熄火：从 18 r_s 起步，速度 0.18c，绕行时离中心 14 到 26.5 r_s，不会掉进去，也不会飞走。手机和电脑相同。
- 飞越：从 40 r_s 以 0.2c 飞来，最近约 7.8 r_s。
- 画面里 1 秒的长短写在飞船视角的控制条旁边。

形状对照：[NASA 戈达德 / Jeremy Schnittman 的吸积盘可视化](https://science.nasa.gov/svs/black-hole-accretion-disk-visualization/) 和 [NASA 黑洞的各个部分](https://science.nasa.gov/universe/black-holes/anatomy/)。只用来核对，没有使用其中的图像。

## 界面上写明的边界

- 黑洞不自转；真实的黑洞都在转。
- 盘画得理想化地薄；观测到的盘厚得多（[EHT 问答](https://eventhorizontelescope.org/faq)）。靠近时能看见的薄云层是为了好看。
- 盘的颜色、细纹和转动快慢是示意。
- 开场那圈模糊的光是自己算出来的画面抹糊的，没有使用 EHT 的照片。

## 素材

### 飞船（`assets/ship*`）

- 作者 **Eric Bruneton**，[black_hole_shader](https://github.com/ebruneton/black_hole_shader)，版本 [`e72b3f29`](https://github.com/ebruneton/black_hole_shader/tree/e72b3f293409893a6fa25528b29572c96fc57f57)，**BSD-3-Clause**，全文见 `public/assets/oss-source/LICENSE-black-hole-shader.txt`。
- 只用了火箭的网格和三张贴图；网格换了更小的打包方式，形状没变。着色是自己写的。作者没有为本项目背书。
- 画法参考过他的论文 [arXiv:2010.08735](https://arxiv.org/abs/2010.08735)，没有使用他的着色器代码和数据表。

### 银河（`/assets/black-hole-flyby/v1/`，打开「没有气体」时才下载）

| 文件 | 内容 | 原图 |
| --- | --- | --- |
| `sky.webp` | 去掉亮星的全天银河 | [eso0932a](https://www.eso.org/public/images/eso0932a/)，署名 ESO/S. Brunier |
| `centre.webp` | 去掉亮星的银河中心 | [eso0934a](https://www.eso.org/public/images/eso0934a/)，署名 ESO/S. Guisard (www.eso.org/~sguisard) |
| `grain.webp` | 银河中心的细小起伏，可重复平铺 | 同上 |
| `stars.gz` | 24 万颗亮星的位置、颜色和亮度 | 从上面两张照片里分出来，暗星略去 |

- 许可：两张都是 **CC BY 4.0**，可商用、可修改、不用申请。条件是完整署名清楚可见、标明改动、不暗示 ESO 背书。[条款](https://www.eso.org/public/outreach/copyright/) 2026-12-23 查阅。
- 改动：把亮星从照片里分离出来，另存成列表；其余部分重新调色、压高光、提对比、略微偏暖；两张按星点位置对齐后拼接。没有使用生成式 AI。
- 这个视角一直显示完整署名，隐藏控件时也在。
- `stars.gz` 由 `tools/pack-stars.mjs` 从分离出来的星表打包。

### 其他

- `assets/still-*.webp`：本世界自己渲染的画面，只在浏览器不能画 WebGL 2 时显示。`still-sky.webp` 含上面两张银河照片，同样署名。
- `blue-noise.ts`、背景里的星星、盘的纹理：程序生成。
- 声音：`black-hole-flyby-audio.ts` 用 Web Audio 实时合成，没有录音或采样，不代表太空里有声音。
- 海报：本世界自己渲染的画面。
