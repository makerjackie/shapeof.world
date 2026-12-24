/** One trip of the paper boat: it stops at every fork, the sentence is read again from the start, a channel is taken. */
import { Delta, type Branch } from './delta'
import { sharesAt, type Node, type Tale } from './model'
import type { Sign, Signs } from './signs'

const mix = (a: number, b: number, t: number) => a + (b - a) * t, clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x)), smooth = (t: number) => t * t * (3 - 2 * t)
/** Seconds: to sail one stretch, to read everything again, to choose alone, to rest at the end. */
const SAIL = 1.9, READ = .9, THINK = .85
export type Phase = 'sail' | 'read' | 'choose' | 'back' | 'done'
export type Mark = { x: number; y: number; z: number }
/** Eye behind the boat: distance, height, half-width of the fan of channels. */
export const CHASE = { wide: { behind: 11.6, up: 5.3 }, narrow: { behind: 13.5, up: 8.4 } } as const

export class Voyage {
  readonly delta: Delta
  phase: Phase = 'read'
  /** How far along the last stretch the boat is, 0 to 1. */
  t = 1
  /** Seconds in this phase. */
  clock = 0
  bold = 1
  auto = false
  /** Words that can be chosen now, where they stand. */
  marks: Mark[] = []
  onStep: () => void = () => {}
  private settled: Branch | null = null
  constructor(readonly tale: Tale, narrow: boolean, private signs: Pick<Signs, 'wide'>, private random = Math.random) {
    this.delta = new Delta(node => sharesAt(node, this.bold)); this.delta.narrow = narrow; this.delta.begin(tale.root, tale.given.length); for (let i = 0; i < 24; i++) this.delta.flow(1, 0)
  }
  get fork() { return this.delta.last }
  get words() { return this.delta.road.slice(1).map(b => b.node.word) }
  get ended() { const b = this.fork; return !b.node.kids.length && !b.node.rare.length }
  /** 0 to 1 while the sentence is being read again. */
  get reading() { return this.phase === 'read' ? clamp(this.clock / READ) : 1 }
  private enter(phase: Phase) { this.phase = phase; this.clock = 0; this.onStep() }
  take(b: Branch) { if (this.phase !== 'choose' && this.phase !== 'read') return; this.delta.choose(b); this.t = 0; this.enter('sail') }
  /** One word back; the boat really rows there. */
  undo() { if (this.delta.road.length > 1 && this.phase !== 'back') { this.enter('back') } }
  restart() { this.delta.road.length = 1; this.t = 1; this.delta.high = 0; this.enter('read') }
  /** Drawn by lot, each word weighed by its share. The many others only come up when it is bold: what we kept of them was drawn at high boldness. */
  draw(): Branch | null {
    const b = this.fork, { kids, rare } = b.node; if (this.ended) return null
    const { shares, rest } = sharesAt(b.node, this.bold), odd = rare.length ? kids.length ? rest * clamp((this.bold - 1.1) / .4) : 1 : 0, channel = (n: Node) => b.kids.find(c => c.node === n) ?? this.delta.rare(b, n); let r = this.random() * (shares.reduce((p, q) => p + q, 0) + odd)
    for (let i = 0; i < kids.length; i++) { r -= shares[i]; if (r < 0) return channel(kids[i]) }
    return rare.length ? channel(rare[Math.floor(this.random() * rare.length)]) : b.kids[0]
  }
  step(dt: number, still: boolean) {
    this.clock += dt
    if (this.phase === 'sail') { this.t = still ? 1 : Math.min(1, this.t + dt / (this.fork.node.word.length > 1 || /[\u4e00-\u9fff]/.test(this.fork.node.word) ? SAIL : SAIL * .62)); if (this.t >= 1) this.enter(this.ended ? 'done' : 'read') }
    else if (this.phase === 'back') { this.t -= dt / (SAIL * .5); if (this.t <= 0 || still) { this.delta.road.pop(); this.t = 1; this.enter('read') } }
    else if (this.phase === 'read' && this.clock >= (still ? 0 : READ)) this.enter('choose')
    else if (this.phase === 'choose' && (this.auto || !this.fork.node.kids.length) && this.clock > ((this.fork.kids[0]?.share ?? 0) > .9 ? .3 : THINK)) { const b = this.draw(); if (b) this.take(b); else this.enter('done') }
  }
  /** Where the boat is and which way it points. */
  boat() { const s = this.phase === 'back' ? this.t : 1 - (1 - this.t) ** 2 * (1 + 2 * this.t) * 1; return this.delta.along(this.fork, clamp(s) * .94) }

