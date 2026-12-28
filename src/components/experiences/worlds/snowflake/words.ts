/** What is said in each view. English is in the dictionary. */
import type { Shape } from './flake'
import type { Weather } from './life'

export type Words = { title: string; text: string }
export type Kind = 'speck' | 'needle' | 'column' | 'fern' | 'star' | 'broad' | 'plate' | 'thin' | 'cold'
/** What ice does in this weather. */
export function kindOf({ temp, wet }: Weather): Kind {
  const t = -temp
  return t < 3 ? 'thin' : t < 8.6 ? (wet > 0.5 ? 'needle' : 'column') : t < 12.2 ? (wet > 0.82 ? 'broad' : 'plate') : t < 13.7 ? 'broad' : t < 16.6 ? (wet > 0.62 ? 'fern' : 'star') : t < 18.6 ? 'broad' : t < 24 ? 'plate' : 'cold'
}
export const kindWords: Record<Kind, Words> = {
  speck: { title: '先是一小片六角冰', text: '云里一颗小水滴冻住了，比头发丝还细。每一片雪花都是这样开始的。' },
  needle: { title: '拉成了一根针', text: '零下 5 度上下，冰不往四周长，只往两头长。' },
  column: { title: '长成一根小柱子', text: '零下 5 度上下，冰往两头长得快，往四周长得慢。空气干一点，柱子就矮一点。' },
  fern: { title: '长出羽毛一样的枝', text: '零下 15 度，又湿又冷。角伸得最远，先碰到新的水汽，越抢越长，枝上又长枝。' },
  star: { title: '六个角在往外冲', text: '零下 15 度上下，最容易长出人们画的那种星星。水汽不多，枝就粗一点、少一点。' },
  broad: { title: '枝条变宽了', text: '温度偏了一点点，角还在长，边也跟上来了，枝头摊成一片一片。' },
  plate: { title: '铺成薄薄的六角片', text: '六条边一起往外推，推成一块平平的六边形。' },
  thin: { title: '一片薄薄的小冰片', text: '只比化掉冷一点点。长得出小薄片，再暖一些就没了。' },
  cold: { title: '又小又厚', text: '太冷了，空气里装不下多少水汽，长也长不大。' },
}
export const endWords: Record<Shape, Words> = {
  star: { title: '落地了，你的这一片', text: '半小时的天气，全长在它身上。换一条路飘下来，就是另一片。' },
  plate: { title: '你养出了一片六角冰', text: '六条边从头到尾长得一样快，就一直是六边形。想要星星，去零下 15 度试试。' },
  needle: { title: '你养出了一根冰针', text: '它一直待在零下 5 度上下，只顾着变长。落在袖子上，像一小截白头发。' },
  column: { title: '你养出了一根小冰柱', text: '六个角还在，只是往两头长了。再湿一点，它会变成一根长针。' },
  reel: { title: '你养出了一个小线轴', text: '先在零下 5 度长成柱子，再换一种天气，柱子两头各开出一片。真的雪花里也有这种。' },
}
export const sameWords: Words = { title: '落地了，一模一样', text: '你这里长出来的，和发给你的那一片分毫不差。天气一样，雪花就一样。' }
export const readWords: Words = { title: '它身上记着走过的天气', text: '一片雪花的样子，就是它一路飘下来经过的天气。点一点冰上任何地方，看那里是第几分钟、多冷的时候长出来的。' }
export const givenWords: Words = { title: '这一片是别人养的', text: '它走过的每一分钟天气，都在这条链接里。现在照着重新长一遍。' }

export const netWords: Words = { title: '水分子手拉手，拉成六边形', text: '每个水分子有四只手，两只伸出去，两只等别人来拉。手张开的角度差不多是定好的，围成一圈，六个最合适。' }
export const thrownWords: Words = { title: '扔哪儿都行，它还是六边形', text: '新来的会溜到能拉住最多只手的缺口。一排补满，再起一排，所以边总是直的。' }

