# 拆开 DeepSeek-V4.1-Flash · 证据与边界

本作品的模型资料以 [DeepSeek-V4.1-Flash 固定快照](https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash/tree/314113f8a7dadb388215396ba5fbee2c610a04d6) 为唯一基准，修订号 `314113f8a7dadb388215396ba5fbee2c610a04d6`。浏览器不下载权重，不调用推理服务。完整检查点的激活、注意力、路由、回答概率和服务执行记录均不可用。

| 界面标记 | 可复核的内容 | 依据 |
| --- | --- | --- |
| 公开架构 | 层数、共享关系、路由规则、参数形状推算、报告的部署策略 | [模型配置](https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash/blob/314113f8a7dadb388215396ba5fbee2c610a04d6/config.json)、[推理配置](https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash/blob/314113f8a7dadb388215396ba5fbee2c610a04d6/inference/config.json)、[技术报告](https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash/blob/314113f8a7dadb388215396ba5fbee2c610a04d6/DeepSeek_V41_Tech_Report.pdf) |
| 真实分词或可核验数据 | 指定样句与候选的 ID、偏移、字节，图片尺寸与槽位，Engram 查表行号 | [分词器](https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash/blob/314113f8a7dadb388215396ba5fbee2c610a04d6/tokenizer.json)、[图片预处理](https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash/blob/314113f8a7dadb388215396ba5fbee2c610a04d6/inference/image_processor.py)、[复验脚本](evidence/generate.py) |
| 教学用的小模型 | 五步纸面上的线宽、偏向、请到的专家和下一个词 | [语料与编号](reader/corpus.ts)、[训练](reader/train.mjs)、[前向](reader/index.ts)，见下一节 |
| 微型模型实算 | 「再往里看」里独立小模型的向量、注意力、路由、缓存、六项 logits、采样及教学算例 | [规格](mini/spec.ts)、[前向](mini/features.ts)、[记录](mini/model.ts) |
| 视觉示意 | 剖面形状、颜色、间距、光点速度、折叠视图及教学类比 | [三维图形映射](scene/README.md)、[数据提示音](sound.ts) |

## 五步纸面上的小模型

开场的五步只讲一件事：同一个「苹果」，看了前面的词，才知道是水果还是手机。这一页用的是为它单独训练的小模型，放在 [reader/](reader/)。「再往里看」里的两层和 40 层微型网络没有改动，也不参与这五步。

**为什么另做一个。** 原来的微型网络除了读出头，其余参数是固定的随机投影。它的注意力接近平均分配，前文每个词约占 14% 到 21%。把「果篮」换成「手机」并不能让它改判，「手机里还剩一个苹果」仍偏向水果。拿它演示「换掉一个词，意思就倒过去」只能靠改数字，所以没有用。

**它是什么。** 一次回头看（单头注意力），一轮专家（384 选 6，另有 1 位常驻），一次打分。向量宽 16，一共 22,336 个数，每个存成一字节。路由沿用公开配置的做法，用 sqrtsoftplus 打分，加偏置后取前 6，再按和归一。每位专家只有一条带门的通道，常驻的那位有 16 条。真模型的一位专家要大得多，这里只保留人数和请人的规则。

**它学了什么。** [corpus.ts](reader/corpus.ts) 里手写的短句，没有外部文本。中文 320 句，英文 180 句。「种的、吃的、切的」后面接水果，「用的、修的、玩的」后面接手机或电脑，「买的、选的」两边各一半，所以它对「奶奶买的苹果」拿不准，这是语料里本来就有的歧义。它没见过「奶奶苹果」这样缺词的句子，拿走关键词后的结果是照算出来的。

**怎样重算。** 用 Node 直接运行 `node train.mjs`，单一随机种子，约两分钟，写出 `weights.ts`。加 `--probe` 会打印页面用到的句子。训练脚本里的反向传播手写，运行时先与数值差分核对一次。[测试](reader/index.test.ts) 固定了页面依赖的几件事：换词就改判，两边都行的词保持犹豫，两句话请到的 6 位没有重复。

