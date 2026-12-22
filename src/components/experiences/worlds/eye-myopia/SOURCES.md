# SOURCES — 眼睛与近视（`eye-myopia`）

## 1. 光学模型眼参数（真实光线追迹引擎）

- **核心计算模型**：Navarro, R., Santamaría, J., & Bescós, J. (1985). Accommodation-dependent model of the human eye with aspherics. *Journal of the Optical Society of America A*, 2(8), 1273–1281. <https://doi.org/10.1364/JOSAA.2.001273>
  - 四面圆锥非球面参数（角膜前/后表面、晶状体前/后表面，含负号圆锥常数 `Q` 与调节方程 `R3(A), R4(A), d2(A), d3(A), n3(A), Q3(A), Q4(A)`）。
  - 参考波长 `587.6–589.3 nm`（d 线），眼轴 `L = 24.00 mm` 时近轴焦距位于 `24.004 mm`（`+0.011 D` 微弱远视，正=远视、负=近视），`ΔL = +1.0 mm` 时屈光变化约 `-2.63 D/mm`（与 ABCD 矩阵复核一致）。
  - 色散采样参考 Navarro (1985) F（486.1 nm）/ d（587.6 nm）/ C（656.3 nm）三波段。
- **对照参考模型**：Gullstrand, A. (1909). Appendix II in Helmholtz, H. von, *Handbuch der physiologischen Optik* (3rd ed., Vol. 1). Leopold Voss.（亦见 Atchison, D. A., & Smith, G., 2000, *Optics of the Human Eye*）。
  - 六面精确模型眼（含晶状体皮质/核心双层结构）；松弛态等效光焦度 `58.64 D`，焦点 `24.385 mm`（眼轴 24.0 mm 时远视 `+1.01 D`），最大调节幅度约 `10.9 D`。
- **调节幅度年龄上限**：Hofstetter 平均经验公式 `A_max = 18.5 - 0.30 × age`（限幅 `[0.5, 14.0] D`），用于老花（调节力下降）趋势示意。
- **激光角膜切削估算**：Munnerlyn 近似公式 `depth_μm ≈ |D| × opticalZone² / 3`，仅作教学数量级展示，实际临床方案还包含过渡区、波前优化与个体角膜厚度安全评估。
- **生理盲点几何位置**：Wandell, B. A. (1995), *Foundations of Vision*; Purves, D. et al. (2018), *Neuroscience* (6th ed.)。视盘位于黄斑鼻侧视网膜，投射到**颞侧视野约 `15°`、水平子午线下方约 `1.5°`**（宽约 `5.5°` × 高约 `7.5°`）。
- **许可**：已发表经典光学论文与教科书数值常数。

## 2. 近视流行病学与防控数据

- Holden, B. A., et al. (2016). Global Prevalence of Myopia and High Myopia and Temporal Trends from 2000 through 2050. *Ophthalmology*, 123(5), 1036–1042. <https://doi.org/10.1016/j.ophtha.2016.01.006>（2050 年预测全球约 `47.58 亿` 人近视、`49.8%`；高度近视定义为 `≤ -5.00 D`，预测 `9.38 亿`、`9.8%`）。
- World Health Organization (2019). *World report on vision*. Geneva: WHO. ISBN 978-92-4-151657-0. <https://www.who.int/publications/i/item/9789241516570>（估算全球约 `26 亿` 人近视，含约 `3.12 亿` 19 岁以下儿童青少年）。
- He, M., et al. (2015). Effect of Time Spent Outdoors at School on the Development of Myopia Among Children in China: A Randomized Clinical Trial. *JAMA*, 314(11), 1142–1148. <https://doi.org/10.1001/jama.2015.10803>（广州 3 年随机对照试验：在校每日增加 40 分钟户外活动，3 年累积近视发生率由 `39.5%` 降至 `30.4%`）。

## 3. 解剖参考网格核对

- 上游公开参考资产：HuBMAP Human Reference Atlas `3d-vh-m-eye-l.glb` v1.4（`CC BY 4.0`，来源 <https://ccf-ontology.hubmapconsortium.org/objects/v1.4/3d-vh-m-eye-l.glb>），由项目科学资产管线减面整理并核对眼球包围盒尺寸（约 `24.5 × 24.4 × 25.8 mm`）与视盘偏心角度（中心凹鼻侧 ~`13.7°`）。
- 本世界当前默认采用与 Navarro (1985) 参数实时几何耦合的程序化剖面光学眼球（确保拉动眼轴、调节力、OK 镜压平与激光切削时各折射面弧度与光路追迹严格一致）。

## 4. 简化与免责声明

- **非医疗建议**：本世界仅用于科学教育与光学直观演示，**不构成医疗建议，不替任何人判断诊断、防控方案或是否适合接受近视手术**。
- **结构与视网膜细胞示意**：眼球剖面外壁纹理、视网膜血管分支、视杆/视锥细胞密度与 S/M/L 假彩着色均为教学解剖示意，与真实光学追迹计算结合呈现；色觉模拟矩阵为近似二色觉线性映射，个体感知差异较大。
- **视觉模糊体验**：“我不戴眼镜看到的世界”采用椭圆光圈点扩散核（PSF）在浏览器端实时近似散光拉伸与夜景光斑，便于直观理解弥散圆与矫正前后差异，不替代专业验光。
- **高调节误差说明**：Navarro (1985) 调节方程在 `A = 10 D` 高需求处与近轴理论值存在约 `0.5 D` 已知偏差（模型原本为拟合人眼球差曲线而标定）。
