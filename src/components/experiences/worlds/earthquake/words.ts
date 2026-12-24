/** What is said in each view. English is in the dictionary. */
export type Words = { title: string; text: string }
export type Page = Words & { source?: string; url?: string }

export const GUIDE = 'https://yjt.xizang.gov.cn/sylmyjkp/174454.jhtml'
export const pushWords = {
  idle: { title: '把左边的山，往自己这边拉', text: '慢慢拉。地底下卡住了，大地只能跟着弯。它什么时候会断？' },
  bent: { title: '它弯了，还没断', text: '岩石像尺子一样弯着，劲全攒在里面。真的大地一年大约只挪 1 厘米，你这一拉就是几百年。' },
  short: { title: '断了，这次没等多久', text: '同样的山，同样的拉法。上一次断开以后，它卡得没那么紧。' },
  long: { title: '断了，攒了好几百年', text: '几百年的劲，几十秒放完。弯着的地弹直了，两边从此错开。' },
  broke: { title: '断了', text: '弯着的地一下弹直，两边从此错开。再拉一次，看它这回撑多久。' },
  apart: { title: '断层是一面卡住的墙', text: '每一小块卡得松紧都不一样，越红，攒的劲越大。接着往下拉，看哪一块先撑不住，会带倒多少邻居。' },
} satisfies Record<string, Words>

export const raceWords = {
  aim: { title: '左右拖城市', text: '松开手，断层就断。红圈里是盲区，在那里警报赶不上。' },
  start: { title: '地底下断了', text: '两圈波同时出发。浅色的快，劲小；红色的慢，劲大。台站听到快的那一圈，正在算。' },
  call: { title: '电波先到了', text: '台站一报信，手机就响。地震波一秒走几公里，电波一秒 30 万公里。' },
  soft: { title: '快的那一波到了，轻轻一晃', text: '像闪电先到，雷还在后面。真正厉害的那一波，还在路上。' },
  shake: { title: '慢的那一波到了', text: '真正厉害的晃动，现在才开始。' },
  blind: { title: '这里来不及', text: '离得太近，大晃比警报先到。震中外大约 20 公里以内，都是这样。' },
  calm: { title: '晃过去了，灯还亮着', text: '手机跑赢的不是地震，是慢的那一波。它响的时候，地震已经发生了。' },
  late: { title: '晃过去了，灯还亮着', text: '这里等不到提醒。感觉到晃，就马上躲。把城市拖远一点再试试。' },
} satisfies Record<string, Words>

export const towerWords = {
  low: { title: '快晃，专挑矮楼', text: '每栋楼都有自己的节拍，大约一层楼 0.1 秒。晃动踩中谁的节拍，谁就越晃越厉害。' },
  mid: { title: '不快不慢，轮到中间这栋', text: '矮的跟着地走，高的还没反应过来，只有它正好踩在拍子上。' },
  high: { title: '慢晃，专挑高楼', text: '慢晃传得远。几百公里外的大地震，矮楼没感觉，高楼里的吊灯却在摆。' },
  none: { title: '谁的节拍都没踩中', text: '再快一点，或者再慢一点，总有一栋会先受不了。' },
  hand: { title: '你就是地震', text: '左右晃台子，先快后慢。看看每栋楼各怕哪一种。' },
  ball: { title: '楼往左，球往右', text: '球慢半拍，总在拽着楼往回走。台北 101 里挂着一颗真的，660 吨，主要用来对付大风。' },
  pads: { title: '地在晃，楼不太晃', text: '楼和地之间垫了夹着钢板的橡胶。快晃被它挡在下面，楼只是慢慢挪。' },
} satisfies Record<string, Words>

