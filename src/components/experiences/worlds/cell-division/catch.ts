/** One round of being the rope: a cell whose spindle is ready, but some chromosomes have not been caught yet. */
import { FULL, Mitosis } from './mitosis'
import { chance, ropes } from './mitosis'
import type { Life, Moment } from './life'

/** Seconds of the cell's life in one of ours. */
export const PACE = 30
export type Phase = 'catch' | 'set' | 'split' | 'done'

export class Round {
  readonly cell: Mitosis; readonly strays: number[]; readonly begun: number
  phase: Phase = 'catch'
  /** The last thing that happened to a rope, for the words on screen. */
  news: '' | 'one' | 'same' | 'slip' | 'tight' = ''; newsAt = 0
  skipped = false; alone = false; caught = 0
  onPluck: (chromosome: number, tight: boolean) => void = () => {}
  /** The rope in the visitor's hand. */
  readonly hand = { side: -1, x: 0, y: 0, z: 0, length: 0, out: false, last: -1 }
  private homes = new Map<number, number[]>(); private was: boolean[]; private moment: Moment; private held = new Float32Array(184); private before: number[]; private stopped = NaN

  constructor(life: Life, loose: number, seed: number) {
    const m = life.seek(life.head.released - 150), cell = this.cell = new Mitosis(1, m.time, 0), rand = chance(seed); cell.at.set(m.at); cell.half = m.half; cell.waits = false
    cell.hooks.forEach((h, i) => { const a = m.held[i * 2], b = m.held[i * 2 + 1]; h.held = a > b ? [FULL, 0] : [0, FULL]; h.pulling = rand() < 0.5 })
    const pool = [...Array(46).keys()]; for (let i = 45; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]] }
    // A single one is of middling length, so that it can be seen well.
    if (loose === 1) pool.sort((a, b) => Math.abs((a >> 1) - 6 - (seed % 5)) - Math.abs((b >> 1) - 6 - (seed % 5)))
    this.strays = pool.slice(0, loose); this.begun = cell.time
    this.strays.forEach((c, n) => {
      cell.untie(c * 2); cell.untie(c * 2 + 1); const turn = loose === 1 ? 0.74 : 0.2 + (n + 0.5) / loose * Math.PI * (loose > 12 ? 2 : 0.86), r = loose > 12 ? 3.2 + rand() * 3.4 : 5.9 + rand() * 0.5, x = loose === 1 ? (seed % 2 ? 3.9 : -3.9) : (n % 2 ? 1 : -1) * (loose > 12 ? rand() * 4.2 : 1.9 + rand() * 1.9)
      this.homes.set(c, [x, Math.cos(turn) * r, Math.sin(turn) * r])
    })
    this.was = cell.hooks.map(() => false); this.before = cell.hooks.map(h => h.held[0] + h.held[1]); this.moment = { ...m, at: cell.at, held: this.held, parts: cell.parts, since: -1e6, shape: cell.shape }
    // They have been drifting about for a while already.
    for (let i = 0; i < 90; i++) this.drift(2, 0.06), cell.step(1)
  }
  private drift(dt: number, rate: number) {
    const { cell } = this; for (const c of this.strays) {
      const [a, b] = [cell.hooks[c * 2], cell.hooks[c * 2 + 1]]; if (a.held[0] + a.held[1] + b.held[0] + b.held[1] > 0) continue
      const home = this.homes.get(c)!, n = cell.chains[c * 2], j = (n.start + n.waist) * 3, k = Math.min(1, rate * dt), d = [0, 1, 2].map(q => (home[q] - cell.at[j + q]) * k); for (const s of [0, 1]) { const e = cell.chains[c * 2 + s]; for (let i = 0; i < e.count * 3; i++) cell.at[e.start * 3 + i] += d[i % 3] }
    }
  }
  /** Seconds the cell waited until the last one was caught, or until it was told not to. */
  get waited() { return (Number.isNaN(this.stopped) ? this.cell.time : this.stopped) - this.begun - 90 }
  get left() { return this.strays.filter(c => !this.cell.settled(c)).length }
  now(): Moment { const { moment, cell, held } = this; cell.hooks.forEach((h, i) => { held[i * 2] = h.held[0]; held[i * 2 + 1] = h.held[1] }); moment.time = cell.time; moment.since = cell.since; moment.half = cell.half; moment.shape = cell.shape; return moment }

  /** The finger pulls a rope out of a pole. It can only grow as fast as a real one does. */
  reach(side: 0 | 1, x: number, y: number, z: number, dt: number) {
    const h = this.hand, px = this.cell.poleX(side); if (!h.out || h.side !== side) Object.assign(h, { side, out: true, length: 0.4, x: px, y: 0, z: 0, last: -1 })
    const dx = x - px, d = Math.hypot(dx, y, z) || 1; h.length = Math.min(d, h.length + ropes.grow * PACE * dt * 1.0); if (h.length > d) h.length = d
    const k = h.length / d; h.x = px + dx * k; h.y = y * k; h.z = z * k
  }
  release(dt: number) { const h = this.hand; if (!h.out) return; const px = this.cell.poleX(h.side), d = Math.hypot(h.x - px, h.y, h.z) || 1, k = Math.max(0, 1 - ropes.shrink * PACE * dt / d); h.x = px + (h.x - px) * k; h.y *= k; h.z *= k; h.length = d * k; if (h.length < 0.35) h.out = false }
  tie(hook: number, side: 0 | 1) { this.cell.tie(hook, side, 3); this.hand.last = hook; this.caught++; const mate = this.cell.hooks[hook ^ 1].held, same = mate[side] > mate[1 - side]; this.tell(same ? 'same' : mate[1 - side] ? 'tight' : 'one'); this.onPluck(hook >> 1, false) }
  private tell(news: Round['news']) { this.news = news; this.newsAt = this.cell.time }
  /** Lets the cell do it: its own ropes grow and snap until they have found every hook. */
  letItself() { this.alone = true; this.cell.wake(1400) }
  /** Switches the waiting off. */
  skip() { if (this.phase !== 'catch') return; this.skipped = true; this.phase = 'split'; this.stopped = this.cell.time; this.cell.letGo() }

  step(dt: number) {
    const { cell } = this; let pace = PACE
    if (this.phase === 'set') pace = 130; else if (this.phase === 'split') pace = cell.since < 0 ? 24 : cell.since < 420 ? 34 : 60; else if (this.phase === 'done') pace = 4
    let left = dt * pace; while (left > 1e-4) { const d = Math.min(1, left); if (this.phase === 'catch') this.drift(d, 0.05); cell.step(d); left -= d }
    cell.hooks.forEach((h, i) => { const n = h.held[0] + h.held[1]; if (this.before[i] > 0 && n === 0 && this.phase === 'catch') this.tell('slip'); this.before[i] = n })
    for (const c of this.strays) { const ok = cell.settled(c) && cell.hooks[c * 2].tension > 0.05; if (ok && !this.was[c]) { this.was[c] = true; if (this.phase === 'catch') { this.tell('tight'); this.onPluck(c, true) } } else if (!cell.settled(c)) this.was[c] = false }
    if (this.phase === 'catch' && this.left === 0 && this.strays.every(c => this.was[c])) this.phase = 'set', this.stopped = cell.time, cell.waits = true, cell.tied = cell.time, cell.quiet()
    if (this.phase === 'set' && !Number.isNaN(cell.released)) this.phase = 'split'
    if (this.phase === 'split' && cell.since > 900) this.phase = 'done'
  }
  /** Which daughter each copy ended up in. */
  sides() { return this.cell.chains.map(c => this.cell.sideOf(c)) }
}
