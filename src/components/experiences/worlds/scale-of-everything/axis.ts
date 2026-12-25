/** The whole trip is one number: how many metres fit across the picture, counted in powers of ten. */

/** From a picture 10⁻¹⁴ m across, which holds a carbon nucleus, to one 10²⁷ m across, which holds all we can see. */
export const LOW = -14, HIGH = 27, DECADES = HIGH - LOW
export const START = 0.79
export const keep = (x: number) => Math.min(Math.max(x, LOW), HIGH)
export const smooth = (a: number, b: number, v: number) => { const t = Math.min(Math.max((v - a) / (b - a), 0), 1); return t * t * (3 - 2 * t) }
/** Rises from a to b, stays, and falls from c to d. */
export const hill = (a: number, b: number, c: number, d: number, v: number) => smooth(a, b, v) * (1 - smooth(c, d, v))

const UP = '⁰¹²³⁴⁵⁶⁷⁸⁹'
export const raised = (n: number) => `10${n < 0 ? '⁻' : ''}${String(Math.abs(n)).split('').map(d => UP[Number(d)]).join('')}`

const LIGHT_YEAR = 9.4607e15
const ZH: [number, number, string][] = [[1e-15, 1e-15, '飞米'], [1e-12, 1e-12, '皮米'], [1e-9, 1e-9, '纳米'], [1e-6, 1e-6, '微米'], [1e-3, 1e-3, '毫米'], [1e-2, 1e-2, '厘米'], [1, 1, '米'], [1e3, 1e3, '公里'], [1e7, 1e7, '万公里'], [1e11, 1e11, '亿公里'], [1e15, 1e15, '万亿公里'], [LIGHT_YEAR * 0.95, LIGHT_YEAR, '光年'], [LIGHT_YEAR * 1e4, LIGHT_YEAR * 1e4, '万光年'], [LIGHT_YEAR * 1e8, LIGHT_YEAR * 1e8, '亿光年']]
const EN: [number, number, string][] = [[1e-15, 1e-15, 'femtometres'], [1e-12, 1e-12, 'picometres'], [1e-9, 1e-9, 'nanometres'], [1e-6, 1e-6, 'micrometres'], [1e-3, 1e-3, 'millimetres'], [1e-2, 1e-2, 'centimetres'], [1, 1, 'metres'], [1e3, 1e3, 'km'], [1e9, 1e9, 'million km'], [1e12, 1e12, 'billion km'], [LIGHT_YEAR * 0.95, LIGHT_YEAR, 'light-years'], [LIGHT_YEAR * 1e6, LIGHT_YEAR * 1e6, 'million light-years'], [LIGHT_YEAR * 1e9, LIGHT_YEAR * 1e9, 'billion light-years']]
/** A length in the words people use for it: two figures and a unit. */
export function say(metres: number, english: boolean): [string, string] {
  const table = english ? EN : ZH; let row = table[0]; for (const r of table) if (metres >= r[0] * 0.9995) row = r
  const v = metres / row[1], round = v >= 100 ? Number(v.toPrecision(2)) : v >= 10 ? Math.round(v) : Math.round(v * 10) / 10
  return [round.toLocaleString(english ? 'en-US' : 'zh-CN'), row[2]]
}

/** Things everyone knows the size of, in metres. Drawn as a bar of the true length. */
export const KNOWN: readonly [metres: number, name: string][] = [
  [1.68e-15, '一个质子'], [5.5e-15, '碳原子核'], [2.8e-14, '五个碳原子核'], [1e-13, '十八个碳原子核'], [5e-13, '原子的七百分之一'], [2.4e-12, '伽马射线的一个波长'], [1.9e-11, '碳原子最里面那两个电子'], [5e-11, '拍片子的 X 光，一个波长'], [1.06e-10, '一个氢原子'], [2.8e-10, '一个水分子'], [1e-9, '一个糖分子'], [2e-9, 'DNA 的粗细'], [1e-8, '细胞膜的厚度'], [3e-8, '感冒病毒'], [1.2e-7, '新冠病毒'], [5e-7, '绿光的一个波长'], [2e-6, '一个大肠杆菌'], [7.5e-6, '一个红细胞'], [2.5e-5, '一粒花粉'], [8e-5, '头发丝的粗细'], [3e-4, '一粒细沙'], [1e-3, '一粒小米'], [5e-3, '一只蚂蚁'], [2.2e-2, '一元硬币'], [6.7e-2, '一个网球'], [0.3, '一把尺子'], [1.7, '一个人'], [4.5, '一辆小汽车'], [12, '一辆公交车'], [30, '一头蓝鲸'], [105, '一个足球场'], [330, '埃菲尔铁塔'], [828, '最高的楼'], [2800, '西湖的宽'], [8849, '珠穆朗玛峰'], [4.2e4, '一场马拉松'], [1.6e5, '杭州到上海'], [1.07e6, '北京到上海'], [3.474e6, '月球'], [1.2742e7, '地球'], [4.0e7, '绕地球一圈'], [1.4e8, '木星'], [3.844e8, '地球到月亮'], [1.39e9, '太阳'], [1.8e10, '光走一分钟'], [1.496e11, '太阳到地球'], [7.78e11, '太阳到木星'], [4.5e12, '太阳到海王星'], [2.59e13, '光走一天'], [1.8e14, '光走一个星期'], [7.9e14, '光走一个月'], [2.4e15, '光走三个月'], [9.46e15, '光走一年'], [4.01e16, '太阳到比邻星'], [2.37e17, '太阳到织女星'], [7.5e17, '太阳到轩辕十四'], [2.4e18, '太阳到角宿一'], [1.27e19, '太阳到猎户座大星云'], [6.2e19, '太阳到蟹状星云'], [2.52e20, '太阳到银河系中心'], [9.5e20, '银河系'], [4.9e21, '五个银河系'], [2.4e22, '银河系到仙女座星系'], [1.1e23, '到 M81 星系'], [5.1e23, '到室女座星系团'], [2.9e24, '牧夫座空洞'], [4.9e24, '拉尼亚凯亚超星系团'], [1.3e25, '史隆长城'], [6e25, '六十亿光年'], [3.2e26, '到最远的星系'], [8.8e26, '看得见的宇宙'],
]
/** The one to show for a picture this wide: neither a speck nor bigger than a third of it. */
export function known(x: number, was = -1): number {
  const f = 10 ** x, share = (i: number) => KNOWN[i][0] / f
  if (was >= 0 && was < KNOWN.length && share(was) > 0.05 && share(was) < 0.36) return was
  let best = 0, off = 9; for (let i = 0; i < KNOWN.length; i++) { const d = Math.abs(Math.log10(share(i) / 0.15)); if (d < off) { off = d; best = i } } return best
}

/** How fast the long flight goes, in powers of ten a second. It lingers where there is much to see. */
const LINGER = [-13.9, -9, -4.7, -1.2, 0.9, 7.2, 12.2, 21, 25, 26.9]
export function pace(x: number) { let near = 9; for (const s of LINGER) near = Math.min(near, Math.abs(x - s)); return 0.46 + 0.42 * smooth(0.1, 1.5, near) }
