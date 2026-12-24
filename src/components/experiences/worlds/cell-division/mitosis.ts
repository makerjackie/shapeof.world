/**
 * One cell dividing, worked out step by step: 46 chromosomes as chains of beads, and ropes (microtubules) that
 * grow, snap back and grab whatever they hit. Lengths in micrometres, time in seconds; 0 is the moment the wall of
 * the nucleus breaks. Knows nothing about drawing. Sources for the numbers are in SOURCE.md.
 */
import { chromosomes, PACKED } from './genome'
import { body, radiusAt, type Body } from './shape'

/** Measured on free rope ends in dividing cells (Rusan et al. 2002, table I): µm/s and events per second. */
export const ropes = { grow: 12.8 / 60, shrink: 14.1 / 60, snap: 0.058, save: 0.045 }
/** How fast a chromosome is hauled towards a pole, µm/s. */
export const HAUL = 1.9 / 60
/** Ropes a hook can hold at most; about nine were counted on each in HeLa cells. */
export const FULL = 9
/** Distance between beads along a packed chromosome, and how close two of them can come. */
export const LINK = 0.5, THICK = 0.64
/** The waist holds two sisters this far apart when nothing pulls; a hook sits on the outside of each. */
export const WAIST = 0.42, HOOK = 0.3
/** From the last hook tied to the moment of letting go, s. */
export const PATIENCE = 8 * 60
/** Half the distance between the poles once the spindle is up. */
export const HALF = 6.1
export const WALL = 5.9

export type Chain = { kind: number; chromosome: number; sister: 0 | 1; start: number; count: number; waist: number }
/** Side 0 is the pole at -x, side 1 the one at +x. */
export type Hook = { held: [number, number]; pulling: boolean; tension: number; loose: number }
type Feeler = { side: 0 | 1; x: number; y: number; z: number; length: number; growing: boolean }

export function chance(seed: number) { let s = seed >>> 0; return () => { s = s + 0x6d2b79f5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }
export function layout() {
  const chains: Chain[] = []; let start = 0
  chromosomes.forEach((c, chromosome) => { const count = Math.max(3, Math.round(c.letters / PACKED / LINK) + 1); for (const sister of [0, 1] as const) { chains.push({ kind: c.kind, chromosome, sister, start, count, waist: Math.min(count - 1, Math.max(0, Math.round(c.waist / c.letters * (count - 1)))) }); start += count } })
  return { chains, beads: start }
}
const smooth = (a: number, b: number, t: number) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k) }

export class Mitosis {
  time: number
  readonly chains: Chain[]; readonly beads: number; readonly at: Float32Array
  readonly hooks: Hook[]; readonly feelers: Feeler[] = []; searching: number
  /** Half the distance between the poles. */
  half = 6.35
  /** When every hook was tied and pulled tight; when the cell let go; and when each chromosome's own two copies came apart. */
  tied = NaN; released = NaN; readonly parts: Float32Array
  /** Whether the cell waits for the last hook. */
  waits = true
  shape: Body
  private rand: () => number; private heads = new Int32Array(64000); private next: Int32Array; private close: number[] = []; private owner: Int16Array; private light: Float32Array

  constructor(seed = 7, start = -20 * 60, searching = 1200) {
    this.searching = searching;     this.rand = chance(seed); this.time = start; const { chains, beads } = layout(); this.chains = chains; this.beads = beads; this.at = new Float32Array(beads * 3)
    this.next = new Int32Array(beads); this.owner = new Int16Array(beads); this.light = new Float32Array(beads).fill(1); chains.forEach((c, i) => { this.owner.fill(i, c.start, c.start + c.count); this.light[c.start + c.waist] = 0.22 })
    this.hooks = chains.map(() => ({ held: [0, 0], pulling: true, tension: 0, loose: 0 })); this.parts = new Float32Array(46).map(() => (this.rand() + this.rand() - 1) * 55)
    this.shape = body(Mitosis.outline(this.since))
    // Chromosomes keep to their own quarters in the nucleus, the long ones towards the wall.
    const order = [...Array(46).keys()], golden = Math.PI * (3 - Math.sqrt(5)); for (let i = 45; i > 0; i--) { const j = Math.floor(this.rand() * (i + 1)); [order[i], order[j]] = [order[j], order[i]] }
    order.forEach((c, i) => {
      const y = 1 - (i + 0.5) / 46 * 2, r = Math.sqrt(1 - y * y), a = i * golden, far = WALL * (0.42 + 0.4 * (1 - chromosomes[c].kind / 23)) , home = [Math.cos(a) * r * far, y * far, Math.sin(a) * r * far]
      let dx = this.rand() - 0.5, dy = this.rand() - 0.5, dz = this.rand() - 0.5; const n = Math.hypot(dx, dy, dz); dx /= n; dy /= n; dz /= n
      for (const s of [0, 1]) { const chain = chains[c * 2 + s]; for (let k = 0; k < chain.count; k++) { const u = (k - (chain.count - 1) / 2) * LINK * 0.8, j = (chain.start + k) * 3; this.at[j] = home[0] + dx * u + s * 0.4 * dy; this.at[j + 1] = home[1] + dy * u - s * 0.4 * dx; this.at[j + 2] = home[2] + dz * u + s * 0.1 } }
    })
    for (let i = 0; i < searching; i++) this.feelers.push(this.sprout({} as Feeler, i % 2 as 0 | 1))
  }

