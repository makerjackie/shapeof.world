/**
 * Shapes with any number of directions, worked out from their coordinates. Nothing here knows about pictures.
 * A cube has 3 directions and a paper world has 2; a hypercube has 4 and our room has 3. The same code does both,
 * so what holds for the drawing on the desk holds for the room.
 */
export type Vec = readonly number[]
/** Rows of a turn: `turn[r][c]`. Column c is where the shape's own direction c points. */
export type Turn = readonly (readonly number[])[]

export const clamp = (x: number, low = 0, high = 1) => Math.min(high, Math.max(low, x))
export const mix = (a: number, b: number, k: number) => a + (b - a) * k
export const ease = (x: number) => { const t = clamp(x); return t * t * (3 - 2 * t) }

export const unturned = (n: number): Turn => Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => (r === c ? 1 : 0)))
/** A turn in the plane of two directions. In four directions there are six such planes. */
export function turnIn(n: number, a: number, b: number, angle: number): Turn {
  const m = unturned(n).map(r => [...r]), c = Math.cos(angle), s = Math.sin(angle)
  m[a][a] = c; m[a][b] = -s; m[b][a] = s; m[b][b] = c; return m
}
export const after = (second: Turn, first: Turn): Turn => second.map(row => first[0].map((_, c) => row.reduce((sum, v, k) => sum + v * first[k][c], 0)))
export const chain = (...turns: Turn[]): Turn => turns.reduce((done, next) => after(next, done))
export const moved = (t: Turn, v: Vec): number[] => t.map(row => row.reduce((sum, x, k) => sum + x * v[k], 0))
/** The turn that takes unit vector `from` to unit vector `to`, leaving everything at right angles to both alone. */
export function swing(from: Vec, to: Vec): Turn {
  const n = from.length, dot = from.reduce((s, x, i) => s + x * to[i], 0)
  return unturned(n).map((row, r) => row.map((x, c) => x - ((from[r] + to[r]) * (from[c] + to[c])) / (1 + dot) + 2 * to[r] * from[c]))
}

/** Corners of a cube with n directions, as signs. Bit k of the index is the sign in direction k. */
export const corners = (n: number): number[][] => Array.from({ length: 1 << n }, (_, i) => Array.from({ length: n }, (_, k) => ((i >> k) & 1 ? 1 : -1)))
export const edges = (n: number): [number, number][] => corners(n).flatMap((_, i) => Array.from({ length: n }, (_, k) => [i, i | (1 << k)] as [number, number]).filter(([a, b]) => a !== b))
/** Flat squares of the cube, each with its corners in order round the outside. */
export function squares(n: number): number[][] {
  const out: number[][] = []
  for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) for (let i = 0; i < 1 << n; i++) if (!((i >> a) & 1) && !((i >> b) & 1)) out.push([i, i | (1 << a), i | (1 << a) | (1 << b), i | (1 << b)])
  return out
}
/** One side of the cube: 6 squares for a cube, 8 cubes for a hypercube. Side 2k is the minus end of direction k. */
export const sideOf = (axis: number, sign: number) => axis * 2 + (sign > 0 ? 1 : 0)

export type Point = { /** Which edge of the full shape this corner of the cut lies on. */ on: string; at: number[] }
export type Face = { side: number; points: Point[] }

/**
 * Cuts a turned cube with n directions where its last coordinate equals `height`, and returns the sides of the cut.
 * n = 3 gives the edges of a polygon on paper; n = 4 gives the faces of a solid in our room.
 * Every corner is named by the edge it sits on, so neighbouring faces share corners exactly and leave no gap.
 */
