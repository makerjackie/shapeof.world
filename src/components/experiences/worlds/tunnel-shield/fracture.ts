import * as T from 'three'
import { randomSequence } from './load'
import { circle } from './drive'

type Point = T.Vector2
export type Seam = { y: number; z: number; start: number }
const radius = 3.346

// One ballistic arc and one much shorter rebound. No velocity or spin
// survives the second contact. Store times once, not one matrix per frame.
export function flight(height: number, speed: number, loss: number) {
  const down = Math.sqrt(speed * speed + 19.62 * height)
  const hit = (speed + down) / 9.81
  const hop = Math.min(0.427, (2 * down * loss) / 9.81)
  return { hit, hop }
}

// Break the face into islands. Large wedges between loose bruised clusters
// survive longer than the scales near the first punch.
function nuclei(rnd: () => number) {
  const result: Point[] = []
  for (let k = 0; k < 108; k++) {
    const angle = rnd() * circle
    const r = radius * Math.sqrt(rnd())
    const p = new T.Vector2(Math.cos(angle) * r, Math.sin(angle) * r)
    result.push(p)
    const count = k % 3 === 0 ? 3 + Math.floor(6 * rnd()) : 0
    for (let i = 0; i < count; i++) {
      const d = 0.045 + 0.295 * rnd() ** 1.82,
        t = circle * rnd()
      const q = new T.Vector2(p.x + d * Math.cos(t), p.y + d * Math.sin(t))
      if (q.length() < radius) result.push(q)
    }
  }
  return result
}
function cell(seed: Point, seeds: Point[], limit: Point[]) {
  let poly = limit
  // Clip once against the half plane of each neighbouring seed.
  for (const other of seeds) {
    if (other === seed || seed.distanceToSquared(other) > 5.29) continue
    const dx = other.x - seed.x,
      dy = other.y - seed.y
    const mid = ((other.x + seed.x) * dx + (other.y + seed.y) * dy) * 0.5
    const cut: Point[] = []
    let q = poly[poly.length - 1],
      v = q.x * dx + q.y * dy - mid
    for (const p of poly) {
      const u = p.x * dx + p.y * dy - mid
      if (u > 0 !== v > 0) cut.push(q.clone().lerp(p, v / (v - u)))
      if (u <= 0) cut.push(p)
      q = p
      v = u
    }
    poly = cut
  }
  return poly
}

// Every point of an edge is displaced by the same spatial field on *both*
// cells. The lip is irregular but still watertight before the wall opens.
function splinter(poly: Point[]) {
  const edge: Point[] = []
  poly.forEach((p, i) => {
    const q = poly[(i + 1) % poly.length]
    const steps = Math.max(1, Math.ceil(p.distanceTo(q) * 8))
    for (let j = 0; j < steps; j++) {
      const r = p.clone().lerp(q, j / steps)
      const a = r.x * 14.3 + r.y * 4.6,
        b = r.y * 16 - r.x * 3.3
      const k = T.MathUtils.smoothstep(radius - r.length(), 0, 0.084)
      r.x += k * (0.037 * Math.sin(b) + 0.0091 * Math.cos(a * 2.318))
      r.y += k * (0.036 * Math.cos(a) + 0.0096 * Math.sin(b * 2.361))
      edge.push(r)
    }
  })
  return edge
}

export function fracture() {
  const rnd = randomSequence(761)
  const seeds = nuclei(rnd)
  const limit = Array.from(
    { length: 104 },
    (_, i) => new T.Vector2(Math.cos((i * circle) / 104) * radius, Math.sin((i * circle) / 104) * radius),
  )
  const positions: number[] = [],
    centers: number[] = [],
    phases: number[] = [],
    inclines: number[] = [],
    index: number[] = []
  const landings: number[] = [],
    timing: number[] = []
  const seams: Seam[] = []
  const origin = new T.Vector2(0.28, -0.4)
  for (const seed of seeds) {
    const poly = cell(seed, seeds, limit)
    const edge = splinter(poly)
    const c = edge.reduce((sum, p) => sum.add(p), new T.Vector2()).divideScalar(edge.length)
    const size = Math.sqrt(Math.abs(T.ShapeUtils.area(poly)))
    const start = 0.891 + 0.477 * c.distanceTo(origin) + 0.378 * rnd() + c.x * 0.118
    const spin = rnd(),
      shade = rnd()
    const depth = Math.min(0.302, 0.028 + (0.232 + 0.448 * rnd()) * size)
    const x = 0.831 - depth * 0.5
    const speed = 0.3 + spin,
      sideways = (shade - 0.5) * 1.46
    // The two steel rails of the cradle catch fragments above the slab.
    let floor = -4.01 + 0.176 * (1 - spin) + 0.142 * rnd()
    let tilt = 0
    const predict = () => flight(Math.max(0.02, c.x - floor - depth * 0.5 - 0.021), speed, 0.105 + 0.089 * shade)
    const first = predict()
    const dz = c.y + sideways * (first.hit + 0.22 * first.hop)
    const offset = Math.abs(dz) - 1.23
    if (Math.abs(offset) < 0.314) {
      floor = -3.049 + 0.47 * offset
      tilt = -Math.sign(dz) * 0.439
    } else if (Math.abs(Math.abs(dz) - 3.92) < 0.37) floor = -3.417
    const { hit, hop } = predict()
    const travel = hit + 0.22 * hop
    const z = c.y + sideways * travel
    if (tilt) {
      floor += Math.tan(tilt) * (dz - z)
      landings.push(x + travel * (0.494 + 1.84 * spin) + 0.113 * shade, floor + 0.002, z, tilt)
      timing.push(start + hit, hop, size + 0.118)
    }
    const add = (p: Point, axial: number, k = 1) => {
      const id = positions.length / 3
      positions.push(axial, c.x + (p.x - c.x) * k, c.y + (p.y - c.y) * k)
      centers.push(x, c.x, c.y, hop)
      phases.push(start, spin, shade, hit)
      inclines.push(tilt)
      return id
    }
    const face = add(c, 0.843 + 0.016 * rnd()),
      back = add(c, 0.831 - depth)
    const sides = edge.map((p) => {
      seams.push({ y: p.x, z: p.y, start })
      // A coarse fractured edge, a narrow chipped bevel and a tapered
      // underside. A tiny fragment cannot be as thick as a great slab.
      return [
        add(p, 0.845 + 0.014 * rnd(), 0.682 + 0.224 * rnd()),
        add(p, 0.831),
        add(p, 0.831 - depth * (0.27 + 0.25 * rnd()), 0.731 + 0.268 * rnd()),
        add(p, 0.831 - depth * (0.735 + 0.265 * rnd()), 0.39 + 0.477 * rnd()),
      ]
    })
    sides.forEach((a, i) => {
      const b = sides[(i + 1) % sides.length]
      index.push(face, a[0], b[0], back, b[3], a[3])
      for (let k = 0; k < 3; k++) index.push(a[k], a[k + 1], b[k + 1], a[k], b[k + 1], b[k])
    })
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('center', new T.Float32BufferAttribute(centers, 4))
  geometry.setAttribute('phase', new T.Float32BufferAttribute(phases, 4))
  geometry.setAttribute('incline', new T.Float32BufferAttribute(inclines, 1))
  geometry.setIndex(index)
  return { geometry, seams, landings, timing }
}
