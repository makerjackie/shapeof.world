# SOURCES — 心脏（`heart`）科学数据与合规资产清单

> 状态：全部第一批（PTB-XL 真实心电 + 传导生理时序）与第二批（HuBMAP HRA 压缩 3D 心脏 GLB + 节点索引）均已落地并完成核验。

## 1. 真实 12 导联心电图样本 — PhysioNet PTB-XL v1.0.3

- **文件**：`ptbxl-samples.json`（39.64 KB，含 6 条经人工核验、无明显基线/工频伪差的真实 100 Hz Lead II 波形与原始临床报告原文）
- **选用记录 ID**：
  - `ecg_id = 3` (`records100/00000/00003_lr`)：正常窦性心律（NORM + SR，`63.6 bpm`；`single_beat_multilead_mV` 中 `lead_order` 列出 PTB-XL 标准 12 导联顺序，`leads` 实际包含 `I / II / III / V1 / V5` 5 条代表导联单周期毫伏数据）
  - `ecg_id = 330` (`records100/00000/00330_lr`)：心房颤动（AFIB，RR 720–1370 ms）
  - `ecg_id = 218` (`records100/00000/00218_lr`)：一度房室传导阻滞（1AVB，截取干净片段 2.5–9.5 s）
  - `ecg_id = 959` (`records100/00000/00959_lr`)：三度（完全性）房室传导阻滞伴室性逸搏（3AVB，40.2 bpm）
  - `ecg_id = 219` (`records100/00000/00219_lr`)：室性期前收缩 / 室性早搏（PVC，截取 2.5–10.0 s，620 ms 早搏 + 1010 ms 代偿）
  - `ecg_id = 1919` (`records100/01000/01919_lr`)：阵发性室上性心动过速（PSVT/SVTAC，截取 0–6.0 s，170.5 bpm）
- **来源 URL**：<https://physionet.org/content/ptb-xl/1.0.3/>（开放镜像：<https://physionet-open.s3.amazonaws.com/ptb-xl/1.0.3/>）
- **许可**：Creative Commons Attribution 4.0 International (`CC BY 4.0`) — 允许商用与改编，需署名。
- **许可原文摘录**（核自 `LICENSE.txt`）：`Creative Commons Attribution 4.0 International Public License` (<https://creativecommons.org/licenses/by/4.0/legalcode>)。
- **要求署名**：
  - Wagner, P., Strodthoff, N., Bousseljot, R.-D., Samek, W., & Schaeffter, T. (2022). *PTB-XL, a large publicly available electrocardiography dataset (version 1.0.3).* PhysioNet. <https://doi.org/10.13026/kfzx-aw45>
  - Wagner, P., et al. (2020). PTB-XL, a large publicly available electrocardiography dataset. *Scientific Data*, 7, 154. <https://doi.org/10.1038/s41597-020-0495-6>
  - Goldberger, A., et al. (2000). PhysioBank, PhysioToolkit, and PhysioNet. *Circulation*, 101(23), e215–e220.
- **简化与加工说明**：提取原始 100 Hz 毫伏值并四舍五入至 3 位小数，未做滤波或合成伪造；R 峰与代表性单周期 P/Q/R/S/T 时刻由简易阈值算法估算，仅供教学对齐，非临床测量。

## 2. 生理电传导与心动周期时序

- **文件**：`conduction-timings.json`（含显式 `time_origins` 双时间原点说明及 `sa_node_relative_start_ms` / `sa_node_relative_end_ms` 统一时钟对齐字段，中英双语）
- **性质**：教科书公开生理学参考数值（非版权内容），仅作为动画时序驱动依据。
- **参考出处**：
  - Hall, J. E., & Hall, M. E. (2020). *Guyton and Hall Textbook of Medical Physiology* (14th ed.). Elsevier.
  - Klabunde, R. E. (2021). *Cardiovascular Physiology Concepts* (3rd ed.). Wolters Kluwer.
  - Katz, A. M. (2011). *Physiology of the Heart* (5th ed.). Lippincott Williams & Wilkins.

## 3. 3D 解剖心脏网格 — HuBMAP Human Reference Atlas

- **文件**：`heart-hra.glb`（**1.04 MB**，**59,163** 三角面，零 `badVerts`）+ `heart-nodes.json`（含 14 个带名网格包围盒/中心点/中英文标注）
- **包含结构**：四腔室（左/右心房、左/右心室）、室间隔、5 块乳头肌、全部 4 个瓣膜（主动脉瓣、肺动脉瓣、二尖瓣、三尖瓣）。
- **不包含结构**：外心包/心肌外膜整壳、大血管干、冠状动脉及电传导系统（需由前端程序化叠加与动画驱动）。
- **原始来源 URL**：<https://ccf-ontology.hubmapconsortium.org/objects/v1.2/VH_F_Heart.glb>（原始 1.66 MB / 85,914 三角面）
- **库页面**：<https://humanatlas.io/3d-reference-library>
- **许可**：Creative Commons Attribution 4.0 International (`CC BY 4.0`) — 允许商用与改编，需署名。
- **许可原文摘录**（核自 `hubmapconsortium/ccf-3d-reference-object-library` 仓库 `LICENSE`）：`Attribution 4.0 International` (<https://creativecommons.org/licenses/by/4.0/legalcode>)。
- **要求署名**：
  - Browne, K., Schlehlein, H., Herr, B. W. II, Quardokus, E. M., Bueckle, A., & Börner, K. *HuBMAP CCF 3D Reference Object Library.* Human Reference Atlas. Available at: <https://humanatlas.io/3d-reference-library>
  - 底层 Visible Human 数据致谢：Ackerman, M. J. (1998), *Proceedings of the IEEE*, 86(3):504–511; Spitzer, V. M., & Whitlock, D. G. (2002), *The Anatomical Record*, 253(2):49–57.
- **减面与改造说明**：使用 `@gltf-transform/core` + `meshoptimizer` 按 `1e-6 m` 位置容差焊接 Maya 导出的分离顶点、自适应保真减面（瓣膜保持 70%–90% 面数，整体 -31.1%）、重算平滑面积加权顶点法线、剥离无贴图冗余属性并执行 `dedup + prune`。输出为**标准 glTF 2.0 二进制**，无需 Draco/Meshopt 解码器，可直接用基础 `GLTFLoader` 加载。坐标单位为米（包围盒约 `0.143 × 0.110 × 0.102 m`）。

## 合规与安全声明

- 本资产包不含 CC BY-NC、Allen 研究所数据或 Z-Anatomy 内耳/肾资产。
- 仅用于科学教育可视化，不构成医疗建议或临床诊断。
- 血液红蓝着色为解剖学惯例示意色；电传导路径动画为基于教科书时序的理想化呈现。
