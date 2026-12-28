# 拆开 DeepSeek-V4.1-Flash · 证据与边界

关于真模型的每一个数，都来自 DeepSeek 自己发布的资料，按 [固定快照](https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash/tree/314113f8a7dadb388215396ba5fbee2c610a04d6) `314113f8a7dadb388215396ba5fbee2c610a04d6` 核对。2026 年 12 月 28 日重新下载过一次 `config.json`，下表各项没有变化。网页不下载权重，也不调用推理服务，所以真模型看了哪里、请了谁、给每个词打几分，这里一概不知道，也没有写。

| 画面上的说法 | 官方原文 | 出处 |
| --- | --- | --- |
| 40 层，前 20 层编码，后 20 层解码 | `num_hidden_layers` 40；20-layer causal encoder，20-layer decoder | [配置](https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash/blob/314113f8a7dadb388215396ba5fbee2c610a04d6/config.json)、[技术报告](https://arxiv.org/abs/2609.19969) |
| 每层 384 位专家请 6 位，另有 1 位常驻 | `n_routed_experts` 384、`num_experts_per_tok` 6、`n_shared_experts` 1 | [配置](https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash/blob/314113f8a7dadb388215396ba5fbee2c610a04d6/config.json) |
| 每层 64 路同时回头看 | `num_attention_heads` 64 | 同上 |
| 最近 128 个词全看，更早的最多挑 512 处，开头两层只看最近 128 个 | `sliding_window` 128、`index_topk` 512，`compress_ratios` 前两项为 0 | 同上 |
| 一次能装下 1,048,576 个词 | `max_position_embeddings` 1048576 | 同上 |
| 认识 129,280 个词，「苹果」是 19416 | `vocab_size` 129280，编号查 `tokenizer.json` | [配置](https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash/blob/314113f8a7dadb388215396ba5fbee2c610a04d6/config.json)、[分词器](https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash/blob/314113f8a7dadb388215396ba5fbee2c610a04d6/tokenizer.json) |
| 主干约 5520 亿个数，读一个词用约 80 亿，写一个词用约 160 亿 | 552B backbone，8B activated in prefill，16B in decode | [模型卡](https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash/blob/314113f8a7dadb388215396ba5fbee2c610a04d6/README.md)、[技术报告](https://arxiv.org/abs/2609.19969) |
| 训练时读过 45 万亿个词，连图片在内 | 45T multimodal pre-training tokens | [技术报告](https://arxiv.org/abs/2609.19969) |

由此算出来的：40 × (384 + 1) = 15,400 位专家，40 × (6 + 1) = 280 位参与写一个词，128 + 512 = 640 处，1,048,576 = 1,024 × 1,024。画面用到的配置抄在 [config.ts](config.ts)，[测试](deep/deep.test.ts) 拿它核对画面里的数。

「词」在这里指模型的最小单位（token），可能是一个字、一个词、半个词或一个符号。信息卡里有说明。

## 五步纸面上的小模型

开场的五步只讲一件事：同一个「苹果」，看了前面的词，才知道是水果还是手机。这一页用的是为它单独训练的小模型，放在 [reader/](reader/)。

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

**字体。** 标题、例句和纸面下的词用 [Noto Serif SC](https://github.com/notofonts/noto-cjk) Black 的子集，SIL Open Font License 1.1，取自 `@fontsource/noto-serif-sc` 第 5 版。`page/heavy-zh.woff2` 和 `page/heavy-latin.woff2` 只含标题、例句和按钮用到的字。改标题时若出现新字，要用 `pyftsubset` 重新取子集，否则那个字会落到系统宋体。放大镜里的几千个词不在子集里，本来就用系统宋体。

## 纸面下的四张

最后一步的「再往里看」把写着那句话的纸翻过去，下面有四张，代码在 [deep/](deep/)。

| 这一张 | 照官方资料画的 | 示意或小模型算的 |
| --- | --- | --- |
| 四十层 | 40 张纸，每张上 384 个位子，亮 6 个，每层都先回头看再请人 | 看谁多一点、请到哪 6 位、最后写出的词 |
| 回头看 | 1,024 张纸，每张 1,024 个词，正好装满上下文。红的是最近 128 个，加上最多 512 处，都按比例画 | 512 处挑在哪里，灰条的长短 |
| 请专家 | 40 张小纸，每张 384 个点，角上的黑点是常驻的那位 | 每张上请到哪 6 位。红线按最短的走法把它们连起来，先后没有含义 |
| 挑个词 | 129,280 笔，分成中文、拉丁字母和其余三块，块内按编号排，一笔的长短就是那个词写出来的长短。编号和文字逐个来自官方分词器 | 红点的大小，也就是分数 |

**40 层的小模型。** [layers.ts](deep/layers.ts) 从五步里那个训练过的小模型算出的向量出发，往下做 40 轮：用固定种子的随机矩阵给 384 位打分，取前 6 位，每位再把向量推动一点。前面换一个词，出发点就不同，差别会一层一层带下去。这 40 轮没有学过东西，只说明规则怎样运转，信息卡里照实写了「没有学过东西」。最后写出的词仍由五步里的小模型给出。

**512 处怎样挑。** 真模型用一套学来的索引挑。这里没有权重，只能在 [far.ts](deep/far.ts) 里用固定种子的水塘抽样均匀地挑。文章变长时，旧的位置会被更远的替换。真实的挑法多半不均匀，说明里写了「挑中哪里是示意」。真模型里常有几层合用一次挑选（`index_source_layer_ids` 只列了 8 层），画面只讲一层最多看多少，没有画这层关系。

**词表。** [vocab.py](deep/vocab.py) 读固定快照的 `tokenizer.json`，把每个编号分成三类：含汉字的 35,185 个，拉丁字母的 71,023 个，其余 23,072 个，包括符号、别的文字和拼不成整字的碎片。每个词写出来有多长，也分四档记下来：中文按 1、2、3 个字和更多分，拉丁字母按 2、5、8 个以内和更多分，其余按 1、2、4 个以内和更多分。放大镜里能读的几千个是从中挑的，每 16 个编号最多一个。中文和英文只取本站文字里也出现过的整词，其余只取单个字母、数字和标点，免得翻出不合适的东西。没有可读词的地方，放大镜停在同一块里最近的一个，写的编号始终是那个词自己的。重算用 `python3 deep/vocab.py <快照目录> <仓库根目录>`。

**删掉的旧剖面。** 第一版的「再往里看」是一座深蓝色的三维机器，有两层和 40 层两个微型网络、384 个站点的张量清单和图片分词。它和这张纸是两件作品，也没有人能在那里只看懂一件事，所以整个换掉了，旧代码在 Git 历史里。旧链接仍然能打开，会落到讲同一件事的那一张，对照表在 [state.ts](deep/state.ts) 的 `moved`。看图片、条件记忆（Engram）和推理时的缓存这几样，新版没有讲。

## 许可

原创程序与内容遵循[本项目许可](../../../../../LICENSING.md)。技术报告仅作引用，未打包其页面、图表或模型权重。配置摘录和词表依据固定快照，保留其[许可原文](https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash/blob/314113f8a7dadb388215396ba5fbee2c610a04d6/LICENSE)。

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
