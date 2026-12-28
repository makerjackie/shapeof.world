/**
 * The averages that story.ts quotes. Run from anywhere: node mornings.mts
 * The same people arrive under every rule. Counted are those who come between 1 and 8 minutes, so the empty start and the cut-off end stay out.
 */
import { morning, simulate, type Rule } from '../model.ts'

const FROM = 60, UNTIL = 480, mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length
function row(seed: number, rush: number, rule: Rule) {
  const run = simulate(morning(seed, rush, 600), rule), waits = run.people.filter(p => p.at >= FROM && p.at < UNTIL).map(p => p.wait)
  return { mean: mean(waits), longest: Math.max(...waits), up: run.people.filter(p => p.from === 1 && p.exit >= FROM + 120 && p.exit < UNTIL).length }
}
const many = (count: number, rush: number, rules: Rule[]) => { for (const rule of rules) { const all = Array.from({ length: count }, (_, k) => row(k + 1, rush, rule)); console.log(`${rush} people, ${count} mornings, ${rule}: mean ${mean(all.map(r => r.mean)).toFixed(0)} s, longest ${mean(all.map(r => r.longest)).toFixed(0)} s, taken up ${mean(all.map(r => r.up)).toFixed(0)}`) } }
many(160, 75, ['nearest', 'total', 'fair'])
many(60, 110, ['total', 'ask'])
