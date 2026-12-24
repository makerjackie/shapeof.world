import { describe, expect, it } from 'vitest'
import { ballCut, chain, corners, count, cut, edges, folded, moved, reachOf, shadow, squares, swing, turnIn, unturned, type Face, type Turn } from './space'
import { canReturn, inWall, isInside, slide, type Piece, type Vault } from './reach'

const wild = (seed: number, n: number): Turn => { let t = unturned(n), s = seed; for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) { s = (s * 16807) % 2147483647; t = chain(t, turnIn(n, a, b, (s / 2147483647) * Math.PI * 2)) } return t }
/** Every edge of a closed surface belongs to exactly two faces, once in each sense. */
function closed(faces: Face[]) {
  const seen = new Map<string, number>()
  for (const f of faces) f.points.forEach((p, i) => { const q = f.points[(i + 1) % f.points.length], k = `${p.on}>${q.on}`; seen.set(k, (seen.get(k) ?? 0) + 1) })
  return [...seen].every(([k, times]) => { const [a, b] = k.split('>'); return times === 1 && seen.get(`${b}>${a}`) === 1 })
}
const volume = (faces: Face[]) => faces.reduce((sum, f) => { const a = f.points[0].at; for (let i = 1; i < f.points.length - 1; i++) { const b = f.points[i].at, c = f.points[i + 1].at; sum += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6 } return sum }, 0)
const cornerFirst = (n: number) => swing(Array.from({ length: n }, () => 1 / Math.sqrt(n)), Array.from({ length: n }, (_, k) => (k === n - 1 ? 1 : 0)))

describe('cubes with three and four directions', () => {
  it('have the right number of parts', () => {
    expect([corners(3).length, edges(3).length, squares(3).length]).toEqual([8, 12, 6])
    expect([corners(4).length, edges(4).length, squares(4).length]).toEqual([16, 32, 24])
  })
  it('keep every edge the same length however they turn', () => {
    for (let s = 1; s < 20; s++) { const all = corners(4).map(c => moved(wild(s, 4), c)); for (const [a, b] of edges(4)) expect(Math.hypot(...all[a].map((x, k) => x - all[b][k]))).toBeCloseTo(2, 9) }
  })
  it('swing one direction onto another without bending anything', () => {
    const t = cornerFirst(4); expect(moved(t, [0.5, 0.5, 0.5, 0.5]).map(x => +x.toFixed(9))).toEqual([0, 0, 0, 1])
    for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) expect(t.reduce((s, r) => s + r[a] * r[b], 0)).toBeCloseTo(a === b ? 1 : 0, 9)
  })
})

describe('cuts', () => {
  it('close without a gap at any turn and height', () => {
    for (let s = 1; s < 60; s++) { const t = wild(s, 4), top = reachOf(t, 1); for (let k = -10; k <= 10; k++) { const faces = cut(t, 1, (k / 10.01) * top); expect(faces.length).toBeGreaterThanOrEqual(4); expect(closed(faces)).toBe(true); expect(volume(faces)).toBeGreaterThan(0) } }
  })
  it('stay closed exactly at corners and edges', () => {
    for (const t of [unturned(4), cornerFirst(4), turnIn(4, 0, 3, Math.PI / 4)]) for (const h of [-1, -0.5, 0, 0.5, 1]) { const faces = cut(t, 1, h); if (faces.length) expect(closed(faces)).toBe(true) }
  })
  it('lie at the right height inside the hypercube', () => {
    const t = wild(7, 4), h = 0.37, back = t[0].map((_, c) => t.map(r => r[c]))
    for (const f of cut(t, 1, h)) for (const p of f.points) { const own = moved(back, [...p.at, h]); expect(Math.max(...own.map(Math.abs))).toBeCloseTo(1, 9); expect(own[f.side >> 1]).toBeCloseTo(f.side & 1 ? 1 : -1, 9) }
  })
  it('add up to the whole hypercube', () => {
    const t = wild(3, 4), top = reachOf(t, 1), n = 4000; let sum = 0
    for (let i = 0; i < n; i++) sum += volume(cut(t, 1, ((i + 0.5) / n * 2 - 1) * top)) * (2 * top / n)
    expect(sum).toBeCloseTo(16, 3)
  })
  it('go from a point to a triangle to a hexagon on paper', () => {
    const t = cornerFirst(3), top = reachOf(t, 1); expect(top).toBeCloseTo(Math.sqrt(3), 9)
    expect(cut(t, 1, top * 1.01)).toHaveLength(0); expect(cut(t, 1, top * 0.7)).toHaveLength(3); expect(cut(t, 1, 0)).toHaveLength(6)
  })
  it('go from a tetrahedron to an octahedron in the room', () => {
    const t = cornerFirst(4); expect(reachOf(t, 1)).toBeCloseTo(2, 9)
    expect(count(cut(t, 1, 1.5))).toMatchObject({ faces: 4, edges: 6, corners: 4 })
    expect(count(cut(t, 1, 0.5))).toMatchObject({ faces: 8, corners: 12, sides: [3, 3, 3, 3, 6, 6, 6, 6] })
    expect(count(cut(t, 1, 0))).toMatchObject({ faces: 8, edges: 12, corners: 6 })
  })
  it('stay one and the same cube when it comes in flat', () => {
    for (const h of [-0.99, 0, 0.6]) expect(count(cut(unturned(4), 1, h))).toMatchObject({ faces: 6, edges: 12, corners: 8 })
    expect(cut(unturned(4), 1, 1.01)).toHaveLength(0)
  })
  it('make a ball that grows and shrinks', () => { expect(ballCut(1, 0)).toBe(1); expect(ballCut(1, 0.6)).toBeCloseTo(0.8, 9); expect(ballCut(1, 1.2)).toBe(0) })
})

