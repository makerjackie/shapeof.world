import { completeElementData, type CompleteElementData } from './complete-element-data'
import { elements, familyOf, type Element } from './element-model'
import { materialProperties } from './material-properties'
import { elementPhotos } from './photo-data'
import { experimentSymbols } from './reaction-model'

// These enlarged samples, the 118 small cases and the data sheet use the
// very same thresholds. In particular do not round Ga to 30 on the way in.
export const heatSamples = [
  { symbol: 'Ga', melt: 29.7646, boil: 2229 },
  { symbol: 'Pb', melt: 327.462, boil: 1749 },
  { symbol: 'Au', melt: 1064.18, boil: 2836 },
  { symbol: 'W', melt: 3414, boil: 5555 },
] as const
const checkedTemperatures = new Map<string, CompleteElementData>(heatSamples.map(({ symbol, melt, boil }) =>
  [symbol, { ...completeElementData[symbol], melt, boil }]))

/** PubChem covers all 118. The few checked one by one against RSC use those figures, so every view shows the same number. */
export function factsOf(symbol: string): CompleteElementData | undefined {
  const all = completeElementData[symbol], checked = materialProperties[symbol]
  return all && checked ? { ...all, melt: checked.melt, boil: checked.boil, density: checked.density } : checkedTemperatures.get(symbol) ?? all
}

/** Ways to light the same cabinet. Weights come from CIAAW, the rest from factsOf. `first` is the piece on show when a view opens. */
export const measures = [
  { id: 'melt', zh: '熔点', en: 'Melting point', unit: '°C', first: 'W',
    note: '颜色越深，越难熔化。最深的那片在中间，钨就在里面。',
    noteEn: 'The darker the case, the harder it is to melt. The darkest patch is in the middle, around tungsten.' },
  { id: 'boil', zh: '沸点', en: 'Boiling point', unit: '°C', first: 'Re',
    note: '颜色越深，越难变成气体。最难的是铼和钨。',
    noteEn: 'The darker the case, the harder it is to boil away. Rhenium and tungsten hold out longest.' },
  { id: 'density', zh: '密度', en: 'Density', unit: 'g/cm³', first: 'Os',
    note: '同样大小，颜色越深的越重。锇和铱排在最前。',
    noteEn: 'Size for size, darker is heavier. Osmium and iridium lead.' },
  { id: 'weight', zh: '原子量', en: 'Atomic weight', unit: '', first: 'U',
    note: '一格一格往后走，原子几乎一路变重。',
    noteEn: 'Case after case, the atoms get heavier almost all the way.' },
  { id: 'atomicRadius', zh: '原子大小', en: 'Atom size', unit: 'pm', first: 'Cs',
    note: '颜色越深，原子个头越大。大个子都挤在左下角。（范德华半径）',
    noteEn: 'Darker means a bigger atom. The largest crowd the lower left. (Van der Waals radius)' },
  { id: 'electronegativity', zh: '电负性', en: 'Electronegativity', unit: '', first: 'F',
    note: '颜色越深，越会把电子往自己这边拉。氟最强。（鲍林标度）',
    noteEn: 'Darker means a stronger pull on shared electrons. Fluorine pulls hardest. (Pauling scale)' },
  { id: 'ionization', zh: '电离能', en: 'Ionisation energy', unit: 'eV', first: 'He',
    note: '颜色越深，越不肯交出电子。最不肯的是氦。',
    noteEn: 'Darker means harder to take an electron away. Helium clings the most.' },
] as const
export type MeasureId = typeof measures[number]['id']
export type Look = 'all' | 'family' | 'heat' | 'react' | MeasureId
export const measureOf = (look: Look) => measures.find(m => m.id === look)
export const looks: readonly Look[] = ['all', 'family', 'heat', 'react', ...measures.map(m => m.id)]

