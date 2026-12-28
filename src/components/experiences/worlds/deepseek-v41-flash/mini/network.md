# 逐算子网络接口

`network-types.ts` 只提供导航常量和类型。[界面](../lab.ts)直接导入 `network.ts` 与 `panorama.ts`，在入口预览或查看单个算子时才调用 `networkFrame(request)` 生成相应的图。请求沿用本次微型模型的 `run` 和 `lang`。位置、专家、通道和行号在数据中从零开始，`position` 与 `keyPosition` 均计入前置图片，`imageCount` 包含图片行隔及边界。网络视图不接收文件、文件名或像素。

```ts
import { networkFrame } from './mini/network'
const frame = networkFrame({
  run: lab.run, lang: lab.lang, position: lab.position, imageCount: lab.slots,
  op: 'head', channel: 0, temperature: lab.s.temp, seed: lab.s.seed,
  manual: lab.s.manual ? lab.s.choice : undefined,
})
```

每帧的 `source` 为 `mini`，`layer` 为微型编码器 0、解码器 1 或独立的输入输出环节 null。它与公开主干 40 层、真实分词、384 格门控演算及官方 Engram 地址使用不同的参数和索引空间。这里的所有值只解释本次运行的小网络。

## 图形与逐项读法

- `columns[c].values[j]` 是第 c 列第 j 个节点的未舍入值。每帧 2 至 6 列，每列至多 13 项。节点是实数、编号或算子结果，其中部分是神经元激活。标签 `tag` 供三维视图显示，`id` 稳定，`labels` 是可选的逐节点标签。词项的 `ids` 使用分词器 ID，`▁` 代表原有的前导空格。层内 `active` 标识是否入选，未入选专家仍计算了门控分数。
- `edge.from`、`edge.to` 为列索引，`i` 为起点行号，`j` 为终点行号。带符号的 `term` 决定方向和强弱，保留真零。普通乘法项满足 `term ≈ x[i] × weight`。矩阵按输出行、输入列存储，`weight = W[j][i]`。取同一输出节点的所有可加项相加，即得到节点值。
- `fixed` 是固定参数，`fitted` 是用自制短语拟合的系数。只有这两类边表示模型矩阵权重。`scale` 是旋转、归一化或混合系数，`residual` 为直接相加，`product` 的另一个操作数保存在 `weight` 中。专家的 `product` 节点同时画出两个操作数，**两条入边解释同一次乘法，只取一次乘积**。
- `selector` 表示取行或选中 ID，`activation` 表示非线性结果，包含整组归一后的概率、指数和温度平移等操作。这两类边的 `term` 为目标值，`weight = 1` 仅占位，不应显示成线性乘积。激活操作的分母、偏移等可见 `facts`。所有 `facts` 均为数字，布尔值用 0 和 1。
- 整数 ID 和离散选择要求完全相同。加法和按分步展示的先后顺序可能有双精度舍入差异。重建一条边或节点允许绝对误差 10⁻¹⁰。表内数值使用 JavaScript 双精度，界面可按空间取有效位。

## 算子明细