  /** Finds each word of the fork a spot where it hides no other, as seen from behind the boat. */
  private settle(b: Branch, narrow: boolean) {
    const badge = narrow ? .95 : .62; this.settled = b; const eye = CHASE[narrow ? 'narrow' : 'wide'], put: { l: number; r: number; t: number; b: number }[] = []
    for (const c of [...b.kids].sort((p, q) => q.share - p.share)) {
      const tall = this.tall(c), half = this.signs.wide(c.node.word, tall) * .47; let best = 9e9
      for (const stand of [.66, .80, .54, .92, .44, 1.02]) {
        const q = this.delta.along(c, Math.min(stand, 1)), dx = q.x - b.x, dz = q.z - b.z, side = dx * Math.cos(b.turn) + dz * Math.sin(b.turn), ahead = dx * Math.sin(b.turn) - dz * Math.cos(b.turn) + eye.behind, box = { l: (side - half) / ahead, r: (side + half) / ahead, b: -eye.up / ahead, t: (tall * .95 + badge - eye.up) / ahead }
        const cost = put.reduce((sum, o) => sum + Math.max(0, Math.min(o.r, box.r) - Math.max(o.l, box.l) + .012) * Math.max(0, Math.min(o.t, box.t) - Math.max(o.b, box.b) + .006), 0) * 7000 + Math.abs(stand - .66)
        if (cost < best) { best = cost; c.stand = Math.min(stand, 1) }
      }
      const q = this.delta.along(c, c.stand), dx = q.x - b.x, dz = q.z - b.z, side = dx * Math.cos(b.turn) + dz * Math.sin(b.turn), ahead = dx * Math.sin(b.turn) - dz * Math.cos(b.turn) + eye.behind; put.push({ l: (side - half) / ahead, r: (side + half) / ahead, b: -eye.up / ahead, t: (tall * .95 + badge - eye.up) / ahead })
    }
  }
  /** A full stop has to be seen too. */
  private tall(b: Branch) { return ((this.delta.narrow ? .95 : 1.02) + 1.25 * Math.sqrt(b.share)) * (MARKS.test(b.node.word) ? 1.7 : 1) }

  /** All words standing at this moment. `high` is 1 when seen from above. */
  scene(high: number): { signs: Sign[]; clear: [number, number, number][] } {
    const d = this.delta, fork = this.fork, signs: Sign[] = [], clear: [number, number, number][] = [], last = d.road.length - 1, page = d.narrow ? 3.9 : 3.3, small = d.narrow ? 2.7 : 2.2; this.marks = []
    const put = (word: string, x: number, z: number, tall: number, o: Partial<Sign> = {}) => { signs.push({ word, x, y: .04, z, tall, grow: 1, tint: [1, 1, 1], lit: 0, solid: 1, ...o }) }
    this.tale.given.forEach((w, i, all) => { const q = d.along(d.root, (i + .22) / all.length); put(w, q.x, q.z, mix(1.05, page * .60, high), { tint: GIVEN }) })
    d.road.forEach((b, i) => {
      if (!i) return; const now = i === last, past = now ? smooth(clamp((this.t - b.stand - .12) / .22)) : 1, rise = now && this.phase === 'sail' ? smooth(clamp((this.t - b.stand + .5) / .3)) * (1 - past) : 0, q = d.along(b, mix(b.stand, .52, past * (1 - high)))
      put(b.node.word, q.x, q.z, mix(mix(this.tall(b), 1.0, past), page * (MARKS.test(b.node.word) ? 1.5 : 1), high), { y: .04 + 1.45 * rise * (1 - high), lit: .22 * rise })
    })
    if (this.phase !== 'sail' && this.phase !== 'back' && !this.ended && fork.kids.length) {
      if (this.settled !== fork) this.settle(fork, d.narrow)
      for (const c of fork.kids) { const q = d.along(c, c.stand), tall = this.tall(c), grow = smooth(clamp(this.clock * 1.6 + (this.phase === 'read' ? 0 : 9) - .1 * fork.kids.indexOf(c))); put(c.node.word, q.x, q.z, mix(tall, small, high), { grow }); if (this.phase === 'choose' && high < .2) this.marks.push({ x: q.x, y: tall * 1.02, z: q.z }) }
    } else if (this.phase === 'sail' && this.t < .35) { const u = fork.up!; for (const c of u.kids) if (c !== fork) { const q = d.along(c, c.stand); put(c.node.word, q.x, q.z, this.tall(c), { grow: 1 - smooth(this.t / .35) }) } }
    for (const s of signs.slice(-9)) clear.push([s.x, s.z, s.tall * .95])
    // Words further on, small, as a promise of more forks.
    const ahead = this.phase === 'sail' || this.phase === 'back' ? [fork] : fork.kids
    for (const c of ahead) for (const g of c.kids) { const q = d.along(g, .8), size = .52 * (.6 + .9 * Math.sqrt(g.share)) * g.grown * (c === fork ? mix(1, 1.7, this.t) : 1); if (size > .1) put(g.node.word, q.x, q.z, mix(size, small * .5, high), { tint: DIM }) }
    if (high > .05) d.road.forEach((b, i) => { for (const c of b.kids) if (!d.road.includes(c) && !(i === last && !this.ended) && c.leaf < (d.narrow ? 4 : 6)) { const q = d.along(c, .86); put(c.node.word, q.x, q.z, small * (.82 + .6 * Math.sqrt(c.share)) * (MARKS.test(c.node.word) ? 1.5 : 1) * high) } })
    return { signs, clear }
  }
}
const MARKS = /^[，。！？、；：,.!?;:“”]$/
const GIVEN = [1, .74, .40] as const, DIM = [.80, .74, .70] as const