export function valueOf(e: Element, id: MeasureId): number | null {
  if (id === 'weight') return Number(e.atomicMass.replace(/[[\]]/g, ''))
  return factsOf(e.symbol)?.[id] ?? null
}
/** Whole numbers from 100 up, then two or three figures. */
export function short(value: number): string {
  const size = Math.abs(value)
  if (size >= 100) return String(Math.round(value))
  if (size >= 10) return String(Math.round(value * 10) / 10)
  if (size >= .1) return String(Math.round(value * 100) / 100)
  return String(Number(value.toPrecision(2)))
}
export function shades(id: MeasureId): Map<string, number> {
  const known = elements.map(e => [e.symbol, valueOf(e, id)] as const).filter((v): v is readonly [string, number] => v[1] !== null)
  const values = known.map(v => v[1]), low = Math.min(...values), high = Math.max(...values)
  return new Map(known.map(([symbol, value]) => [symbol, (value - low) / (high - low || 1)]))
}

export type Phase = 'solid' | 'liquid' | 'gas' | 'unknown'
/** At ordinary pressure these two turn straight into gas. RSC: carbon 3825 °C, arsenic 616 °C. */
const sublimes: Record<string, number> = { C: 3825, As: 616 }
/** The state each element settles into at this temperature and ordinary pressure, not the time it takes. */
export function phase(symbol: string, celsius: number): Phase {
  if (sublimes[symbol] !== undefined) return celsius < sublimes[symbol] ? 'solid' : 'gas'
  const { melt, boil } = factsOf(symbol) ?? {}
  // Nobody has held a piece of the heaviest ones; and without a boiling point there is no telling how long a melt lasts.
  if (melt == null || elementPhotos[symbol].kind === 'diagram') return 'unknown'
  if (celsius < melt) return 'solid'
  return boil == null ? 'unknown' : celsius < boil ? 'liquid' : 'gas'
}
/** The slider steps evenly through ratios of kelvin, so the cold end gets as much room as the hot end. */
const COLDEST = 4, SPAN = 1500
export const celsiusAt = (place: number) => COLDEST * SPAN ** Math.max(0, Math.min(1, place)) - 273.15
export const placeOf = (celsius: number) => Math.log((celsius + 273.15) / COLDEST) / Math.log(SPAN)
export const ROOM = 20
/** Three figures are plenty on a slider: 1 240 °C, 85 °C, −196 °C. */
export function readTemperature(celsius: number): number {
  const step = Math.abs(celsius) >= 1000 ? 10 : 1
  return Math.round(celsius / step) * step
}

/** Retain the precision of a selected fixed point. A rounded reading must
 * not put a sample on the other side of its phase change. */
export function heatReading(celsius: number): number {
  const rounded = readTemperature(celsius)
  for (const { melt, boil } of heatSamples) {
    if (celsius === melt) return melt
    if ((rounded >= melt) !== (celsius >= melt) || (rounded >= boil) !== (celsius >= boil)) {
      return celsius >= 1000 ? Math.floor(celsius * 100) / 100 : Math.floor(celsius * 10000) / 10000
    }
  }
  return rounded
}

/** The demonstration slows between gold melting and lead boiling. All
 * three liquids are visible together before only the tungsten stands. */
export function heatingAt(start: number, t: number) {
  if (t >= 1) return 3300
  if (t <= 0) return start
  const stops = start < 1200 ? [[0, start], [.55, 1200], [.76, 1410], [1, 3300]] : [[0, start], [1, 3300]]
  const i = stops.findIndex(([end]) => t <= end)
  const [a, cold] = stops[i - 1], [b, hot] = stops[i]
  return celsiusAt(placeOf(cold) + (placeOf(hot) - placeOf(cold)) * (t - a) / (b - a))
}

/** Hot things shine by themselves whatever they are made of: dull red near 600 °C, then orange, then pale yellow. Illustrative. */
const embers = [[-300, 168, 178, 180], [480, 160, 160, 156], [650, 126, 44, 26], [850, 190, 62, 24], [1100, 232, 104, 32], [1600, 250, 160, 66], [2400, 255, 208, 130], [4200, 255, 238, 204]] as const
export function ember(celsius: number): string {
  const next = embers.findIndex(stop => stop[0] > celsius)
  if (next <= 0) return `rgb(${(next === 0 ? embers[0] : embers[embers.length - 1]).slice(1).join(' ')})`
  const from = embers[next - 1], to = embers[next], t = (celsius - from[0]) / (to[0] - from[0])
  return `rgb(${[1, 2, 3].map(i => Math.round(from[i] + (to[i] - from[i]) * t)).join(' ')})`
}

