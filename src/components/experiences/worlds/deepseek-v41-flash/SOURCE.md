# 拆开 DeepSeek-V4.1-Flash · 证据与边界

本作品的模型资料以 [DeepSeek-V4.1-Flash 固定快照](https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash/tree/314113f8a7dadb388215396ba5fbee2c610a04d6) 为唯一基准，修订号 `314113f8a7dadb388215396ba5fbee2c610a04d6`。浏览器不下载权重，不调用推理服务。完整检查点的激活、注意力、路由、回答概率和服务执行记录均不可用。

| 界面标记 | 可复核的内容 | 依据 |
| --- | --- | --- |
| 公开架构 | 层数、共享关系、路由规则、报告的部署策略 | [模型配置](https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash/blob/314113f8a7dadb388215396ba5fbee2c610a04d6/config.json)、[推理配置](https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash/blob/314113f8a7dadb388215396ba5fbee2c610a04d6/inference/config.json)、[技术报告](https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash/blob/314113f8a7dadb388215396ba5fbee2c610a04d6/DeepSeek_V41_Tech_Report.pdf) |
| 真实分词或可核验数据 | 指定样句与候选的 ID、偏移、字节，图片尺寸与槽位，Engram 查表行号 | [分词器](https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash/blob/314113f8a7dadb388215396ba5fbee2c610a04d6/tokenizer.json)、[图片预处理](https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash/blob/314113f8a7dadb388215396ba5fbee2c610a04d6/inference/image_processor.py)、[复验脚本](evidence/generate.py) |
| 微型模型实算 | 浏览器中独立小模型的向量、注意力、路由、缓存、六项 logits、采样及教学算例 | [规格](mini/spec.ts)、[前向](mini/features.ts)、[记录](mini/model.ts) |
| 视觉示意 | 剖面形状、颜色、间距、光点速度、折叠视图及教学类比 | [实时绘制](scene/)、[数据提示音](sound.ts) |

## 一条输入怎样进入模型

两组短句均为原始文本，使用 `tokenizers 0.23.3`，`add_special_tokens=False`，不加 [聊天模板](https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash/blob/314113f8a7dadb388215396ba5fbee2c610a04d6/chat_template.jinja)。[样例表](evidence/manifest.ts) 中的片段保留前导空格，展示每一项的解码文字。[编码工具](https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash/blob/314113f8a7dadb388215396ba5fbee2c610a04d6/encoding/encoding.py) 另行处理消息角色和图片占位符。例如仅有一条纯文字用户消息、没有工具与系统提示的普通 chat 形式，会在原始 ID 序列前加 `[0, 128803]`，后加 `[128804, 128822]`。本实验不用这些标记。字符和 UTF-8 字节区间从零计，左闭右开。

| 原文 | 最后一个片段 | ID | 位置 | 字符区间 | 字节区间 |
| --- | --- | ---: | ---: | --- | --- |
| 果篮里还剩一个苹果 | 苹果 | 19416 | 5 | [7, 9) | [21, 27) |
| 这款手机的制造商是苹果 | 苹果 | 19416 | 4 | [9, 11) | [27, 33) |
| We paddled over to the river bank | ` bank` | 6939 | 7 | [28, 33) | [28, 33) |
| We deposited cash at the bank | ` bank` | 6939 | 5 | [24, 29) | [24, 29) |

英语示例使用带前导空格的 ` bank`。去掉空格，单独编码 `bank` 会得到 29762。共享 ID 决定同一查表入口。此处同时改变了前文和位置。窗口内的注意力权重只描述一次聚合，记忆、专家与残差路径也影响输出。[候选表](evidence/candidates.ts) 每种语言有六项。对两句分别追加每个候选，都保留原始 ID 前缀。继续生成会直接追加所选 ID，任意多次拼接后再对整串分词未必得到相同的切分。

图片置于文字前，以下步骤的槽位数可逐一核算。