describe('shadows', () => {
  it('draw a small cube inside a big one, with the near side big', () => {
    const near = shadow([1, 1, 1, 1], 3), far = shadow([1, 1, 1, -1], 3); expect(near.scale).toBeCloseTo(1.5, 9); expect(far.scale).toBeCloseTo(0.75, 9)
  })
  it('swap the two after half a turn', () => {
    const half = turnIn(4, 0, 3, Math.PI), at = (s: number) => shadow(moved(half, [1, 1, 1, s]), 3).scale; expect(at(1)).toBeCloseTo(0.75, 9); expect(at(-1)).toBeCloseTo(1.5, 9)
  })
})

describe('folding', () => {
  const key = (p: number[]) => p.map(x => (Math.abs(x) < 1e-9 ? 0 : x).toFixed(6)).join()
  it('starts flat and ends closed, for the cube and the hypercube', () => {
    for (const n of [3, 4]) {
      const flat = folded(n, 1, 0), shut = folded(n, 1, Math.PI / 2); expect(flat).toHaveLength(2 * n)
      expect(flat.every(s => s.corners.every(p => Math.abs(p[n - 1]) < 1e-9))).toBe(true)
      const spots = new Set(shut.flatMap(s => s.corners.map(key))); expect(spots.size).toBe(1 << n)
      for (const c of corners(n)) expect(spots.has(key([...c.slice(0, n - 1), c[n - 1] + 1]))).toBe(true)
      // Every corner of the closed shape is shared by n sides.
      for (const p of spots) expect(shut.filter(s => s.corners.some(q => key(q) === p))).toHaveLength(n)
    }
  })
  it('bends no side on the way', () => {
    for (const n of [3, 4]) for (const a of [0.3, 0.9, 1.4]) for (const s of folded(n, 1, a)) for (const [i, j] of edges(n - 1)) expect(Math.hypot(...s.corners[i].map((x, k) => x - s.corners[j][k]))).toBeCloseTo(2, 9)
  })
})

describe('the locked box', () => {
  const vault: Vault = { middle: [0, 0], outer: [1, 1], inner: [0.9, 0.9], deep: 0.02 }, duck: Piece = { half: [0.2, 0.2], deep: 0.01 }
  it('stops the duck at the wall as long as it stays level', () => { const r = slide(vault, duck, [0, 0], [3, 0], 0); expect(r.hit).toBe(true); expect(r.at[0]).toBeLessThanOrEqual(0.7 + 1e-6); expect(isInside(vault, r.at)).toBe(true) })
  it('lets it pass once it has left in the extra direction', () => { const r = slide(vault, duck, [0, 0], [3, 0], 0.05); expect(r.hit).toBe(false); expect(r.at[0]).toBeCloseTo(3, 6); expect(canReturn(vault, duck, r.at)).toBe(true) })
  it('does not let it come back inside a wall', () => { expect(inWall(vault, duck, [0.95, 0], 0)).toBe(true); expect(canReturn(vault, duck, [0.95, 0])).toBe(false) })
  it('works the same with one direction more', () => {
    const v: Vault = { middle: [0, 0, 0], outer: [1, 1, 1], inner: [0.9, 0.9, 0.9], deep: 0.02 }, d: Piece = { half: [0.2, 0.2, 0.2], deep: 0.05 }
    expect(slide(v, d, [0, 0, 0], [0, 2, 0], 0.03).hit).toBe(true); expect(slide(v, d, [0, 0, 0], [0, 2, 0], 0.08).hit).toBe(false)
  })
})