export type Arms = 'same' | 'apart' | 'real'
export const armWords: Record<'same' | 'apart', Words> = {
  same: { title: '六个角没有商量过', text: '它们挨得很近，碰到的冷热干湿一模一样，就同时换了长法。像下雨天满街的人都打伞，谁也没通知谁。' },
  apart: { title: '要是六个角各遇各的天气', text: '就会长成这样，谁也不像谁。这种事不会真的发生：六个角只隔几毫米，天气差不了这么多。' },
}
export const realWords: Words[] = [
  { title: '真的雪花，大多歪歪扭扭', text: '一边碰到的水汽多一点，那边就长得长一点。又完整又对称的其实很少见，照片里那些都是挑出来的。' },
  { title: '撞断了几枝', text: '一路上磕磕碰碰，断掉的枝会接着长，只是再也追不上别的角。' },
  { title: '也有十二个角的', text: '两片小雪花在半空撞上，粘在一起接着长，就有了十二个角。' },
]

export const fallWords: Words = { title: '每一片都不一样', text: '近处看得清的这些，都是刚刚在你的设备上长出来的，各有各的天气。点一片，凑近看。' }
export const pickedWords: Words = { title: '就是这一片', text: '转一转，点一点，它也记着自己走过的天气。' }

export type Page = Words & { source?: string; url?: string }
export const whyPages: Page[] = [
  { title: '为什么差几度就换个长法？', text: '还没有人能完全说清。冰的表面有两种面，一种朝上下，一种朝四周。水分子落上去粘不粘得住，几度之差就全变了。哪种面粘得快，雪花就往哪边长。', source: 'Libbrecht：雪花的科学', url: 'https://snowcrystals.com/science/science.html' },
  { title: '这张图是在冷库里养出来的', text: '1936 年 3 月 12 日，中谷宇吉郎在北海道养出了第一片人造雪花。他一格一格换温度和湿度，看冰怎么长，才有了这张图。他说，雪是天上寄来的信。', source: '中谷宇吉郎雪之科学馆', url: 'https://yukinokagakukan.kagashi-ss.com/ukichiro/' },
  { title: '你养的这片是怎么算的', text: '把它分成 39 万个小格子，一格一格算：周围有多少水汽，粘住了几个邻居，够不够结冰。样子是算出来的，温度和湿度对应哪种长法，是照着那张图调的。', source: 'Gravner 和 Griffeath 的模型（2008）', url: 'https://www.math.ucdavis.edu/~gravner/papers/h2l.pdf' },
]
export const alikePages: Page[] = [
  { title: '真的没有两片一样吗？', text: '刚结冰的小六角片，看上去可以一模一样。枝杈一多就不行了。光是把 15 本书排上书架，就有一万多亿种排法，一片复杂的雪花有上百处可以不同。', source: 'Libbrecht：《雪晶》', url: 'https://arxiv.org/abs/1910.06389' },
  { title: '一片雪花要多少水？', text: '云里大约十万颗小水滴蒸发掉，才够长出一片大雪花。它身上的水分子，至少有 100 亿亿个。', source: 'Libbrecht：《雪晶》', url: 'https://arxiv.org/abs/1910.06389' },
]
export const sixPages: Page[] = [
  { title: '两千多年前就有人数过', text: '西汉的韩婴写过：草木的花多是五瓣，只有雪花总是六瓣。这是已知最早的记录。', source: 'Libbrecht：《雪晶》', url: 'https://arxiv.org/abs/1910.06389' },
  { title: '开普勒也想不通', text: '1611 年，天文学家开普勒写了一本小册子当新年礼物，专门问雪花为什么是六个角。他猜跟小球怎么堆有关，可那时没人知道分子长什么样。又过了三百年，X 光照出了晶体里的排列，才有了答案。', source: 'Libbrecht：《雪晶》', url: 'https://arxiv.org/abs/1910.06389' },
]