1. [`plan_image_grid`](https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash/blob/314113f8a7dadb388215396ba5fbee2c610a04d6/inference/image_processor.py#L101) 按宽、高和最低 295,936 像素规划尺寸。先按 14 像素向上对齐，若超过含边界的 1,024 个位置，则重新求解并向下取整。长宽比上限配置为空。小图裁窄后可能被放大，序列不一定缩短。例如 840 × 588 的样图从保留 60% 宽度改到 58%，规划尺寸从 504 × 588 变成 504 × 602，合并网格增加一行，序列由 184 变到 197 个位置。
2. [`vision.py`](https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash/blob/314113f8a7dadb388215396ba5fbee2c610a04d6/inference/vision.py#L87) 的 ViT 在一张图内做双向注意力。32 层、宽 1,024、16 头，图块为 14 × 14 像素。Aligner 将右边和下边不完整的特征组补零，按 3 × 3 重排后投影到宽 5,120。合并网格高、宽分别为图块行、列数除以 3 后向上取整。
3. [`prepare_vl_inputs`](https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash/blob/314113f8a7dadb388215396ba5fbee2c610a04d6/inference/image_processor.py#L140) 把一个图片占位符展开成起点、逐行图像格和行末分隔、终点，共 `h × (w + 1) + 2` 个位置，全部使用 ID 129264。类型依次为 0、1、2、3，文字为 −1。[`merge_image_embeddings`](https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash/blob/314113f8a7dadb388215396ba5fbee2c610a04d6/inference/model.py#L1231) 用投影后的特征填入类型 1，其余图片位置使用学习得到的分隔向量。
4. 作品实际运行[规划算法](evidence/grid.ts)。[浏览器图像实验](picture.ts) 以灰色边缘保比例适配，重采样到图块网格。RGB 加权亮度归一至 [−1, 1]，每九格求平均，越界格补零。此近似只给教学模型提供输入，未运行 ViT，也不识别物体。[自绘样图](artwork.ts) 固定在 840 × 588 的不透明像素网格上。图形边缘每像素纵向取四条扫描线，横向按覆盖长度混色。[亮度积分表](sampleLight.ts) 用整数权重 2126、7152、722，按每块 14 × 14 在源图上的覆盖面积求平均，灰边按 127 混入。位置编号和教学亮度分开计算。本地文件仍由浏览器解码和插值，透明区域叠在灰色底上，结果可能因浏览器而异。教学分隔值与官方类型编号分开。

## 主干和条件记忆

[技术报告](https://arxiv.org/abs/2609.19969) 第 2 节的图 3–5 和第 22 页描述拓扑，数值以本修订的配置为准。[结构表](evidence/index.ts) 按 `text_config.num_hidden_layers` 取 40 层，`compress_ratios` 末尾还有 3 个附加层条目。本文用源码的 0 起层号，人读层序加 1。隐藏宽度 5,120，64 个注意力头，配置的最大位置数为 1,048,576。

| 层号 | 所在部分 | 全局来源及稀疏选择 | 每个全局条目覆盖的位置数 |
| --- | --- | --- | ---: |
| 0、1 | 因果编码器 | 仅本层局部滑窗 | — |
| 2–19 | 因果编码器 | 2、8、14 各执行一次 Full，后接 5 个 Reuse | 2 |
| 20–39 | 解码器 | 20 执行 Full，24、28、32、36 执行 Reindex，其余 Reuse | 1 |

- **CED**　报告 §2.2、§3.2.1–2 说明解码器全局 KV 可由编码器末端投影。局部 KV 来自各层自身，含当前位的窗口最多 128 个位置。有界重放在预填充末尾只为至多 128 个位置运行解码器，截断局部依赖，是近似优化。若前缀全局缓存命中而编码器局部缓存丢失，还可重放命中前缀末段。[参考前向](https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash/blob/314113f8a7dadb388215396ba5fbee2c610a04d6/inference/model.py#L1245) 逐层运行主干。[访问量算例](mini/plans.ts) 数的是位置经过完整块的次数，不计单独投影和访存。报告所列 552B 主干与 196B Engram 参数分开统计。预填充约 8B、解码约 16B 激活参数每 token，不能从中直接读出耗时或显存。
- **CSA2**　[`Attention` 与 `Indexer`](https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash/blob/314113f8a7dadb388215396ba5fbee2c610a04d6/inference/model.py#L488) 让每层独立计算查询和滑窗 KV。Full 构造主 KV、索引键和新的 Top-K，扫描可见范围后最多选 512 个全局条目。Reindex 重用最近 Full 的主 KV 和索引键，重新挑选位置。Reuse 沿用最近一次选择。第 20 层按块内最大分挑选至多 2,048 个块，每块 8 个位置，参考代码固定保留最新块。这一候选池限制后续 Reindex 的搜索。参考代码先打分再遮罩，部署实现可省去池外打分。长文算例把相距 2,048 个压缩位置的重复线索配上简化分数，折叠后显示命中范围，无法据此推断真实检索成功率。
- **缓存精度**　报告 §2.4.4 的主 KV 采用 FP4，每 16 个通道配一个 8 位缩放值。滑窗 KV 保留 FP8。[模型卡](https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash/blob/314113f8a7dadb388215396ba5fbee2c610a04d6/README.md) 的 890 字节/token 为此配置下的全局 KV 平均口径。按主 KV 和索引键的格式推算，`(512/2 + 512/16 + 128/2 + 128/32) × (3/2 + 1) = 890`。该数不含局部滑窗、权重和运行工作区。
- **MoE**　[`Gate.forward`](https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash/blob/314113f8a7dadb388215396ba5fbee2c610a04d6/inference/model.py#L811) 对门控投影经温度处理后计算 `s = sqrt(softplus(x))`。按 `s + b` 选出 384 个路由专家中的 6 个，图像与文字有各自的挑选偏置。入选项的权重为 `1.5 × sᵢ / (Σ选中 s + 10⁻²⁰)`。另有 1 个共享专家。界面的 384 格[演算](mini/gate.ts) 使用教学投影和示例偏置，独立于小模型实际的 8 选 2，调节这个示例的挑选偏置不反写小模型，专家序号没有学科含义。
- **Engram**　[查表地址](https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash/blob/314113f8a7dadb388215396ba5fbee2c610a04d6/inference/engram.py#L129) 用压缩后的文字 ID 构成 2、3、4 元序列，每阶 8 个哈希头，图片段阻断回溯。[门控](https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash/blob/314113f8a7dadb388215396ba5fbee2c610a04d6/inference/model.py#L350) 在 1 和 14 层根据上下文控制写入。这里读的是模型内条件记忆，区别于专家路由、缓存复用与联网搜索。
- **Single-Pass mHC 与 DSpark**　报告 §2.4.1、§2.4.3 中，4 条残差流沿用前一块产生的输入混合系数。DSpark 另有 3 个预测层，每层路由 128 选 3，取 37、38、39 层的注意力输入，拟出 5 个草稿位。置信度用于估计待验证前缀长度，仍需目标模型验证。[参考实现说明](https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash/blob/314113f8a7dadb388215396ba5fbee2c610a04d6/inference/README.md) 区分 DSpark 前向和[普通自回归生成](https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash/blob/314113f8a7dadb388215396ba5fbee2c610a04d6/inference/generate.py)。作品不模拟在线调度。

### 可复算的 Engram 行号

[行号函数](evidence/lookup.ts) 取截至当前位置的最近四个文字 ID，按公开归一化规则映射到压缩词表。回看遇到起点或图片即用填充 ID 补足。按新至旧的顺序，将每个压缩 ID 乘以该层与该偏移对应的奇数，再逐步按位异或。每个头对自己的质数表长取余，并加上其子表的起始偏移。浏览器以 BigInt 精确保留整数乘积和异或结果。

例如在零起层 1 的 2 元组头 0 中，「一个苹果」和「是苹果」的最后一个 ID 都是 19416，压缩后都是 15453。由于相邻片段不同，可分别定位到零起行号 6457894 和 911829。英文的 ` river bank` 和 ` the bank` 对应 15694553 和 7756852。行号只定位地址。表中向量和官方门控值需要权重，作品没有这些数据。

生成时，129,280 项词表归一为 99,092 个压缩 ID，与配置一致。网页只保留样句、候选和填充符所需的 34 项映射以及地址参数。无法定位时不代入猜测值。展示的 24 个地址按 2、3、4 元组排列，每组 8 个头。微型模型另用小表和自己的门控。

## 教学计算、图形和声音

- 独立因果模型为宽 12、单头、1 层编码和 1 层解码。使用可复现的固定投影、一对旋转坐标、128 位局部窗口、最多 8 个全局条目、8 选 2 及 1 个共享专家。局部与全局分支共同归一化，展示时按位置相加。图像有教学先验权重，以免大量近似色块淹没文字。[条件查表](mini/memory.ts) 每阶只用 1 个哈希头和小表。
- [输出头](mini/head.ts) 用中英文各 17 条自制短片段分别做岭回归。六项分布只在所列词表内归一化，未校准。[温度与种子](mini/sampling.ts) 作用于采样。前缀缓存仅在当前模型实例内按连续匹配的输入值和模态复用。改动前文会使从首个变化处开始的状态失效。微型模型的精确缓存测试和报告的近似重放分别检验。
- 苹果静物为本作品用 Canvas 自绘。用户选择的栅格图仅在当前页面内存中处理，不上传，不持久化，分享链接不包含图片或文件名。三维层片、线条和折叠位置是实时构图，发光顺序用于导览，不代表芯片布局、延迟或吞吐量。Web Audio 短音由本作品程序合成，把选择、汇集和采样等事件映射到音高与包络，无录音素材。
- [追踪接口](contract.ts) 标出输入键、位置、层号、顺序、来源、单位和范围。微型模型中的 0、1 层与 40 层主干使用不同的层号空间。

## 离线复核

Python 3.12、`tokenizers==0.23.3` 与 NumPy 仅用于开发核验。将 `$SNAPSHOT` 指向上方修订在本机的目录，至少含 `config.json`、`tokenizer.json`、`inference/config.json`、`inference/image_processor.py` 和 `inference/engram.py`。从仓库根运行以下命令。

```sh
WORLD=src/components/experiences/worlds/deepseek-v41-flash
python3.12 -B "$WORLD/evidence/generate.py" "$SNAPSHOT" --check
python3.12 -B "$WORLD/evidence/engram_rows.py" "$SNAPSHOT" --check
pnpm exec vitest run "$WORLD"
```

第一条命令固定检查输入的 SHA-256，仅提取审阅过的网格规划与槽位函数，不导入推理模块。它检查四句的编码和解码、四个图片前缀、空串、特殊字符和 28 组尺寸。对前文滑杆能保留的全部 25 个文本段分别尝试六项候选，共 150 个首轮续接，要求重分词后保留原有 ID 前缀。ID、区间、尺寸、类型和计数要求精确相同。若快照目录旁有补充样例 `token-examples.json`，还会比较原始片段与偏移。若快照含[权重索引](https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash/blob/314113f8a7dadb388215396ba5fbee2c610a04d6/model.safetensors.index.json)，还会按张量名核对各层来源与专家数。索引仅给出名称和分片位置。显式使用 `--write` 可重建 `manifest.ts`、`candidates.ts` 和测试用 `grid-cases.json`。

[第二条命令](evidence/engram_rows.py) 从摘要锁定的源码提取已审阅的压缩词表、表长与乘数函数，使用 NumPy 计算整数地址参照，不加载 PyTorch。带 `--write` 可重建 `addresses.ts` 和 `address-cases.json`。[测试](evidence/lookup.test.ts) 对照四句的 25 个前缀、24 次首轮续接、2 层及各 24 个地址，按相同顺序序列化后核对全部 2,352 个行号的 SHA-256，并逐项比较两组样本。运行网页不需要这些原始文件或任何检查点权重。

[微型模型复算说明](mini/README.md) 列出参考算例。前向固定算例允许的最大绝对误差小于 10⁻¹⁰，概率、路由归一与采样数值误差小于 10⁻¹²。同一引擎的冷热缓存结果应完全一致。位置、掩码、ID 和离散选择精确相同。

## 许可

原创程序与内容遵循[本项目许可](../../../../../LICENSING.md)。技术报告仅作引用，未打包其页面、图表或模型权重。配置摘录和图片网格算法依据固定快照，保留其[许可原文](https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash/blob/314113f8a7dadb388215396ba5fbee2c610a04d6/LICENSE)。

```text
MIT License

Copyright (c) 2023 DeepSeek

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
