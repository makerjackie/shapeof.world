import { BANK, footing, GATE_X, halfWidth, MOAT, MOAT_X, onBridge, RIVER, WIDE, type Block } from './land'

/** What the town is made of, as far as feet and the eye care: corners and faces. */
export type Part = { pos: ArrayLike<number>; idx: ArrayLike<number> }
export type Spot = { x: number; z: number }
export type Hit = { x: number; y: number; z: number; far: number; wall: boolean }

// Solid things on a fine grid, heights of roofs on a coarse one.
const X0 = -324, Z0 = -96, FINE = 4, W = 588 * FINE, H = 192 * FINE
const TX = -342, TZ = -192, TW = 636, TH = 344
/** Steps for finding a way: half a metre between points that are tried, a metre between turns. */
const LAT = 2, LW = 588 * LAT, LH = 192 * LAT
/** How steeply the eye is lifted over a roof it comes near, and how far above it stays. */
const SLOPE = 2.4, CLEAR = 0.9

/**
 * Where feet can go and where the eye must not. It is read off the built town
 * itself, so a new stall or table is in the way without anyone listing it.
 */
export class Ground {
  private solid = new Uint8Array(W * H); private tops = new Float32Array(TW * TH).fill(-9); private floors = new Float32Array(TW * TH).fill(NaN); private cushion: Float32Array | null = null; private tried = new Uint8Array(LW * LH)
  private left: Part[]
  constructor(readonly blocks: readonly Block[], parts: readonly Part[]) {
    this.left = [...parts]
    for (const b of blocks) {
      const c = Math.cos(b.turn), s = Math.sin(b.turn), reach = Math.hypot(b.w, b.d) / 2 + 0.3
      for (let i = this.col(b.x - reach); i <= this.col(b.x + reach); i++) for (let j = this.row(b.z - reach); j <= this.row(b.z + reach); j++) {
        const dx = X0 + (i + 0.5) / FINE - b.x, dz = Z0 + (j + 0.5) / FINE - b.z; if (Math.abs(dx * c - dz * s) < b.w / 2 + 0.1 && Math.abs(dx * s + dz * c) < b.d / 2 + 0.1) this.solid[j * W + i] = 1
      }
    }
  }
  private col(x: number) { return Math.min(W - 1, Math.max(0, Math.floor((x - X0) * FINE))) }
  private row(z: number) { return Math.min(H - 1, Math.max(0, Math.floor((z - Z0) * FINE))) }
  private cell(x: number, z: number) { return Math.min(TH - 1, Math.max(0, Math.floor(z - TZ))) * TW + Math.min(TW - 1, Math.max(0, Math.floor(x - TX))) }