  /** Seconds since the cell let go; far below zero before. */
  get since() { return Number.isNaN(this.released) ? -1e6 : this.time - this.released }
  poleX(side: number) { return side ? this.half : -this.half }
  hookAt(i: number, out: number[] = [0, 0, 0]) {
    const c = this.chains[i], j = (c.start + c.waist) * 3, other = this.chains[i ^ 1], k = (other.start + other.waist) * 3, { at } = this; let x = at[j] - at[k], y = at[j + 1] - at[k + 1], z = at[j + 2] - at[k + 2]; const n = Math.hypot(x, y, z) || 1
    if (this.since > this.parts[c.chromosome] + 60) { x = Math.sign(at[j]) * n; y = z = 0 }
    out[0] = at[j] + x / n * HOOK; out[1] = at[j + 1] + y / n * HOOK; out[2] = at[j + 2] + z / n * HOOK; return out
  }
  static outline(t: number) { return { apart: 0.1 + 4.2 * smooth(20, 260, t) + 3.7 * smooth(200, 640, t), furrow: smooth(150, 520, t), neck: 9.4 - 8.85 * smooth(150, 640, t) } }

  /** Sends out free ropes; `quiet` calls them back. */
  wake(count: number) { this.searching = count; this.feelers.length = 0; for (let i = 0; i < count; i++) { const f = this.sprout({} as Feeler, i % 2 as 0 | 1); f.length = this.rand() * 6; this.feelers.push(f) } }
  quiet() { this.searching = 0; this.feelers.length = 0 }
  private sprout(f: Feeler, side: 0 | 1): Feeler {
    // Ropes start at a pole in every direction, more of them towards the chromosomes, which make the ropes near them live longer.
    const cos = 1 - 2 * this.rand() ** 1.7, a = this.rand() * Math.PI * 2, r = Math.sqrt(1 - cos * cos); return Object.assign(f, { side, x: side ? -cos : cos, y: Math.cos(a) * r, z: Math.sin(a) * r, length: 0.3, growing: true })
  }

  /** Ties a rope from a pole to a hook. */
  tie(i: number, side: 0 | 1, count = 1) { const h = this.hooks[i]; h.held[side] = Math.min(FULL - h.held[1 - side], h.held[side] + count); h.loose = 0; h.pulling = true }
  untie(i: number) { this.hooks[i].held = [0, 0]; this.hooks[i].loose = 0 }
  /** Pulled from two sides, one copy each way. */
  tight(chromosome: number) { const [a, b] = [this.hooks[chromosome * 2].held, this.hooks[chromosome * 2 + 1].held]; return (a[0] > 2 && b[1] > 2 && !a[1] && !b[0]) || (a[1] > 2 && b[0] > 2 && !a[0] && !b[1]) }
  /** Hooks that nothing holds: each of them tells the whole cell to wait. */
  get waiting() { let n = 0; for (const h of this.hooks) if (h.held[0] + h.held[1] === 0) n++; return n }
  /** The cell feels empty hooks, not wrong ones: a hook tied to both poles at once goes unnoticed. */
  settled(chromosome: number) { const [a, b] = [this.hooks[chromosome * 2].held, this.hooks[chromosome * 2 + 1].held]; return Math.max(...a) > 2 && Math.max(...b) > 2 && a[0] > a[1] !== b[0] > b[1] }
  get ready() { for (let c = 0; c < 46; c++) if (!this.settled(c)) return false; return true }
  letGo() { if (Number.isNaN(this.released)) this.released = this.time + 60 }