| op | 依次出现的列 id | facts、单位和读法 |
| --- | --- | --- |
| embedding | token → row → embedding | `token` 为文字 ID，由固定规则生成 12 维行向量。乘 `scale` 做 RMS 归一得到 E。若选择图片位置，只读已算出的 slot → embedding |
| memory | embedding → match → gate → write → sum → input | `row2/row3/row4` 为本地小表行号。按 `channel` 给出各行 `k2..k4`、`v2..v4`。键和值分别相加。E 和键分别乘 `embeddingScale`、`keyScale` 做 RMS 归一，点积除以 √12 得 `score`，保留符号开平方得到 `signed`，再取 sigmoid 得 `gate`。写入量为门值乘表值，和 E 相加再乘 `scale`。图片直接归一化，跳过查表 |
| encQ、encK、encV | input → projection → rotated | 输入为上行归一化的 X。矩阵为 12×12。Q/K 的首对坐标按 `angle` 弧度旋转，`cos`、`sin` 是实际使用的系数。V 没有 rotated 列。Q 固定取查询位置。K/V 默认取同一位置，可传 `keyPosition` 查看更早的行 |
| encScore | query → products → dot，prior 与缩放后的 dot 汇入 score → attention | 每一维的边权是那一维的 K。求和后乘 `scale = 1/√12`，再减 `prior` 并加 `adjust`。图中 prior 列给出合计偏移 Δ。最终 `alpha = exp(score − maxScore)/sumExp`，归一覆盖所有可见行 |
| encAttention | scores → attention → terms → context | `channel` 是输出坐标，末列为所有 αᵢ Vᵢ[channel] 的和。L、G 后的数字为从 1 起算的位置。折叠细节见下文 |
| encoder | input、context → sum → normalized | X 与 12 维编码注意力结果相加。最后乘 `scale = 1/√(meanSquare + 10⁻²⁰)`，得到与本次 run 相同的编码器末端状态 |
| decQ、decK、decV、globalK、globalV | input → projection → rotated | 输入为编码器末端状态。解码器局部 K/V 与全局 K/V 使用互不相同的投影。旋转和选行规则同 encQ/K/V |
| decScore、decAttention | 同 encScore、encAttention | `branch` 选择 local 或 global。两支共用一次 softmax。全局 Top-8 先按 `indexScore` 选取，图片行再受 `adjust` 影响。若指定行未参与，`fallback=1`，改看所选分支中权重最高的有效位置，以返回的 `keyPosition` 和 `global` 为准 |
| decoder | input、context → sum → normalized | 编码器状态与联合注意力结果相加，再做 RMS 归一。此处输出记作 Dec，是后续路由和专家的共同输入 |
| router | input → linear → raw，raw 与 bias 汇入 rank，raw 的两项另连 weights | 线性投影 12→8。原分 `s = √softplus(linear)`，按 `s+b` 选出 `first`、`second`，同分优先小编号。入选原分和为 `total`，乘数为 `factor = 1.5 / (total + 10⁻²⁰)`。权重连自原分，挑选偏置只影响名单 |
| expert | input → up 和 gate → silu，两支汇入 product → down | `expert` 指定入选专家 ID 或共享专家 8，无效请求选择排名第一者。上支第 j 项读取第 (j+1) mod 12 项，下支读取第 j 项。SiLU(z)=z/(1+exp(−z))。逐项乘后经对角 down 得到分支输出，尚未乘路由权重。`facts.weight` 为混合系数，`contribution` 为所选通道的已加权值 |
| mix | input、shared、expert1、expert2 → sum → hidden | 先保留 Dec 残差，再依次叠加共享支路和两条路由支路。系数分别为 1、`firstWeight`、`secondWeight`。乘 `scale` 后为 H |
| head | hidden → logits | 前 12 项为 H，末项 `biasIndex=12` 为常数 1，标签 b。第 j 个输出的第 13 条线是拟合的偏置。六个 logit 按原词表顺序排列 |
| sample | logits → shifted → exp → probability → cdf → choice | 正温度时先减 `max` 再除以 `effectiveT`，取指数后除以 `sumExp`。温度 0 则直接取最大项，跳过 shifted 和 exp。概率列仍为词表顺序，CDF 改为概率降序。种子抽样的 `roll` 落入 [left, right)。手选 `manual=1` 直接从概率列连到 ID，可选概率为零的项 |

### 折叠与位置

局部窗口包括自身，最多 128 位。全局位置直接读取本次 run 的 `globalPositions`，至多 8 位。两路覆盖同一位置时，原始的两组投影和加权项分别保留。超过 13 项时，保留查询指定的有效行，再优先保留文字和权重较大的行。余下局部、全局行分别成组，标为 LΣ、GΣ，`ids` 用 −1、−2。折叠组的分数为组内 logsumexp，概率为组内概率之和，值为概率加权均值，`term` 为组内带符号贡献的和。`facts.folded` 为折入各组的原始行数。`localMass` 和 `globalMass` 合计为 1，`imageMass` 是其中属于图像行的部分，不能再相加。

### 全景中的 13 个节点

[panorama.ts](panorama.ts) 的 `panorama(request)` 接受相同的运行结果，忽略 `op`、单通道和专家选择。13 个节点是这一个查询位置的计算路径。它们把同一算子的多个分量合成一组，19 条连接分别传递向量或两个独立的路由系数。连接不另设矩阵权重。查找每笔乘法时，可按 `point.op` 与 `point.expert` 打开相应的单算子图。

| 节点 | 实际传递的量 |
| --- | --- |
| 0 E，1 X | 当前 ID 的嵌入，以及条件记忆写入并归一化后的 12 个值 |
| 2 C0，3 Enc | 编码器的窗口注意力汇总。旁路直接传 X，`Enc = RMSNorm(X + C0)` |
| 4 C1，5 Dec | 解码器的注意力汇总。文字位共同读取局部与全局，`Dec = RMSNorm(Enc + C1)` |
| 6 λ | 8 路的 `ranks` 为 s+b，`active` 给出两项入选标记。`value` 只含由入选原分计算的两个真实系数，各发往一位专家 |
| 7 #a，8 #b，9 S | 三路均接收 Dec。前两路是各自的 Down 乘 λ，S 是固定系数为 1 的共享支路。每一路传递 12 个**已加权**的数。打开单专家图时，末列 Down 仍是**加权前**的数 |
| 10 Σ→H | 残差、共享、第一名、第二名依次相加再取 RMS 归一，输出 12 维 H |
| 11 z，12 ID | 原词表顺序的六个 logits，以及按本次温度和种子抽样或手选的单个 ID。两者之间的六项概率和累计区间在 sample 图内展开 |

