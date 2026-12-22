/**
 * The Rainbow Bridge as numbers. Nothing here draws.
 *
 * No bridge of this kind survives from Song Bianjing. Span, rise and width are
 * read off the painting by modern bridge historians (see SOURCE.md); everything
 * else follows from the geometry.
 */
export const SPAN = 18.5
export const RISE = 4.5
export const WIDTH = 9
/** Rows of timbers across the deck: 11 in three pieces, 10 in four. */
export const RIBS = 21
/** Timber, metres. The crossbeam fills exactly the room the curve leaves between two rows. */
export const RIB = { wide: 0.38, high: 0.3 }
export const RADIUS = (SPAN * SPAN / 4 + RISE * RISE) / (2 * RISE)
const HALF = Math.asin(SPAN / 2 / RADIUS)

export type P = { x: number; y: number }
/** A point of the curve; t runs from -1 at the south bank to 1 at the north. */
export const onArch = (t: number): P => ({ x: RADIUS * Math.sin(t * HALF), y: RADIUS * Math.cos(t * HALF) - RADIUS + RISE })
/** Joints of the row in three pieces and of the row in four. */
export const THREE = [-1, -1 / 3, 1 / 3, 1].map(onArch)
export const FOUR = [-1, -2 / 3, 0, 2 / 3, 1].map(onArch)
const far = (a: P, b: P) => Math.hypot(a.x - b.x, a.y - b.y)
export const LONG = far(THREE[0]!, THREE[1]!)
export const SHORT = far(FOUR[0]!, FOUR[1]!)
/** How far a joint of one row stands above the middle of the timber passing below it. */
export const LIFT = RADIUS * (1 - Math.cos(HALF / 3))
export const BEAM = LIFT - RIB.high

/**
 * The five crossbeams, south to north. Each carries a joint of one row and lies
 * on the middle of a timber of the other row.
 */
export type Seat = { joint: ['three' | 'four', number]; bar: ['three' | 'four', number] }
export const SEATS: readonly Seat[] = [
  { joint: ['four', 1], bar: ['three', 0] },
  { joint: ['three', 1], bar: ['four', 1] },
  { joint: ['four', 2], bar: ['three', 1] },
  { joint: ['three', 2], bar: ['four', 2] },
  { joint: ['four', 3], bar: ['three', 2] },
]

export type Rows = { three: boolean; four: boolean; beams: readonly boolean[] }
export const ALL: Rows = { three: true, four: true, beams: [true, true, true, true, true] }
export type Body = { three: P[]; four: P[]; old: { three: P[]; four: P[] }; fallen: boolean; t: number }
export const standing = (): Body => {
  const copy = (list: P[]) => list.map(p => ({ ...p }))
  return { three: copy(THREE), four: copy(FOUR), old: { three: copy(THREE), four: copy(FOUR) }, fallen: false, t: 0 }
}

const WATER = -3.4
/**
 * Lets go of the bridge and works out what happens. Timbers keep their length,
 * the feet stay on the banks, joints turn freely (they are only lashed) and a
 * joint cannot sink through a timber where a crossbeam lies between the two.
 * `nudge` is a passer-by: a small push to one side.
 */