  /** Reads one more piece of the town; call it once a frame until it says there is nothing left. */
  read(): boolean {
    const part = this.left.pop(); if (!part) return false
    const { pos: p, idx: t } = part
    for (let i = 0; i < t.length; i += 3) {
      const a = t[i]! * 3, b = t[i + 1]! * 3, c = t[i + 2]! * 3, ax = p[a]!, az = p[a + 2]!, bx = p[b]!, bz = p[b + 2]!, cx = p[c]!, cz = p[c + 2]!, lo = Math.min(p[a + 1]!, p[b + 1]!, p[c + 1]!), hi = Math.max(p[a + 1]!, p[b + 1]!, p[c + 1]!)
      const x0 = Math.min(ax, bx, cx), x1 = Math.max(ax, bx, cx), z0 = Math.min(az, bz, cz), z1 = Math.max(az, bz, cz), wide = Math.max(x1 - x0, z1 - z0)
      // Does the face pass over this square? Small ones are taken as they are.
      const over = (x: number, z: number, r: number) => {
        const e = (px: number, pz: number, qx: number, qz: number) => { const dx = qx - px, dz = qz - pz, l = dx * dx + dz * dz, u = l ? Math.min(1, Math.max(0, ((x - px) * dx + (z - pz) * dz) / l)) : 0; return (x - px - dx * u) ** 2 + (z - pz - dz * u) ** 2 < r * r }
        const s1 = (bx - ax) * (z - az) - (bz - az) * (x - ax), s2 = (cx - bx) * (z - bz) - (cz - bz) * (x - bx), s3 = (ax - cx) * (z - cz) - (az - cz) * (x - cx)
        return (s1 > 0 && s2 > 0 && s3 > 0) || (s1 < 0 && s2 < 0 && s3 < 0) || e(ax, az, bx, bz) || e(bx, bz, cx, cz) || e(cx, cz, ax, az)
      }
      for (let x = Math.floor(x0); x <= x1; x++) for (let z = Math.floor(z0); z <= z1; z++) { const k = this.cell(x, z); if (this.tops[k]! < hi && (wide < 1.5 || over(x + 0.5, z + 0.5, 0.71))) this.tops[k] = hi }
      // Between the knee and the crown of the head it stops a walker; higher up it is a roof, lower down a step.
      const floor = this.floor((x0 + x1) / 2, (z0 + z1) / 2); if (hi < floor + 0.4 || lo > floor + 1.7) continue
      for (let k = this.col(x0); k <= this.col(x1); k++) for (let j = this.row(z0); j <= this.row(z1); j++) if (wide < 0.5 || over(X0 + (k + 0.5) / FINE, Z0 + (j + 0.5) / FINE, 0.18)) this.solid[j * W + k] = 1
    }
    this.cushion = null; this.tried.fill(0); return this.left.length > 0
  }
  /** Height of the ground, kept once worked out. */
  floor(x: number, z: number): number {
    if (x < TX || z < TZ || x >= TX + TW || z >= TZ + TH) return BANK
    const k = this.cell(x, z), f = this.floors[k]!; if (f === f) return f
    return this.floors[k] = footing(Math.floor(x) + 0.5, Math.floor(z) + 0.5)
  }
  /** The highest thing standing here: a roof, an awning, the ground. */
  top(x: number, z: number): number { return Math.max(this.floor(x, z), this.tops[this.cell(x, z)]!) }
  /** Lowest height at which the eye may pass here, rising early so that it glides over a house instead of jumping. */
  over(x: number, z: number): number {
    if (this.left.length) return -9
    if (!this.cushion) {
      const c = this.cushion = this.tops.slice(), side = SLOPE, slant = SLOPE * Math.SQRT2
      for (let j = 1; j < TH; j++) for (let i = 1; i < TW - 1; i++) { const k = j * TW + i; c[k] = Math.max(c[k]!, c[k - 1]! - side, c[k - TW]! - side, c[k - TW - 1]! - slant, c[k - TW + 1]! - slant) }
      for (let j = TH - 2; j >= 0; j--) for (let i = TW - 2; i > 0; i--) { const k = j * TW + i; c[k] = Math.max(c[k]!, c[k + 1]! - side, c[k + TW]! - side, c[k + TW + 1]! - slant, c[k + TW - 1]! - slant) }
    }
    const u = Math.min(TW - 1.001, Math.max(0, x - TX - 0.5)), v = Math.min(TH - 1.001, Math.max(0, z - TZ - 0.5)), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * TW + i, c = this.cushion
    return (c[k]! * (1 - a) + c[k + 1]! * a) * (1 - b) + (c[k + TW]! * (1 - a) + c[k + TW + 1]! * a) * b + CLEAR
  }

