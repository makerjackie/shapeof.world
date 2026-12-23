/**
 * The lie of the land, in metres. East is right (+x) and south is towards the
 * viewer (+z), as in the painting, which is read from right to left. Distances
 * between the places are shortened; the places keep the order of the scroll.
 */
export type V2 = readonly [number, number]
export const BANK = 2.6
export const WATER = 0
/** The bridge crosses the river square; its north end lies further right, as painted. */
export const TURN = Math.atan2(0.345, 0.94)
export const NORTH: V2 = [Math.sin(TURN), -Math.cos(TURN)]
export const ACROSS: V2 = [Math.cos(TURN), Math.sin(TURN)]
/** Height of the feet of the arch above the water. */
export const FEET = 2
export const DECK = 4.4
/** Half the length of the roadway; it comes down to the bank soon after the feet of the arch, as painted. */
export const REACH = 15

const catmull = (p: readonly V2[], per: number): V2[] => {
  const out: V2[] = []
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[Math.max(0, i - 1)]!, b = p[i]!, c = p[i + 1]!, d = p[Math.min(p.length - 1, i + 2)]!
    for (let k = 0; k < per; k++) {
      const t = k / per, f = (n: 0 | 1) => 0.5 * (2 * b[n] + (c[n] - a[n]) * t + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t * t + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t * t * t)
      out.push([f(0), f(1)])
    }
  }
  out.push(p[p.length - 1]!); return out
}
export class Way {
  readonly at: V2[]; readonly sum: number[] = [0]; readonly length: number
  constructor(points: readonly V2[], per = 12) {
    this.at = catmull(points, per)
    for (let i = 1; i < this.at.length; i++) this.sum.push(this.sum[i - 1]! + Math.hypot(this.at[i]![0] - this.at[i - 1]![0], this.at[i]![1] - this.at[i - 1]![1]))
    this.length = this.sum[this.sum.length - 1]!
  }
  /** Position and heading at a distance along the way; `side` steps off to the left. */
  point(s: number, side = 0) {
    const d = Math.min(this.length - 1e-4, Math.max(0, s))
    let lo = 0, hi = this.sum.length - 1
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (this.sum[m]! <= d) lo = m; else hi = m }
    const a = this.at[lo]!, b = this.at[hi]!, l = this.sum[hi]! - this.sum[lo]! || 1, t = (d - this.sum[lo]!) / l, x = (b[0] - a[0]) / l, z = (b[1] - a[1]) / l
    return { x: a[0] + (b[0] - a[0]) * t + z * side, z: a[1] + (b[1] - a[1]) * t - x * side, dx: x, dz: z }
  }
  near(x: number, z: number) {
    let best = Infinity, s = 0, side = 0
    for (let i = 0; i < this.at.length - 1; i++) {
      const a = this.at[i]!, b = this.at[i + 1]!, dx = b[0] - a[0], dz = b[1] - a[1], l = dx * dx + dz * dz, t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / l))
      const ox = x - a[0] - dx * t, oz = z - a[1] - dz * t, d = ox * ox + oz * oz
      if (d < best) { best = d; s = this.sum[i]! + Math.sqrt(l) * t; side = Math.sign(dz * ox - dx * oz) || 1 }
    }
    return { d: Math.sqrt(best), s, side }
  }
}
/** Upstream end first: the Bian comes from beyond the town, turns, and runs under the bridge towards us. */
export const RIVER = new Way([[-150, -330], [-132, -220], [-116, -130], [-92, -78], [-62, -38], [-30, -12.5], [0, 0], [32, 10], [74, 22], [118, 46], [156, 88], [186, 150], [205, 240]])
const MID = RIVER.near(0, 0).s
/** Half the width of the water. */
export const halfWidth = (s: number) => { const d = Math.abs(s - MID); return 9.4 + 7.6 * smooth(9, 42, d) }
/** The town moat, crossed by a flat bridge on posts just before the gate. */
export const MOAT_X = -150, MOAT = 7
export const GATE_X = -186