  step(dt: number) {
    const { at, chains, hooks, rand } = this, t = this.time += dt, since = this.since
    if (t > 0) { const up = HALF - 0.9 * smooth(0, 90, t) * (1 - smooth(120, 480, t)), far = up + 3.4 * smooth(30, 420, since); this.half += (far - this.half) * Math.min(1, dt / 12) }
    this.shape = body(Mitosis.outline(this.since), this.shape.rows as Float32Array<ArrayBuffer>)
    if (t > 0 && since < 0) {
      if (this.searching) this.search(dt)
      this.loosen(dt)
      if (this.waits && Number.isNaN(this.released)) { if (!this.ready) this.tied = NaN; else if (Number.isNaN(this.tied)) this.tied = t; else if (t - this.tied > PATIENCE) this.letGo() }
    }
    const kick = Math.sqrt(2 * (t < 0 ? 0.0011 : 0.0004) * dt), link = LINK * (1 + 0.5 * (1 - smooth(-900, 420, t))) * (since > 540 ? 1 + 0.12 * smooth(540, 1500, since) : 1), late = smooth(330, 640, since)
    for (let b = 0; b < this.beads; b++) { const j = b * 3; at[j] += (rand() + rand() - 1) * kick * 2.4 * (1 - late * 0.7); at[j + 1] += (rand() + rand() - 1) * kick * 2.4 * (1 - late * 0.7); at[j + 2] += (rand() + rand() - 1) * kick * 2.4 * (1 - late * 0.7) }
    if (t > 0) {
      // Ropes growing out of the poles shove the arms away.
      const push = 0.022 * dt * (1 - smooth(-10, 60, since)) * smooth(0, 200, t)
      if (push > 0) for (let b = 0; b < this.beads; b++) { if (this.light[b] < 1) continue; const j = b * 3; for (const side of [-1, 1]) { const x = at[j] - side * this.half, y = at[j + 1], z = at[j + 2], d = Math.hypot(x, y, z) + 0.01, k = push * Math.min(1, 9 / (d * d)) / d; at[j] += x * k; at[j + 1] += y * k; at[j + 2] += z * k } }
      // Until it is pulled from both sides, a chromosome is carried along the ropes: in to the spindle and slowly to its middle.
      if (since < 0 && this.searching) for (let c = 0; c < 46; c++) if (!this.tight(c)) for (const i of [c * 2, c * 2 + 1]) { const n = chains[i], j = (n.start + n.waist) * 3, r = Math.hypot(at[j + 1], at[j + 2]) + 0.01, k = (r > 3.2 ? -0.016 : 0.004) * dt / r; at[j + 1] += at[j + 1] * k; at[j + 2] += at[j + 2] * k; at[j] -= Math.sign(at[j]) * Math.min(Math.abs(at[j]), 0.007 * dt) }
      hooks.forEach((h, i) => this.haul(h, i, dt, since))
    }
    // Gathering into two new nuclei.
    if (late > 0) for (const c of chains) { const side = this.sideOf(c), cx = side * this.nest, pull = 1 - Math.exp(-dt / 55 * late), size = this.nestSize; for (let k = 0; k < c.count; k++) { const j = (c.start + k) * 3, x = (at[j] - cx) / 0.86, y = at[j + 1], z = at[j + 2], d = Math.hypot(x, y, z); if (d > size) { const f = (1 - size / d) * pull; at[j] -= x * f * 0.86; at[j + 1] -= y * f; at[j + 2] -= z * f } } }
    this.meet(since); for (let i = 0; i < 6; i++) this.hold(link, since, dt)
  }
  /** Which half of the cell a copy is in, once they have parted. */
  sideOf(c: Chain) { return Math.sign(this.at[(c.start + c.waist) * 3]) || 1 }
  /** Middle and radius of the new nuclei. */
  get nest() { return this.half - 1.7 + 0.5 * smooth(600, 1500, this.since) }
  get nestSize() { return 3.05 + 0.75 * smooth(700, 1900, this.since) }

