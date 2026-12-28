import cnFlows from './data/cn-flows.json'
import usFlows from './data/us-flows.json'
import type { Dest, ProfileId } from './art/palette'

export type Locale = 'zh' | 'en'
export type Bilingual = { zh: string; en: string }

export type Hop = {
  /** Value added kept at this hop and imports paid, in profile destination order. */
  keep: ReadonlyArray<number>
  /** Money passed one hop further up the supply chain. */
  pass: number
  /** Largest receivers at this hop: sector code and yuan/dollars. */
  who: ReadonlyArray<readonly [string, number]>
}

export type Flow = {
  id: string
  label: Bilingual
  hops: ReadonlyArray<Hop>
  /** Everything beyond the drawn hops, by destination. */
  tail: ReadonlyArray<number>
  total: ReadonlyArray<number>
}

export type Profile = {
  id: ProfileId
  name: Bilingual
  symbol: '¥' | '$'
  dests: ReadonlyArray<Dest>
  annualSpend: number
  lifeExpectancy: number
  basket: Flow
  items: ReadonlyArray<Flow>
  /** A year of GDP, in the profile currency. */
  gdp: number
}

/** Banknote thickness used for every stack: 0.1 mm, i.e. 100 notes ≈ 1 cm. */
export const NOTE_THICKNESS_M = 0.0001
export const NOTE_VALUE = 100
/** One unit of currency stacked as 100-unit notes = one micrometre. */
export const METRES_PER_UNIT = NOTE_THICKNESS_M / NOTE_VALUE
export const MOON_DISTANCE_KM = 384400

type RawFlow = { id: string; zh?: string; en?: string; hops: Array<{ keep: number[]; pass: number; who: Array<Array<string | number>> }>; tail: number[]; total: number[] }

function toFlow(raw: RawFlow, fallback: Bilingual): Flow {
  return {
    id: raw.id,
    label: raw.zh && raw.en ? { zh: raw.zh, en: raw.en } : fallback,
    hops: raw.hops.map((h) => ({ keep: h.keep, pass: h.pass, who: h.who.map(([c, v]) => [String(c), Number(v)] as const) })),
    tail: raw.tail,
    total: raw.total,
  }
}

const average: Bilingual = { zh: '平均的一张', en: 'An average note' }

/**
 * China: NBS 2025 urban per-capita consumption (35,869 yuan) × 2025 life
 * expectancy (79.25 years); splits from the NBS 2023 input-output table.
 */
const cn: Profile = {
  id: 'cn',
  name: { zh: '中国城镇居民', en: 'Urban China' },
  symbol: '¥',
  dests: ['wages', 'profit', 'depreciation', 'tax', 'imports'],
  annualSpend: 35869,
  lifeExpectancy: 79.25,
  basket: toFlow(cnFlows.basket as RawFlow, average),
  items: (cnFlows.items as Array<RawFlow>).map((item) => toFlow(item, average)),
  /** NBS communiqué for 2025, preliminary. */
  gdp: 1401879e8,
}

/**
 * United States: BLS CE 2024 spending per consumer unit excluding personal
 * insurance, pensions and cash contributions, divided by 2.4 people, times
 * NCHS 2024 life expectancy (79.0); splits from the BEA 2025 summary tables.
 */
export const US_SPENDING_PER_CONSUMER_UNIT = 78535 - 9797 - 2292
export const US_PEOPLE_PER_CONSUMER_UNIT = 2.4
const usPerPerson = (value: number) => value / US_PEOPLE_PER_CONSUMER_UNIT

const us: Profile = {
  id: 'us',
  name: { zh: '美国人', en: 'United States' },
  symbol: '$',
  dests: ['wages', 'surplus', 'tax', 'imports'],
  annualSpend: usPerPerson(US_SPENDING_PER_CONSUMER_UNIT),
  lifeExpectancy: 79.0,
  basket: toFlow(usFlows.basket as RawFlow, average),
  items: (usFlows.items as Array<RawFlow>).map((item) => toFlow(item, average)),
  /** BEA, 2025. */
  gdp: 30861.3e9,
}

export const PROFILES: Record<ProfileId, Profile> = { cn, us }

export function lifetimeSpend(profile: Profile): number {
  return profile.annualSpend * profile.lifeExpectancy
}

export function stackHeight(amount: number): number {
  return amount * METRES_PER_UNIT
}

// ---------------------------------------------------------------- formatting

function trim(value: number, digits: number): string {
  return Number(value.toFixed(digits)).toLocaleString('en-US', { maximumFractionDigits: digits })
}

function sig(value: number): number {
  const abs = Math.abs(value)
  return abs >= 100 ? 0 : abs >= 10 ? 1 : 2
}

export function formatMoney(amount: number, profile: Profile, locale: Locale): string {
  const abs = Math.abs(amount)
  const sign = amount < 0 ? '−' : ''
  if (locale === 'zh') {
    const unit = profile.id === 'cn' ? '元' : '美元'
    if (abs >= 1e12) return `${sign}${trim(abs / 1e12, sig(abs / 1e12))} 万亿${unit}`
    if (abs >= 1e8) return `${sign}${trim(abs / 1e8, sig(abs / 1e8))} 亿${unit}`
    if (abs >= 1e4) return `${sign}${trim(abs / 1e4, sig(abs / 1e4))} 万${unit}`
    return `${sign}${trim(abs, abs >= 100 ? 0 : 1)} ${unit}`
  }
  const s = profile.symbol
  if (abs >= 1e12) return `${sign}${s}${trim(abs / 1e12, sig(abs / 1e12))} trillion`
  if (abs >= 1e9) return `${sign}${s}${trim(abs / 1e9, sig(abs / 1e9))} billion`
  if (abs >= 1e6) return `${sign}${s}${trim(abs / 1e6, sig(abs / 1e6))} million`
  if (abs >= 1e4) return `${sign}${s}${(Math.round(abs / 1000) * 1000).toLocaleString('en-US')}`
  return `${sign}${s}${trim(abs, abs >= 100 ? 0 : 1)}`
}

export function formatLength(metres: number, locale: Locale): string {
  if (metres < 1) {
    const cm = metres * 100
    return locale === 'zh' ? `${trim(cm, cm >= 10 ? 0 : 1)} 厘米` : `${trim(cm, cm >= 10 ? 0 : 1)} cm`
  }
  if (metres < 1000) return locale === 'zh' ? `${trim(metres, sig(metres))} 米` : `${trim(metres, sig(metres))} m`
  const km = metres / 1000
  if (locale === 'zh' && km >= 1e4) return `${trim(km / 1e4, sig(km / 1e4))} 万公里`
  return locale === 'zh' ? `${trim(km, sig(km))} 公里` : `${trim(km, km >= 1000 ? 0 : sig(km))} km`
}

export function pick(text: Bilingual, locale: Locale): string {
  return text[locale]
}