export const smooth = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t) }
const wave = (x: number, z: number) => Math.sin(x * 0.045 + 1.3) * Math.cos(z * 0.052 - 0.7) + 0.5 * Math.sin(x * 0.11 - z * 0.09)
/** Bridge coordinates: s towards the north bank, t across the deck. */
export const onBridge = (x: number, z: number) => ({ s: x * NORTH[0] + z * NORTH[1], t: x * ACROSS[0] + z * ACROSS[1] })
export const fromBridge = (s: number, t: number): V2 => [NORTH[0] * s + ACROSS[0] * t, NORTH[1] * s + ACROSS[1] * t]
export const deckHeight = (s: number) => BANK + 0.04 + (Math.abs(s) < REACH ? DECK * 0.5 * (1 + Math.cos(Math.PI * s / REACH)) : 0)
/** The stone walls beside the bridge stand this far from its middle and end this far to the side. How far a place lies behind them; null where they are not near. */
const WALL = 10.7, WING = 15.7
export const beforeWall = (x: number, z: number): number | null => { const o = onBridge(x, z); return Math.abs(o.t) < WING + 3 && Math.abs(o.s) < 22 ? Math.abs(o.s) - WALL : null }
/** The ground as drawn: water in front of those walls, level behind them, with a shoulder of earth at the far end of each. */
export function groundHeight(x: number, z: number, behind = (beforeWall(x, z) ?? 0) >= 0): number {
  if (beforeWall(x, z) === null) return earth(x, z)
  const past = Math.abs(onBridge(x, z).t) - WING; return behind ? past < 0 ? BANK : Math.max(earth(x, z), BANK - past * 0.9) : past < 0 ? -2.4 : earth(x, z)
}
export function earth(x: number, z: number): number {
  const r = RIVER.near(x, z), w = halfWidth(r.s), nearBridge = 1 - smooth(16, 26, Math.abs(r.s - MID))
  let y = BANK
  const wild = smooth(120, 190, x) + smooth(-60, -110, z) * 0.6
  y += wave(x, z) * 0.55 * Math.min(1, wild)
  y = -2.4 + (y + 2.4) * smooth(w - 2 + nearBridge * 2.2, w + 5 - nearBridge * 3.6, r.d)
  const m = Math.abs(x - MOAT_X)
  y = Math.min(y, -2.4 + (BANK + 2.4) * smooth(MOAT - 2, MOAT + 3, m))
  // The town wall is a long bank of rammed earth with trees on it.
  const wall = Math.abs(x - GATE_X), hole = Math.abs(z - 26)
  if (hole > 9 && wall < 12) y = Math.max(y, BANK + 8.6 * smooth(11, 4.5, wall) * smooth(9, 12, hole))
  return y
}
/** Where feet stand: earth, bridge deck or the flat bridge over the moat. */
export function footing(x: number, z: number): number {
  const b = onBridge(x, z)
  if (Math.abs(b.t) < WIDE / 2 + 0.4 && Math.abs(b.s) < REACH) return deckHeight(b.s)
  if (Math.abs(x - MOAT_X) < MOAT + 4 && Math.abs(z - 26) < 5) return BANK + 0.25
  return earth(x, z)
}
export const WIDE = 9
/** The main way of the scroll: country lane, wharf, bridge, market street, gate, crossroads. */
export const STREET = new Way([[262, -30], [225, -22], [190, -24], [150, -14], [112, -12], [78, -17], [44, -26], [20, -31], [fromBridge(24, 0)[0], fromBridge(24, 0)[1]], [fromBridge(10, 0)[0], fromBridge(10, 0)[1]], [0, 0], [fromBridge(-10, 0)[0], fromBridge(-10, 0)[1]], [fromBridge(-23, 0)[0], fromBridge(-23, 0)[1] + 0.6], [-22, 30], [-48, 34], [-84, 31], [-120, 27], [-150, 26], [-186, 26], [-215, 26], [-246, 26], [-280, 27], [-312, 28]])
/** The cross street inside the gate. */
export const CROSS = new Way([[-246, -70], [-246, -30], [-246, 26], [-247, 62], [-248, 100]])
/** The towpath on the north bank, upstream of the bridge. */
export const TOWPATH = new Way([[24, -14], [12, -20], [-6, -25], [-24, -32], [-44, -46], [-62, -68], [-78, -100], [-92, -150]])
/** The lane down to the grain wharf. */
export const WHARF = new Way([[136, -14], [118, 8], [100, 12], [80, 2], [62, -8], [44, -10], [28, -14], [16, -22]])

export type Block = { x: number; z: number; w: number; d: number; turn: number }
/** Buildings and other solid things, filled in while the town is built. */
export function blocked(blocks: readonly Block[], x: number, z: number, r = 0.35): boolean {
  for (const b of blocks) {
    const dx = x - b.x, dz = z - b.z; if (Math.abs(dx) > 16 || Math.abs(dz) > 16) continue
    const c = Math.cos(b.turn), s = Math.sin(b.turn), u = dx * c - dz * s, v = dx * s + dz * c
    if (Math.abs(u) < b.w / 2 + r && Math.abs(v) < b.d / 2 + r) return true
  }
  return false
}
/** Can someone stand here? Not in the river, not off the edge of the picture, not through a railing. */
export function walkable(blocks: readonly Block[], x: number, z: number): boolean {
  if (x < -318 || x > 256 || z > 92 || z < -92) return false
  const b = onBridge(x, z)
  if (Math.abs(b.s) < REACH - 1 && Math.abs(b.t) < WIDE / 2 - 0.35) return true
  if (Math.abs(b.s) < 13 && Math.abs(b.t) < WIDE / 2 + 1) return false
  if (Math.abs(x - MOAT_X) < MOAT + 3) return Math.abs(z - 26) < 3.7
  if (Math.abs(x - GATE_X) < 11) return Math.abs(z - 26) < 2.7
  const r = RIVER.near(x, z)
  if (r.d < halfWidth(r.s) + 2.2) return false
  return !blocked(blocks, x, z)
}