export const sizeWords = {
  crumb: { title: '7 级以下，只有这么一小块', text: '6 级是它的三十二分之一，5 级是一千分之一。再往右拖。' },
  one: { title: '这一整块，算一次 7 级', text: '跟你掰断的那一下差不多大。把它当尺子，量一量那些有名的地震。' },
  more: { title: '大一级，能量多 32 倍', text: '震级的数字只加了 1，放出来的能量要乘 32。再大一级，再乘 32。' },
  wenchuan: { title: '2008 年汶川，22 块', text: '矩震级 7.9。国内常说的 8.0 级，用的是另一种量法。' },
  japan: { title: '2011 年日本，1400 多块', text: '矩震级 9.1。第一个台站听到它以后 8.6 秒，日本气象厅发出了警报。' },
  chile: { title: '1960 年智利，5600 多块', text: '矩震级 9.5，有仪器记录以来最大的一次。眼前每一块，都是一次 7 级。' },
} satisfies Record<string, Words>

export const dutyPages: Page[] = [
  { title: '伏地，遮挡，抓牢', text: '就近趴低，躲到结实的桌子下面或旁边，护住头，双手抓紧固定的东西。离窗户和会掉的东西远一点。', source: '中国地震局：地震预警信息公众使用指引', url: GUIDE },
  { title: '这三件事不要做', text: '不要跳楼。不要躲在阳台。撤离的时候不要坐电梯。', source: '中国地震局：地震预警信息公众使用指引', url: GUIDE },
  { title: '大晃停了再走', text: '走到空旷的地方，离高楼、广告牌、山脚远一点。人多的地方听指挥，别挤。', source: '中国地震局：地震预警信息公众使用指引', url: GUIDE },
  { title: '你的手机会响吗？', text: '中国的地震预警网 2024 年建成，有 15899 个观测站。很多手机的设置里就有地震预警，微信里也有小程序，要自己打开。', source: '新华网：我国建成全球规模最大地震预警网', url: 'http://www.news.cn/politics/20240726/dc8b8e05b46a41889a9808a38e6c85cf/c.html' },
]
export const foretellPages: Page[] = [
  { title: '为什么没人能预报？', text: '断层上哪一块卡得多紧，没有人看得见。你每次都一样地拉，它断的时候次次不同。美国地质调查局说，从来没有科学家预报成过一次大地震。', source: '美国地质调查局：能预报地震吗？', url: 'https://www.usgs.gov/faqs/can-you-predict-earthquakes' },
  { title: '那 1975 年的海城呢？', text: '那次大震之前，来了一连串小震，当地提前撤了人。可小震不是每次都来，来了，事先也分不清后面有没有大的。', source: '王克林等：1975 年海城地震的预报（2006）', url: 'https://pubs.geoscienceworld.org/ssa/bssa/article-abstract/96/3/757/146795/predicting-the-1975-haicheng-earthquake' },
  { title: '预报和预警，差一个字', text: '预报是地震发生之前说，现在还做不到。预警是地震已经发生了，抢在大晃到达之前说。手机响，是第二种。', source: '中国地震局：地震预警信息公众使用指引', url: GUIDE },
  { title: '大地真的会弯吗？', text: '会。1906 年旧金山地震以后，里德对比了震前震后的测量，才想明白这件事。那次有一道笔直的篱笆，被错开了 2.6 米。', source: '美国地质调查局：里德的弹性回跳理论', url: 'https://earthquake.usgs.gov/earthquakes/events/1906calif/18april/reid.php' },
]
export const howPages: Page[] = [
  { title: '哪些是按真的算的', text: '两种波的快慢、走的路、到的时间，都按真实距离和真实速度算，画面里的一秒就是一秒。地面晃多大，用几千次地震记录总结出来的公式。楼是一层一层算的。' },
  { title: '哪些放大了', text: '山高和楼高都放大了，城市也大了很多。赛跑里地面的起伏放大了 2 万倍，掰断它的时候弯曲放大了 4000 倍，晃楼里楼的摆动放大了 14 倍。' },
  { title: '哪些是猜的', text: '断层上每次重新卡住的松紧，是随机抽的。真实的断层也没人知道，所以它断的时候，我们自己也说不准。' },
]
