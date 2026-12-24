# How does AI know what to say next? / 大模型是怎么接话的？

The world with the id `llm-inside`. Project code: AGPL-3.0-only. No picture, model file or
sound of anybody else is shipped: river, reeds, boat, letters and islands are drawn by the
code in this folder with fonts of the device.

## The model

All numbers in `art/` were worked out beforehand with
[Qwen3-1.7B-Base](https://huggingface.co/Qwen/Qwen3-1.7B-Base) by the Qwen team, Alibaba Cloud,
[Apache License 2.0](https://huggingface.co/Qwen/Qwen3-1.7B-Base/blob/main/LICENSE)
([technical report](https://arxiv.org/abs/2505.09388)). The weights are not shipped and no
model runs in the browser. It has 1,720,574,976 numbers (the table of words is used both for
reading and for guessing), 28 layers of 16 attention heads (448 heads) and holds 2,048
numbers for every token. One sum a second, one guess would take
1,720,574,976 / 31,557,600 = 54.5 years; every number takes part in at least one sum for
every token.

## The forks (`art/<sentence>-<language>.json`)

- Chinese and English have sentences of their own, worked out separately.
- Before the sentence the model read a heading and an empty line: 童话故事, 小百科, 动物百科;
  Bedtime Stories for Children, Fun Facts About Space, Fun Facts About Animals. The two poems
  had no heading.
- The model guesses tokens. Pieces of a word were joined into a word and their chances multiplied.
- A fork keeps up to 7 likely words. `tail` holds the weight of everything else together at
  boldness (temperature) 2, 1.5, 1 and 0.5; between those it is interpolated.
- Taken out, with their weight counted among “everything else”: crude words, real people, brands,
  politics, violence, illness, alcohol and drugs, broken characters and other languages.
- The odd words that turn up at high boldness were really drawn from the model at temperatures 1.35,
  1.6 and 1.9, among words of the same language, and read by us. They only come up above boldness 1.1.
- Roads end at the end of a sentence. Not every road was worked out: only words that lead
  somewhere have a channel.

Format: parents before children; `w` word (index into `words`), `l` minus the natural logarithm
of the chance × 20, `n` number of children + 100 × the rare ones among them, `t` four logarithms × 10
for every word with children.

## Looking back (`art/gaze-<language>.json`)

Attention of head 2 in layer 12 of 28 (counted from one) at the last token of every word, summed
over the tokens of each earlier word. Shares are of what falls on the words of the sentence; the
rest (4 to 85 percent, little for the words we ask about) falls on the heading. The head was
chosen from all 448 because in Chinese and in English it most often looks from a pronoun or an
adjective to the noun it is about. Other heads look elsewhere, and attention alone does not
explain what a model does. The heading was 童话故事 / Bedtime Stories for Children.

## The islands (`art/map-<language>.json`)

1,105 Chinese and 1,151 English everyday words, listed by us. For each word: the 2,048 numbers after
layer 16 of 28 at its last token, averaged over three plain sentences (“这个词是：…”, “我想到了“…”, “说到…”;
“This word is: …”, “I am thinking of the word …”, “Let us talk about …”), minus the average of all words.

- *Nearest words* on the card: cosine similarity over all 2,048 numbers.
- *Islands*: groups found by the computer (UMAP to 8 dimensions, then k-means with 20 groups).
  84% of the six nearest words are on the same island in Chinese, 81% in English.
- *Places inside an island*: UMAP to 2 dimensions, then words that would overlap pushed apart.
- *Places of the islands*: from a map of all words together ([UMAP](https://arxiv.org/abs/1802.03426)),
  then moved apart until there is sea between them. Distances between islands mean little.

## What is only a picture

River, reeds, lamp, sea and islands. A channel is as wide as its share of the river it leaves;
very narrow ones are drawn a little wider so that they can be seen. The words on the reeds are
common words and mean nothing. The names of the islands are ours.
