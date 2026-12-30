# 搅一杯咖啡

## 流体

- 实时求解二维不可压缩流动，用 Jos Stam 的稳定流体法（[Stable Fluids, SIGGRAPH 1999](https://www.dgp.toronto.edu/public_user/stam/reality/Research/pdf/ns.pdf)），再加涡度约束补回数值耗散掉的小旋涡（[Fedkiw, Stam, Jensen, Visual Simulation of Smoke, SIGGRAPH 2001](https://web.stanford.edu/class/cs237d/smoke.pdf)）。每只杯子一块 128 × 128 的速度场和 768 × 768 的奶。
- 杯子边缘速度归零。奶只被水带着走，不影响水。
- 简化：只算液面这一层，没有杯子深处的环流、液面起伏和奶的浮沉。液体的黏度用“速度每秒衰减多少”近似（咖啡 0.3，蜂蜜 5，见 cup-model.ts），不是真实黏度值。
- 真实的黏度差得更多：室温下水约 1 mPa·s；六种希腊蜂蜜在 25 到 45 °C、不同含水量下测得 421 到 23405 mPa·s，越凉、越干越黏（[Yanniotis 等，2006，Journal of Food Engineering 72，372–377](https://doi.org/10.1016/j.jfoodeng.2004.12.017)）。文中“黏几千倍”指室温下的情形。真的蜂蜜在勺子停下后几乎立刻不动，画面里让它多动一会儿。
- 旋涡为什么出现在快慢交界处：剪切层失稳和射流头部的旋涡对，见 Van Dyke, *An Album of Fluid Motion*（Parabolic Press，1982）；杯中搅出的一对旋涡是二维动量偶极子，见 [van Heijst & Flór, Nature 340, 1989](https://doi.org/10.1038/340212a0)。

## 画面

- 桌子、杯子、奶罐、勺子由 `art/table.blend.py` 在 Blender 里建模并用 Cycles 渲染，本站自制。横竖两种构图各渲染两张：杯里是咖啡和蜂蜜，以及两杯都是奶。实时算出的奶决定每个像素用哪一张，所以奶和杯子在同一束光里。
- 木纹：Poly Haven [Oak Wood Planks](https://polyhaven.com/a/oak_wood_planks)，CC0。
- 蜂蜜的深浅、杯壁对侧那道亮光和几个小气泡是在 `table.ts` 里加在渲染图上的，按“越深越暗、阳光从一侧进去在另一侧聚起来”画，不是光线计算的结果。气泡不会动。

## 声音来源

本轮新增的拟音和环境声音由 OpenAI Sound 生成。生成提示词和剪辑区间见 [声音清单](../../../../../scripts/sound/prompts.json) 中的 `fluid-sim`。成品随站点及离线应用提供，按仓库 `LICENSING.md` 的原创内容条款使用。
