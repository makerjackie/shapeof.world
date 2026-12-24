/** What the page says. Every line goes through the translator; English is in src/i18n/experience-en-overrides/moon-voyage.json. */
import type { ChapterId } from './mission'

export type Words = { title: string; text: string }
/** For each part of the ride: from which second these words show. */
export const rideWords: Record<ChapterId, { tab: string; lines: readonly (Words & { from: number })[] }> = {
  pad: { tab: '点火', lines: [
    { from: 0, title: '五台发动机，先后点着', text: '等推力都够了，夹住火箭的四条胳膊才松开。这时候每秒要烧掉将近 13 吨煤油和液氧。' },
    { from: 9.4, title: '掉下来的是冰', text: '箱子里的液氧有零下 183 度，外壳上冻了一层霜。发动机一震，冰就一片片往下掉。' },
    { from: 16.6, title: '重得只能慢慢爬', text: '火箭有三十多层楼高，近三千吨，十来秒才爬过旁边的塔。九成多的重量是燃料。' },
  ] },
  stage: { tab: '分级', lines: [
    { from: 0, title: '烧空了，就扔掉', text: '两分四十二秒，第一级两千一百多吨燃料烧完了。空壳还有一百三十吨，带着只会拖后腿。' },
    { from: 9.5, title: '接着扔', text: '第二级点着，连接环飞走，头顶的逃生塔也飞走。去月球就是这样：一路点火，一路扔。' },
  ] },
  orbit: { tab: '绕地球', lines: [{ from: 0, title: '不用发动机，也不会掉下来', text: '每秒 7.8 公里，一边往下落，一边刚好绕过地球。绕了一圈半，趁这时把飞船从头到尾检查一遍。' }] },
  tli: { tab: '奔月', lines: [
    { from: 0, title: '再推一把，去月球', text: '第三级又烧了不到六分钟，速度提到每秒 10.8 公里。这时飞船正好从黑夜飞进日出。' },
    { from: 12, title: '掉个头，把登月舱拉出来', text: '登月舱一直藏在第三级的头上。飞船转半圈，头对头接上它，再一起离开。第三级也不要了。' },
  ] },
  coast: { tab: '回头看', lines: [{ from: 0, title: '三天，发动机几乎没开', text: '全靠一开始那一推往前滑。地球在后面拽着，飞船越来越慢，最慢时每秒不到一公里。' }] },
  moon: { tab: '月亮背后', lines: [
    { from: 0, title: '月亮挡住了太阳', text: '飞进月亮的影子里，三天来头一回看见满天星星。月面上那点灰蓝的光，是地球照过来的。' },
    { from: 8, title: '在背面刹车', text: '这里地球看不见，也听不见。发动机朝前喷近六分钟，慢下来，才会被月亮留住。' },
    { from: 17, title: '地球升起来了', text: '绕出来了，断了半个多小时的无线电又通了。那颗蓝色的球上，几亿人在等消息。' },
  ] },
  land: { tab: '落月', lines: [
    { from: 0, title: '两个人往下落', text: '柯林斯留在上面。登月舱从 15 公里高往下落，发动机朝前喷，十二分钟里一直在刹车。' },
    { from: 8, title: '前面是个大坑', text: '电脑正把它往一个大坑里送，坑边全是大石头。阿姆斯特朗接过来，自己开。' },
    { from: 16, title: '飞过大坑，找块平地', text: '最后几十米，月尘被吹得贴着地面往外跑，地都快看不见了。' },
    { from: 28.4, title: '到了', text: '出发后 102 小时 45 分 40 秒。油箱里剩的，只够再飞四十多秒。' },
  ] },
}
export const chapterIds = Object.keys(rideWords) as ChapterId[]