  /** Ropes bulge: far from the pole they run almost along the axis, and only close to it do they turn in. */
  private bow(x: number) { return 1 - 0.55 * smooth(0.5, this.half * 0.9, x) }
  private haul(h: Hook, i: number, dt: number, since: number) {
    const [a, b] = h.held; h.tension = 0; if (!a && !b) return
    const { at, chains, rand } = this, c = chains[i], j = (c.start + c.waist) * 3, mate = chains[i ^ 1], k = (mate.start + mate.waist) * 3, free = since > this.parts[c.chromosome]
    const gap = Math.hypot(at[j] - at[k], at[j + 1] - at[k + 1], at[j + 2] - at[k + 2]); h.tension = free ? 0 : Math.max(0, gap - WAIST)
    const side = a >= b ? 0 : 1, both = Math.abs(a - b) / (a + b), x = this.poleX(side) - at[j], bow = this.bow(Math.abs(x)), y = -at[j + 1] * bow, z = -at[j + 2] * bow, d = Math.hypot(x, y, z) + 1e-6
    if (free) { const stop = 1.25 + 0.5 * (i * 7 % 5) / 5, go = Math.min(HAUL * dt * both * (0.8 + 0.3 * (i * 13 % 7) / 7), Math.max(0, d - stop)) / d; at[j] += x * go; at[j + 1] += y * go; at[j + 2] += z * go; return }
    // A rope end either eats itself up and pulls, or grows and gives way. Long ropes shrink more; a taut one is likelier to grow.
    const long = (d / (this.half - 0.5)) ** 5, taut = Math.exp(h.tension * 3.2 - 1); if (rand() < dt / 38 * (h.pulling ? taut / long : long / taut)) h.pulling = !h.pulling
    // The second copy is turned to face the other pole.
    const mateHeld = this.hooks[i ^ 1].held; if (mateHeld[0] + mateHeld[1] === 0 || mateHeld[side]) { const f = 0.012 * dt / d; at[k] -= x * f; at[k + 1] -= y * f; at[k + 2] -= z * f }
    const strong = Math.min(1, (a + b) / 4) * both, go = (h.pulling ? HAUL * Math.min(1.5, d / (this.half - 0.5)) * Math.max(0, 1 - h.tension / 1.1) : -HAUL * 0.5) * dt * strong * (d < 1.6 && h.pulling ? 0.1 : 1) / d; at[j] += x * go; at[j + 1] += y * go; at[j + 2] += z * go
  }

  private loosen(dt: number) {
    const { hooks, rand } = this
    hooks.forEach((h, i) => {
      const n = h.held[0] + h.held[1]; if (!n) return
      const mate = hooks[i ^ 1], right = (h.held[0] > h.held[1]) !== (mate.held[0] > mate.held[1]) && mate.held[0] + mate.held[1] > 0
      h.loose = right ? 0 : h.loose + dt
      // Without tension each rope lets go within a minute or so; pulled tight it lasts more than ten.
      const same = mate.held[0] + mate.held[1] > 0, slip = right ? 1 / 90 * Math.exp(-h.tension / 0.09) + 1 / 1500 : same ? 1 / 50 : 1 / 200
      for (const s of [0, 1] as const) for (let r = h.held[s]; r > 0; r--) if (rand() < slip * (h.held[1 - s] > h.held[s] ? 40 : 1) * dt) h.held[s]--
      // Once two copies are pulled apart, more ropes join in.
      if ((right && h.tension > 0.08 ? n < FULL : n < 3) && rand() < dt / 25) h.held[h.held[0] > h.held[1] ? 0 : 1]++
    })
  }

  /** Free ropes grow blindly, snap, and start again somewhere else. One that brushes a hook is caught. */
  private search(dt: number) {
    const { hooks, rand } = this, spots = hooks.map((_, i) => this.hookAt(i, [0, 0, 0])), faces = hooks.map((_, i) => { const c = this.chains[i], j = (c.start + c.waist) * 3; return [spots[i][0] - this.at[j], spots[i][1] - this.at[j + 1], spots[i][2] - this.at[j + 2]] })
    for (const f of this.feelers) {
      f.length += (f.growing ? ropes.grow : -ropes.shrink) * dt
      if (rand() < (f.growing ? ropes.snap : ropes.save) * dt) f.growing = !f.growing
      const px = this.poleX(f.side)
      if (f.length < 0.3) { this.sprout(f, f.side); continue }
      const ex = px + f.x * f.length, r = Math.hypot(f.y, f.z) * f.length; if (r > radiusAt(this.shape, ex) - 0.3 || Math.abs(ex) > this.shape.reach - 0.3) f.growing = false
      for (let i = 0; i < hooks.length; i++) {
        const h = hooks[i]; if (h.held[0] + h.held[1] >= FULL) continue
        const s = spots[i], x = s[0] - px, along = x * f.x + s[1] * f.y + s[2] * f.z; if (along < 0.5 || along > f.length) continue
        const off = (x - f.x * along) ** 2 + (s[1] - f.y * along) ** 2 + (s[2] - f.z * along) ** 2; if (off > 0.4 * 0.4) continue
        // The hook has to face the rope, at least sideways.
        const n = faces[i], facing = -(n[0] * f.x + n[1] * f.y + n[2] * f.z) / HOOK; if (facing < -0.15 || rand() > 0.35 + facing) continue
        this.tie(i, f.side); this.sprout(f, f.side); break
      }
    }
  }

