/** Small modelling kit for tools/build-ship.mjs: rounded boxes, turned shapes, pipes and curved plates. Metres; z runs from the engines to the nose. */
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k]
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const unit = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
export const TAU = Math.PI * 2

/** What a surface is made of. The number picks a pattern and a shine in the shader; `size` is the width of one tile of that pattern, `bright` a rough reflectance for bounced light. */
export const STUFF = {
  hull: { id: 0, size: 6, bright: .55 }, quilt: { id: 1, size: 4.4, bright: .6 }, foil: { id: 2, size: 1.6, bright: .5 }, metal: { id: 3, size: 2, bright: .4 },
  fins: { id: 4, size: 2, bright: .75 }, dark: { id: 5, size: 2, bright: .08 }, bell: { id: 6, size: 2, bright: .2 }, glass: { id: 7, size: 1, bright: .05 }, lamp: { id: 8, size: 1, bright: .2 }, paint: { id: 9, size: 2, bright: .4 },
}

export class Shape {
  constructor() { this.p = []; this.n = []; this.t = []; this.m = []; this.i = [] }
  get size() { return this.p.length }
  vertex(p, n, uv, stuff, tone) { this.p.push(p); this.n.push(unit(n)); this.t.push([uv[0] / stuff.size, uv[1] / stuff.size]); this.m.push([stuff.id, tone, stuff.bright * tone]); return this.p.length - 1 }
  /** Either winding: the normals say which side is out. */
  face(a, b, c) { if (a === b || b === c || a === c) return; const g = cross(sub(this.p[b], this.p[a]), sub(this.p[c], this.p[a])), l = Math.hypot(...g); if (l < 1e-9) return; const s = add(add(this.n[a], this.n[b]), this.n[c]); if (dot(g, s) >= 0) this.i.push(a, b, c); else this.i.push(a, c, b) }
  quad(a, b, c, d) { this.face(a, b, c); this.face(a, c, d) }
  /** Takes in another shape, moved: `at` its place, `x`, `y`, `z` its axes. */
  put(other, { at = [0, 0, 0], x = [1, 0, 0], y = [0, 1, 0], z = [0, 0, 1] } = {}) {
    const start = this.size, turn = v => [x[0] * v[0] + y[0] * v[1] + z[0] * v[2], x[1] * v[0] + y[1] * v[1] + z[1] * v[2], x[2] * v[0] + y[2] * v[1] + z[2] * v[2]]
    for (let i = 0; i < other.size; i++) { this.p.push(add(turn(other.p[i]), at)); this.n.push(unit(turn(other.n[i]))); this.t.push(other.t[i]); this.m.push(other.m[i]) }
    for (const i of other.i) this.i.push(i + start)
    return this
  }
}

/** A box with chamfered edges that catch the light. `step`: longest side of a facet, so that shadows can fall across it. */
export function box(w, h, d, stuff, tone = 1, { bevel = Math.min(w, h, d) * .12, step = 1.2 } = {}) {
  const s = new Shape(), half = [w / 2, h / 2, d / 2], inner = half.map(v => v - bevel), n = inner.map(v => Math.max(1, Math.round(2 * v / step))), ids = {}
  const at = (axis, sign, k) => ids[`${axis}${sign}${k.join()}`]
  for (let a = 0; a < 3; a++) for (const sign of [-1, 1]) {
    const u = (a + 1) % 3, v = (a + 2) % 3
    for (let i = 0; i <= n[u]; i++) for (let j = 0; j <= n[v]; j++) {
      const p = [0, 0, 0], normal = [0, 0, 0], key = [0, 0, 0]; p[a] = sign * half[a]; p[u] = -inner[u] + 2 * inner[u] * i / n[u]; p[v] = -inner[v] + 2 * inner[v] * j / n[v]; normal[a] = sign; key[u] = i; key[v] = j
      ids[`${a}${sign}${key.join()}`] = s.vertex(p, normal, [p[u], p[v]], stuff, tone)
    }
    for (let i = 0; i < n[u]; i++) for (let j = 0; j < n[v]; j++) { const k = (di, dj) => { const key = [0, 0, 0]; key[u] = i + di; key[v] = j + dj; return at(a, sign, key) }; s.quad(k(0, 0), k(1, 0), k(1, 1), k(0, 1)) }
  }
  for (let c = 0; c < 3; c++) { const a = (c + 1) % 3, b = (c + 2) % 3
    for (const sa of [-1, 1]) for (const sb of [-1, 1]) for (let k = 0; k < n[c]; k++) {
      const on = (axis, sign, other, otherSign, kk) => { const key = [0, 0, 0]; key[other] = otherSign > 0 ? n[other] : 0; key[c] = kk; return at(axis, sign, key) }
      s.quad(on(a, sa, b, sb, k), on(a, sa, b, sb, k + 1), on(b, sb, a, sa, k + 1), on(b, sb, a, sa, k)) } }
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) { const e = [sx > 0 ? n[0] : 0, sy > 0 ? n[1] : 0, sz > 0 ? n[2] : 0]; s.face(at(0, sx, [0, e[1], e[2]]), at(1, sy, [e[0], 0, e[2]]), at(2, sz, [e[0], e[1], 0])) }
  return s
}

