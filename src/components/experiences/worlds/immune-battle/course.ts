/**
 * Fourteen days with the flu, as a small model. Nothing here is drawn.
 *
 *   healthy'  = - b healthy virus - g making healthy + h guarded
 *   guarded'  =   g making healthy - h guarded
 *   caught'   =   b healthy virus - k caught
 *   making'   =   k caught - d making - kill making
 *   virus'    =   c making - c virus - block virus
 *   alarm'    =   e making - f alarm
 *
 * Caught cells warn the healthy ones around them, which then keep the virus out
 * for a while (interferon; Saenz et al. 2010 use the same step).
 * Cells are a share of the lining of the airways; virus is counted so that it
 * settles at the share of cells making it. `kill` grows with the army of T
 * cells, `block` with the antibodies. Both are put in from measurements, not
 * worked out: see SOURCE.md.
 */
import { clamp, mix, smooth } from './math'

export const rates = {
  /** Caught cells start to make virus after about 6 hours (Baccam et al. 2006). */
  k: 4,
  /** Free virus is cleared with a half-life of about 4 hours, and cells that make it die with a half-life of 1.2 days, before killer T cells arrive (Miao et al. 2010, mice). */
  c: 4.2, d: 0.6,
  /** Chosen so that virus peaks on day 2, as in volunteers (Carrat et al. 2008). */
  b: 45, g: 60, h: 0.1,
  /** Alarm signals fade within a day or so; chosen so that people feel worst on day 2 to 3 (Carrat et al. 2008). */
  e: 3.2, f: 1.2,
}
export const days = 14

/** One cell that fits becomes an army: up to 19 divisions in the week after it is woken (Zhang and Bevan 2011). */
export const growth = { wakes: 2, divisions: 19, takes: 7 }
export const hoursPerDivision = growth.takes * 24 / growth.divisions
/** How many times the first cell has divided by then, with fractions. */
export const divisions = (day: number) => clamp((day - growth.wakes) / growth.takes) * growth.divisions
export const population = (day: number) => 2 ** Math.floor(divisions(day) + 1e-9)
/** After the fight more than nine in ten die; the rest remember. */
const kept = 0.05
export const remembered = Math.round(2 ** growth.divisions * kept)

export type Run = 'first' | 'second'
/** T cells descended from one founder, killers only. */
export function army(day: number, run: Run) {
  if (run === 'first') return day < growth.wakes ? 1 : 2 ** divisions(day) * mix(1, 0.35, smooth(10, 14, day))
  // Those that remember are already many and need no day to be woken.
  const start = remembered, top = 2 ** growth.divisions, up = start * 2 ** (Math.max(0, day - 1) * 24 / hoursPerDivision)
  return Math.min(top * 0.8, up) * mix(1, 0.4, smooth(6, 12, day))
}
/** Antibodies that fit, as a share of the most there will be. In mice they show from day 6 (Miao et al. 2010); the second time they are there from the start and rise from day 3. */
export function antibodies(day: number, run: Run) {
  return run === 'first' ? smooth(5, 13, day) ** 1.4 : 0.4 + 0.6 * smooth(2.5, 7, day)
}
const kill = (day: number, run: Run) => army(day - 0.5, run) / 26000
const block = (day: number, run: Run) => 60 * antibodies(day, run) ** 2

export type Day = { day: number; healthy: number; guarded: number; caught: number; making: number; virus: number; alarm: number; fever: number; army: number; antibodies: number }

/** The first time the airways meet it, and the second time. */
export function course(run: Run, steps = 2800): Day[] {
  const { b, g, h, k, c, d, e, f } = rates, dt = days / steps, out: Day[] = []
  let now = [1, 0, 0, 0, 2e-4, 0]
  const slope = ([healthy, guarded, caught, making, virus, alarm]: number[], day: number) => {
    const taken = b * healthy! * virus!, warned = g * making! * healthy! - h * guarded!
    return [-taken - warned, warned, taken - k * caught!, k * caught! - (d + kill(day, run)) * making!, c * making! - (c + block(day, run)) * virus!, e * making! - f * alarm!]
  }
  const add = (a: number[], s: number[], h: number) => a.map((v, i) => v + s[i]! * h)
  for (let i = 0; i <= steps; i++) {
    const day = i * dt
    if (i % (steps / 280) === 0) out.push({ day, healthy: now[0]!, guarded: now[1]!, caught: now[2]!, making: now[3]!, virus: now[4]!, alarm: now[5]!, fever: fever(now[5]!), army: army(day, run), antibodies: antibodies(day, run) })
    const a = slope(now, day), p = slope(add(now, a, dt / 2), day + dt / 2), q = slope(add(now, p, dt / 2), day + dt / 2), r = slope(add(now, q, dt), day + dt)
    now = now.map((v, j) => Math.max(0, v + dt / 6 * (a[j]! + 2 * p[j]! + 2 * q[j]! + r[j]!)))
  }
  return out
}
/** Alarm signals reset the body's thermostat. Degrees Celsius. */
export const fever = (alarm: number) => 36.7 + 2.5 * alarm ** 2 / (alarm ** 2 + 0.2 ** 2)

export function at(list: Day[], day: number): Day {
  const s = clamp(day / days) * (list.length - 1), i = Math.min(list.length - 2, Math.floor(s)), t = s - i, a = list[i]!, b = list[i + 1]!
  return Object.fromEntries(Object.keys(a).map(key => [key, mix(a[key as keyof Day], b[key as keyof Day], t)])) as Day
}
/** The least virus that a swab still finds, as a share of the highest. */
export const trace = 1e-3
export function summary(list: Day[]) {
  const top = (pick: (d: Day) => number) => list.reduce((best, d) => pick(d) > pick(best) ? d : best)
  const peak = top(d => d.virus), last = [...list].reverse().find(d => d.virus > trace * 0.35)
  return { peak: peak.day, most: peak.virus, worst: top(d => d.alarm).day, hottest: top(d => d.fever).fever, gone: last?.day ?? 0, lost: 1 - list.at(-1)!.healthy - list.at(-1)!.guarded }
}
