/** What the page says. Every line goes through the translator; English is in src/i18n/experience-en-overrides/moon-voyage.json. */
import type { Why } from './lander'
import type { ChapterId } from './mission'

export type Words = { title: string; text: string }
/** For each part of the ride: from which second these words show. */
export const rideWords: Record<ChapterId, { tab: string; lines: readonly (Words & { from: number; caption?: string })[] }> = {
  pad: { tab: '点火', lines: [
    { from: 0, title: '五台 F-1 依次点火', text: '中心发动机先点火，外圈四台分两组跟上。推力达标后，四组固定臂才会松开。' },
    { from: 9.4, title: '掉下来的是冰', text: '液氧贮箱里的温度低至零下 183 度。火箭开始上升，振动把外壳上的冰霜抖落下来。' },
    { from: 14.6, title: '越过发射塔', text: '火箭高 111 米，重近 3,000 吨。五台发动机每秒消耗约 13 吨推进剂，十多秒后，箭尾才越过塔顶。' },
  ] },
  climb: { tab: '爬升', lines: [
    { from: 0, title: '向大西洋转弯', text: '火箭开始滚转，箭头逐渐向大西洋倾斜。进入轨道需要足够的横向速度。' },
    { from: 5, title: '穿过音障', text: '起飞后 66 秒，火箭超过音速。到第 83 秒，迎面气流的动压达到峰值。' },
    { from: 11, title: '先关掉中间那台', text: '燃料越来越少，火箭加速越来越快。第 135 秒，中央发动机关机，外圈四台继续推。' },
  ] },
  stage: { tab: '分级', lines: [
    { from: 0, title: '第一级分离', text: '起飞约 162 秒，第一级完成任务。第二级与它拉开距离后，五台 J-2 发动机点火。' },
    { from: 9.5, title: '抛掉连接环和逃逸塔', text: '第 192 秒，连接环从发动机外侧滑落。约 6 秒后，箭顶的逃逸塔带着保护罩飞离。' },
    { from: 19, title: '第三级接力', text: '第 549 秒，第二级连同锥形连接段脱离。稍等三秒，第三级的单台发动机点火，送飞船入轨。' },
  ] },
  orbit: { tab: '绕地球', lines: [
    { from: 0, title: '进入停泊轨道', text: '起飞约 11 分 39 秒，第三级首次关机。飞船在距地面约 190 公里的高度绕地球飞行。' },
    { from: 5, title: '绕着地球往下掉', text: '每秒 7.8 公里，一边往下落，一边刚好绕过地球。绕了一圈半，趁这时把飞船从头到尾检查一遍。' },
  ] },
  tli: { tab: '奔月', lines: [
    { from: 0, title: '再推一把，去月球', text: '第三级又烧了不到六分钟，速度提到每秒 10.8 公里。这时飞船正好从黑夜飞进日出。' },
    { from: 12, title: '掉头，接上登月舱', text: '四块护板展开，露出登月舱。指令舱和服务舱一起掉头，对接后把登月舱从第三级拉出来。' },
  ] },
  coast: { tab: '回头看', lines: [{ from: 0, title: '三天，发动机几乎没开', text: '全靠一开始那一推往前滑。地球在后面拽着，飞船越来越慢，最慢时每秒不到一公里。' }] },
  moon: { tab: '月亮背后', lines: [
    { from: 0, title: '月亮挡住了太阳', text: '飞进月亮的影子里，三天来头一回看见满天星星。月面上那点灰蓝的光，是地球照过来的。' },
    { from: 8, title: '在背面刹车', text: '这里地球看不见，也听不见。发动机朝前喷近六分钟，慢下来，才会被月亮留住。' },
    { from: 17, title: '地球升起来了', text: '绕出来了，断了半个多小时的无线电又通了。那颗蓝色的球上，几亿人在等消息。' },
    { from: 23.5, title: '鹰，离开哥伦比亚', text: '任务第 100 小时 12 分，两舱分离。阿姆斯特朗和奥尔德林准备登月，柯林斯独自留在月球轨道。' },
  ] },
  land: { tab: '落月', lines: [
    { from: 0, title: '动力下降', text: '距月面约 15 公里时，登月舱还在以每秒 1.7 公里的速度横飞。它要在十二分多钟里把速度降到接近零。' },
    { from: 8, title: '前面是个大坑', text: '电脑正把它往一个大坑里送，坑边全是大石头。阿姆斯特朗接过来，自己开。' },
    { from: 16, title: '看它的影子', text: '太阳只有十度高，影子拉得老长。飞船往下落，影子从远处跑过来，在脚下会合。这段是当年的录音。' },
    { from: 45.6, title: '到了', text: '出发后 102 小时 45 分 40 秒。油箱里剩的，只够再飞四十多秒。' },
  ] },
  lift: { tab: '月面起飞', lines: [
    { from: 0, caption: '两人带着月岩回家', title: '静海又过了 21 个小时', text: '两名宇航员把月岩带回舱里。鹰号将把着陆架留在月面，只带走上面的座舱。' },
    { from: 2.8, caption: '底座留在了月球上', title: '从自己的底座上起飞', text: '上升级发动机点火。月球没有稠密的大气，喷气迅速扩散，地面扬起的月尘很快落下。' },
  ] },
  meet: { tab: '会合', lines: [
    { from: 0, caption: '转弯，追上哥伦比亚号', title: '把速度转向水平方向', text: '向上飞能离开地面。要追上哥伦比亚号，鹰号还得加速到每秒约 1.69 公里，进入月球轨道。' },
    { from: 5, caption: '两个舱口慢慢靠拢', title: '两个舱口慢慢靠拢', text: '经过几次轨道调整，两艘飞船的相对速度接近零。柯林斯驾驶指令舱完成对接。' },
    { from: 10.4, caption: '三个人又聚在了一起', title: '三个人又聚在一起', text: '鹰号接上了哥伦比亚号。三名宇航员和月岩样本接下来一起返回地球。' },
    { from: 12.62, caption: '把鹰号留在绕月轨道上', title: '留下鹰号', text: '转移完样本，指令舱与上升级分离。留在月球轨道的鹰号已经空了。' },
  ] },
  home: { tab: '返航', lines: [
    { from: 0, caption: '点火 151 秒，离开月球', title: '在月背点火回家', text: '服务舱发动机工作了 151 秒，把飞船从绕月轨道送向地球。地球还在月亮背后。' },
    { from: 5.3, caption: '朝地球滑行约 60 小时', title: '地球在前方变大', text: '离开月球后，飞船又滑行了约 60 小时。途中只用十秒钟修正了一次轨道。' },
    { from: 14.35, caption: '越接近地球，飞得越快', title: '越接近地球，飞得越快', text: '地球引力一直在给飞船加速。进入大气时，它每秒会飞过约 11 公里。' },
    { from: 18.8, caption: '抛掉服务舱，防热盾朝前', title: '只剩指令舱', text: '服务舱脱离。哥伦比亚号转过身，让底部宽大的防热盾迎着来流。' },
  ] },
  entry: { tab: '再入', lines: [
    { from: 0, caption: '空气被压热，无线电中断', title: '以 6.5 度切入大气', text: '飞船前方的空气被猛烈压缩，升温、电离。炽热的等离子体让无线电通信中断了约四分钟。' },
    { from: 7.9, caption: '借升力避开风暴', title: '借升力多飞一段', text: '指令舱稍稍抬起，再次下降，避开前方的恶劣天气。减速最猛烈时，宇航员承受了约 6.5 倍重力。' },
    { from: 13.9, caption: '先开两顶减速伞', title: '先张开两顶减速伞', text: '离海面约 7 公里，舱顶的护盖脱落。两顶小伞展开，让指令舱稳住姿态。' },
    { from: 18.6, caption: '三顶主伞分段撑开', title: '三顶主伞分段撑开', text: '高度降到约 3 公里，三顶橙白色主伞接手。伞口先收紧再放开，减轻突然开伞的冲击。' },
    { from: 30, caption: '就要碰到海面了', title: '就要碰到海面了', text: '三顶主伞吊着指令舱，海浪就在脚下。' },
    { from: 32, caption: '指令舱倒扣在太平洋上', title: '落在太平洋', text: '1969 年 7 月 24 日，飞行 195 小时 18 分 35 秒后，哥伦比亚号溅落在太平洋，舱顶朝下。' },
    { from: 35.45, caption: '三只气囊把它扶正', title: '气囊把舱体扶正', text: '三只气囊慢慢充气，约八分钟后舱口重新朝上。发射时近 3,000 吨，最后回来的只有约 4.93 吨。' },
  ] },
}
export type Call = { from: number; to: number; who: 'king' | 'neil' | 'buzz' | 'duke'; en: string; zh: string }
export const speakers: Record<Call['who'], [zh: string, en: string]> = { king: ['发射解说', 'Launch control'], neil: ['阿姆斯特朗', 'Armstrong'], buzz: ['奥尔德林', 'Aldrin'], duke: ['休斯敦', 'Houston'] }
const rollCall = { who: 'neil', en: 'We got a roll program.', zh: '开始滚转。' } as const
/** What is said in the recordings, by the second of the chapter (Apollo 11 Lunar Surface Journal). */
export const calls: Partial<Record<ChapterId, readonly Call[]>> = {
  pad: [
    { from: 0.45, to: 3.2, who: 'king', en: 'Ignition sequence start.', zh: '开始点火。' }, { from: 3.3, to: 9.8, who: 'king', en: 'Six, five, four, three, two, one, zero.', zh: '六，五，四，三，二，一，零。' },
    { from: 9.9, to: 12, who: 'king', en: 'All engine running.', zh: '发动机全部点着。' }, { from: 12.1, to: 16.6, who: 'king', en: 'Lift-off! We have a lift-off, 32 minutes past the hour.', zh: '起飞！起飞了，9 点 32 分。' },
    { from: 16.7, to: 20.4, who: 'king', en: 'Lift-off on Apollo 11.', zh: '阿波罗 11 号起飞。' }, { from: 21.4, to: 23.1, who: 'king', en: 'Tower cleared.', zh: '飞过塔架了。' }, { from: 23.2, to: 24, ...rollCall },
  ],
  climb: [{ from: 0, to: 1.18, ...rollCall }],
  land: [
    { from: 16.3, to: 18.3, who: 'duke', en: '60 seconds.', zh: '还剩 60 秒。' }, { from: 18.4, to: 21.8, who: 'buzz', en: 'Light’s on.', zh: '灯亮了。' }, { from: 22.6, to: 25.4, who: 'buzz', en: 'Down two and a half.', zh: '每秒往下 0.8 米。' }, { from: 26, to: 30, who: 'buzz', en: 'Forward. Forward. That’s good.', zh: '往前，往前。很好。' },
    { from: 32.2, to: 35.4, who: 'buzz', en: '40 feet, down two and a half. Picking up some dust.', zh: '还有 12 米。扬起灰了。' }, { from: 35.6, to: 41, who: 'buzz', en: 'Four forward. Drifting to the right a little.', zh: '往前。往右偏了一点。' },
    { from: 45.4, to: 46.4, who: 'buzz', en: 'Contact light.', zh: '触地灯亮了。' }, { from: 46.5, to: 47.7, who: 'buzz', en: 'Okay. Engine stop.', zh: '好，关发动机。' }, { from: 47.8, to: 50, who: 'duke', en: 'We copy you down, Eagle.', zh: '收到，你们落地了，鹰。' },
    { from: 51.3, to: 54.5, who: 'neil', en: 'Houston, Tranquility Base here. The Eagle has landed.', zh: '休斯敦，这里是静海基地。鹰着陆了。' }, { from: 54.7, to: 61.4, who: 'duke', en: 'Roger, Tranquility. We copy you on the ground. You got a bunch of guys about to turn blue. We’re breathing again. Thanks a lot.', zh: '收到，静海。这边一群人脸都憋青了，现在又喘上气了。多谢。' },
  ],
}
export const partWords: Record<'whole' | 's1' | 's2' | 's3' | 'lm' | 'sm' | 'cm', Words & { tab: string }> = {
  whole: { tab: '整枚', title: '近三千吨，都装了什么？', text: '火箭里九成多的重量是推进剂。飞去月球的部分，全在最顶上。' },
  s1: { tab: '一级', title: '两分四十二秒，烧空', text: '五台发动机每秒用掉近 13 吨煤油和液氧。2013 年，打捞队从大西洋四千多米深处捞起了其中一台的推力室。' },
  s2: { tab: '二级', title: '再推六分多钟', text: '改烧液氢。它冷到零下 253 度，同样一桶只有水的十四分之一重，所以箱子特别大。烧完也掉进大西洋。' },
  s3: { tab: '三级', title: '点两次火', text: '第一次把飞船送上绕地球的轨道，第二次推向月球。它自己从月球旁边飞过去，留在了绕太阳的轨道上。' },
  lm: { tab: '登月舱', title: '只在没有空气的地方飞', text: '所以不用流线型，壁薄得能省就省。下半截现在还站在月面上，上半截把两个人送回飞船，就留在了绕月轨道。' },
  sm: { tab: '服务舱', title: '回家全靠它推', text: '发动机、燃料、氧气和电都在这里。快到地球时才和返回舱分开，在大气里烧掉了。' },
  cm: { tab: '返回舱', title: '回到地球，不到五吨', text: '三个人靠舱底的隔热层穿过大气，落进太平洋。指令舱如今藏在华盛顿的国家航空航天博物馆。' },
}
export const crashWords: Record<Why, Words> = {
  fast: { title: '落得太重', text: '四条腿里塞的是压得扁的铝蜂窝，扛得住每秒 3 米。快到地面时，多按几下推力。' },
  side: { title: '横着滑，翻了', text: '落地时还在往旁边飞，腿一绊就翻。最后二十米，先把横着的速度刹住。' },
  tilt: { title: '歪着落地', text: '最后几米松开摇杆，让它自己站直。' },
  slope: { title: '落在坑边上', text: '地太斜，站不住。看脚下的圈，绿了再落。' },
  rocks: { title: '压上石头了', text: '大坑周围全是炸出来的石头，阿姆斯特朗就是为了躲它们才多飞了一段。再往前找找。' },
}
export const chapterIds = Object.keys(rideWords) as ChapterId[]
