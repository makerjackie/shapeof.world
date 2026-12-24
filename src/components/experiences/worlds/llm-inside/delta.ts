/** Where the river runs: every word is a stretch of water, and after each word it divides by chance. */
import type { Channel } from './ground'
import type { Node } from './model'

/** Length of one stretch, half-width of the river when it carries everything. */
export const LONG = 10, WIDE = 1.5
const ease = (from: number, to: number, k: number) => from + (to - from) * k
export type Branch = {
  node: Node; up: Branch | null; kids: Branch[]
  /** Place in the fan, -1 to 1. */
  aside: number
  /** Where the stretch begins and ends, and which way the water runs there. */
  x0: number; z0: number; turn0: number; x: number; z: number; turn: number
  /** Share of the water at the last fork. */
  share: number
  /** Which part of the river it gets at the fork, -1 to 1. */
  side: number
  /** How far along its stretch the word stands. */
  stand: number
  size: number; main: number; grown: number; wide0: number; wide1: number
  /** Among the roads not taken at its fork, the likeliest first. */
  leaf: number
}
/** Seen from above the river is a leaf: the road taken runs down the middle, the others leave it like veins. Lean and length of the first, second and third pair. */
const VEINS = [[.98, 21], [1.33, 26], [.62, 13], [1.52, 18]] as const
/** Shares for the words of one fork at a given boldness, and what is left for all other words. */
export type Shares = (node: Node) => { shares: number[]; rest: number }

/** The most likely word lies in the middle, the others to its right and left in turn. */
function fan(n: number) { return Array.from({ length: n }, (_, i) => { const step = Math.ceil(i / 2) * (i % 2 ? 1 : -1); return n < 2 ? 0 : (step + (n % 2 ? 0 : -.5)) / ((n - 1) / 2) }) }

export class Delta {
  root!: Branch
  /** The road taken, first word first. */
  road: Branch[] = []
  /** Rivulets for all the words that have no channel of their own. */
  private loose: Channel[] = []
  narrow = false
  private before = 0
  /** 0 near the boat, 1 seen from high up: more forks, wider water. */
  high = 0
  constructor(private shares: Shares) {}
  begin(root: Node, before: number) { this.root = this.branch(root, null, 0); this.root.main = this.root.size = this.root.grown = 1; this.root.x0 = 0; this.before = LONG * .6 * before; this.root.z0 = this.before; this.road = [this.root] }
  private branch(node: Node, up: Branch | null, aside: number): Branch { return { node, up, kids: [], aside, x0: 0, z0: 0, turn0: 0, x: 0, z: 0, turn: 0, share: 1, size: 0, main: 0, grown: 0, wide0: .02, wide1: .02, side: 0, stand: .7, leaf: 0 } }
  get last() { return this.road[this.road.length - 1] }
  choose(b: Branch) { this.road.push(b) }
  /** Opens a channel for a word that had none on this screen. */
  rare(up: Branch, node: Node) { const b = this.branch(node, up, up.kids.length % 2 ? .62 : -.62); b.share = .01; return b }
  private count(level: number) { return this.narrow ? [5, 3, 2, 2][level] ?? 0 : [7, 4, 3, 3][level] ?? 0 }

