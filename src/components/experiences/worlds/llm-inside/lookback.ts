/** One sentence standing in the river at nightfall. The lamp stands at one word and lights the words that word looks back at. */
import type { Beam } from './beams'
import type { Channel } from './ground'
import type { Sign, Signs } from './signs'

/** Words, and for each of them how much it looks at every word before it (and itself), each row adding up to 1 at most. */
export type Gaze = { words: string[]; look: number[][] }
type Place = { x: number; z: number; turn: number }
const mix = (a: number, b: number, t: number) => a + (b - a) * t
export class LookBack {
  readonly places: Place[]
  readonly channels: Channel[] = []
  readonly tall: number
  /** Middle and size of the whole sentence. */
  readonly box: { x: number; z: number; wide: number; deep: number }
  /** How brightly every word is lit now; follows the choice softly. */
  private lit: number[]
  private lamp: { x: number; z: number }
  constructor(readonly gaze: Gaze, readonly narrow: boolean, signs: Pick<Signs, 'wide'>, first: number) {
    const n = gaze.words.length; this.tall = narrow ? 1.62 : 2.35; const wide = gaze.words.map(w => signs.wide(w, this.tall)); this.places = []
    if (narrow) { let z = -n * 1.5; for (let i = 0; i < n; i++) { const swing = Math.sin(i * 1.75 + .5) * 2.7; this.places.push({ x: swing, z, turn: 0 }); z += 3.0 } }
    else { let x = 0; for (let i = 0; i < n; i++) { if (i > 1) x = Math.max(x, this.places[i - 2].x + wide[i - 2] / 2 + .55); this.places.push({ x: x + wide[i] / 2, z: (i % 2 ? 1 : -1) * (3.1 + .9 * Math.sin(i * 1.7 + .4)), turn: 0 }); x += Math.max((wide[i] + (wide[i + 1] ?? 0)) * .27 + .5, 2.3) } const half = (this.places[n - 1].x + wide[n - 1] / 2) / 2; for (const p of this.places) p.x -= half }
    const P = this.places, first_ = P[0], end = P[n - 1], out = narrow ? { x: first_.x - 2, z: first_.z - 9 } : { x: first_.x - 11, z: first_.z - 3 }, on = narrow ? { x: end.x + 2, z: end.z + 12 } : { x: end.x + 13, z: end.z + 2 }, all = [{ ...out, turn: 0 }, ...P, { ...on, turn: 0 }]
    all.forEach((p, i) => { const a = all[Math.max(0, i - 1)], b = all[Math.min(all.length - 1, i + 1)]; p.turn = Math.atan2(b.x - a.x, -(b.z - a.z)) })
    for (let i = 0; i + 1 < all.length; i++) { const a = all[i], b = all[i + 1]; this.channels.push({ x0: a.x, z0: a.z, turn0: a.turn, x1: b.x, z1: b.z, turn1: b.turn, wide0: 1.25, wide1: 1.25, warm: 0 }) }
    const zs = P.map(p => p.z), left = Math.min(...P.map((p, i) => p.x - wide[i] / 2)), right = Math.max(...P.map((p, i) => p.x + wide[i] / 2)); this.box = { x: (left + right) / 2, z: (Math.min(...zs) + Math.max(...zs)) / 2, wide: right - left + 3, deep: Math.max(...zs) - Math.min(...zs) + 3 }
    this.lit = Array(n).fill(0); this.lamp = this.berth(first)
  }
  /** The boat lies just beside the word it asks about. */
  private berth(i: number) { const p = this.places[i]; return this.narrow ? { x: p.x, z: p.z + 1.5 } : { x: p.x, z: p.z + 1.7 } }
  scene(pick: number, delta: number, still: boolean): { signs: Sign[]; beams: Beam[]; lamp: { x: number; z: number; turn: number } } {
    const k = still ? 1 : 1 - Math.exp(-4 * delta), row = this.gaze.look[pick] ?? [], most = Math.max(.08, ...row.filter((_, i) => i < pick)), to = this.berth(pick)
    this.lamp = { x: mix(this.lamp.x, to.x, k), z: mix(this.lamp.z, to.z, k) }
    const signs = this.places.map((p, i): Sign => { const share = i < pick ? row[i] ?? 0 : 0, goal = i === pick ? .30 : share < .012 ? 0 : .12 + .88 * Math.sqrt(share / most); this.lit[i] = mix(this.lit[i], goal, k); return { word: this.gaze.words[i], x: p.x, y: .04, z: p.z, tall: this.tall, grow: 1, tint: i > pick ? [.60, .65, .76] : i === pick ? [1.7, 1.45, 1.1] : [1, 1, 1], lit: this.lit[i] * .80, solid: 1 } })
    const beams = this.places.flatMap((p, i) => i < pick && this.lit[i] > .02 ? [{ x: p.x, z: p.z + .1, power: this.lit[i] ** 1.4 * 1.1, wide: this.tall * .80 }] : [])
    return { signs, beams, lamp: { ...this.lamp, turn: this.places[pick].turn } }
  }
}
