/** What the page says. Every line goes through the translator; English is in src/i18n/experience-en-overrides/moon-voyage.json. */
import type { Why } from './lander'
import type { ChapterId } from './mission'

export type Words = { title: string; text: string }
/** For each part of the ride: from which second these words show. */
export const rideWords: Record<ChapterId, { tab: string; lines: readonly (Words & { from: number })[] }> = {
  pad: { tab: '点火', lines: [
    { from: 0, title: '五台发动机，先后点着', text: '等推力都够了，夹住火箭的四条胳膊才松开。这时候每秒要烧掉将近 13 吨煤油和液氧。' },
    { from: 9.4, title: '掉下来的是冰', text: '箱子里的液氧有零下 183 度，外壳上冻了一层霜。发动机一震，冰就一片片往下掉。' },
    { from: 14.6, title: '重得只能慢慢爬', text: '火箭有三十多层楼高，近三千吨，十来秒才爬过旁边的塔。九成多的重量是燃料。' },
  ] },
  stage: { tab: '分级', lines: [
    { from: 0, title: '烧空了，就扔掉', text: '两分四十二秒，第一级两千一百多吨燃料烧完了。空壳还有一百三十吨，带着只会拖后腿。' },
    { from: 9.5, title: '接着扔', text: '第二级点着，连接环飞走，头顶的逃生塔也飞走。去月球就是这样：一路点火，一路扔。' },
  ] },
  orbit: { tab: '绕地球', lines: [{ from: 0, title: '绕着地球往下掉', text: '每秒 7.8 公里，一边往下落，一边刚好绕过地球。绕了一圈半，趁这时把飞船从头到尾检查一遍。' }] },
  tli: { tab: '奔月', lines: [
    { from: 0, title: '再推一把，去月球', text: '第三级又烧了不到六分钟，速度提到每秒 10.8 公里。这时飞船正好从黑夜飞进日出。' },
    { from: 12, title: '掉头，接上登月舱', text: '登月舱一直藏在第三级的头上。飞船转半圈，头对头接上它，再一起离开。第三级也不要了。' },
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
    { from: 16, title: '看它的影子', text: '太阳只有十度高，影子拉得老长。飞船往下落，影子从远处跑过来，在脚下会合。这段是当年的录音。' },
    { from: 45.6, title: '到了', text: '出发后 102 小时 45 分 40 秒。油箱里剩的，只够再飞四十多秒。' },
  ] },
}
export type Call = { from: number; to: number; who: 'king' | 'neil' | 'buzz' | 'duke'; en: string; zh: string }
export const speakers: Record<Call['who'], [zh: string, en: string]> = { king: ['发射解说', 'Launch control'], neil: ['阿姆斯特朗', 'Armstrong'], buzz: ['奥尔德林', 'Aldrin'], duke: ['休斯敦', 'Houston'] }
/** What is said in the recordings, by the second of the chapter (Apollo 11 Lunar Surface Journal). */
export const calls: Partial<Record<ChapterId, readonly Call[]>> = {
  pad: [
    { from: 0.45, to: 3.2, who: 'king', en: 'Ignition sequence start.', zh: '开始点火。' }, { from: 3.3, to: 9.8, who: 'king', en: 'Six, five, four, three, two, one, zero.', zh: '六，五，四，三，二，一，零。' },
    { from: 9.9, to: 12, who: 'king', en: 'All engine running.', zh: '发动机全部点着。' }, { from: 12.1, to: 16.6, who: 'king', en: 'Lift-off! We have a lift-off, 32 minutes past the hour.', zh: '起飞！起飞了，9 点 32 分。' },
    { from: 16.7, to: 20.4, who: 'king', en: 'Lift-off on Apollo 11.', zh: '阿波罗 11 号起飞。' }, { from: 21.4, to: 23.1, who: 'king', en: 'Tower cleared.', zh: '飞过塔架了。' }, { from: 23.2, to: 24, who: 'neil', en: 'We got a roll program.', zh: '开始滚转。' },
  ],
  land: [
    { from: 16.3, to: 18.3, who: 'duke', en: '60 seconds.', zh: '还剩 60 秒。' }, { from: 18.4, to: 21.8, who: 'buzz', en: 'Light’s on.', zh: '灯亮了。' }, { from: 22.6, to: 25.4, who: 'buzz', en: 'Down two and a half.', zh: '每秒往下 0.8 米。' }, { from: 26, to: 30, who: 'buzz', en: 'Forward. Forward. That’s good.', zh: '往前，往前。很好。' },
    { from: 32.2, to: 35.4, who: 'buzz', en: '40 feet, down two and a half. Picking up some dust.', zh: '还有 12 米。扬起灰了。' }, { from: 35.6, to: 41, who: 'buzz', en: 'Four forward. Drifting to the right a little.', zh: '往前。往右偏了一点。' },
    { from: 45.4, to: 46.4, who: 'buzz', en: 'Contact light.', zh: '触地灯亮了。' }, { from: 46.5, to: 47.7, who: 'buzz', en: 'Okay. Engine stop.', zh: '好，关发动机。' }, { from: 47.8, to: 50, who: 'duke', en: 'We copy you down, Eagle.', zh: '收到，你们落地了，鹰。' },
    { from: 51.3, to: 54.5, who: 'neil', en: 'Houston, Tranquility Base here. The Eagle has landed.', zh: '休斯敦，这里是静海基地。鹰着陆了。' }, { from: 54.7, to: 61.4, who: 'duke', en: 'Roger, Tranquility. We copy you on the ground. You got a bunch of guys about to turn blue. We’re breathing again. Thanks a lot.', zh: '收到，静海。这边一群人脸都憋青了，现在又喘上气了。多谢。' },
  ],
}
export const partWords: Record<'whole' | 's1' | 's2' | 's3' | 'lm' | 'sm' | 'cm', Words & { tab: string }> = {
  whole: { tab: '整枚', title: '三十六层楼高，九成多是燃料', text: '一罐可乐里可乐占多少，它肚子里燃料就占多少。真正要送去月球的，都在最顶上。' },
  s1: { tab: '一级', title: '两分四十二秒，烧空', text: '五台发动机，每秒喝掉将近 13 吨煤油和液氧。空壳掉进大西洋，2013 年有人从四千多米深的海底捞起了它的一台发动机。' },
  s2: { tab: '二级', title: '再推六分多钟', text: '改烧液氢。它冷到零下 253 度，同样一桶只有水的十四分之一重，所以箱子特别大。烧完也掉进大西洋。' },
  s3: { tab: '三级', title: '点两次火', text: '第一次把飞船送上绕地球的轨道，第二次推向月球。它自己从月球旁边飞过去，留在了绕太阳的轨道上。' },
  lm: { tab: '登月舱', title: '只在没有空气的地方飞', text: '所以不用流线型，壁薄得能省就省。下半截现在还站在月面上，上半截把两个人送回飞船，就留在了绕月轨道。' },
  sm: { tab: '服务舱', title: '回家全靠它推', text: '发动机、燃料、氧气和电都在这里。快到地球时才和返回舱分开，在大气里烧掉了。' },
  cm: { tab: '返回舱', title: '回来的，只有这一个', text: '三个人坐在里面，靠底下的隔热层扛过大气，落进太平洋。它现在摆在华盛顿的航空航天博物馆。' },
}
export const crashWords: Record<Why, Words> = {
  fast: { title: '落得太重', text: '四条腿里塞的是压得扁的铝蜂窝，扛得住每秒 3 米。快到地面时，多按几下推力。' },
  side: { title: '横着滑，翻了', text: '落地时还在往旁边飞，腿一绊就翻。最后二十米，先把横着的速度刹住。' },
  tilt: { title: '歪着落地', text: '最后几米松开摇杆，让它自己站直。' },
  slope: { title: '落在坑边上', text: '地太斜，站不住。看脚下的圈，绿了再落。' },
  rocks: { title: '压上石头了', text: '大坑周围全是炸出来的石头，阿姆斯特朗就是为了躲它们才多飞了一段。再往前找找。' },
}
export const chapterIds = Object.keys(rideWords) as ChapterId[]
