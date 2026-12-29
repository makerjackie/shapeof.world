import type { Locale } from './money-model'
import { averageTax, HANDS, pricesOf, type Goods, type Hand } from './split'
import type { Table } from './state'

type Two = readonly [zh: string, en: string]
const say = (locale: Locale, [zh, en]: Two) => (locale === 'zh' ? zh : en)

/** The word on each strip. */
const NAMES: Record<Goods, Record<Hand, Two>> = {
  meal: { here: ['厨师', 'Cooks'], up: ['供货的人', 'Suppliers'], firm: ['老板', 'Owners'], tax: ['税', 'Tax'], abroad: ['国外', 'Abroad'] },
  fuel: { here: ['加油站', 'Station'], up: ['油田', 'Oil field'], firm: ['老板', 'Owners'], tax: ['税', 'Tax'], abroad: ['国外', 'Abroad'] },
  phone: { here: ['手机厂', 'Shop'], up: ['零件厂', 'Suppliers'], firm: ['老板', 'Owners'], tax: ['税', 'Tax'], abroad: ['国外', 'Abroad'] },
}
export const nameOf = (goods: Goods, hand: Hand, locale: Locale) => say(locale, NAMES[goods][hand])
export const GOODS_NAME: Record<Goods, Two> = { meal: ['一顿饭', 'A meal'], fuel: ['一箱油', 'A tank of gas'], phone: ['一部手机', 'A phone'] }
export const goodsName = (goods: Goods, locale: Locale) => say(locale, GOODS_NAME[goods])

export type Telling = { title: string; text: string; basis?: string }

/** What the page says now. An amount never breaks away from its unit in a title. */
export function tell(t: Table, locale: Locale): Telling {
  const told = words(t, locale)
  return { ...told, title: told.title.replace(/(\d) (元|美元)/g, '$1\u00a0$2').replace(/(税|国外|tax|abroad) (?=[\d¥$])/g, '$1\u00a0') }
}