  /** Room for one person: dry, inside the picture, and nothing in the way. */
  stand(x: number, z: number): boolean {
    if (x < -318 || x > 256 || z > 92 || z < -92) return false
    const b = onBridge(x, z), s = Math.abs(b.s), t = Math.abs(b.t)
    if (s < 20 && t < WIDE / 2 - 0.35) return this.open(x, z)
    if (s < 19.6 && t < WIDE / 2 + 0.6) return false
    if (Math.abs(x - MOAT_X) < MOAT + 3) return Math.abs(z - 26) < 3.7 && this.open(x, z)
    if (Math.abs(x - GATE_X) < 11) return Math.abs(z - 26) < 2.7
    // Down to the edge of the water, but not into it.
    const r = RIVER.near(x, z); if (r.d < halfWidth(r.s) + 3 && footing(x, z) < 0.45) return false
    return this.open(x, z)
  }
  private open(x: number, z: number): boolean {
    const i = Math.floor((x - X0) * FINE), j = Math.floor((z - Z0) * FINE), s = this.solid
    for (let k = -1; k <= 1; k++) if (s[(j + k) * W + i - 1] || s[(j + k) * W + i] || s[(j + k) * W + i + 1]) return false
    return true
  }
  /** A step or two of open ground all round. */
  roomy(x: number, z: number, r = 1.4): boolean { for (let i = 0; i < 12; i++) { const c = Math.cos(i * Math.PI / 6), s = Math.sin(i * Math.PI / 6); if (!this.stand(x + c * r, z + s * r) || !this.stand(x + c * r / 2, z + s * r / 2)) return false } return true }
  /** How far one can walk straight on, looking along `yaw`. */
  run(x: number, z: number, yaw: number, most: number): number { let d = 0; while (d < most && this.stand(x - Math.sin(yaw) * (d + 0.3), z - Math.cos(yaw) * (d + 0.3))) d += 0.3; return d }
  /** One step; along a wall or a railing it slides instead of stopping, and whoever walks straight at a stall or a sedan chair goes round it. */
  step(at: Spot, dx: number, dz: number): boolean {
    const l = Math.hypot(dx, dz); if (l < 1e-6) return true
    // Someone who is stuck inside something may always leave.
    if (this.stand(at.x + dx, at.z + dz) || !this.stand(at.x, at.z)) { at.x += dx; at.z += dz; return true }
    // Which side does the thing in the way end on, if it ends close by?
    const u = dx / l, v = dz / l; let side = 0, far = 2.6
    for (const s of [1, -1]) for (let d = 0.15; d < far; d += 0.15) { const x = at.x - v * s * d, z = at.z + u * s * d; if (!this.stand(x, z)) break; if ([0.4, 0.8, 1.2].every(q => this.stand(x + u * q, z + v * q))) { far = d; side = s; break } }
    for (const a of [0.35, 0.7, 1.05, 1.35]) for (const s of side ? [side] : [1, -1]) {
      const c = Math.cos(a), n = Math.sin(a) * s, x = at.x + (dx * c - dz * n) * c, z = at.z + (dx * n + dz * c) * c; if (this.stand(x, z)) { at.x = x; at.z = z; return true }
    }
    const x = at.x - v * side * l, z = at.z + u * side * l; if (!side || !this.stand(x, z)) return false; at.x = x; at.z = z; return true
  }
  /** Is this part of the town, and not a yard or a gap between two walls that nobody gets out of? */
  private outside(p: Spot): boolean {
    const i = Math.round((p.x - X0) * LAT), j = Math.round((p.z - Z0) * LAT), seen = new Set([j * LW + i]), left = [[i, j] as const]
    while (left.length) { const [a, b] = left.pop()!; if (seen.size > 900) return true; for (const [c, d] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) { const k = (b + d) * LW + a + c; if (!seen.has(k) && this.free(a + c, b + d)) { seen.add(k); left.push([a + c, b + d]) } } }
    return false
  }
  private free(i: number, j: number): boolean { if (i < 0 || j < 0 || i >= LW || j >= LH) return false; const k = j * LW + i; return (this.tried[k] ||= this.stand(X0 + i / LAT, Z0 + j / LAT) ? 1 : 2) === 1 }
  /** The closest place to stand, looking first towards (dx, dz). `busy` tells which places are taken. */
  near(x: number, z: number, dx = 0, dz = 0, back = 0, busy?: (x: number, z: number) => boolean): Spot | null {
    const ok = (x: number, z: number) => this.stand(x, z) && !busy?.(x, z) && this.outside({ x, z })
    if (dx || dz) for (let s = back; s < back + 14; s += 0.5) if (ok(x + dx * s, z + dz * s)) return { x: x + dx * s, z: z + dz * s }
    for (let r = 0; r < 26; r += 0.5) { const n = Math.max(1, Math.ceil(r * 5)); for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, p = { x: x + Math.cos(a) * r, z: z + Math.sin(a) * r }; if (ok(p.x, p.z)) return p } }
    return null
  }
  clear(a: Spot, b: Spot): boolean { const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.3); for (let i = 1; i <= n; i++) if (!this.stand(a.x + (b.x - a.x) * i / n, a.z + (b.z - a.z) * i / n)) return false; return true }
  /** The way round houses and over the bridge. Ends as near as one can get. */
  path(from: Spot, to: Spot): Spot[] {
    if (this.clear(from, to)) return [to]
    const at = (p: Spot) => [Math.round((p.x - X0) * LAT / 2) * 2, Math.round((p.z - Z0) * LAT / 2) * 2] as const
    const [si, sj] = at(from), [gi, gj] = at(to), start = sj * LW + si, guess = (k: number) => { const a = Math.abs(k % LW - gi), b = Math.abs(Math.floor(k / LW) - gj); return Math.max(a, b) + 0.414 * Math.min(a, b) }
    const cost = new Map([[start, 0]]), back = new Map<number, number>(), done = new Set<number>(), heap: [number, number][] = [[guess(start), start]]; let best = start, close = guess(start)
    const push = (e: [number, number]) => { let i = heap.push(e) - 1; while (i) { const u = i - 1 >> 1; if (heap[u]![0] <= e[0]) break; heap[i] = heap[u]!; i = u } heap[i] = e }
    const pop = () => { const top = heap[0]!, e = heap.pop()!; if (heap.length) { let i = 0; for (;;) { let c = i * 2 + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1]![0] < heap[c]![0]) c++; if (heap[c]![0] >= e[0]) break; heap[i] = heap[c]!; i = c } heap[i] = e } return top[1] }
    while (heap.length && done.size < 14000) {
      const k = pop(); if (done.has(k)) continue; done.add(k); const h = guess(k); if (h < close) { close = h; best = k } if (h < 1) break
      const i = k % LW, j = Math.floor(k / LW)
      for (const [x, z, w] of [[2, 0, 2], [-2, 0, 2], [0, 2, 2], [0, -2, 2], [2, 2, 2.83], [2, -2, 2.83], [-2, 2, 2.83], [-2, -2, 2.83]] as const) {
        if (!this.free(i + x, j + z) || !this.free(i + x / 2, j + z / 2)) continue; const n = (j + z) * LW + i + x, g = cost.get(k)! + w; if (g < (cost.get(n) ?? Infinity)) { cost.set(n, g); back.set(n, k); push([g + guess(n), n]) }
      }
    }
    const line: Spot[] = []; for (let k: number | undefined = best; k !== undefined; k = back.get(k)) line.push({ x: X0 + k % LW / LAT, z: Z0 + Math.floor(k / LW) / LAT }); line.reverse(); if (close < 3) line.push(to)
    // Pull the string tight.
    const way: Spot[] = []; let here = from; for (let i = 0; i < line.length;) { let j = line.length - 1; while (j > i && !this.clear(here, line[j]!)) j--; way.push(here = line[j]!); i = j + 1 }
    return way
  }
  /** Where a line of sight ends. `low` is for someone under the eaves: roofs overhead do not count, only houses do. */
  cast(o: { x: number; y: number; z: number }, d: { x: number; y: number; z: number }, reach: number, low = false): Hit | null {
    let last = 0.4
    const under = (t: number) => { const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t; return low ? y < footing(x, z) || (y < 5.4 && t > 0.8 && this.house(x, z)) : y < this.top(x, z) }
    for (let t = 0.6; t < reach; t += Math.max(0.3, t * 0.012)) {
      if (!under(t)) { last = t; continue }
      let a = last, b = t; for (let i = 0; i < 10; i++) { const m = (a + b) / 2; if (under(m)) b = m; else a = m }
      const x = o.x + d.x * b, y = o.y + d.y * b, z = o.z + d.z * b; return { x, y, z, far: b, wall: y > this.floor(x, z) + 0.3 }
    }
    return null
  }
  private house(x: number, z: number): boolean { return this.blocks.some(b => { if (b.w < 6) return false; const dx = x - b.x, dz = z - b.z, c = Math.cos(b.turn), s = Math.sin(b.turn); return Math.abs(dx * c - dz * s) < b.w / 2 && Math.abs(dx * s + dz * c) < b.d / 2 }) }
}
