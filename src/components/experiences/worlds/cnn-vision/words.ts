/** What the page says. Every line goes through the translator; English is in src/i18n/experience-en-overrides/cnn-vision.json. */
import type { Preset } from './theatre'

type Words = { title: string; text: string }
export const presets: readonly { id: Preset; tab: string; text: string }[] = [
  { id: 'three', tab: '写个 3', text: '接着在左边补两笔，看它什么时候改口。' },
  { id: 'eight', tab: '3 变成 8', text: '左边补上两笔，票就从 3 跑到了 8。' },
  { id: 'letter', tab: '字母 A', text: '这是字母 A。它只学过十个数字，就硬说是其中一个，还特别肯定。我们试了 22 个大写字母，六成的图它都有九成以上的把握。' },
  { id: 'cat', tab: '一只猫', text: '这明明是只猫。它没见过猫，也不会说没见过，只好从十个数字里挑一个。' },
  { id: 'blank', tab: '白纸', text: '纸上什么都没有。十个数字票数差不多，它还是得挑一个。' },
]
export const layerWords: readonly (Words & { tab: string })[] = [
  { tab: '边', title: '第一遍，找边', text: '九个小窗口扫过同一张纸，每个偏爱一个方向的边。所以同一个字，变成了九个样子。点一块看看。' },
  { tab: '弯和角', title: '第二遍，多半在找弯和角', text: '这一遍不看纸，看上一遍找到的边。我们拿直线、弯和拐角去试：16 块里有 11 块，碰到弯和角反应更强。剩下的说不清在找什么。' },
  { tab: '大块', title: '第三遍，看大块', text: '每一格已经能看到大半个字。图案认不出来了，这很正常：它要什么，很难用一句话说清。每块只留最强的那一下，拿去投票。' },
  { tab: '投票', title: '最后，投票', text: '36 块各自给十个数字加分、减分。总分再换算成百分比，加起来一定是 100%。所以不管看到什么，总有一个数字当选。' },
]
export const edges = ['左边沿', '左上边沿', '上边沿', '右上边沿', '右边沿', '右下边沿', '下边沿', '左下边沿'] as const
export const lessonWords: readonly (Words & { until: number })[] = [
  { until: 1, title: '一开始，全靠瞎猜', text: '网络里的 9440 个数是随机的。它看什么都差不多，几乎张张都说同一个数字。绿的只是碰巧对了。' },
  { until: 5000, title: '错一次，拧一点', text: '每看 64 张字，算算错了多少，把每个数往错得少的方向拧一点点。没人告诉它什么叫边。' },
  { until: 60000, title: '花纹自己长出来了', text: '盯住那九块小花纹：原来是乱的，慢慢变成一半高一半低。那就是在找边。' },
  { until: Infinity, title: '反复看，直到很少出错', text: '六万张手写数字，看了二十四遍。考试用的是另外一万张，它一张都没见过。' },
]
