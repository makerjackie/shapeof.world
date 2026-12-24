/** Crystals that are shown on purpose rather than raised by the visitor. */
import { Flake, type Growers } from './flake'
import { chance, dice, LIFE, settle, SPAN, type Sky } from './life'

/** The first one on the page: a plate, then arms with broad ends. */
export const HERO = 'mumumumumuuuuuuuuuqAqAqAqAuAuAuAuAoGoGoGoGuGuGuGuGoMoMoMoMoM'

/** Six tips, six different falls. It cannot happen; that is the point. */
export const apartSkies = (): Sky[] => [[18, -14.5, 4], [3, -11, 2], [20, -15, 3], [5, -16.6, 2], [12, -14.5, 3], [33, -13, 1.4]].map(([a, b, c]) => chance(a, b, c))

/** What usually falls: twelve half arms that start alike and drift apart, some of them broken. */
export function realFlake(growers: Growers, number: number) {
  const roll = dice(number * 97 + 5), kind = number % 3, base = chance(number * 31 + 12, -14.6, 2.6)
  if (kind === 2) return new Flake(growers, [chance(number * 13 + 8, -14.6, 2.6)])
  const lean = roll() * 6.283, strong = kind === 0 ? 0.3 : 0.05, within: number[] = []
  const skies = Array.from({ length: 12 }, (_, k) => { const a = ((k + 0.5) * Math.PI) / 6, more = Math.cos(a - lean) * strong, own = dice(number * 31 + (kind === 0 ? k : k >> 1) + 1); return base.map((w, m) => settle({ temp: w.temp + (own() - 0.5) * (m > 7 ? 0.9 : 0), wet: w.wet + (m > 4 ? more : 0) + (own() - 0.5) * (m > 7 ? 0.16 : 0) })) })
  // The two halves of an arm break off together. Arms are centred on 0, 60, 120 degrees, so halves 11 and 0 belong together.
  if (kind === 1) for (let k = 0; k < 12; k++) { const arm = ((k + 1) >> 1) % 6; within[k] = arm === 1 ? SPAN * 0.2 : arm === 2 ? SPAN * 0.33 : arm === 4 ? SPAN * 0.13 : Infinity }
  return new Flake(growers, skies, 220, LIFE, within.map(v => (v / SPAN) * 220))
}