export function step(body: Body, rows: Rows, dt: number, nudge = 0.02): void {
  body.t += dt
  for (const row of ['three', 'four'] as const) {
    if (!rows[row]) continue
    const now = body[row], old = body.old[row]
    for (let i = 1; i < now.length - 1; i++) {
      const p = now[i]!, o = old[i]!, wet = p.y < WATER + 0.3
      const drag = wet ? 0.86 : 0.999
      const x = p.x + (p.x - o.x) * drag + (body.t < 0.5 ? nudge * dt : 0)
      const y = p.y + (p.y - o.y) * drag - 9.81 * dt * dt * (wet ? 0.05 : 1)
      o.x = p.x; o.y = p.y; p.x = x; p.y = Math.max(WATER, y)
    }
  }
  for (let pass = 0; pass < 80; pass++) {
    for (const row of ['three', 'four'] as const) {
      if (!rows[row]) continue
      const at = body[row], rest = row === 'three' ? THREE : FOUR
      for (let i = 0; i < at.length - 1; i++) {
        const a = at[i]!, b = at[i + 1]!, want = far(rest[i]!, rest[i + 1]!), is = far(a, b) || 1e-6
        const wa = i === 0 ? 0 : 1, wb = i + 1 === at.length - 1 ? 0 : 1, k = (is - want) / is / (wa + wb || 1)
        a.x += (b.x - a.x) * k * wa; a.y += (b.y - a.y) * k * wa
        b.x -= (b.x - a.x) * k * wb; b.y -= (b.y - a.y) * k * wb
      }
    }
    if (rows.three && rows.four) SEATS.forEach((seat, i) => { if (rows.beams[i]) rest(body, seat) })
  }
  const low = Math.min(rows.three ? Math.min(body.three[1]!.y, body.three[2]!.y) : 9, rows.four ? Math.min(body.four[1]!.y, body.four[2]!.y, body.four[3]!.y) : 9)
  if (low < 0.5) body.fallen = true
}
function rest(body: Body, { joint, bar }: Seat) {
  const j = body[joint[0]][joint[1]]!, list = body[bar[0]], a = list[bar[1]]!, b = list[bar[1] + 1]!
  const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len
  const along = Math.min(1, Math.max(0, ((j.x - a.x) * dx + (j.y - a.y) * dy) / (len * len)))
  const gap = (j.x - a.x) * nx + (j.y - a.y) * ny - LIFT
  if (gap >= 0) return
  const wa = bar[1] === 0 ? 0 : 1 - along, wb = bar[1] + 1 === list.length - 1 ? 0 : along, k = gap / (1 + wa * wa + wb * wb)
  j.x -= nx * k; j.y -= ny * k
  a.x += nx * k * wa; a.y += ny * k * wa; b.x += nx * k * wb; b.y += ny * k * wb
}
/** Runs the drop to its end; true if the bridge is still there after `seconds`. */
export function holds(rows: Rows, seconds = 6, nudge = 0.02): boolean {
  const body = standing()
  for (let t = 0; t < seconds; t += 1 / 60) { step(body, rows, 1 / 60, nudge); if (body.fallen) return false }
  return true
}

/**
 * How far the finished bridge gives under a crowd: a plane frame solved directly.
 * One row of three and one of four share the load of two rows out of 21. Every
 * timber bends and shortens; its ends turn freely; the crossbeams are stiff.
 */