  /** Beads that could touch during this step. */
  private meet(since: number) {
    const { at, beads, heads, next, owner, close } = this, size = 0.9, wide = 40, place = (v: number) => Math.min(wide - 2, Math.max(1, Math.floor(v / size + wide / 2))); heads.fill(-1); close.length = 0
    for (let b = 0; b < beads; b++) {
      const j = b * 3, x = place(at[j]), y = place(at[j + 1]), z = place(at[j + 2])
      for (let u = x - 1; u <= x + 1; u++) for (let v = y - 1; v <= y + 1; v++) for (let w = z - 1; w <= z + 1; w++) for (let o = heads[(u * wide + v) * wide + w]; o >= 0; o = next[o]) {
        if (owner[o] === owner[b] && b - o < 3) continue
        const k = o * 3; if ((at[j] - at[k]) ** 2 + (at[j + 1] - at[k + 1]) ** 2 + (at[j + 2] - at[k + 2]) ** 2 < 0.72) close.push(o, b)
      }
      const cell = (x * wide + y) * wide + z; next[b] = heads[cell]; heads[cell] = b
    }
  }

  private hold(link: number, since: number, dt: number) {
    const { at, chains, light, beads } = this
    const pull = (a: number, b: number, want: number, k: number, mode: 0 | 1 | -1) => {
      const i = a * 3, j = b * 3, x = at[j] - at[i], y = at[j + 1] - at[i + 1], z = at[j + 2] - at[i + 2], d = Math.sqrt(x * x + y * y + z * z) + 1e-6; if (mode === 1 && d > want || mode === -1 && d < want) return
      const wa = light[a], wb = light[b], f = (d - want) / d * k / (wa + wb); at[i] += x * f * wa; at[i + 1] += y * f * wa; at[i + 2] += z * f * wa; at[j] -= x * f * wb; at[j + 1] -= y * f * wb; at[j + 2] -= z * f * wb
    }
    const late = smooth(500, 700, since)
    for (const c of chains) { for (let k = 0; k + 1 < c.count; k++) pull(c.start + k, c.start + k + 1, link, 0.9, 0); for (let k = 0; k + 2 < c.count; k++) pull(c.start + k, c.start + k + 2, link * 1.86, 0.35 * (1 - late * 0.8), 1) }
    for (let i = 0; i < 92; i += 2) {
      const a = chains[i], b = chains[i + 1]; if (since > this.parts[a.chromosome]) continue
      for (let k = 0; k < a.count; k++) { const near = Math.abs(k - a.waist); pull(a.start + k, b.start + k, near === 0 ? WAIST : near === 1 ? 0.56 : 0.66, near === 0 ? 0.018 * Math.min(2, dt) : 0.5, 0) }
    }
    const { close } = this; for (let i = 0; i < close.length; i += 2) pull(close[i], close[i + 1], this.owner[close[i]] >> 1 === this.owner[close[i + 1]] >> 1 && since < 0 ? 0.5 : THICK, 0.5, 1)
    // Kept in by the wall of the nucleus, later by the skin of the cell.
    const wall = this.time < 30
    for (let b = 0; b < beads; b++) {
      const j = b * 3, x = at[j], y = at[j + 1], z = at[j + 2]
      if (wall) { const d = Math.hypot(x, y, z), most = WALL - 0.3; if (d > most) { const f = most / d; at[j] *= f; at[j + 1] *= f; at[j + 2] *= f } }
      else { const r = Math.hypot(y, z), most = Math.max(0.35, radiusAt(this.shape, x) - 0.7), end = this.shape.reach - 0.9; if (r > most) { at[j + 1] *= most / r; at[j + 2] *= most / r } if (Math.abs(x) > end) at[j] = Math.sign(x) * end }
    }
  }
}
