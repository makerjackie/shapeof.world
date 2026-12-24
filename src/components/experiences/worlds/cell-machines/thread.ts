/** Threads: many thin tubes in one piece, and beads that travel along them. */
import * as T from 'three'

export type Line = { points: T.Vector3[]; thick: number; tone: number }
/** A row of points as smooth as wanted, evenly spaced. */
export function even(points: T.Vector3[], n: number) { return new T.CatmullRomCurve3(points, false, 'centripetal').getSpacedPoints(n) }
export function tubes(lines: Line[], sides = 6) {
  let n = 0, f = 0; for (const { points } of lines) { n += points.length * sides; f += (points.length - 1) * sides * 6 }
  const at = new Float32Array(n * 3), out = new Float32Array(n * 3), marks = new Uint8Array(n * 4), index = new Uint32Array(f), way = new T.Vector3(), up = new T.Vector3(), side = new T.Vector3(); let v = 0, i = 0
  for (const { points, thick, tone } of lines) {
    up.set(0.31, 0.83, 0.46); const base = v
    points.forEach((p, k) => {
      way.subVectors(points[Math.min(points.length - 1, k + 1)], points[Math.max(0, k - 1)]).normalize(); up.addScaledVector(way, -up.dot(way)).normalize(); side.crossVectors(way, up); const end = Math.min(1, Math.min(k + 0.6, points.length - 0.4 - k) / 1.4)
      for (let s = 0; s < sides; s++, v++) { const a = s / sides * Math.PI * 2, c = Math.cos(a), d = Math.sin(a), nx = up.x * c + side.x * d, ny = up.y * c + side.y * d, nz = up.z * c + side.z * d; out.set([nx, ny, nz], v * 3); at.set([p.x + nx * thick * end, p.y + ny * thick * end, p.z + nz * thick * end], v * 3); marks.set([255, tone, 0, 0], v * 4) }
    })
    for (let k = 0; k < points.length - 1; k++) for (let s = 0; s < sides; s++) { const a = base + k * sides + s, b = base + k * sides + (s + 1) % sides; index.set([a, b, a + sides, b, b + sides, a + sides], i); i += 6 }
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(at, 3)); g.setAttribute('normal', new T.BufferAttribute(out, 3)); g.setAttribute('aMark', new T.BufferAttribute(marks, 4)); g.setIndex(new T.BufferAttribute(index, 1)); return g
}
/** A plain ball with the marks every material here expects. */
export function ball(detail: number) { const g = new T.IcosahedronGeometry(1, detail), n = g.getAttribute('position').count, marks = new Uint8Array(n * 4); for (let i = 0; i < n; i++) marks[i * 4] = 255; g.deleteAttribute('uv'); g.setAttribute('aMark', new T.BufferAttribute(marks, 4)); return g }
/** The same shape many times: `iSpot` is place and size, `iHue` colour and one number of its own. */
export function many(shape: T.BufferGeometry, count: number) {
  const g = new T.InstancedBufferGeometry(); g.index = shape.index; for (const key of Object.keys(shape.attributes)) g.setAttribute(key, shape.getAttribute(key))
  const spot = new T.InstancedBufferAttribute(new Float32Array(count * 4), 4), hue = new T.InstancedBufferAttribute(new Float32Array(count * 4), 4); g.setAttribute('iSpot', spot); g.setAttribute('iHue', hue); g.instanceCount = count; return { g, spot, hue }
}
