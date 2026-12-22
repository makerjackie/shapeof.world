# 数据与结构来源声明（`immune-system`）

> 核对日期：2026-12-22。所有来源均为**可商用且无需额外申请许可**的开放数据（CC0 1.0 公有领域声明或已发表学术论文数值参数）。未使用 RCSB PDB「每月分子（Molecule of the Month）」文章正文或任何 Allen 研究所非商用数据。

## 1. 真实三维分子结构（RCSB PDB / wwPDB）

- **许可协议**：**CC0 1.0 Universal (Public Domain Dedication)**
- **官方许可页**：<https://www.rcsb.org/pages/usage-policy>
- **政策核对摘要**：wwPDB/RCSB PDB 归档的结构坐标数据文件与 API 元数据均以 CC0 1.0 发布至全球公有领域，允许复制、修改、分发与商用，无需申请许可；建议向原始结构作者与 RCSB PDB 致谢。（注意：PDB-101「每月分子」插图为 CC BY 4.0，正文受版权保护，本项目均**未**使用。）

| 文件 | PDB ID | 结构名称 | 实验方法 / 分辨率 | 分子量 / 沉积原子数 | 预处理采样 | 原始文献（致谢） |
| --- | --- | --- | --- | --- | --- | --- |
| `1HZH.json` (31.0 KB) | [`1HZH`](https://www.rcsb.org/structure/1HZH) | Crystal structure of the intact human IgG1 b12 antibody (anti-HIV-1 gp120) | X-ray / 2.7 Å | 151.63 kDa / 10,647 原子 | Model 1 全链 `Cα` **stride=1**（1,331 点；4 链 `H/K/L/M`；标注 VH/CH1/hinge/CH2/CH3/VL/CL 结构域及两个 Fab CDR 结合尖端、铰链与 Fc 区） | Saphire EO et al. *Science*. 2001;293:1155–1159. doi:10.1126/science.1061692 |
| `7KNB.json` (80.2 KB) | [`7KNB`](https://www.rcsb.org/structure/7KNB) | Cryo-EM structure of single ACE2-bound SARS-CoV-2 trimer spike at pH 7.4 | Cryo-EM / 3.93 Å | 508.65 kDa / 29,224 原子 | Model 1 全链 `Cα` **stride=1**（3,637 点；Spike 三聚体 `A/B/C` + 宿主受体 ACE2 `D`；标注 NTD/RBD/S1/S2/ACE2 结构域与实测 RBD–ACE2 接触热点残基：A475, G476, S477, F486, Y489, T500, N501, G502, V503, Y505） | Zhou T et al. *Cell Host Microbe*. 2020;28:867–879.e5. doi:10.1016/j.chom.2020.11.004 |

### 跨病毒结构配对说明（重要 — 前端 UI 需同步标注）

- **`1HZH` 是抗 HIV-1 gp120 的人源 IgG1 b12 抗体**，并非针对 SARS-CoV-2 刺突蛋白（`7KNB`）的特异中和抗体克隆。本项目以 `1HZH` 作为**完整人源 IgG1 典型 Y 形折叠结构模板**，与代表性包膜病毒刺突/受体复合物（`7KNB`）并置展示抗体阻断 RBD 结合 ACE2 的空间位阻机制（两者非天然共晶复合物）。

### 预处理与简化说明

- 离线脚本：`shared-assets/scripts/preprocess_pdb.py`（从 RCSB 官方 mmCIF `.cif.gz` 解析 Model 1 蛋白 `Cα` 主链，去除水分子及外围糖基 `NAG` 杂原子以便 60 FPS `InstancedMesh` 渲染，坐标平移至复合物质心并保留 0.1 Å 精度；单位为 Å，`scaleToNm = 0.1`）。
- 抗体与刺突蛋白表面球体为真实 `Cα` 骨架坐标粗粒化呈现，并非全原子电子云或显式溶剂分子动力学轨迹。
- **独立设计说明**：Day 0 入侵序幕概念参考了病毒吸附膜融合机制，未修改也不跨世界 import 站内 `virus-entry/` 目录。

## 2. 宿主内免疫动力学参数（`immune-kinetics.json`）

- **性质**：已发表数学模型方程与实测数量级参数（科学事实与数值，不受版权限制）。
- **核心文献**：
  1. Baccam P, Beauchemin C, Macken CA, Hayden FG, Perelson AS. *Kinetics of influenza A virus infection in humans.* **J Virol.** 2006;80(15):7590–7599. doi:10.1128/JVI.01623-05 (PMID: 16840338, PMC1563736) — 靶细胞受限 + 潜伏期（eclipse phase）ODE 模型框架及人 H1N1 挑战试验基准参数量级（$T_0 = 4\times 10^8$，$\beta \approx 3.2\times 10^{-5}$，$k = 4.0\text{ d}^{-1}$，$p \approx 4.6\times 10^{-2}$，$c \approx 5.2\text{ d}^{-1}$，$\delta \approx 5.2\text{ d}^{-1}$，$R_0 \approx 21.8$）。
  2. Miao H, Hollenbaugh JA, Zand MS, Holden-Wiltse J, Mosmann TR, Perelson AS, Wu H, Topham DJ. *Quantifying the early immune response and adaptive immune response kinetics in mice infected with influenza A virus.* **J Virol.** 2010;84(13):6687–6698. doi:10.1128/JVI.00266-10 (PMID: 20410284, PMC2903284) — 适应性免疫启动前后（Day 5 前后）受感染细胞半衰期从 $\sim 1.2$ 天骤降至 $\sim 0.5$ 天（CD8⁺ CTL 驱动）、游离病毒半衰期从 $\sim 4$ 小时骤降至 $\sim 1.8$ 分钟（小鼠肺 IgM 驱动）的实测动力学相变。
  3. Pawelek KA, Huynh GT, Quinlivan M, Cullinane A, Rong L, Perelson AS. *Modeling within-host dynamics of influenza virus infection including immune responses.* **PLoS Comput Biol.** 2012;8(6):e1002588. doi:10.1371/journal.pcbi.1002588 — I 型干扰素抗病毒保护状态与适应性免疫耦合的概念框架。

### 教学范围、简化与免责声明

- **跨病原体/跨物种教学模型说明**：本体验以「典型急性呼吸道病毒感染」为教学框架，动力学参数锚定人甲型流感 H1N1（Baccam 2006）与小鼠甲流免疫半衰期相变（Miao 2010），分子尺度选用代表性包膜病毒刺突/受体复合物（`7KNB`）与典型人 IgG1 模板（`1HZH`），并非针对单一病原体或特定临床患者的拟合。
- **曲线特征与靶细胞耗竭说明**：`ifn`、`ctl`、`igm`、`igg`、`memory` 采用 0–100 / 0–10 归一化教学显示尺度与平滑 Hill 延迟门控。在未接种初次免疫（target-cell-limited）曲线中，高初始剂量（`primary_high`）因更早耗竭易感上皮靶细胞（`targetPct`），峰值与下降略早于低剂量（`primary_low`）；已接种二次回忆免疫（`vaccinated_medium`）因预存中和 IgG 与快速回忆应答，峰值（`log10V=0.47`）显著低于未接种（`5.94`）且**更早清除**（`Day 2.6` vs `Day 5.2`），全程（Day 5/7/14）均低于初次感染曲线。
- 细胞形态、数量比例及淋巴结扩增动画均为有科学依据的简化示意，**不构成医疗或诊断建议**。

## 3. 前端三维渲染与交互实现补充说明
- **分子尺度 (`molecular`)**：直接从 `./data/1HZH.json`（1,331 `Cα`）与 `./data/7KNB.json`（3,637 `Cα`）通过 `InstancedMesh` 渲染，按结构域（RBD / ACE2 / NTD / S2 / VH / VL / hinge）着色并高亮实测结合热点。前端画面明确注明 `1HZH`（抗 HIV-1 b12）仅作完整人 IgG1 典型 Y 形结构模板，并非针对 `7KNB` 刺突的特异克隆。
- **细胞与组织尺度 (`cell` / `tissue`)**：无合规商用开放细胞网格模型（严禁 Allen 研究所非商用数据），上皮层、淋巴管、淋巴结生发中心扩增（1→2→4→8→16）、巨噬细胞伪足吞噬、树突状细胞呈递、CD4⁺/CD8⁺ T 细胞、浆细胞与记忆细胞均为原创暗场 Fresnel 着色器示意几何。
- **动力学联动**：前端 `kinetics.ts` 使用与 Baccam 2006 / Miao 2010 概念一致的 10 变量 RK4 归一化教学常微分方程模型，实时响应初始病毒剂量（低/中/高）与免疫记忆状态（未接种初次免疫 vs 已接种二次回忆免疫），并在界面标注非临床预测。
