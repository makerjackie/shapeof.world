/** The words of every step. They change with what the visitor sets; longer explanations live in the cards. */
import { chapterOf, type Live } from './lab'
import { ageing, COLD, minutesFor, NO_HELP, trip, WARM, type Thief } from './model'

export const thiefNames: Record<Thief, string> = { heat: '暖气', battery: '冷电池', air: '冷空气更密', tyres: '轮胎变硬' }

/** The kilometres a cold day takes, in whole numbers that add up: the cabin, the road and the battery itself. */
export function missing(temp: number) {
  const now = trip(temp), whole = (x: number) => Math.max(0, Math.round(x)), less = whole(Math.round(trip(WARM).left) - Math.round(now.left)), heat = Math.min(less, whole(now.lost.heat)), battery = Math.min(less - heat, whole(now.lost.battery))
  return { less, heat, battery, road: less - heat - battery }
}

export type Words = { title: string; text: string }
/** {n} in a page is filled by `n`. */
export type Page = Words & { n?: () => number; source?: string; url?: string; chart?: 'lost' | 'curve' }
/** Numbers go into {n} and {m} after translation. */
export type Line = Words & { n?: string | number; m?: string | number }

export function wordsOf(l: Live): Line {
  switch (l.step) {
    case 'pack': return { title: '电动车电池', text: '它平躺在座椅底下。一层一层钻进去，看看电到底存在哪。' }
    case 'open': return { title: '座椅底下，4,224 节小电池', text: '每 44 节并成一组，96 组串起来，凑出 346 伏。' }
    case 'module': return { title: '提起一块，1,056 节', text: '铜条把它们连成一片。蓝色扁管从中间绕过，里面流着冷却液。' }
    case 'cell': return { title: '每一节，比五号电池大一圈', text: '直径 21 毫米，高 70 毫米，外面是钢壳。里面呢？' }
    case 'roll': return { title: '剥开钢壳，是一卷箔', text: '整条 79 厘米，绕了 19 圈。铜箔、铝箔和两层白色隔膜，叠在一起卷。' }
    case 'layers': return { title: '从铜到铝，0.2 毫米', text: '黑色的不是漆，是一堆石墨片。这里把五层拉开了，真正的电芯里它们紧紧贴着。' }
    case 'home': return { title: '锂离子，住在石墨的夹层里', text: '石墨是一层一层的碳。锂离子钻进层间住下，把层距撑大一成。电就是这样存起来的。' }
    case 'move': return l.way < 0
      ? { title: '充电，锂离子搬进石墨', text: '充电桩把电子推到石墨这边，锂离子穿过隔膜跟过来。拖动电量试试。' }
      : { title: '放电，锂离子搬回正极', text: '电子走外面的铜线，顺路推动车轮。锂离子从里面穿过隔膜，回到正极。' }
    case 'winter': {
      const { less } = missing(l.temp)
      return l.temp > 12 ? { title: '天冷了，电动车为什么跑不远？', text: '25°C 满电能开 {n} 公里。把温度往下拖，看锂离子怎么走。', n: Math.round(trip(WARM).left) }
        : { title: '{n}°C，少跑 {m} 公里', text: '电解液变稠，一部分锂困在石墨里出不来。不过少掉的公里，大头在电池外面：吹暖气，冷空气更密，轮胎更硬。', n: Math.round(l.temp), m: less }
    }
    case 'fast': return l.minutes < 6 ? { title: '刚插上，锂离子一拥而入', text: '靠近隔膜的石墨先住满，颜色由黑变蓝、变红，最后变金。往后拖时间。' }
      : l.minutes < 56 ? { title: '越充越慢', text: '门口的石墨住满了，新来的要往深处走。硬塞会在门口结出金属锂，伤电池，所以车自己把功率降下来。' }
      : { title: '最后两成，和前面七成一样久', text: '10% 到 80% 用 {n} 分钟，80% 到 100% 又要 {m} 分钟。赶路的人充到八成就走。', n: Math.round(minutesFor(10, 80)), m: Math.round(minutesFor(80, 100)) }
    case 'age': return l.years < .6 ? { title: '用久了，电池为什么存得少？', text: '拖动年份，看石墨门口长出什么。' }
      : { title: '第 {n} 年，还剩 {m}%', text: '石墨门口结了一层壳，结壳要用掉锂。困在壳里的锂不再搬家，能存的电就少了。', n: Math.round(l.years), m: Math.round(ageing(l.years) * 100) }
    default: return { title: '踩刹车，也是在充电', text: '' }
  }
}