type Note = { zh: string; en: string }
const kin: Record<string, Note> = {
  1: { zh: '软得能用刀切，遇到水就冒泡。', en: 'Soft enough to cut with a knife, and quick to fizz in water.' },
  2: { zh: '比左边那列安静一点，烧起来却很亮。', en: 'Calmer than the column on their left, yet they burn with a bright light.' },
  11: { zh: '铜、银、金。最会导电的三种金属，都在这一列。', en: 'Copper, silver, gold. The three best metals for carrying electricity.' },
  12: { zh: '锌、镉、汞。都容易熔化，汞在室温下就是液体。', en: 'Zinc, cadmium, mercury. All melt easily, and mercury is liquid at room temperature.' },
  13: { zh: '最上面的硼不是金属，下面几位都是容易熔化的金属。', en: 'Boron at the top is not a metal. Those below are metals that melt easily.' },
  14: { zh: '碳、硅、锗、锡、铅。往下走，从非金属变成了金属。', en: 'Carbon, silicon, germanium, tin, lead. Going down, nonmetal turns into metal.' },
  15: { zh: '氮、磷、砷、锑、铋。往下走，从气体变成了金属。', en: 'Nitrogen, phosphorus, arsenic, antimony, bismuth. Going down, gas turns into metal.' },
  16: { zh: '氧、硫、硒、碲。都很爱和别的元素结合。', en: 'Oxygen, sulfur, selenium, tellurium. All of them like company.' },
  17: { zh: '性子急，遇到金属常常变成盐。', en: 'Eager to react. With metals they usually make salts.' },
  18: { zh: '几乎不和谁反应。通上电，会发出各自的光。', en: 'They hardly react with anything. Give them electricity and each glows in its own colour.' },
  镧系: { zh: '15 种金属，像得很难把它们分开。', en: 'Fifteen metals, so alike that they are hard to separate.' },
  锕系: { zh: '15 种，全都有放射性。铀和钚就在这一行。', en: 'Fifteen elements, every one radioactive. Uranium and plutonium are in this row.' },
}
export function kinOf(e: Element): Note & { name: Note } {
  if (e.symbol === 'H') return { name: { zh: '氢', en: 'Hydrogen' },
    zh: '它自己一家。站在第一列，却不是金属。', en: 'On its own. It heads the first column, yet it is not a metal.' }
  const family = familyOf(e)
  const named: Record<string, string> = { 碱金属: 'Alkali metals', 碱土金属: 'Alkaline earth metals', 卤素: 'Halogens', 稀有气体: 'Noble gases', 镧系: 'Lanthanides', 锕系: 'Actinides' }
  const name = named[family] ? { zh: family, en: named[family] } : { zh: `第 ${e.group} 列`, en: `Column ${e.group}` }
  return { name, ...kin[e.series ?? e.group ?? ''] ?? {
    zh: '同一列的金属，最外层的电子很像，性质也相近。', en: 'Metals in one column have similar outer electrons, so they behave alike.' } }
}

/** Is this case lit in the current look? Looks that colour or heat every case leave them all lit. */
export function isLit(e: Element, look: Look, kinship: (a: Element, b: Element) => boolean, of: Element): boolean {
  if (look === 'react') return experimentSymbols.has(e.symbol)
  if (look === 'family') return of.symbol === 'H' ? e.symbol === 'H' : e.symbol !== 'H' && kinship(of, e)
  return true
}

/** Photographs that show a place, a tool or a trace instead of the element: hung as prints, not stood as specimens. */
export const prints = new Set(['Pm', 'Po', 'At', 'Ra', 'Ac', 'Pa', 'Cm', 'Bk', 'Es', 'Fm', 'Ts'])
