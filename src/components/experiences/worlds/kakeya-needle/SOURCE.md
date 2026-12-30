# 一根长杆掉个头（挂谷针问题）

## 数学

- 杆子当成长度为 1、没有宽度的线段。面积一律和“原地转半圈”扫出的整圆（π/4）比，整圆算十成。
- 三尖形（三尖内摆线，小圆半径 1/4、大圆半径 3/4）：任意切线被截下的一段恒为 1，面积 π/8，正好五成。见 [MathWorld, Deltoid](https://mathworld.wolfram.com/Deltoid.html)、[Kakeya Needle Problem](https://mathworld.wolfram.com/KakeyaNeedleProblem.html)。
- 历史：挂谷宗一 1917 年提出问题，当时猜三尖形最小。Besicovitch 证明可以任意小：[On Kakeya's problem and a similar one, Mathematische Zeitschrift 27, 312–320, 1928](https://doi.org/10.1007/BF01171101)。
- 细条：高为 1 的正三角形从顶点切成 2^k 条，沿底边平移叠合（Perron 树）。每一步的平移量取 Schoenberg 的做法，叠完的面积恰好是原三角形的 2/(k+2)，k 越大越小，没有正的下限，也到不了零。
- 三堆各转 60°，合起来覆盖所有方向。三堆互相重叠的部分只算一次，数值求积得到（单位：成）：k = 0…10 依次为 11.4、8.2、7.2、6.6、5.8、5.2、4.6、4.2、3.8、3.6、3.3。`needle.test.ts` 会重新算一遍。所以 32 条（5.2 成）还不如三尖形，64 条（4.6 成）才少过它。
- 在相邻两条之间换轨用 Pál 的办法：沿自身方向滑出很远，转一个很小的角，再滑回来。线段沿自身滑动不扫面积，滑得越远要转的角越小，额外面积可以任意小，所以没有算进画面里的数字，页面的说明里写了。
- 三维的情形：[Hong Wang、Joshua Zahl, Volume estimates for unions of convex sets, and the Kakeya set conjecture in three dimensions, arXiv:2502.17655, 2025](https://arxiv.org/abs/2502.17655)。结论讲的是维数，不是体积有正下限。
- 自己拖动时，扫过的面积在 640 × 640 的格子上数出来，误差约百分之一。

## 画面

- 雪面、雪堆、影子、木杆由着色器实时画出，本站自制。木杆画出了粗细，算面积时没有计入。
- 拖动时杆子怎么跟着走，是“整根杆子动得尽量少”的近似，不是摩擦力的完整计算。
- 雪下的地面：Poly Haven [Forest Leaves 04](https://polyhaven.com/a/forest_leaves_04)，CC0。

## 声音来源

本轮新增的拟音和环境声音由 OpenAI Sound 生成。生成提示词和剪辑区间见 [声音清单](../../../../../scripts/sound/prompts.json) 中的 `kakeya-needle`。成品随站点及离线应用提供，按仓库 `LICENSING.md` 的原创内容条款使用。