| 句子 | 偏向 | 「苹果」看「奶奶」 | 看关键词 | 看自己 |
| --- | --- | ---: | ---: | ---: |
| 奶奶种的苹果 | 水果 99.6% | 15% | 43% | 42% |
| 奶奶用的苹果 | 手机 99.4% | 2% | 94% | 5% |
| 奶奶买的苹果 | 水果 52%，手机 47% | 20% | 25% | 55% |

画面上弧线的宽度按上表的份额画，另加约 1 像素的底宽，免得太细看不见。看自己的那一份没有画线。杯子里红墨水的高度就是偏向，只在能分出一边的词里比较。这些都不是 DeepSeek-V4.1-Flash 的注意力、路由或回答。

**编号。** 页面上的词都用固定快照的 `tokenizer.json` 逐个查过，「苹果」是 19416，带前导空格的 “ bank” 是 6939。“Grandma” 会被切成 50187 和 2258 两段，页面照实写了两个编号。

**字体。** 标题与例句用 [Noto Serif SC](https://github.com/notofonts/noto-cjk) Black 的子集，SIL Open Font License 1.1，取自 `@fontsource/noto-serif-sc` 第 5 版。`page/heavy-zh.woff2` 和 `page/heavy-latin.woff2` 只含这一页用到的字。改标题时若出现新字，要用 `pyftsubset` 重新取子集，否则那个字会落到系统宋体。

## 参数怎样数

报告 §2.1 给出主干约 **552B**，Engram 约 **196B**，预填充与解码每个 token 分别约激活 **8B** 和 **16B**。B 在参数量中表示十亿，在字节计算式中表示字节。报告采用概数，没有逐张量列出这四项各自的计数边界。

下面是作品为拆解部件而做的**逻辑形状推算**。[计算表](evidence/anatomy.ts) 从配置与模块构造式出发，把同一张量在并行设备上的分片合并，只算一次共享权重。保留归一化增益、偏置、注意力 sink 和 mHC 的可学习缩放。排除分片补齐、量化标度张量、缓存与工作区。FP4 把两个数装进一字节，仍记两个逻辑数。表内整数方便验算，固定资料没有给出这一口径的逐项总数。

| 部件 | 推算的逻辑数值个数 | 计数边界 |
| --- | ---: | --- |
| 因果编码器 L0–L19 | 275,122,387,128 | 20 个块，记忆模块另计 |
| 解码器 L20–L39 | 275,119,961,016 | 20 个块，共享的全局投影只计在来源层 |
| 输入表、输出头与末端归一化 | 1,323,832,320 | 两个独立的 129,280 × 5,120 矩阵，再加 5,120 |
| **语言部分小计** | **551,566,180,464** | 上三行之和 |
| Engram 两张表 | 196,613,849,600 | (384,006,168 + 384,016,682) × 256 |
| Engram 投影和门控配套 | 314,654,720 | 两层各有 6,144 → 25,600 的投影（权重形状 25,600 × 6,144）和两组 4 × 5,120 增益 |
| 视觉部分 | 485,268,480 | ViT 411,842,560，投影器 73,410,560，三个分隔向量 15,360 |
| DSpark 附加部分 | 14,225,362,530 | 3 个预测块、入口投影、归一化、独立的 Markov 两表和置信度头。共用主干的输入表与输出头 |
| **上述部件去重合计** | **763,205,315,794** | 语言小计加两项记忆、视觉与附加草稿模块 |

这个加总只描述收录了哪些部件。不能以它推断一次推理要访问多少参数，也不能用总参数量乘一个统一字节数估算显存。权重索引的 `metadata.total_size` 为 510,286,023,000 字节，未给出每项的形状、数据类型或内容。

### 从一层复算

以 L0 为例，令 D = 5,120，每层 64 个查询头、每头宽 512。表内已按组拆开输出投影，Q 和局部 KV 各自的归一化计在对应投影里。

| L0 部件 | 算式 | 推算个数 |
| --- | --- | ---: |
| 查询 | D × 1,280 + 1,280 + 1,280 × 64 × 512 | 48,497,920 |
| 局部 KV | D × 512 + 512 | 2,621,952 |
| 输出 | 8 × 4,096 × 1,024 + 8,192 × D | 75,497,472 |
| 注意力 sink | 每个查询头一个 | 64 |
| mHC | 2 × (24 × 4D + 24 + 3) | 983,094 |
| 两次子层前归一化 | 2D | 10,240 |
| 路由器 | 384 × (D + 2)，包括图文两种纠偏向量 | 1,966,848 |
| 专家矩阵 | (384 + 1) × 3 × D × 2,304 | 13,624,934,400 |
| **本层合计** | 以上八项之和 | **13,754,511,990** |

单个专家有 35,389,440 个逻辑数值。一个位置在一层经过 6 个路由专家和 1 个共享专家，对应 247,726,080 个专家矩阵元素。这个局部计数只涉及专家，报告的每 token 激活规模还涉及其他部件。

- L2、L8、L14 各加 10,715,776，来自全局投影、双位置池化门、索引查询和索引键。L20 每个位置各存一项，省去池化门，因此加 8,094,336。
- L24、L28、L32、L36 各加 5,406,720，只为索引查询与各头权重的两个投影。复用层没有这些附加投影。
- L1 和 L14 还要各加一张 Engram 表与其投影和门控配套。L14 同时具备双位置池化和条件记忆，完整计入该层得 112,230,825,718。`layerParams` 的单层合计包含实际挂载的记忆，`modelParams` 的编码器、解码器与语言小计将记忆单列。

[逐名核验脚本](evidence/inventory.py) 与前端算式独立。固定索引覆盖 48 个分片，96,085 个键全部逐项匹配。48,496 个键对应逻辑权重及相关张量，47,589 个 `.scale` 键为量化标度。mHC 的 `hc_attn_scale`、`hc_ffn_scale` 各含 3 个学习系数，已保留在前一类。核验覆盖名称、分组、索引完整性和两种计数方法的一致性。没有读取任何分片内容。

### 展开查看每站的张量

[矩阵清单](evidence/matrices.ts) 按[整机路径](pathway.ts)的零起单元号和站点号查询。`matrixRows(unit, part)` 只返回该站点首次计入的参数。读取同一份缓存、再用输入表、重排形状或采样时可以没有新增参数。空表并不表示此步没有计算。

- `key` 是索引名或闭区间简写，`exampleKey` 是其中第一个真实键。区间各自展开，例如 `mtp.[0..2].ffn.experts.[0..127].w2.weight` 覆盖 3 × 128 份独立矩阵。重用主干词表的草稿层不再计入该表，单独学习的 Markov 两表仍要计入。
- `shape` 是单份逻辑形状。线性投影按输出行、输入列排列，查表按词项行、特征列排列，归一化增益等向量只有一个轴。`copies` 是这组中独立张量的数量，`count` 为单份各维乘积再乘份数。分组投影 `attn.wo_a.weight` 合并八组输出行后是 8,192 × 4,096，组内连线可另看作 8 × 1,024 × 4,096。
- 若有配对的量化标度，`scaleKey` 给出对应的 `.scale` 索引名。标度不进入逻辑总数。`scaleKey = null` 仅表示索引中没有该配对键。不能只凭键名推断全部物理精度或设备占用。
- 以 L14 的路由专家站 `matrixRows(17, 7)` 为例，`layers.14.ffn.experts.[0..383].w1.weight` 有 384 份 2,304 × 5,120 的矩阵，合计 4,529,848,320 个数值。`w3` 与它同形，`w2` 交换两个轴。三组合计 13,589,544,960，表示整个路由专家库。一个位置仅经过其中 6 个路由专家。索引中本组的首项 `layers.14.ffn.experts.0.w1.weight` 和末项 `layers.14.ffn.experts.383.w1.weight` 都指向 `model-00017-of-00048.safetensors`。
- 站点是展示分组。视觉分支的前馈站一并列出两次子层前归一化和塔末归一化。草稿分支的三块站一并列出末端归一化。这样每个真实权重键都有且只有一处计数，实际先后顺序以算子表为准。

[分片表](evidence/shards.py)独立校验固定索引的 96,085 个键与对应文件。按 ASCII 键名排序，48 个文件形成 53 段连续区间。浏览器按区间定位，搜索范围限于结构表中有依据的权重和标度名。[逐键测试](evidence/matrices.test.ts)将所有名称与文件名重新拼接为稳定字节序列，与独立抽取的 SHA-256 对照。没有权重文件，不能由分片编号推断某条输入调用了哪些专家。

## 算子与计算顺序

[双语算子表](evidence/operators.ts) 为 45 个条目列出输入输出、公式、解释和固定快照的源码位置。没有特别写明时省略批量和序列轴。S 在分词处表示文字片段数，图文合流后序列还要加上图片段。P 表示视觉图块数，N 表示提示位置数。W 表示学习得到的矩阵，b 表示偏置，⊙ 表示逐分量相乘。公式列出数学关系，实际内核还涉及舍入、分片与归约次序。

1. [文字与视觉](evidence/operator-input.ts)　原始 ID 进入嵌入表。图片用独立的 32 层视觉编码器，每头将前 32 维和后 32 维配对，前 16 对编码行、后 16 对编码列。输出经 3 × 3 重排和两层投影填入图片段。主干把每个位置复制成四路。Engram 地址可以提前计算。L1、L14 的块入口各自先读取对应表项，再按门值写入四路残差。
2. [每层的残差与注意力](evidence/operator-attention.ts)　子层读取上次留下的四个系数，第一组为 [1, 0, 0, 0]。当前输入另算 24 个数，分成下次读取的 4 项、本次写回的 4 项和当前 4 × 4 残差混合矩阵。先做注意力再做专家前馈，两者各有独立的 mHC。语言位置只旋转末 64 维的 32 对相邻通道，L0、L1 和草稿层用基数 10,000。L2–L39 的所有注意力分支用基数 160,000 和 YaRN，过渡对序号由公式取整得 15 与 25。
3. [注意力内核](https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash/blob/314113f8a7dadb388215396ba5fbee2c610a04d6/inference/kernel.py#L311)　先取得局部和全局位置。同一原始位置可能同时进入两个分支。每个查询头把两组记录合在一起归一化，分母还计入一个学习得到的 sink。可见权重之和因此可以小于 1。聚合后先逆旋转，再按八组投影。参考内核中 `inplace=True` 会把量化后再解量化的结果写回 BF16，报告的缓存字节口径不能当作这个脚本实测的内存分配。
4. [专家与输出](evidence/operator-output.ts)　专家内部先把门分支限制到不高于 10，把内容分支限制在 [−10, 10]，再算 SiLU 和逐项乘积。路由权重在回投影前应用一次。共享专家不乘路由权重。40 层结束时按最后一次读取系数收束四路，归一化后投影到 129,280 项。参考生成取末位 logits，温度为零时取最大项，否则按温度调整后采样。
5. [激活函数与精度](evidence/operator-functions.ts)　SiLU 和 GELU 分别用于门控与图文投影。Softplus 参与路由，ReLU 作用在索引头的点积上，Softmax 在不同步骤沿各自指定的轴归一化。Sinkhorn 先做一次行、列归一化，再迭代 19 轮。有限精度和稳定项会令行列和只近似等于 1。
6. [低精度权重](https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash/blob/314113f8a7dadb388215396ba5fbee2c610a04d6/inference/model.py#L210)　按本修订的 FP4 路由专家配置，仅第一个 2,304 × 5,120 矩阵有 11,796,480 个逻辑值，两个值打包为一字节，加上每 32 项一个 8 位标度，共 6,266,880 字节。共享专家默认使用 FP8 权重和 32 × 32 分块标度。这是按格式核算的净负载，不含设备缓冲区与文件头。

### 能在浏览器直接算到哪一步

[交互算式](evidence/operations.ts) 只需配置、位置和指定数值。JavaScript 使用双精度。位置、槽号与组数可以逐项核对。下面的单位向量、激活输入、归一化增益和残差矩阵是教学输入，未代入任何检查点权重。公式的双精度结果也不等于设备内核经过 BF16、FP32 和低精度量化后得到的逐位结果。

- **旋转**　`rotation(layer, position, pair, x = 1, y = 0)` 返回基数 `theta`、角频率、未折叠弧度、余弦、正弦和旋转后的 u、v。语言主干用零起位置 t 和通道对 j。主注意力第 j 对在通道 448 + 2j、449 + 2j，索引头对应 64 + 2j、65 + 2j。L0 与 L1 用频率 `10000^(−j/32)`。L2–L39 取 `r = clip((j−15)/10, 0, 1)`，频率为 `160000^(−j/32) × (1−r+r/16)`。把向量旋转 t 倍频率的弧度。举例，L14、位置 2,049、第 16 对的频率为 0.002265625 弧度/位置，向量 (−0.6, 0.8) 转为约 (0.84007343, 0.54247270)。公开角度可算，实际通道值未知。
- **窗口与组**　`locality(layer, position)` 的 `groups` 是本层可用的完整组数，`global` 是全局选择条数上限。`lastStart` 是最后一组的起始位置，尚无完整组时取 −1。`globalBytes` 汇总四个全局来源的已完成记录。位置 t 已读 t+1 项，环形槽号为 `t mod 128`。在位置 128，窗口左端为 1，当前槽号为 0。L14 有 64 个完整双位置组，位置 128 待配对。L20 则已有 129 条全局记录。候选池超限时，最新块的未填满部分不算有效位置。例如读到 16,385 项时，L20 为后续层留 2,047 个完整块和最新块的一项，共 16,377 个有效位置。每次仍最多选 512 项，名单需要真实分数。
- **激活**　`activate(kind, x, v = 1)` 计算指定标量函数。SwiGLU 控件的 x 为门分支，v 为内容分支。路由曲线止于未加挑选偏置的 `√softplus(x)`。按[视觉投影调用](https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash/blob/314113f8a7dadb388215396ba5fbee2c610a04d6/inference/vision.py#L119)和[路由调用](https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash/blob/314113f8a7dadb388215396ba5fbee2c610a04d6/inference/model.py#L819)，两者都沿用框架默认参数。依据快照列出的框架最低版本，[GELU](https://docs.pytorch.org/docs/2.10/generated/torch.nn.functional.gelu.html) 用 `x Φ(x)`，其中 Φ 是标准正态累积分布函数。[Softplus](https://docs.pytorch.org/docs/2.10/generated/torch.nn.functional.softplus.html) 的 β 为 1，x 大于 20 时采用线性分支。
- **归一化**　`rmsNorm(input, gain?, epsilon?)` 的 `rms` 表示分母，`output` 为结果。RMSNorm 在平方均值上先加 ε，再开平方。语言 ε 为 10⁻²⁰，视觉 ε 为 10⁻⁶。不提供增益时演示取全 1。mHC 的 `sinkhorn(scores, rounds = 20)` 返回按行展开的 `matrix` 及行列和 `rows`、`cols`。输入为已经缩放、加过偏置的 16 个合成分数，每行代表一条输入流，每列代表一条输出流。第 1 到第 20 轮可以分别核对。只调节矩阵不会生成完整的四路残差向量。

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

[技术报告](https://arxiv.org/abs/2609.19969) 第 2 节的图 3–5 和第 22 页描述拓扑，数值以本修订的配置为准。[结构表](evidence/index.ts) 按 `text_config.num_hidden_layers` 取 40 层，`compress_ratios` 末尾还有 3 个附加层条目。本文用源码的 0 起层号，人读层序加 1。隐藏宽度 5,120，64 个注意力头，配置的最大位置数为 1,048,576。[参考生成脚本的交互模式](https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash/blob/314113f8a7dadb388215396ba5fbee2c610a04d6/inference/generate.py#L124) 另把运行时缓存长度设为 65,536。两者分别描述架构上限和示例运行设置。

| 层号 | 所在部分 | 全局来源及稀疏选择 | 每个全局条目覆盖的位置数 |
| --- | --- | --- | ---: |
| 0、1 | 因果编码器 | 仅本层局部滑窗 | — |
| 2–19 | 因果编码器 | 2、8、14 各执行一次 Full，后接 5 个 Reuse | 2 |
| 20–39 | 解码器 | 20 执行 Full，24、28、32、36 执行 Reindex，其余 Reuse | 1 |

- **CED**　报告 §2.2、§3.2.1–2 说明解码器全局 KV 可由编码器末端投影。局部 KV 来自各层自身，含当前位的窗口最多 128 个位置。有界重放在预填充末尾只为至多 128 个位置运行解码器，截断局部依赖，是近似优化。若前缀全局缓存命中而编码器局部缓存丢失，还可重放命中前缀末段。[参考前向](https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash/blob/314113f8a7dadb388215396ba5fbee2c610a04d6/inference/model.py#L1245) 逐层运行主干。[访问量算例](mini/plans.ts) 数的是位置经过完整块的次数，不计单独投影和访存。报告所列 552B 主干与 196B Engram 参数分开统计。预填充约 8B、解码约 16B 激活参数每 token，不能从中直接读出耗时或显存。
- **CSA2**　[`Attention` 与 `Indexer`](https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash/blob/314113f8a7dadb388215396ba5fbee2c610a04d6/inference/model.py#L488) 让每层独立计算查询和滑窗 KV。Full 构造主 KV、索引键和新的 Top-K，扫描可见范围后最多选 512 个全局条目。Reindex 重用最近 Full 的主 KV 和索引键，重新挑选位置。Reuse 沿用最近一次选择。第 20 层按块内最大分挑选至多 2,048 个块，每块 8 个位置，参考代码固定保留最新块。这一候选池限制后续 Reindex 的搜索。参考代码先打分再遮罩，部署实现可省去池外打分。长文算例把相距 2,048 个压缩位置的重复线索配上简化分数，折叠后显示命中范围，无法据此推断真实检索成功率。
- **缓存精度**　报告 §2.4.4 的主 KV 采用 FP4，每 16 个通道配一个 8 位缩放值。滑窗 KV 保留 FP8。[模型卡](https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash/blob/314113f8a7dadb388215396ba5fbee2c610a04d6/README.md) 的 890 字节/token 为此配置下的全局 KV 平均口径。按主 KV 和索引键的格式推算，`(512/2 + 512/16 + 128/2 + 128/32) × (3/2 + 1) = 890`。该数不含局部滑窗、权重和运行工作区。若只数已完成的全局记录，N 个位置对应 `3 × floor(N / 2) + N` 项，每项 356 字节。奇数长度末尾有三个双位置组尚未凑齐，满 1,048,576 位时合计 933,232,640 字节，即 890 MiB。
- **MoE**　[`Gate.forward`](https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash/blob/314113f8a7dadb388215396ba5fbee2c610a04d6/inference/model.py#L811) 对门控投影经温度处理后计算 `s = sqrt(softplus(x))`。按 `s + b` 选出 384 个路由专家中的 6 个，图像与文字有各自的挑选偏置。入选项的权重为 `1.5 × sᵢ / (Σ选中 s + 10⁻²⁰)`。另有 1 个共享专家。界面的 384 格[演算](mini/gate.ts) 使用教学投影和示例偏置，独立于小模型实际的 8 选 2，调节这个示例的挑选偏置不反写小模型，专家序号没有学科含义。
- **Engram**　[查表地址](https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash/blob/314113f8a7dadb388215396ba5fbee2c610a04d6/inference/engram.py#L129) 用压缩后的文字 ID 构成 2、3、4 元序列，每阶 8 个哈希头，图片段阻断回溯。[门控](https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash/blob/314113f8a7dadb388215396ba5fbee2c610a04d6/inference/model.py#L350) 在 1 和 14 层根据上下文控制写入。这里读的是模型内条件记忆，区别于专家路由、缓存复用与联网搜索。
- **Single-Pass mHC 与 DSpark**　报告 §2.4.1、§2.4.3 中，4 条残差流沿用前一子层产生的输入混合系数。DSpark 另有 3 个预测层，每层路由 128 选 3，取 37、38、39 层的注意力输入，拟出 5 个草稿位。置信度用于估计待验证前缀长度，仍需目标模型验证。[参考实现说明](https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash/blob/314113f8a7dadb388215396ba5fbee2c610a04d6/inference/README.md) 区分 DSpark 前向和[普通自回归生成](https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash/blob/314113f8a7dadb388215396ba5fbee2c610a04d6/inference/generate.py)。参考草稿路径初次只填充窗口，后续由一个已知 ID 和四个噪声位置并行算出五组基础 logits，再用 Markov 分支逐项修正。置信度头读取末端归一化前的向量，输出 5 个线性分数。作品不模拟在线调度。

### 可复算的 Engram 行号

[行号函数](evidence/lookup.ts) 取截至当前位置的最近四个文字 ID，按公开归一化规则映射到压缩词表。回看遇到起点或图片即用填充 ID 补足。按新至旧的顺序，将每个压缩 ID 乘以该层与该偏移对应的奇数，再逐步按位异或。每个头对自己的质数表长取余，并加上其子表的起始偏移。浏览器以 BigInt 精确保留整数乘积和异或结果。

例如在零起层 1 的 2 元组头 0 中，「一个苹果」和「是苹果」的最后一个 ID 都是 19416，压缩后都是 15453。由于相邻片段不同，可分别定位到零起行号 6457894 和 911829。英文的 ` river bank` 和 ` the bank` 对应 15694553 和 7756852。行号只定位地址。表中向量和官方门控值需要权重，作品没有这些数据。

生成时，129,280 项词表归一为 99,092 个压缩 ID，与配置一致。网页只保留样句、候选和填充符所需的 34 项映射以及地址参数。无法定位时不代入猜测值。展示的 24 个地址按 2、3、4 元组排列，每组 8 个头。微型模型另用小表和自己的门控。

## 教学计算、图形和声音

- 开场与图文主线的因果模型为宽 12、单头、1 层编码和 1 层解码。使用可复现的固定投影、一对旋转坐标、128 位局部窗口、最多 8 个全局条目、8 选 2 及 1 个共享专家。局部与全局分支共同归一化，展示时按位置相加。图像有教学先验权重，以免大量近似色块淹没文字。[条件查表](mini/memory.ts) 每阶只用 1 个哈希头和小表。
- [输出头](mini/head.ts) 用中英文各 17 条自制短片段分别做岭回归。六项分布只在所列词表内归一化，未校准。[温度与种子](mini/sampling.ts) 作用于采样。前缀缓存仅在当前模型实例内按连续匹配的输入值和模态复用。改动前文会使从首个变化处开始的状态失效。微型模型的精确缓存测试和报告的近似重放分别检验。
- 苹果静物为本作品用 Canvas 自绘。用户选择的栅格图仅在当前页面内存中处理，不上传，不持久化，分享链接不包含图片或文件名。三维层片、线条和折叠位置是实时构图，发光顺序用于导览，不代表芯片布局、延迟或吞吐量。Web Audio 短音由本作品程序合成，把选择、汇集和采样等事件映射到音高与包络，无录音素材。
- [追踪接口](contract.ts) 标出输入键、位置、层号、顺序、来源、单位和范围。[微型网络读图说明](mini/network.md) 列明逐节点数值、边上的乘积、激活、折叠规则与参数计数。两层模型中的 0、1 层使用自己的层号空间。
- [逐层文字实验](mini/depth/README.md)沿用同一份已核验文字 ID，独立运行 20 + 20 层的 12 维网络。每层一头、4 路、384 选 6 加 1 个共享专家。局部窗口上限 128，全局最多选 3 条。独立拟合 6 × 12 的线性头。它和图文模型的参数、维度轴、分数及缓存互不混用。切换到文字实验时不会读取用户图片。
- [连线与对照](signal/README.md)说明 724 个位置的寻址、26 步导览、关断一个门值、首个换专家层、两词分差和相对位置实验。即使原编号一致，改写前文也可能同时改变位置。只有固定其他输入逐一干预，才把这次变化归于所改的数。结论限定在这组教学系数与当前输入。
- [参照表](signal/reference.ts)将每个操作归到公开结构的对应位置。复用层指向实际来源。缩小模型里的专家、坐标和输入编号不会直接作为厂商模型的实测活动。

## 离线复核

Python 3.12、`tokenizers==0.23.3` 与 NumPy 仅用于开发核验。将 `$SNAPSHOT` 指向上方修订在本机的目录，至少含 `config.json`、`tokenizer.json`、`inference/config.json`、`inference/image_processor.py` 和 `inference/engram.py`。逐名核验另外需要根目录的 `model.safetensors.index.json` 和 `inference` 目录中的 `model.py`、`kernel.py`、`vision.py`、`generate.py`、`convert.py`、`README.md`。从仓库根运行以下命令。

```sh
WORLD=src/components/experiences/worlds/deepseek-v41-flash
python3.12 -B "$WORLD/evidence/generate.py" "$SNAPSHOT" --check
python3.12 -B "$WORLD/evidence/engram_rows.py" "$SNAPSHOT" --check
python3.12 -B "$WORLD/evidence/inventory.py" "$SNAPSHOT" --tensor layers.14.engram.wkv.weight
python3.12 -B "$WORLD/evidence/operation_cases.py" --check
python3.12 -B "$WORLD/evidence/shards.py" "$SNAPSHOT"
pnpm exec vitest run "$WORLD"
```

第一条命令固定检查输入的 SHA-256，仅提取审阅过的网格规划与槽位函数，不导入推理模块。它检查四句的编码和解码、四个图片前缀、空串、特殊字符和 28 组尺寸。对前文滑杆能保留的全部 25 个文本段分别尝试六项候选，共 150 个首轮续接，要求重分词后保留原有 ID 前缀。ID、区间、尺寸、类型和计数要求精确相同。若快照目录旁有补充样例 `token-examples.json`，还会比较原始片段与偏移。若快照含[权重索引](https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash/blob/314113f8a7dadb388215396ba5fbee2c610a04d6/model.safetensors.index.json)，还会按张量名核对各层来源与专家数。索引仅给出名称和分片位置。显式使用 `--write` 可重建 `manifest.ts`、`candidates.ts` 和测试用 `grid-cases.json`。

[第二条命令](evidence/engram_rows.py) 从摘要锁定的源码提取已审阅的压缩词表、表长与乘数函数，使用 NumPy 计算整数地址参照，不加载 PyTorch。带 `--write` 可重建 `addresses.ts` 和 `address-cases.json`。[测试](evidence/lookup.test.ts) 对照四句的 25 个前缀、24 次首轮续接、2 层及各 24 个地址，按相同顺序序列化后核对全部 2,352 个行号的 SHA-256，并逐项比较两组样本。运行网页不需要这些原始文件或任何检查点权重。

[第三条命令](evidence/inventory.py) 只读文件、校验摘要、核对索引与形状推算，不导入官方推理代码。可替换 `--tensor` 后的完整张量名查看所在分片和逻辑维度。示例投影为 25,600 × 6,144。[分组计数测试](evidence/anatomy.test.ts) 对照所有主干层的部件与精确整数合计。[算子测试](evidence/operators.test.ts) 检查双语字段、引用行号范围、接口维度、旋转频率过渡区、专家矩阵打包与全局缓存平均字节数。

[矩阵清单测试](evidence/matrices.test.ts) 逐站核对 46 个单元中的 384 个站点。离线脚本根据固定索引和独立的形状推算，把完整键名按 ASCII 排序，每个键写作「键名、制表符、用 x 分隔的维度、换行」。量化标度的维度字段仅写 `-`。前端测试展开每个区间、检查重复和缺项，并按相同顺序核对 96,085 条记录的 SHA-256。仓库只保留[计数和摘要](evidence/matrix-digest.json)，不包含完整权重索引。用 `inventory.py` 加 `--write-digest` 可重建这个小文件。

[第四条命令](evidence/operation_cases.py) 用 Python 标准库的复极坐标、互补误差函数和矩阵转置扫描复核 [独立参考值](evidence/operation-cases.json)。加 `--write` 可重建该文件。[交互算式测试](evidence/operations.test.ts) 比较 10 组旋转、17 组输入各 7 种激活以及矩阵第 1 和 20 轮。角频率绝对误差小于 2 × 10⁻¹⁵，最长上下文下的弧度与坐标误差小于 5 × 10⁻¹⁰，激活和矩阵元素绝对误差小于 10⁻¹²。形状、槽号、已完成组数和净载荷字节数要求整数完全相同。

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