/** Turned on a lathe round z. `outline`: [z, r] pairs; the side to the right of the way along it is out. */
export function lathe(outline, stuff, tone = 1, { sides = 32, from = 0, to = TAU, sharp = 32, step = 2, phase = 0 } = {}) {
  const s = new Shape(), pts = [outline[0]]
  for (let i = 1; i < outline.length; i++) { const a = outline[i - 1], b = outline[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(l / step)); for (let k = 1; k <= n; k++) pts.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]) }
  const seg = pts.slice(1).map((b, i) => { const a = pts[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return { n: [-(b[1] - a[1]) / l, (b[0] - a[0]) / l], l } })
  const near = (i, j) => seg[i] && seg[j] && seg[i].n[0] * seg[j].n[0] + seg[i].n[1] * seg[j].n[1] > Math.cos(sharp * Math.PI / 180), mean = (i, j) => [seg[i].n[0] + seg[j].n[0], seg[i].n[1] + seg[j].n[1]]
  const wide = Math.max(...pts.map(p => p[1])), turns = Math.max(1, Math.round(TAU * wide / stuff.size)) * stuff.size / TAU
  const ring = (p, n, v) => Array.from({ length: sides + 1 }, (_, k) => { const a = from + (to - from) * k / sides + phase; return s.vertex([p[1] * Math.cos(a), p[1] * Math.sin(a), p[0]], [n[1] * Math.cos(a), n[1] * Math.sin(a), n[0]], [(a - phase) * turns, v], stuff, tone) })
  let v = 0, last = null
  seg.forEach((g, i) => {
    const a = last && near(i - 1, i) ? last : ring(pts[i], near(i - 1, i) ? mean(i - 1, i) : g.n, v), b = ring(pts[i + 1], near(i, i + 1) ? mean(i, i + 1) : g.n, v += g.l)
    for (let k = 0; k < sides; k++) s.quad(a[k], a[k + 1], b[k + 1], b[k])
    last = b
  })
  return s
}
export const ball = (r, stuff, tone, { sides = 32, rings = 16, squash = 1 } = {}) => lathe(Array.from({ length: rings + 1 }, (_, i) => { const a = Math.PI * i / rings; return [-Math.cos(a) * r * squash, Math.max(1e-4, Math.sin(a) * r)] }), stuff, tone, { sides, step: 99, sharp: 60 })
export const hoop = (R, r, stuff, tone, { sides = 40, round = 8 } = {}) => lathe(Array.from({ length: round + 1 }, (_, i) => { const a = -TAU * i / round - Math.PI / 2; return [Math.cos(a) * r, R + Math.sin(a) * r] }), stuff, tone, { sides, step: 99, sharp: 70 })

