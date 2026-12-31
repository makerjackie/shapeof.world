import { BASE, CLIMB, euro, FAIR, GROUPS, PRICE, sum, type Group, type Part } from './model'
import type { State, StepId } from './state'

export type Locale = 'zh' | 'en'
export const closeGuess = (ratio: number) => ratio > 0.7 && ratio < 1.4
type Pair = readonly [zh: string, en: string]
export const say = (pair: Pair, locale: Locale) => pair[locale === 'zh' ? 0 : 1]

const STEP: Record<StepId, Pair> = {
  shirt: ['一件 T 恤', 'One T-shirt'],
  guess: ['猜工人那一块', 'Guess the workers’ piece'],
  split: ['剪开看看', 'Cut it open'],
  raise: ['把吊牌往上拉', 'Pull up the price tag'],
  wage: ['给工人涨工资', 'Raise the workers’ pay'],
}
export const stepName = (at: StepId, locale: Locale) => say(STEP[at], locale)

export const PIECE: Record<Group | 'worker', Pair> = {
  shop: ['商店', 'Shop'],
  road: ['中间环节', 'In between'],
  factory: ['工厂', 'Factory'],
  worker: ['工人', 'Workers'],
}
export const PART: Record<Part, Pair> = {
  worker: ['工人的工资', 'Workers’ pay'],
  fabric: ['料子', 'Materials'],
  overhead: ['工厂日常开支', 'Factory overheads'],
  margin: ['工厂毛利', 'Factory gross margin'],
  transport: ['关税、运输、仓库', 'Customs, transport, storage'],
  agent: ['中间商', 'Agent'],
  brand: ['品牌毛利', 'Brand gross margin'],
  shop: ['商店', 'Shop'],
}

/** What one of the three pieces is made of. */
const INSIDE: Record<Group, Pair> = {
  shop: ['店员工资、房租、增值税和商店的利润，都在这一块里。', 'Shop staff, rent, sales tax and the shop’s profit all come out of this piece.'],
  road: ['出了工厂，到商店进货之前，一路加上去的钱。', 'Added after the shirt leaves the factory and before the shop buys it.'],
  factory: ['工人工资之外，工厂收到的钱。七成拿去买了料子。', 'What the factory is paid on top of its workers’ wages. About 70% of it goes on materials.'],
}

/** "17 times", or "2.5 times" when it is close. */
const fold = (times: number) => (times < 3 ? String(Math.round(times * 10) / 10) : String(Math.round(times)))

type Words = { title: string; text: string; parts?: readonly Part[] }
/** What the page says at each step. A number never parts from its unit at the end of a line. */
export function tell(s: State, locale: Locale): Words {
  const words = write(s, locale)
  return locale === 'zh' ? { ...words, title: words.title.replaceAll(' ', '\u00a0') } : words
}
function write(s: State, locale: Locale): Words {
  const zh = locale === 'zh'
  switch (s.at) {
    case 'shirt': return zh
      ? { title: '做这件衣服的人，拿到多少？', text: '标价 29 欧元，在印度缝的。工厂和品牌都交了底，这笔钱怎么分，有账可查。' }
      : { title: 'How much of this went to the people who made it?', text: 'It sold for €29 and was sewn in India. The factory and the brand opened their books, so we can see how the money was split.' }
    case 'guess': {
      if (!s.told) return zh
        ? { title: '先猜：该剪多大一块给工人？', text: '整件衣服就是 29 欧元。拖动划粉，画出你觉得属于他们的那一块。' }
        : { title: 'Guess first: how much of the cloth is theirs?', text: 'The whole shirt is €29. Drag the chalk to mark off the piece you think the workers got.' }
      const times = s.guess === null ? 0 : s.guess / BASE.worker, all = zh ? '缝这件衣服的工人，工资全在这里。' : 'Every worker in the factory was paid out of that.'
      return zh
        ? { title: '0.18 欧元，袖口这一条', text: times >= 1.4 ? `你猜的是它的 ${fold(times)} 倍。${all}` : closeGuess(times) ? `你猜得很准。${all}` : times ? `比你猜的还多一点。${all}` : all }
        : { title: '€0.18, this strip of the cuff', text: times >= 1.4 ? `You guessed ${fold(times)} times that. ${all}` : closeGuess(times) ? `Very close. ${all}` : times ? `A little more than you guessed. ${all}` : all }
    }
    case 'split': {
      if (s.open) return { title: `${say(PIECE[s.open], locale)} ${euro(sum(BASE, GROUPS[s.open]))}`, text: say(INSIDE[s.open], locale), parts: s.open === 'shop' ? undefined : GROUPS[s.open] }
      return zh
        ? { title: '最大的一块，留在了商店', text: '点一块布，看看里面装着什么。' }
        : { title: 'The biggest piece stayed with the shop', text: 'Tap a piece to see what it pays for.' }
    }
    case 'raise': {
      const more = Math.round(s.price - PRICE)
      if (more < 5) return zh
        ? { title: '把吊牌往上拉，涨的钱归谁？', text: '假设工厂和品牌的报价都不变，只有商店改了标价。' }
        : { title: 'Pull the price tag up. Who gets the extra?', text: 'Suppose the factory and the brand charge the same, and only the shop changes its price.' }
      return zh
        ? { title: `贵了 ${more} 欧元，红的那条没变`, text: '衣服大了一圈，大出来的全归商店。这一步是我们的假设，不是报告里的数字。' }
        : { title: `€${more} more, and the red strip has not grown`, text: 'The shirt got bigger, and all of the new cloth is the shop’s. This step is our assumption, not a figure from the report.' }
    }
    case 'wage': return s.climb
      ? zh
        ? { title: '按现在的加价规矩，你得多付 1.57 欧元', text: '工厂、中间商、品牌、商店都按比例加价。工人多拿 0.27 欧元，别人跟着多拿 1.30。' }
        : { title: 'With the usual markups, you would pay €1.57 more', text: 'Factory, agent, brand and shop each add a percentage. Workers get €0.27 more, everyone else €1.30.' }
      : zh
        ? { title: '让工资够生活，只多 0.27 欧元', text: '月薪涨到 2.4 倍，够上“亚洲底线工资”的标准。29 欧元变成 29.27，前提是别人一分不多拿。' }
        : { title: 'A living wage adds 27 cents', text: 'Monthly pay goes up 2.4 times, to the Asia Floor Wage. €29 becomes €29.27, as long as nobody else takes more.' }
  }
}

/** The whole bill, three ways, for the card. */
export const LEDGER = (['shop', 'brand', 'transport', 'agent', 'fabric', 'margin', 'overhead', 'worker'] as const).map((part) => ({ part, amounts: [BASE[part], FAIR[part], CLIMB[part]] as const }))
export const TOTALS = [sum(BASE), sum(FAIR), sum(CLIMB)] as const
