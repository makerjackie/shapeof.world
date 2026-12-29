/** What is said when. Kept apart from the picture so each line can be read on its own. */
import type { StepId } from './theatre'

export type Words = { title: string; text: string }
export type UnderPart = 'bite' | 'thin' | 'beads' | 'dark' | 'back' | 'after'
export const under: Record<UnderPart, Words> = {
  bite: { title: '月亮咬住太阳', text: '月亮从太阳前面经过，一点一点盖上去，要一个多小时。天还很亮，不抬头都不会发现。' },
  thin: { title: '只剩细细一弯', text: '天色发暗，颜色变冷。影子正贴着海面从西边过来。' },
  beads: { title: '贝利珠和钻石环', text: '月亮边上有高山和深谷。最后的阳光从谷底漏出来，像一串珠子。剩下最后一颗，就是钻石环。' },
  dark: { title: '天黑了', text: '太阳外面露出一圈银白的日冕，平时它淹没在阳光里。地平线四周还亮着，因为那里在影子外面。' },
  back: { title: '光回来了', text: '另一边的山谷先漏出光，又是一颗钻石。影子已经跑向地中海。' },
  after: { title: '月亮慢慢走开', text: '天亮得很快。再过一个多小时，太阳才完全露出来。' },
}
export const scope: Record<UnderPart, Words> = {
  bite: { title: '隔着滤光片看', text: '望远镜前面盖着深色滤光片，天空看不见，只剩太阳。小黑点是太阳黑子，位置是随手点的。' },
  thin: { title: '只剩细细一弯', text: '月亮和太阳看起来几乎一样大：太阳宽 400 倍，也远 400 倍。所以刚好能盖住。' },
  beads: { title: '阳光漏过月亮的山谷', text: '这条起伏的边是真的，按 NASA 测的月面高度画。珠子亮在哪里，由山谷决定。' },
  dark: { title: '日冕', text: '银白的丝是太阳最外层的气体，有一百多万度，顺着看不见的磁力线散开。贴着边的粉红火苗叫日珥。' },
  back: { title: '又漏出一颗', text: '月亮继续往前走，另一边的谷底先见到太阳。' },
  after: { title: '滤光片盖回去', text: '只要太阳露出一点点，就不能再直接看了。' },
}

export type ChasePart = 'dawn' | 'strait' | 'africa' | 'luxor' | 'red' | 'leave'
export const chase: Record<ChasePart, Words> = {
  dawn: { title: '影子先碰到大西洋', text: '太阳刚升起，影子斜着擦过海面，跑得飞快。越往东，它落得越正，也就越慢。' },
  strait: { title: '穿过直布罗陀海峡', text: '西班牙最南端和摩洛哥最北端一起天黑。你刚才就站在这里。' },
  africa: { title: '掠过北非', text: '中间那个小黑点里是日全食。外面一大圈只被盖住一部分，那里的人看到的是日偏食。' },
  luxor: { title: '到了卢克索', text: '这一带黑得最久，有 6 分 23 秒。影子几乎从头顶直直落下，地球又带着地面往同一个方向转，所以它最慢。' },
  red: { title: '越过红海', text: '麦加也在影子里。接着是也门和索马里。' },
  leave: { title: '从印度洋离开', text: '太阳快落山，影子又斜了，越跑越快，最后从地球边上飞出去。' },
}
export const chasePart = (lon: number): ChasePart => lon < -7.5 ? 'dawn' : lon < -1 ? 'strait' : lon < 29 ? 'africa' : lon < 36 ? 'luxor' : lon < 53 ? 'red' : 'leave'

/** Before the Moon is moved out to its true distance. */
export const beside: Words = { title: '先把月亮摆在旁边', text: '两个球的大小是真的，月亮的宽度是地球的四分之一多一点。可它实际上离得远得多。' }
export const tilts: Record<StepId, Words> = {
  far: { title: '月亮在三十个地球以外', text: '大小和距离都按真的画。月亮的影子又细又长，到地球这里只剩一个尖。这一次新月，它没碰到地球。' },
  new: { title: '影子常常打偏', text: '每次新月，月亮都从太阳那边经过，影子都朝地球这边伸过来。可它走的路斜了 5 度，影子多半从地球上面或下面过去。' },
  flat: { title: '放平了，就每个月都有', text: '要是月亮的路和地球的路在同一个平面上，每次新月都会有一场日食。真实的月亮不是这样走的。' },
  full: { title: '满月也多半错过', text: '满月时，轮到地球的影子伸向月亮。影子比月亮宽两倍多，可 2028 年 13 次满月，只碰上 3 次。' },
}

export type MoonPart = 'before' | 'dark' | 'after'
export const onMoon: Record<MoonPart, Words> = {
  before: { title: '地球来挡太阳了', text: '站在月亮上看，地球比太阳宽三倍多。它一点点盖过来，脚下的地越来越暗。' },
  dark: { title: '全世界的日出和日落', text: '地球边上这圈红光，是这一刻所有的日出和日落。阳光穿过厚厚的空气，蓝光散掉了，红光拐了个弯，照到你脚下。' },
  after: { title: '太阳又出来了', text: '第一束阳光从地球边上冒出来，月亮重新亮了。' },
}
export const fromEarth: Record<MoonPart, Words> = {
  before: { title: '月亮走进地球的影子', text: '一边先暗下来。影子的边是弯的，因为地球是圆的。' },
  dark: { title: '所以月亮是红的', text: '影子里照不到太阳，只有那一圈日出日落的光落在月亮上。要是地球没有空气，它会黑得看不见。' },
  after: { title: '慢慢走出来', text: '先亮起来的那一边，已经走出影子。月食可以直接用眼睛看，不伤眼。' },
}
