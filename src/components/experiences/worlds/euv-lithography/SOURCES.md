# 开场的尺度与取景

查阅日期均为 2026-12-29。原有锡滴、成像、光路和尺寸对照见 [SOURCE.md](./SOURCE.md)。

| 采纳的说法 | 数值和用法 | 来源 |
| --- | --- | --- |
| 头发丝的粗细因人而异 | 举例取直径 70 µm | 美国环境保护署 [Particulate Matter (PM) Basics](https://www.epa.gov/pm-pollution/particulate-matter-pm-basics) |
| 头发表面的鳞片向同一方向搭接 | 单片典型厚度 0.3–0.5 µm，外露长度 5–10 µm。近景网格取 0.4 µm 和平均 7.2 µm | [Evaluation of Surface Structure and Morphological Phenomena of Caucasian Virgin Hair with Atomic Force Microscopy](https://www.mdpi.com/1648-9144/60/2/297/xml)，Medicina 60 (2024) 297，第 1 节 |
| 低数值孔径 EUV 光刻机的分辨率 | NXE 系列，NA 0.33，13 nm。极紫外光波长另为 13.5 nm | ASML [EUV lithography systems](https://www.asml.com/en/products/euv-lithography-systems) |
| 曝光台上的硅片与单次曝光区域 | 300 mm 圆片，单次扫描最大 26 × 33 mm。片边的图案截到圆形区域内，模型保留一圈空白 | ASML [TWINSCAN NXE:3400B](https://www.asml.com/en/products/euv-lithography-systems/twinscan-nxe3400b) |

**两种算法。** 开场用 13 nm 举例。只比宽度，70,000 ÷ 13 ≈ 5,385，取两位有效数字，约 5,400。进入「有多细」后，每根线都留出等宽空隙，70,000 ÷ (13 + 13) ≈ 2,692，故为约 2,700 根。分辨率、线宽与光的波长是不同的量。

**示意与许可。** 头发用来比大小，真实洁净室不会把头发放到曝光台上。单根线的真实投影不足一像素，按像素覆盖率加粗并着金色，现场标明。发丝弯曲、颜色、鳞片边缘、芯片版图、反光和环境光均为原创程序化示意。引用资料仅取事实，未使用论文照片、厂商图像、贴图、外部模型或其他新增第三方素材。