C0、C1 的 `attention.q/k/v` 对应查询位的 Q、局部 K、局部 V。每一行的概率 `p[i]` 与 `positions[i]` 配对。前 `localCount` 项为局部窗口，其余为独立全局行。两路投影可对应同一位置，不能先合并概率再乘某一路的 V。每个 C 都包含从已有前缀缓存读出的全部加权项。全景没有把每个过去位置画成单独的完整网络。

文字位直接引用本次前向保存的中间向量，无需再跑一次网络。图片位保留编码器输入、Q、汇总值和键值缓存。按需查看某个图片位置时，才计算这个位置的解码输出，并从缓存 Q/K 恢复该行至多 128 个编码注意力系数。没有为每个图片位置复制整段历史。

### 路由权重与实际写入

`mix.facts.sharedNorm/firstNorm/secondNorm` 分别是三路**加权后、叠加前**的 12 维向量的欧氏长度。数值可以直接从对应的 12 条 `term` 平方相加后开方得到。以“这款手机的制造商是苹果”末位、不加图为例，第一名 #7 的系数约 0.77650，大于 #4 的 0.72350，写入向量长度约 0.08881，却小于 #4 的 0.09493。共享支路长度约 0.16904。各坐标还会彼此抵消，经过残差、归一化与读出。单看名次、系数或长度都无法确定某个候选分数的变化。

[关闭一位专家或一个分量](intervention.md)可进一步观察同一位置的写入量、残差和、归一化、六项分数与同种子抽样如何变化。该实验固定原路由名单和系数。

### 暂时调整一个输出权重

`scaleReadout(original, edgeIndex, gain)` 检查 head 图、有效连线编号和 [0, 2] 中的有限倍率。调用方应固定未调整的原图。滑块的每次事件均从原图与同一条边计算，避免倍率累乘或跟随新的第一名。边号为 `13j + i`。输入 i 从 0 至 11 对应 H 的第 1 至 12 项，i=12 对应常数 1。第 j 个词分数的原贡献为 `xᵢ Wⱼᵢ`。倍率 g 把这一项换成 `xᵢ (g Wⱼᵢ)`，其余 12 项保持原值，按原有顺序求和。倍率 0 取消该项，1 逐值恢复，2 将系数加倍。偏置适用同一规则。

返回新图后，取 `candidates(lang, adjusted.columns[1].values, temperature)` 重新归一。直接改变的仅是一个 logit，六个概率都可能改变。温度为零时只比较最高分。保留同一抽样种子便可比较采样结果，但最高概率项改变不保证抽样结果必定改变。原始模型参数、上游激活、输入缓存和正式续写均保留原值。实验不重训模型。

以下沿用完整演示句，末位、无图、温度 1。选原第一名中绝对贡献最大的边，倍率从 1 调到 0。表中概率始终指原第一名在六项中的占比。

| 场景 | 原第一名 | 边号 | 对应输入 | 调整前 | 调整后 | 新第一名 |
| --- | --- | ---: | --- | ---: | ---: | --- |
| 果篮 | 派 | 8 | H9 | 0.367469 | 0.147070 | 皮 |
| 手机 | 公司 | 36 | H11 | 0.394110 | 0.065187 | 品牌 |
| 河岸 | ` downstream` | 7 | H8 | 0.475348 | 0.074433 | ` upstream` |
| 银行 | ` branch` | 36 | H11 | 0.419245 | 0.180040 | ` before` |

也可观察负贡献。手机例句中，第 30 号边对“公司”的贡献约 −1.000544。将这条边单独调为零，“公司”的六项概率上升至约 0.638873。以上翻转与升降仅适用于这些指定输入和微型读出头。

### 参数数目

`networkParams` 列出可存储系数。109 行小表各 12 个键分量和 12 个值分量，共 2,616。8 个 12×12 投影共 1,152。路由含 96 个系数与两套各 8 个偏置，共 112。9 个专家各具上投影、门控和下投影的 12 个对角系数，共 324。亮度输入有两条 12 维基向量，共 24。总计 **4,228 个固定系数**。每种启用的语言再拟合 13×6，即 78 个输出系数。只有一种语言启用时合计 4,306，两种均启用时合计 4,384。

文字嵌入与图像分隔向量按需生成，未保存巨大嵌入表。独立 384 格演算不计入此模型。每帧 `params` 的 `fixed`、`fitted` 表示本算子使用的不同系数数目，`available` 表示相应的系数库大小。embedding 单列当前生成的 12 个值。memory 读 72/2,616，单个投影 144/144，router 104/112，单个 expert 36/324，mix 回顾 3 条活动支路共 108/324，head 为 78 个拟合系数。其余算子都在已有向量上运算，新增系数为零。不可跨画面累加，mix 已包含所选 expert。激活、注意力 α、归一化因子、位置旋转及运行时混合系数均属临时计算量。

参考 [逐算子与单边实验测试](network.test.ts)、[前向全景测试](panorama.test.ts) 和 [短句模型说明](README.md)。
