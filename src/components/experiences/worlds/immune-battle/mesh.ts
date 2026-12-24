/** Small tools for building surfaces in code. */
import { BufferAttribute, BufferGeometry, IcosahedronGeometry, Vector3 } from 'three'
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

/** Points spread evenly over a ball. */
export function spread(count: number, random?: () => number) {
  return Array.from({ length: count }, (_, i) => {
    const y = 1 - 2 * (i + 0.5) / count, turn = i * Math.PI * (3 - Math.sqrt(5)) + (random ? (random() - 0.5) * 0.5 : 0), r = Math.sqrt(1 - y * y)
    return new Vector3(Math.cos(turn) * r, y, Math.sin(turn) * r)
  })
}

export function ball(detail: number) {
  const made = new IcosahedronGeometry(1, detail)
  made.deleteAttribute('uv'); made.deleteAttribute('normal')
  return mergeVertices(made, 1e-4)
}

export type Grid = { size: [number, number, number]; low: [number, number, number]; step: number; field: Float32Array }
/** The skin where the field crosses zero, positive inside: surface nets, one corner in each box it passes through. */
export function skin({ size: [nx, ny, nz], low, step, field }: Grid) {
  const sheet = nx * ny, box = new Int32Array(field.length).fill(-1), points: number[] = [], index: number[] = []
  const corner = Array.from({ length: 8 }, (_, a) => (a & 1) + (a >> 1 & 1) * nx + (a >> 2) * sheet)
  for (let z = 0; z < nz - 1; z++) for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
    const at = x + y * nx + z * sheet
    let inside = 0
    for (let a = 0; a < 8; a++) if (field[at + corner[a]!]! > 0) inside |= 1 << a
    if (inside === 0 || inside === 255) continue
    let sx = 0, sy = 0, sz = 0, cuts = 0
    for (let a = 0; a < 8; a++) for (let k = 0; k < 3; k++) {
      if (a >> k & 1) continue
      const b = a | 1 << k
      if ((inside >> a & 1) === (inside >> b & 1)) continue
      const fa = field[at + corner[a]!]!, fb = field[at + corner[b]!]!, t = fa / (fa - fb)
      sx += (a & 1) + (k === 0 ? t : 0); sy += (a >> 1 & 1) + (k === 1 ? t : 0); sz += (a >> 2) + (k === 2 ? t : 0); cuts++
    }
    box[at] = points.length / 3
    points.push(low[0] + (x + sx / cuts) * step, low[1] + (y + sy / cuts) * step, low[2] + (z + sz / cuts) * step)
  }
  const ahead = [1, nx, sheet], u = [nx, sheet, 1], v = [sheet, 1, nx]
  for (let z = 1; z < nz - 1; z++) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) {
    const at = x + y * nx + z * sheet, a = field[at]! > 0
    for (let k = 0; k < 3; k++) {
      if (a === field[at + ahead[k]!]! > 0) continue
      const q0 = box[at]!, q1 = box[at - u[k]!]!, q2 = box[at - u[k]! - v[k]!]!, q3 = box[at - v[k]!]!
      if (a) index.push(q0, q1, q2, q0, q2, q3)
      else index.push(q0, q3, q2, q0, q2, q1)
    }
  }
  const made = new BufferGeometry()
  made.setAttribute('position', new BufferAttribute(new Float32Array(points), 3))
  made.setIndex(points.length / 3 > 65535 ? new BufferAttribute(new Uint32Array(index), 1) : new BufferAttribute(new Uint16Array(index), 1))
  made.computeVertexNormals()
  return made
}