export function cut(turn: Turn, half: number, height: number): Face[] {
  const n = turn.length, all = corners(n).map(c => moved(turn, c.map(x => x * half)))
  // Exactly through a corner some faces shrink to nothing and have no outside; step past it by a hair.
  if (all.some(c => Math.abs(c[n - 1] - height) < 1e-6 * half)) height += 2e-6 * half
  const above = all.map(c => c[n - 1] >= height), found = new Map<string, Point>()
  const cross = (a: number, b: number): Point => {
    const on = a < b ? `${a}-${b}` : `${b}-${a}`; let p = found.get(on)
    if (!p) { const [u, v] = a < b ? [all[a], all[b]] : [all[b], all[a]], k = (height - u[n - 1]) / (v[n - 1] - u[n - 1]); p = { on, at: u.slice(0, n - 1).map((x, i) => mix(x, v[i], clamp(k))) }; found.set(on, p) }
    return p
  }
  const faces: Face[] = [], flat = squares(n)
  for (let axis = 0; axis < n; axis++) for (const sign of [-1, 1]) {
    const inSide = (i: number) => ((i >> axis) & 1) === (sign > 0 ? 1 : 0)
    // Each square of this side that is crossed gives one straight piece of the outline.
    const pieces = flat.filter(q => q.every(inSide)).map(q => q.map((c, i) => [c, q[(i + 1) % 4]] as const).filter(([a, b]) => above[a] !== above[b]).map(([a, b]) => cross(a, b))).filter(p => p.length === 2)
    if (!pieces.length) continue
    if (n === 3) { faces.push({ side: sideOf(axis, sign), points: pieces[0] }); continue }
    const ring = [pieces[0][0], pieces[0][1]], left = pieces.slice(1)
    while (left.length) {
      const end = ring[ring.length - 1], k = left.findIndex(p => p[0] === end || p[1] === end); if (k < 0) break
      const [next] = left.splice(k, 1), point = next[0] === end ? next[1] : next[0]; if (point === ring[0]) break; ring.push(point)
    }
    // Wind the ring so that it faces outwards.
    const out = turn.slice(0, 3).map(r => r[axis] * sign)
    let area = [0, 0, 0]
    for (let i = 0; i < ring.length; i++) { const a = ring[i].at, b = ring[(i + 1) % ring.length].at; area = [area[0] + a[1] * b[2] - a[2] * b[1], area[1] + a[2] * b[0] - a[0] * b[2], area[2] + a[0] * b[1] - a[1] * b[0]] }
    if (area[0] * out[0] + area[1] * out[1] + area[2] * out[2] < 0) ring.reverse()
    faces.push({ side: sideOf(axis, sign), points: ring })
  }
  return faces
}
/** Faces, edges and corners you can tell apart, leaving out slivers thinner than `least`. */
export function count(faces: readonly Face[], least = 1e-5) {
  const spots: number[][] = [], spot = (p: Point) => { let i = spots.findIndex(s => s.every((x, k) => Math.abs(x - p.at[k]) < least)); if (i < 0) i = spots.push(p.at) - 1; return i }
  const kept = faces.map(f => f.points.map(spot).filter((s, i, a) => s !== a[(i + 1) % a.length])).filter(r => new Set(r).size >= Math.min(3, faces[0]?.points.length ?? 3))
  const used = new Set(kept.flat()), lines = new Set(kept.flatMap(r => r.map((s, i) => { const t = r[(i + 1) % r.length]; return s < t ? `${s}-${t}` : `${t}-${s}` })))
  return { faces: kept.length, edges: lines.size, corners: used.size, sides: kept.map(r => r.length).sort((a, b) => a - b) }
}
/** Highest value of the last coordinate that still touches the shape. */
export const reachOf = (turn: Turn, half: number) => turn[turn.length - 1].reduce((s, x) => s + Math.abs(x), 0) * half
/** Radius left of a ball of any number of directions, cut at this height. */
export const ballCut = (radius: number, height: number) => Math.sqrt(Math.max(0, radius * radius - height * height))

/** A point's shadow, one direction fewer: straight lines from a lamp at `lamp` along the last direction, caught at `screen`. */
export function shadow(v: Vec, lamp: number, screen = 0): { at: number[]; scale: number } {
  const last = v[v.length - 1], scale = (lamp - screen) / (lamp - last)
  return { at: v.slice(0, -1).map(x => x * scale), scale }
}

/**
 * The sides of a cube with n directions, folded up by `angle` from a flat net (0) to a closed shape (a right angle).
 * The middle side stays where it is. Its neighbours each hinge on a shared border, and the last one hangs on the lower neighbour.
 * Returned per side: its corners, in n directions, with the last direction pointing out of the net.
 */
export function folded(n: number, half: number, angle: number): { id: number; corners: number[][] }[] {
  const flat = n - 1, own = corners(flat), c = Math.cos(angle), s = Math.sin(angle)
  // Turn a point about the border at distance half from the middle, in the direction `axis * sign`.
  const hinge = (p: number[], axis: number, sign: number, at: number) => { const out = (p[axis] * sign - at), up = p[flat]; const q = [...p]; q[axis] = sign * (at + out * c - up * s); q[flat] = out * s + up * c; return q }
  const list = [{ id: 0, corners: own.map(o => [...o.map(x => x * half), 0]) }]
  let id = 1
  for (let axis = 0; axis < flat; axis++) for (const sign of [-1, 1]) list.push({ id: id++, corners: own.map(o => hinge([...o.map((x, k) => x * half + (k === axis ? sign * 2 * half : 0)), 0], axis, sign, half)) })
  list.push({ id, corners: own.map(o => hinge(hinge([...o.map((x, k) => x * half + (k === 1 ? -4 * half : 0)), 0], 1, -1, 3 * half), 1, -1, half)) })
  return list
}