/** A pipe through the given points. */
export function pipe(points, r, stuff, tone = 1, { sides = 8, closed = false, ends = false, step = 2.5 } = {}) {
  const s = new Shape(), pts = []
  points.forEach((p, i) => { if (i) { const a = points[i - 1], l = Math.hypot(...sub(p, a)), n = Math.max(1, Math.ceil(l / step)); for (let k = 1; k <= n; k++) pts.push(add(a, mul(sub(p, a), k / n))) } else pts.push(p) })
  const way = pts.map((p, i) => unit(sub(pts[Math.min(pts.length - 1, i + 1)], pts[Math.max(0, i - 1)])))
  let x = unit(cross(Math.abs(way[0][1]) < .9 ? [0, 1, 0] : [1, 0, 0], way[0])), v = 0
  const rings = pts.map((p, i) => {
    x = unit(sub(x, mul(way[i], dot(x, way[i])))); const y = cross(way[i], x)
    // a mitre keeps the pipe round in the bends
    if (i) v += Math.hypot(...sub(p, pts[i - 1]))
    return Array.from({ length: sides + 1 }, (_, k) => { const a = TAU * k / sides, n = add(mul(x, Math.cos(a)), mul(y, Math.sin(a))); return s.vertex(add(p, mul(n, r)), n, [k / sides * stuff.size * .5, v], stuff, tone) })
  })
  for (let i = 1; i < rings.length; i++) for (let k = 0; k < sides; k++) s.quad(rings[i - 1][k], rings[i - 1][k + 1], rings[i][k + 1], rings[i][k])
  if (ends) for (const [i, sign] of [[0, -1], [pts.length - 1, 1]]) { const n = mul(way[i], sign), c = s.vertex(pts[i], n, [0, 0], stuff, tone), edge = rings[i].map(k => s.vertex(s.p[k], n, [0, 0], stuff, tone)); for (let k = 0; k < sides; k++) s.face(c, edge[k], edge[k + 1]) }
  return s
}

/** A plate lying on a cylinder, raised by `rise`, with rounded edges. */
export function plate(r, z0, z1, a0, a1, rise, stuff, tone = 1, { step = 1, edge = .05, r1 = r } = {}) {
  const s = new Shape(), na = Math.max(2, Math.ceil((a1 - a0) * r / .8)), nz = Math.max(1, Math.ceil((z1 - z0) / step)), rad = z => r + (r1 - r) * (z - z0) / (z1 - z0), lean = -(r1 - r) / (z1 - z0)
  const top = [], turn = Math.max(1, Math.round(TAU * r / stuff.size)) * stuff.size / TAU, off = (tone * 97.3 % 1) * stuff.size * 4
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= na; i++) { const a = a0 + (a1 - a0) * i / na, z = z0 + (z1 - z0) * j / nz, R = rad(z) + rise; top.push(s.vertex([Math.cos(a) * R, Math.sin(a) * R, z], [Math.cos(a), Math.sin(a), lean], [a * turn + off, z + off], stuff, tone)) }
  const id = (i, j) => top[j * (na + 1) + i], low = (i, j, da, dz) => { const a = a0 + (a1 - a0) * i / na + da * edge / r, z = z0 + (z1 - z0) * j / nz + dz * edge, R = rad(z) - .02, t = [-Math.sin(a) * da, Math.cos(a) * da, dz]; return s.vertex([Math.cos(a) * R, Math.sin(a) * R, z], add(t, mul([Math.cos(a), Math.sin(a), 0], .35)), [a * turn + off, z + off], stuff, tone * .8) }
  for (let j = 0; j < nz; j++) for (let i = 0; i < na; i++) s.quad(id(i, j), id(i + 1, j), id(i + 1, j + 1), id(i, j + 1))
  const rim = (list, da, dz) => { const lows = list.map(([i, j]) => low(i, j, da, dz)); for (let k = 1; k < list.length; k++) s.quad(id(...list[k - 1]), id(...list[k]), lows[k], lows[k - 1]) }
  rim(Array.from({ length: na + 1 }, (_, i) => [i, 0]), 0, -1); rim(Array.from({ length: na + 1 }, (_, i) => [i, nz]), 0, 1); rim(Array.from({ length: nz + 1 }, (_, j) => [0, j]), -1, 0); rim(Array.from({ length: nz + 1 }, (_, j) => [na, j]), 1, 0)
  return s
}

/** Stands something on a cylinder: its z points out, its y along the ship. */
export const standing = (r, a, z, spin = 0) => { const out = [Math.cos(a), Math.sin(a), 0], round = [-Math.sin(a), Math.cos(a), 0], c = Math.cos(spin), s = Math.sin(spin), along = [0, 0, 1]; return { at: [out[0] * r, out[1] * r, z], x: add(mul(round, c), mul(along, -s)), y: add(mul(along, c), mul(round, s)), z: out } }
export const random = seed => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
