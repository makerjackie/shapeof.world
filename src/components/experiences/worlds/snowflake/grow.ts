/**
 * Grows a snow crystal cell by cell: the two-dimensional rule of Gravner & Griffeath, "Modeling snow crystal growth II",
 * Physica D 237 (2008) 385. Each cell of a honeycomb holds ice, a wet film or vapour; vapour spreads, freezes to the edge,
 * and an edge cell joins the crystal once it has gathered enough. How much is enough depends on its frozen neighbours.
 *
 * The six arms meet the same weather, so one twelfth of the crystal is worked out and the rest is its mirror image.
 */
export type Air = {
  /** Vapour far away. */
  rho: number
  /** Ice a flat edge or a tip needs before it grows by a cell; a corner between them needs 1. */
  beta: number
  alpha: number
  theta: number
  /** Share of the vapour that freezes at once. */
  kappa: number
  /** Share of the wet film, and of new ice, that goes back to vapour. */
  mu: number
  gamma: number
}

/** Cells are numbered outward ring by ring; ring r of the wedge holds j = 0 .. r/2 with i = r - j. */
export const ringStart = (r: number) => { const h = r >> 1; return r & 1 ? (h + 1) * (h + 1) : h * (h + 1) }
export const cellAt = (i: number, j: number) => ringStart(i + j) + j

const nets = new Map<number, Int32Array>()
/** The six neighbours of every cell, folded back into the wedge. */
function net(radius: number) {
  const ready = nets.get(radius); if (ready) return ready
  const out = new Int32Array(ringStart(radius + 1) * 6)
  const fold = (i: number, j: number): number => {
    for (;;) {
      if (j < 0) { i += j; j = -j } else if (i < 0) { j += i; i = -i } else if (j > i) { const k = i; i = j; j = k } else return cellAt(i, j)
    }
  }
  for (let r = 0; r <= radius; r++) for (let j = 0; j <= r >> 1; j++) {
    const i = r - j; let k = cellAt(i, j) * 6
    out[k++] = fold(i + 1, j); out[k++] = fold(i - 1, j); out[k++] = fold(i, j + 1); out[k++] = fold(i, j - 1); out[k++] = fold(i + 1, j - 1); out[k] = fold(i - 1, j + 1)
  }
  nets.set(radius, out); return out
}

export class Crystal {
  readonly cells: number
  /** Ice in each cell; it stays as it was when the cell joined, so it is also the thickness. */
  readonly ice: Float32Array
  /** The moment each cell joined, or Infinity. */
  readonly born: Float32Array
  /** Farthest frozen cell along an arm. */
  tip = 0
  steps = 0
  private near: Int32Array
  private state: Uint8Array
  private touch: Uint8Array
  private film: Float32Array
  private vapour: Float32Array
  private next: Float32Array
  private free: Int32Array
  private frees = 0
  private stale = 0
  private edge = 0
  private rho = 0

  /** `radius` in cells. `margin` is how far beyond the tips the air is stirred, as it is around a falling crystal. */
  constructor(readonly radius: number, readonly margin = 70, seed = 2) {
    this.near = net(radius + 1); const n = this.cells = ringStart(radius + 1), all = ringStart(radius + 2)
    this.ice = new Float32Array(n); this.born = new Float32Array(n).fill(Infinity); this.film = new Float32Array(n)
    this.vapour = new Float32Array(all); this.next = new Float32Array(all); this.state = new Uint8Array(all); this.touch = new Uint8Array(all); this.free = new Int32Array(n)
    for (let k = 0; k < ringStart(seed + 1); k++) this.join(k, 0, 1)
  }
  get full() { return this.tip >= this.radius - 2 }