function words(t: Table, locale: Locale): Telling {
  const cn = t.land === 'cn'
  const price = Object.fromEntries(pricesOf(t.land, t.goods).map((value, i) => [HANDS[i], value])) as Record<Hand, string>
  const sum = (a: Hand, b: Hand) => (Number(price[a]) + Number(price[b])).toFixed(1)
  const yuan = (value: string) => (locale === 'zh' ? `${value} ${cn ? '元' : '美元'}` : `${cn ? '¥' : '$'}${value}`)
  const line = (zh: string, en: string) => say(locale, [zh, en])
  const hundred = yuan('100')
  const basis = cn
    ? { meal: line('按 2023 年全国投入产出表，所有餐馆平均', 'China, average of all restaurants, 2023 input-output table'),
        fuel: line('按 2023 年全国投入产出表，全国平均', 'China, national average, 2023 input-output table'),
        phone: line('按 2023 年全国投入产出表，全国平均', 'China, national average, 2023 input-output table') }[t.goods]
    : { meal: line('按美国 2025 年投入产出表，所有餐馆平均', 'U.S. average of all restaurants, 2025 input-output tables'),
        fuel: line('按美国 2025 年投入产出表，全国平均', 'U.S. average, 2025 input-output tables'),
        phone: line('按美国 2025 年投入产出表，全国平均', 'U.S. average, 2025 input-output tables') }[t.goods]

  if (t.at === 'note') return { title: line(`你花掉的 ${hundred}，去了哪里？`, `Where does your ${hundred} go?`), text: line('你去吃了顿饭，付出这张钱。它没有停在餐馆里。', 'You pay for a meal. The money does not stay at the restaurant.') }

  if (t.at === 'first' || (t.at === 'rest' && t.cuts === 1)) {
    if (t.cuts === 0) return { title: line('第一份，给厨师', 'First, pay the cooks'), text: line('沿着虚线，把剪刀推过去。', 'Push the scissors along the dotted line.'), basis }
    if (t.at === 'first') return { title: line(`厨师和服务员，${yuan(price.here)}`, `Cooks and servers: ${yuan(price.here)}`), text: line('餐馆收到钱，先发店里人的工资。', 'The restaurant pays its own people first.'), basis }
    return { title: line('剩下的，餐馆也留不住', 'The restaurant can’t keep the rest'), text: line('菜钱、电费、税，都从里面出。接着裁。', 'Food, power and taxes all come out of it. Keep cutting.'), basis }
  }

  if (t.at === 'rest') {
    if (t.cuts === 2) return {
      title: line(`店外面干活的人，${yuan(price.up)}`, `Everyone who supplied it: ${yuan(price.up)}`),
      text: cn ? line('六成给了种菜、养鱼、养猪的人。还有肉厂工人和送货司机。', 'Six tenths goes to people who grow vegetables and raise fish and pigs. Meat packers and drivers share the rest.')
        : line('农场、食品厂、仓库和写字楼里的工资，都在这里。', 'Pay at farms, food plants, warehouses and offices.'), basis }
    if (t.cuts === 3) return {
      title: line(`老板们，${yuan(price.firm)}`, `The owners: ${yuan(price.firm)}`),
      text: cn ? line('餐馆、农场、肉厂的利润，加上将来换锅灶、修房子的钱。', 'Profit for restaurants, farms and packers, plus money to replace worn-out stoves and buildings.')
        : line('各家的利润和房租，加上将来换锅灶、修房子的钱。', 'Profit and rent, plus money to replace worn-out stoves and buildings.'), basis }
    return {
      title: line(`最后一刀：税 ${yuan(price.tax)}，国外 ${yuan(price.abroad)}`, `Last cut: tax ${yuan(price.tax)}, abroad ${yuan(price.abroad)}`),
      text: line('国外那份，买的是厨房里用到的进口货。', 'The part that goes abroad pays for imported food and supplies.'), basis }
  }

  if (t.at === 'whole') return { title: line('拼回去，一分不少', 'Put it back together: nothing is missing'), text: line('你花掉的每一分钱，都是别人的收入。', 'Every cent you spend is somebody’s income.'), basis }

  // The two tax figures belong in one sentence: this purchase, and everything a household buys.
  const average = averageTax(t.land)
  if (t.goods === 'meal') return {
    title: t.tried ? line(`吃饭，${yuan(sum('here', 'up'))}成了工资`, `A meal: ${yuan(sum('here', 'up'))} becomes pay`) : line(`同样 ${hundred}，换一样东西`, `Same ${hundred}, different purchase`),
    text: t.tried ? line(`税是 ${yuan(price.tax)}。买的所有东西平均下来，每 ${hundred}里有 ${yuan(average)}。`, `Tax is ${yuan(price.tax)}. Across everything people buy, it averages ${yuan(average)}.`)
      : line('点一箱油，看这张钱怎么变。', 'Pick the gas can and watch the note change.'), basis }
  if (t.goods === 'fuel') return {
    title: cn ? line(`加油，${yuan(price.abroad)}去了国外`, `Gas: ${yuan(price.abroad)} goes abroad`) : line(`加油，${yuan(price.firm)}归老板`, `Gas: owners keep ${yuan(price.firm)}`),
    text: cn ? line(`大多拿去买原油。税是 ${yuan(price.tax)}，所有东西平均是 ${yuan(average)}。`, `Mostly for crude oil. Tax is ${yuan(price.tax)}; across everything people buy it averages ${yuan(average)}.`)
      : line(`油田和炼油厂用人少。税是 ${yuan(price.tax)}，所有东西平均是 ${yuan(average)}。`, `Wells and refineries need few people. Tax is ${yuan(price.tax)}; across everything people buy it averages ${yuan(average)}.`), basis }
  return {
    title: line(`买手机，${yuan(price.abroad)}去了国外`, `A phone: ${yuan(price.abroad)} goes abroad`),
    text: cn ? line(`最多的是芯片和屏幕。税是 ${yuan(price.tax)}，所有东西平均是 ${yuan(average)}。`, `Mostly for chips and screens. Tax is ${yuan(price.tax)}; across everything people buy it averages ${yuan(average)}.`)
      : line(`手机大多在国外造好。税是 ${yuan(price.tax)}，所有东西平均是 ${yuan(average)}。`, `Most phones are made overseas. Tax is ${yuan(price.tax)}; across everything people buy it averages ${yuan(average)}.`), basis }
}

export const stepName = (at: Table['at'], locale: Locale) => say(locale, {
  note: ['一张一百元', 'One hundred'], first: ['第一刀', 'The first cut'], rest: ['裁到底', 'Cut it all'], whole: ['拼回去', 'Back together'], swap: ['换一样东西', 'Buy something else'],
}[at] as unknown as Two)