  /** Moves everything towards where it belongs; returns the water of this moment. */
  flow(delta: number, at: number): Channel[] {
    const k = delta > 5 ? 1 : 1 - Math.exp(-3.2 * delta), out: Channel[] = [], road = new Set(this.road), deep = this.high > .3 ? 4 : 3; this.loose = []
    const visit = (b: Branch, level: number, index: number) => {
      const onRoad = road.has(b), sizes = [1, .92, .50, .29, .17]
      if (b.up) {
        const u = b.up, passed = !onRoad && index < this.road.length - 1; b.size = ease(b.size, (sizes[level] ?? .1) * (passed && level === 1 ? .9 : 1), k); b.main = ease(b.main, onRoad ? 1 : 0, k); b.grown = ease(b.grown, 1, k * .8)
        const wide = this.narrow ? .56 : [0, .98, .84, .8, .8][level] ?? .8, a = b.aside * ease(wide, wide * .92, b.main), length = LONG * b.size * b.grown
        b.x0 = u.x + Math.cos(u.turn) * b.side * u.wide1; b.z0 = u.z + Math.sin(u.turn) * b.side * u.wide1; b.turn0 = u.turn + a * .80; b.turn = ease(u.turn * .8 + a * 1.12, (u.turn + a) * .42, b.main)
        const way = u.turn + a * ease(1, .86, b.main); b.x = u.x + Math.sin(way) * length; b.z = u.z - Math.cos(way) * length
        const full = u.wide1 * b.share
        if (this.high > 0) {
          const h = this.high
          if (onRoad) { const bend = .13 * Math.sin(index * 1.15 + .4); b.x = ease(b.x, u.x + Math.sin(bend) * LONG, h); b.z = ease(b.z, u.z - Math.cos(bend) * LONG, h); b.turn = ease(b.turn, .13 * Math.sin(index * 1.15 + 1.3), h); b.turn0 = ease(b.turn0, u.turn, h) }
          else if (level === 1) { const [lean, far] = VEINS[Math.min(VEINS.length - 1, b.leaf >> 1)], side = b.leaf % 2 ? 1 : -1, long = far * (index % 2 ? 1 : .80) * (this.narrow ? .82 : 1) * b.grown, a = u.turn + side * lean; b.x = ease(b.x, u.x + Math.sin(a) * long, h); b.z = ease(b.z, u.z - Math.cos(a) * long, h); b.turn0 = ease(b.turn0, u.turn + side * lean * .62, h); b.turn = ease(b.turn, a - side * .16, h) }
          else { const grow = [1, 1, .62, .40, .24][level] ?? .2, a = way; b.x = ease(b.x, u.x + Math.sin(a) * LONG * grow * b.grown, h); b.z = ease(b.z, u.z - Math.cos(a) * LONG * grow * b.grown, h) }
        }
        const least = this.high * ([0, .15, .085, .05, .032][level] ?? .03)
        b.wide0 = ease(b.wide0, onRoad ? index < at - .6 ? WIDE : Math.max(.46, full) : Math.max(.012 + .03 * b.size, full, least), k); b.wide1 = ease(b.wide1, onRoad ? WIDE : Math.max(.03 * b.size + .012, full * .9, least * .8), k)
      } else { b.z0 = this.before * (1 - .62 * this.high); b.x = 0; b.z = 0; b.turn0 = 0; b.turn = 0; b.wide0 = b.wide1 = WIDE }
      out.push({ x0: b.x0, z0: b.z0, turn0: b.turn0, x1: b.x, z1: b.z, turn1: b.turn, wide0: b.wide0, wide1: b.wide1, warm: b.main * (index < at ? 1 : 0) * Math.max(0, this.high * 2 - 1) })
      const next = onRoad && b !== this.last ? 1 : level + 1; if (next > deep || (b.grown < .5 && level > 1)) return
      const most = this.count(next - 1), { shares, rest } = this.shares(b.node), list = b.node.kids.slice(0, most), chosen = onRoad ? this.road[index + 1]?.node : undefined
      const usual = list.length; if (chosen && !list.includes(chosen)) list.push(chosen)
      if (b.kids.length !== list.length || b.kids.some((c, i) => c.node !== list[i])) { const had = new Map([...b.kids, ...this.road.filter(r => r.up === b)].map(c => [c.node, c])), places = fan(usual); b.kids = list.map((n, i) => { const c = had.get(n) ?? this.branch(n, b, .62); if (i < usual) c.aside = places[i]; return c }) }
      let shown = 0, leaf = 0; b.kids.forEach(c => { if (!road.has(c)) c.leaf = leaf++; c.share = shares[b.node.kids.indexOf(c.node)] ?? 0; shown += c.share })
      // Side by side the channels are exactly as wide as the river they leave; the gaps are the water that seeps away.
      const gap = 2 * Math.max(0, 1 - shown) / (b.kids.length + 1); let from = -1; for (const c of [...b.kids].sort((p, q) => p.aside - q.aside)) { from += gap; c.side = from + c.share; from += 2 * c.share }
      if (next === 1 && b.kids.length) this.spill(b, Math.max(rest, 1 - shown), out)
      for (const c of b.kids) visit(c, road.has(c) ? 0 : next, index + 1)
    }
    visit(this.root, 0, 0); return out
  }
  private spill(b: Branch, rest: number, out: Channel[]) {
    const n = 14, wide = WIDE * rest / n; if (wide < .004) return
    for (let i = 0; i < n; i++) {
      const u = ((i * .618 + .31 * Math.abs(Math.sin(b.node.log * 31 + b.node.word.length + 1))) % 1) * 2 - 1, a = b.turn + u * (this.narrow ? .75 : 1.2), long = LONG * (.35 + .5 * ((i * .381 + .2) % 1)) * (.6 + Math.min(1.1, rest * 1.4)) * (1 + .8 * this.high), bend = Math.sin(i * 5.3) * .5
      const off = (u * .9) * b.wide1; out.push({ x0: b.x + Math.cos(b.turn) * off, z0: b.z + Math.sin(b.turn) * off, turn0: a, x1: b.x + Math.sin(a + bend * .4) * long, z1: b.z - Math.cos(a + bend * .4) * long, turn1: a + bend, wide0: wide + .012, wide1: .002, warm: 0 })
    }
  }
  /** A point on a stretch, from its beginning (0) to its end (1), and the way the water runs there. */
  along(b: Branch, t: number) {
    const l = Math.hypot(b.x - b.x0, b.z - b.z0) * 1.05, q = t * t, c = q * t, m0 = [Math.sin(b.turn0) * l, -Math.cos(b.turn0) * l], m1 = [Math.sin(b.turn) * l, -Math.cos(b.turn) * l]
    const h = (a: number, d: number, i: number) => (2 * c - 3 * q + 1) * a + (c - 2 * q + t) * m0[i] + (3 * q - 2 * c) * d + (c - q) * m1[i], v = (a: number, d: number, i: number) => (6 * q - 6 * t) * a + (3 * q - 4 * t + 1) * m0[i] + (6 * t - 6 * q) * d + (3 * q - 2 * t) * m1[i]
    const vx = v(b.x0, b.x, 0), vz = v(b.z0, b.z, 1), n = Math.max(1e-4, Math.hypot(vx, vz)), phase = b.x0 * 1.7 + b.z0 * 2.3 + b.x * .9 + b.z * 1.3, off = Math.sin(t * 6.2832 + phase) * t * (1 - t) * l * .16
    return { x: h(b.x0, b.x, 0) - vz / n * off, z: h(b.z0, b.z, 1) + vx / n * off, turn: Math.atan2(vx, -vz) }
  }
}