const SCALES: Array<[metres: number, from: number, line: string]> = [[1, .9, '画面宽约 {n} 米'], [.01, .009, '画面宽约 {n} 厘米'], [.001, 9e-5, '画面宽约 {n} 毫米'], [1e-6, 9e-8, '画面宽约 {n} 微米'], [1e-9, 0, '画面宽约 {n} 纳米']]
/** How wide the picture is, as roughly as one would say it. */
export function across(metres: number): { line: string; n: number } {
  const [unit, , line] = SCALES.find(([, from]) => metres >= from)!, v = metres / unit, ten = 10 ** Math.floor(Math.log10(v)), off = (k: number) => Math.abs(Math.log(k * ten / v))
  return { line, n: Number(([1, 1.5, 2, 3, 4, 5, 6, 8, 10].reduce((a, b) => off(b) < off(a) ? b : a) * ten).toPrecision(2)) }
}

const insidePages: Page[] = [
  { title: '这是哪辆车的电池？', text: '一块虚构的电池，按常见的圆柱电芯搭出来：96 串 44 并，共 4,224 节 21700 电芯，76 千瓦时。模组外形、冷却管和铜条是示意，节数和电芯尺寸是真的。' },
  { title: '五层有多厚？', text: '铜箔 11.7 微米，石墨 85.2，隔膜 12，正极 75.6，铝箔 16.3，合计 200.8 微米。来自一节拆开实测的 21700 电芯。真正卷起来时，铜箔和铝箔两面都有涂层。', source: 'Chen 等（2020）', url: 'https://iopscience.iop.org/article/10.1149/1945-7111/ab9050' },
  { title: '夹层有多窄？', text: '空的石墨，层与层之间约 0.335 纳米。住满锂以后约 0.370 纳米，每六个碳原子配一个锂。锂先隔层住，住满一层空一层，再把剩下的填上。', source: 'Schweidler 等（2018）', url: 'https://doi.org/10.1021/acs.jpcc.8b01873' },
  { title: '锂为什么是红色的？', text: '颜色是借来的。锂盐撒进火里，火焰就是这种洋红色。离子本身没有颜色，画面里也放大了很多。' },
]
const movePages: Page[] = [
  { title: '电子为什么要绕远路？', text: '隔膜浸在电解液里，锂离子能穿过去，电子过不去。电子只好走外面的导线，顺路做功：充电时由充电桩推着走，开车时去推电机。走一个锂离子，外面就过一个电子。' },
  { title: '整车要搬多少锂？', text: '4,224 节电芯从空到满，约有 5.5 千克锂换一次边。按 5 安时的额定容量和法拉第常数算出。' },
  { title: '图里哪些是示意？', text: '两边的晶格各按自己的真实比例画，中间的距离缩短了几万倍，离子只画了一小部分，速度也放慢了。右边正极里总要留一些锂撑住骨架，所以搬不空。' },
]
const winterPages: Page[] = [
  { title: '少掉的公里去哪了？', chart: 'lost', text: '同一段高速，时速 100 公里，在外面停了一夜，不预热。每项的影响按所有先后顺序取平均。' },
  { title: '真车也这样吗？', text: '美国汽车协会测过 5 辆车。零下 7°C 开暖气，平均少跑 41%；关掉暖气，少跑 12%。大头是暖气。市区走得慢，暖气开得久，少得更多。', source: '美国汽车协会（2019）', url: 'https://newsroom.aaa.com/wp-content/uploads/2019/06/AAA-Electric-Vehicle-Range-Testing-Report.pdf' },
  { title: '困住的锂还回得来吗？', text: '回得来。天一暖，电解液变稀，它们又能走了。电解液的导电能力在零下 10°C 约为 25°C 时的一半。更冷的部分是外推。', source: 'Landesfeind 和 Gasteiger（2019）', url: 'https://iopscience.iop.org/article/10.1149/2.0571912jes' },
  { title: '出门前能做什么？', text: '插着充电枪先把车和电池热好，这份电就由电网出。照这个模型，零下 20°C 能多开约 {n} 公里。座椅加热也比吹暖风省电。', n: () => Math.round((trip(COLD, 'fast', { ...NO_HELP, plug: true }).left - trip(COLD).left) / 10) * 10 },
]
const fastPages: Page[] = [
  { title: '石墨真的会变金色？', text: '会。研究者透过一扇小窗拍到过：锂越多，石墨由深灰变蓝、变红，住满时是金色。快充时，靠近隔膜的一侧先变。', source: 'Harris 等（2010）', url: 'https://lithiumbatteryresearch.com/pdf/Colors.pdf' },
  { title: '硬塞会怎样？', text: '锂来不及钻进石墨，就在表面结成金属锂。一部分从此失去联系，不再参加充放电。天冷时更容易发生，所以冷车充得更慢。', source: 'Chen 等（2025）', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC12051203/' },
  { title: '这条曲线从哪来？', chart: 'curve', text: '取自 EVKX 整理的特斯拉 Model 3 长续航版（2017 至 2023 年）充电曲线，从 10% 开始计时。换一辆车、换个温度，数字会不同，先快后慢的样子差不多。石墨的颜色分布是示意。', source: 'EVKX', url: 'https://evkx.net/models/tesla/model_3/model_3_long_range_gen1/chargingcurve/' },
]
const agePages: Page[] = [
  { title: '这层壳是什么？', text: '电解液碰到充了电的石墨会分解，在表面结成一层薄膜，叫 SEI。头几次充电就长出来，它挡住电解液，保护石墨。之后一直慢慢变厚，每厚一点就多用掉一点锂。画面里放大了很多。', source: 'Edge 等（2021）', url: 'https://pubs.rsc.org/en/content/articlepdf/2021/cp/d1cp00359c' },
  { title: '每年少多少？', text: '车队管理公司 Geotab 统计了 2.2 万多辆电动车，平均每年少约 2.3%。常用大功率快充的车约 3%，少用的约 1.5%。这里按平均值直线推算。', source: 'Geotab 统计（2026）', url: 'https://www.geotab.com/blog/ev-battery-health/' },
  { title: '只有这一个原因吗？', text: '还有别的：石墨和正极颗粒反复胀缩会开裂，快充和低温充电会留下金属锂。画面只画了最主要的一种。' },
]
export const recoveryPages: Page[] = [
  { title: '车轮的功率去了哪里？', text: '取车轮制动功率最大的一刻。电机发电送进电池，电池收不下的那部分，由刹车盘补上，变成热。剩下的是转换损耗和车上的用电。' },
  { title: '快充满时，为什么收得少？', text: '石墨里空位不多了，再快就会析出金属锂，车会限制充进来的电流。电池太冷时也一样。把电机上限乘以下面两个比例，就是发电制动的上限。', source: '车辆手册中的回收限制', url: 'https://www.tesla.com/ownersmanual/modely/en_us/GUID-3DFFB071-C0F6-474D-8A45-17BE1A006365.html' },
]
export const pagesOf = (l: Live): Page[] => l.step === 'regen' ? recoveryPages : { inside: insidePages, move: movePages, winter: winterPages, fast: fastPages, age: agePages }[chapterOf(l.step)]
/** The card that fits what is on screen. */
export const pageAt = (l: Live) => ({ layers: 1, home: 2 } as Partial<Record<Live['step'], number>>)[l.step] ?? 0
