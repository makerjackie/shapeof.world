/** What the page says. Every line goes through the translator; English is in src/i18n/experience-en-overrides/three-body.json. */
import type { ChapterId, Telling } from './story'

export type Words = { title: string; text: string }

export const chapterNames: Record<ChapterId, string> = { three: '三个太阳', cold: '长冬', near: '擦身而过', last: '最后几天' }
export const eraWords: Record<Telling, Words> = {
  mild: { title: '眼下刚刚好', text: '气温和地球上差不多。这样的日子，说停就停。' },
  cold: { title: '太阳走远了', text: '行星被抛到外圈，三个太阳缩成三个亮点。湖面结了冰，只能等它们回来。' },
  hot: { title: '晒得地面开裂', text: '行星钻到了太阳中间，照下来的光一下子多了好几倍。' },
  near: { title: '一颗太阳擦身而过', text: '几天之内，它从一个小圆盘涨到这么大，又很快缩回去。空气一天就能烫上一百多度。' },
  warming: { title: '有太阳靠过来了', text: '照下来的光一天比一天多，空气跟着热起来。' },
  cooling: { title: '还没凉下来', text: '太阳走开了一些，空气里的热要好多天才散得掉。' },
}
export const nightWords: Words = { title: '一个太阳也没有', text: '三个太阳都转到地平线下面去了。这一夜有多长，要看它们接下来怎么走。' }
/** Over a month before the end, on a day like any other. */
export const calmWords: Words = { title: '天气正好，看不出要出事', text: '气温和地球上差不多。可是行星脚下这条路，正通向其中一颗太阳。' }
export const lastWords: Words = { title: '它越来越近', text: '前几次都擦过去了。这一次，路线没有偏开。' }
export const fellWords: Words = { title: '掉进了太阳', text: '这一次没能擦过去。行星被一颗太阳拉进火里，再没有出来。' }
export const spaceWords = {
  now: { title: '天空为什么是那样', text: '三颗星互相绕，行星在中间被拉来拉去。实线连着你头顶的太阳，虚线连着地平线下面的，蓝圈是你脚下的地平线。' },
  gone: { title: '它出局了', text: '三颗星还在互相绕，行星已经不在里面了。' },
} as const
export const nudgeWords = {
  same: { title: '两边几乎一样', text: '三个太阳之间隔着几千万公里。挪这一丁点，很久都看不出来。' },
  parting: { title: '开始分岔', text: '同一个时刻，左右两边的天对不上了。差距一直在变大，只是到现在才看得出来。' },
  apart: { title: '变成两个世界', text: '公式没有错，也没有掷骰子。起点差了一丁点，后来就全都不一样。这就是混沌。' },
  saved: { title: '差 1 米，就是生和死', text: '左边的行星掉进了白太阳，右边的擦了过去。公式没有错，也没有掷骰子，只是起点差了 1 米。这就是混沌。' },
  outlived: { title: '左边没了，右边还在', text: '起点差了一丁点，后来就全都不一样。所以三体问题难在这里：起点永远量不到无限准，算久了就靠不住。' },
} as const
export const fateWords = {
  jumble: { title: '三颗乱转，行星留不住', text: '放进 300 颗行星，都从冷热合适的距离出发。三年半就丢了一半，多数被甩进黑暗，少数掉进太阳。' },
  pair: { title: '两颗抱紧，一颗远远绕', text: '还是这三颗星，换个排法。两颗贴在一起转，第三颗离得很远。十年过去，300 颗行星一颗都没丢。' },
  real: { title: '半人马座 α 就是这样', text: '离太阳系最近的三合星。两颗像太阳的星 80 年绕一圈，比邻星在很远的外面，绕一圈要大约 55 万年。能活几十亿年的三合星，差不多都是这种排法。' },
} as const
export const danceWords: Record<string, Words> = {
  'named-figure-eight': { title: '8 字舞', text: '三颗一样重的星，沿着同一个 8 字互相追赶。1993 年用计算机找到，2000 年由数学家证明它真的存在。像这样能一直重复的路，已经找到一万多条。' },
  'uneq-IA-1-m0.75': { title: '四叶草', text: '第三颗星轻一点，只有另外两颗的四分之三重。三条路拼成四片叶子。' },
  'named-moth-i': { title: '蛾', text: '三颗星轮流钻过中间，翅膀一层套一层。2013 年找到。' },
  'named-dragonfly': { title: '蜻蜓', text: '两颗画翅膀，一颗在中间来回穿梭，像蜻蜓的身子。2013 年找到。' },
  'uneq-IIC-1-m5': { title: '蝴蝶结', text: '中间那颗有另外两颗的五倍重，自己几乎不动，把两边甩成两把扇子。' },
  'uneq-IA-4-m0.5': { title: '窗花', text: '第三颗只有一半重。走完一圈，左右对称，像一张剪纸。' },
  'named-yin-yang-ii': { title: '阴阳', text: '一圈要绕很久，路线叠成三条编在一起的带子。2013 年找到。' },
  'uneq-IA-2-m0.5': { title: '大圈套小圈', text: '第三颗只有一半重，在外面画两个大圈，把另外两颗的小圈包在里面。' },
  'sp-O9-m1': { title: '丝带花', text: '三颗星不在一个平面里，上下穿插。拖动转一转就能看出来。2025 年找到。' },
  'sp-O1-m1.7': { title: '三个圈', text: '也是立体的。三颗星各走各的圈，谁也不碰谁。2025 年找到。' },
  'uneq-IA-1-m4': { title: '渔网', text: '第三颗有另外两颗的四倍重，贴着中间打转。另外两颗在外面织网。' },
  'named-yarn': { title: '毛线', text: '绕了很久才回到起点，路线缠成一团。2013 年找到。' },
}
export const danceIntro = '也有完美的例外'
export const danceOther = { flat: '三颗星始终在同一个平面里转，一圈之后，丝毫不差地回到起点。', solid: '这一支不在一个平面里，三颗星上下穿插。拖动转一转，就能看出来。' }
export const pushWords = {
  waiting: { title: '推了一下', text: '第三颗星的速度快了千分之四。看它们还能不能跟上原来的路。' },
  broken: { title: '舞散了', text: '千分之四就够了。能重复的路很多，站得稳的很少。' },
  steady: { title: '推不散', text: '它晃了晃，还在原来的路旁边转。这样站得稳的舞不多。' },
} as const