const E = 10e9 // Pa, fir or pine along the grain
const AREA = RIB.wide * RIB.high
const INERTIA = RIB.wide * RIB.high ** 3 / 12
export type Give = { three: P[]; threeMid: P[]; four: P[]; fourMid: P[]; crown: number; stress: number }
export function give(people: number, kilos = 65, share: readonly number[] = [1, 1, 1, 1, 1]): Give {
  const bars: { row: 'three' | 'four'; i: number }[] = [...[0, 1, 2].map(i => ({ row: 'three' as const, i })), ...[0, 1, 2, 3].map(i => ({ row: 'four' as const, i }))]
  // Unknowns: x and y of each joint and of the middle of each bar, then three turns for each bar.
  const joint = (row: 'three' | 'four', i: number) => row === 'three' ? i : 4 + i, middle = (b: number) => 9 + b
  const moves = 16, n = moves * 2 + bars.length * 3, K = Array.from({ length: n }, () => new Float64Array(n)), f = new Float64Array(n)
  const place = [...THREE, ...FOUR, ...bars.map(({ row, i }) => { const r = row === 'three' ? THREE : FOUR; return { x: (r[i]!.x + r[i + 1]!.x) / 2, y: (r[i]!.y + r[i + 1]!.y) / 2 } })]
  const ends: { b: number; from: number; to: number; turnA: number; turnB: number }[] = []
  bars.forEach(({ row, i }, b) => {
    const t = moves * 2 + b * 3
    ends.push({ b, from: joint(row, i), to: middle(b), turnA: t, turnB: t + 1 }, { b, from: middle(b), to: joint(row, i + 1), turnA: t + 1, turnB: t + 2 })
  })
  const local = (e: (typeof ends)[number]) => {
    const p = place[e.from]!, q = place[e.to]!, L = far(p, q), c = (q.x - p.x) / L, s = (q.y - p.y) / L
    const a = E * AREA / L, k = E * INERTIA / L ** 3, d = [e.from * 2, e.from * 2 + 1, e.turnA, e.to * 2, e.to * 2 + 1, e.turnB]
    const M = [[a, 0, 0, -a, 0, 0], [0, 12 * k, 6 * k * L, 0, -12 * k, 6 * k * L], [0, 6 * k * L, 4 * k * L * L, 0, -6 * k * L, 2 * k * L * L], [-a, 0, 0, a, 0, 0], [0, -12 * k, -6 * k * L, 0, 12 * k, -6 * k * L], [0, 6 * k * L, 2 * k * L * L, 0, -6 * k * L, 4 * k * L * L]]
    const R = [[c, s, 0, 0, 0, 0], [-s, c, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0], [0, 0, 0, c, s, 0], [0, 0, 0, -s, c, 0], [0, 0, 0, 0, 0, 1]]
    return { M, R, d, L }
  }
  for (const e of ends) {
    const { M, R, d } = local(e)
    for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) { let v = 0; for (let k = 0; k < 6; k++) for (let l = 0; l < 6; l++) v += R[k]![i]! * M[k]![l]! * R[l]![j]!; K[d[i]!]![d[j]!]! += v }
  }
  const stiff = 4e8, each = people * kilos * 9.81 / (RIBS / 2) / share.reduce((a, b) => a + b, 0)
  SEATS.forEach(({ joint: [row, i], bar: [other, b] }, at) => {
    const j = joint(row, i), m = middle(other === 'three' ? b : 3 + b), p = place[j]!, q = place[m]!, L = far(p, q), dir = [(p.x - q.x) / L, (p.y - q.y) / L]
    const d = [j * 2, j * 2 + 1, m * 2, m * 2 + 1], v = [dir[0]!, dir[1]!, -dir[0]!, -dir[1]!]
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) K[d[r]!]![d[c]!]! += stiff * v[r]! * v[c]!
    f[j * 2 + 1]! -= each * share[at]!
  })
  for (const foot of [0, 3, 4, 8]) for (const d of [foot * 2, foot * 2 + 1]) { K[d]!.fill(0); for (const row of K) row[d] = 0; K[d]![d] = 1; f[d] = 0 }
  const u = solve(K, f), move = (i: number): P => ({ x: u[i * 2]!, y: u[i * 2 + 1]! })
  let stress = 0
  for (const e of ends) {
    const { M, R, d } = local(e), v = d.map(i => u[i]!), w = R.map(r => r.reduce((s, c, k) => s + c * v[k]!, 0)), q = M.map(r => r.reduce((s, c, k) => s + c * w[k]!, 0))
    stress = Math.max(stress, Math.abs(q[0]!) / AREA + Math.max(Math.abs(q[2]!), Math.abs(q[5]!)) * RIB.high / 2 / INERTIA)
  }
  return { three: [0, 1, 2, 3].map(move), four: [4, 5, 6, 7, 8].map(move), threeMid: [9, 10, 11].map(move), fourMid: [12, 13, 14, 15].map(move), crown: -move(6).y, stress }
}
function solve(A: Float64Array[], b: Float64Array): Float64Array {
  const n = b.length
  for (let i = 0; i < n; i++) {
    let p = i; for (let r = i + 1; r < n; r++) if (Math.abs(A[r]![i]!) > Math.abs(A[p]![i]!)) p = r
    ;[A[i], A[p]] = [A[p]!, A[i]!]; const t = b[i]!; b[i] = b[p]!; b[p] = t
    for (let r = i + 1; r < n; r++) { const m = A[r]![i]! / A[i]![i]!; if (!m) continue; for (let c = i; c < n; c++) A[r]![c]! -= m * A[i]![c]!; b[r]! -= m * b[i]! }
  }
  for (let i = n - 1; i >= 0; i--) { for (let c = i + 1; c < n; c++) b[i]! -= A[i]![c]! * b[c]!; b[i]! /= A[i]![i]! }
  return b
}
