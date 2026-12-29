import { isLab, onRoad, over, TARGET, type Plan, type Shot } from './model'
import type { Subject } from './simulation'

export const REFERENCES = {
  airbus: ['空客 · A320 机场规划资料', 'https://mediaassets.airbus.com/pm_38_916_916266-iujedqawwy.pdf?fileName=aca32001-jul-2026-2.pdf#page=232'],
  iata: ['国际航协 · 行李追踪', 'https://www.iata.org/en/programs/ops-infra/baggage/baggage-tracking/'],
  schiphol: ['史基浦机场 · 幕后流程', 'https://www.schiphol.nl/en/you-and-schiphol/the-journey-behind-your-journey-processes-baggage-passengers-cargo/'],
  acdm: ['欧洲航管组织 · 机场协同决策', 'https://www.eurocontrol.int/concept/airport-collaborative-decision-making'],
  delay: ['欧洲航管组织 · 延误传播', 'https://www.eurocontrol.int/publication/eurocontrol-data-snapshot-20-recovering-flights-and-increasing-delays'],
} as const

type SceneNote = {
  title: string
  text: string
  heading: string
  detail: string
  reference: keyof typeof REFERENCES
  focus: Subject
}

/** The short line plays with the image. The longer explanation opens on request. */
export const SCRIPT: Record<Shot, SceneNote> = {
  counter: {
    title: '一座国际机场是如何运作的？',
    text: '跟着这只黄箱子走一趟，从值机柜台到飞机肚子。',
    heading: '最后一只交运的箱子',
    detail: '湾港国际机场是虚构的。窗外那架飞机计划 17:46 推出，柜台马上要关。柜台提前多久关，各家航空公司规定不同，以自己的机票为准。',
    reference: 'schiphol', focus: 'bag',
  },
  sort: {
    title: '帘子后面还有一座机场',
    text: '扫一下行李牌，系统就知道它该去 A12。',
    heading: '黄色只是方便你认出它',
    detail: '机器认的是行李牌上的号码，号码连着航班。国际航协要求会员航空公司在接收、装机、中转和交付时都记录行李的位置。这里把好几次扫描和分拣缩成了一段传送带。',
    reference: 'iata', focus: 'bag',
  },
  delay: {
    title: '按住行李车，别让它走',
    text: '黄箱子在第一节拖斗上。按住不放，看看谁会等它。',
    heading: '晚了，为什么不一定误点？',
    detail: '行李原定 17:38 装完，飞机 17:46 推出，中间有 8 分钟余量。晚在 8 分钟以内，谁都不用等。这里假设超过以后航空公司决定等这一车。现实里也可能不等，让箱子坐下一班。',
    reference: 'acdm', focus: 'bag',
  },
  fuel: {
    title: '换成加油车呢？',
    text: '同样按住不放，看看这回谁会等。',
    heading: '它后面排着长队',
    detail: '这一班安排加完油、检查 2 分钟，旅客才上机。150 人每分钟上 12 人，再加就座、关门、撤桥，17:44 才能走，只剩 2 分钟余量。油一晚，后面全跟着晚。有些机场在有人看护时允许边加油边登机。',
    reference: 'airbus', focus: 'fuel',
  },
  load: {
    title: '进飞机肚子',
    text: '皮带把它送进货舱。头顶那层地板上面，就坐着旅客。',
    heading: '怎么知道箱子上了哪架飞机？',
    detail: '装机时再扫一次行李牌，箱子就和航班对上了。真实的摆放位置由配载安排，要让飞机前后平衡。为了看得清，这里把黄箱子放在前货舱门口。',
    reference: 'iata', focus: 'bag',
  },
  push: {
    title: '最后一辆车，把它推出去',
    text: '客机一般不自己倒车，要靠牵引车顶着前轮往外推。',
    heading: '推出，还不是起飞',
    detail: '地面人员、航空公司和管制员共用一张时刻表，看的就是推出这一刻。推出以后还要滑到跑道头，这里按 8 分钟算，画面略去大部分滑行。',
    reference: 'acdm', focus: 'tug',
  },
  climb: {
    title: '带着黄箱子走了',
    text: '准点起飞。地面上那么多车，各走各的，又都赶在同一刻收工。',
    heading: '晚点会传给下一班',
    detail: '同一架飞机到了下一站，还要接着飞。这里假设那一站有 4 分钟余量，超出的部分就传给下一班。真实航班还可以换飞机，或者在空中追回一点时间。',
    reference: 'delay', focus: 'aircraft',
  },
}

/** What the picture is showing right now, in one sentence. */
export function tell(shot: Shot, minute: number, p: Plan): string {
  if (shot === 'climb' && p.next > 0) return '晚得太多，下一站补不回来，等着坐它的那班人也要晚。'
  if (shot === 'climb' && p.slip > .5) return '晚了几分钟，好在下一站还有 4 分钟余量，能补回来。'
  if (!isLab(shot) || p.late < .05) return SCRIPT[shot].text
  const gone = minute >= over(p) - .01, late = p.push - TARGET >= .5
  if (shot === 'delay') {
    if (gone) return late ? '前 8 分钟谁也没耽误。超出来的，整架飞机都在等。' : '行李晚了，飞机照样准点。原来早就留着 8 分钟余量。'
    if (late) return minute > TARGET ? '人坐好了，油也加满了，都在等这一车行李。地上的白线，是准点那架走的路。' : '8 分钟余量用完了，再晚，飞机就得等它。'
    return onRoad(shot, minute, p) ? '行李停在路上，加油和登机照常，谁也没等它。' : '还赶得上。加油和登机都没受影响。'
  }
  if (gone) return late ? '油一晚，登机跟着晚，飞机也跟着晚。行李倒是早就装好了。' : '只晚这一点，还有 2 分钟余量兜着，飞机准点走。'
  if (late && minute <= TARGET && minute > p.fuel + 1) return '油刚加完，人才开始上机。行李早就装好了。'
  if (late) return minute > TARGET ? '行李早装完了，人还在上。地上的白线，是准点那架走的路。' : '这一班要等油加完，人才能上。登机口排着队等。'
  return '油一晚，登机马上往后挪。飞机只有 2 分钟余量。'
}
