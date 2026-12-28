/** The mornings the page shows, and the numbers it says. Everything here is worked out from the model; nothing is typed in by hand except the averages at the bottom. */
import { morning, simulate, STOP_COST, travel, type Request, type Rule, type Run, type Start } from './model'

export const stepIds = ['lobby', 'pick', 'compare', 'forgot', 'ask', 'lab', 'end'] as const
export type StepId = typeof stepIds[number]
/** Links from before the rebuild. */
export const oldSteps: Record<string, StepId> = { ride: 'pick', report: 'compare' }

/** An ordinary busy morning (its averages are close to those of 160 others) and one with half as many people again. */
export const USUAL = { seed: 157, rush: 75, from: 60, until: 425, /** the picture sets in where the two queues begin to part */ start: 215 } as const
export const HEAVY = { seed: 53, rush: 110, from: 60, until: 480, start: 235 } as const
/** The visitor's own turn: the ordinary morning with a fifth more people, looked at once the queues have had time to grow. */
export const LAB = { seed: 157, rush: 90, from: 480, until: 840, length: 900 } as const
const LENGTH = 620
const kept = new Map<string, Run>()
export function runOf(seed: number, rush: number, rule: Rule, length = LENGTH): Run {
  const key = [seed, rush, rule, length].join('/'), old = kept.get(key); if (old) return old
  const run = simulate(morning(seed, rush, length), rule); if (kept.size > 14) kept.delete(kept.keys().next().value!)
  kept.set(key, run); return run
}

/** Everybody who came between `from` and `t`: how long they have waited so far, on average. */
export function meanWait(run: Run, from: number, t: number) { let n = 0, sum = 0; for (const p of run.people) if (p.at >= from && p.at <= t) { n++; sum += Math.min(p.board, t) - p.at } return n ? sum / n : 0 }
export const delivered = (run: Run, from: number, t: number) => run.people.reduce((n, p) => n + (p.from === 1 && p.exit >= from && p.exit <= t ? 1 : 0), 0)
/** How many stand in the lobby at this moment. */
export const queueAt = (run: Run, t: number) => run.people.reduce((n, p) => n + (p.from === 1 && p.at <= t && p.board > t ? 1 : 0), 0)
/** Whoever waited longest. */
export const longest = (run: Run, from: number, until: number) => run.people.filter(p => p.at >= from && p.at < until).reduce((a, b) => a.wait >= b.wait ? a : b)

// ---- send one lift yourself
export const HER = 0
const her: Request = { at: 0, from: 4, to: 8 }
const queue: Request[] = [[-24, 3], [-19, 5], [-15, 2], [-11, 7], [-6, 4], [-3, 6], [46, 5], [58, 3]].map(([at, to]) => ({ at, from: 1, to }))
const starts: Start[] = [{ floor: 2, riders: [5, 6, 6, 7, 7, 8, 8].map(to => ({ to })) }, { floor: 8 }, { floor: 1 }]
export type Sent = { run: Run; wait: number; arrive: number; /** seconds lost by everybody else, together */ others: number; total: number; /** whom it hits hardest: how many people, and how long each of them loses */ hit: { people: number; each: number } }
let trials: Sent[] | null = null
/** The same half minute three times, once for each lift. The yardstick is the same morning without her call. */
export function sendings(): Sent[] {
  if (trials) return trials
  const quiet = simulate(queue, 'total', { starts, until: 260 })
  return trials = [0, 1, 2].map(car => {
    const run = simulate([her, ...queue], 'total', { starts, send: { id: HER, car }, until: 260 }), late = new Map<number, number>()
    let others = 0; const hit: number[] = []
    for (const p of quiet.people) { const lost = run.people[p.id + 1].exit - p.exit; others += lost; if (lost > .5) late.set(p.id + 1, lost); if (lost > 8) hit.push(lost) }
    const { wait, exit } = run.people[HER]; run.late = { at: wait, by: late }; return { run, wait, arrive: exit, others, total: others + wait, hit: { people: hit.length, each: hit.reduce((a, b) => a + b, 0) / (hit.length || 1) } }
  })
}
/** Before anyone has decided, the picture stands at the moment she presses. */
export const PRESS = 0

export const facts = { stop: STOP_COST, express: travel(1, 8), next: travel(1, 2) }
/** 160 mornings of ten minutes, 75 people per five minutes; averages of tools/mornings.mts. */
export const many = { mornings: 160, nearest: { mean: 66, longest: 160 }, total: { mean: 46, longest: 240 }, fair: { mean: 49, longest: 113 } } as const