  private join(cell: number, now: number, ice: number) {
    this.state[cell] = 2; this.ice[cell] = ice; this.film[cell] = 0; this.vapour[cell] = 0; this.next[cell] = 0; this.born[cell] = now
    for (let k = cell * 6, e = k + 6; k < e; k++) { const y = this.near[k]; if (this.state[y] === 0) this.state[y] = 1 }
    // Folding can reach the same neighbour twice, so the count is taken from the other side.
    for (let k = cell * 6, e = k + 6; k < e; k++) { const y = this.near[k]; if (this.state[y] === 1 && y < this.cells) { let t = 0; for (let m = y * 6, f = m + 6; m < f; m++) if (this.state[this.near[m]] === 2) t++; this.touch[y] = t } }
    const ring = Math.floor(Math.sqrt(4 * cell + 1)) - 1; if (cell === ringStart(ring) || cell === ringStart(ring + 1)) this.tip = Math.max(this.tip, cell === ringStart(ring) ? ring : ring + 1)
  }

  /** Adds a cell outside the rule, for the part of the growth that is worked out elsewhere. */
  freeze(cell: number, now: number, ice: number) { if (this.state[cell] !== 2) { this.join(cell, now, ice); this.joined?.push(cell) } }
  /** Collects the numbers of the cells that join, when set. */
  joined: number[] | null = null

  /** One step of the rule. `now` is written on the cells that join. */
  step(air: Air, now: number) {
    const { near, state, touch, film, ice, free, cells } = this, reach = Math.min(this.radius, this.tip + this.margin)
    if (air.rho !== this.rho) {
      // New air all around: what is already near the crystal thins or thickens with it.
      const k = this.rho > 0 ? air.rho / this.rho : 0; if (k > 0) for (let x = 0; x < ringStart(this.edge + 1); x++) this.vapour[x] *= k
      this.rho = air.rho
    }
    if (reach > this.edge || this.steps === 0) {
      for (let x = this.steps === 0 ? 0 : ringStart(this.edge + 1); x < ringStart(reach + 1); x++) if (state[x] !== 2) this.vapour[x] = air.rho
      this.edge = reach; this.stale = 0
    }
    for (let x = ringStart(reach + 1); x < ringStart(reach + 2); x++) { this.vapour[x] = air.rho; this.next[x] = air.rho }
    if (this.stale-- <= 0) { let m = 0; const e = ringStart(reach + 1); for (let x = 0; x < e; x++) if (state[x] !== 2) free[m++] = x; this.frees = m; this.stale = 40 }
    const d = this.vapour, o = this.next, m = this.frees, { alpha, beta, theta, kappa, mu, gamma } = air, keep = 1 - kappa
    for (let q = 0; q < m; q++) {
      const x = free[q], s = state[x]; let k = x * 6
      if (s === 0) o[x] = (d[x] + d[near[k]] + d[near[k + 1]] + d[near[k + 2]] + d[near[k + 3]] + d[near[k + 4]] + d[near[k + 5]]) / 7
      else if (s === 1) {
        const own = d[x]; let sum = own
        for (const e = k + 6; k < e; k++) { const y = near[k]; sum += state[y] === 2 ? own : d[y] }
        sum /= 7; film[x] += keep * sum; ice[x] += kappa * sum; o[x] = 0
      }
    }
    const joins: number[] = []
    for (let q = 0; q < m; q++) {
      const x = free[q]; if (state[x] !== 1 || x >= cells) continue
      const t = touch[x], b = film[x]; let yes = t >= 4 || (t <= 2 ? b >= beta : b >= 1)
      if (!yes && t === 3 && b >= alpha) { let sum = o[x]; for (let k = x * 6, e = k + 6; k < e; k++) { const y = near[k]; if (state[y] !== 2) sum += o[y] } yes = sum < theta }
      if (yes) joins.push(x)
      else { o[x] += mu * b + gamma * ice[x]; film[x] = (1 - mu) * b; ice[x] *= 1 - gamma }
    }
    this.vapour = o; this.next = d
    for (const x of joins) { this.join(x, now, ice[x] + film[x]); this.joined?.push(x) }
    this.steps++
  }
}
