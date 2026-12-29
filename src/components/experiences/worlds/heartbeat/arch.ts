import * as T from 'three'
import { pointOn, type Circuit } from './circuit'
import type { Pose } from './model'
import { moveRoot } from './vessels'

const { smoothstep, lerp } = T.MathUtils
const vector = () => new T.Vector3()

// Distances belong to the original trip, including old saved positions.
// Begin turning while the cell is still in the ventricle. The same framing
// works when the visitor scrubs in reverse or lands on a paused deep link.
export function archAt({ starts }: Pick<Circuit, 'starts'>, at: number) {
  return smoothstep(at, starts.aorta - 52, starts.aorta + 29)
    * (1 - smoothstep(at, starts.body + 142, starts.body + 222))
}

export function exposeArch({ starts }: Pick<Circuit, 'starts'>, at: number) {
  return smoothstep(at, starts.aorta - 82, starts.aorta - 12)
    * (1 - smoothstep(at, starts.body + 103, starts.body + 165))
}

const still: Pose = { squeeze: 0, kick: 0, inlet: 0, outlet: 0, veins: 0, through: 0, out: 0 }
const squeezed = { ...still, squeeze: 1 }, pushed = { ...still, kick: 1 }

/** Each station travels with the exact two displacement fields of the tracer.
 * Continue a little beyond the scan, into the common root of the body tree. */
export function archStations(c: Circuit) {
  const route = c.heart.routes.left_b
  const stations = []
  const descent = route.length - route.outlet
  for (let i = 0; i < route.at.length; ++i) {
    const d = route.at[i] - route.outlet
    if (d < 6) continue
    const at = route.at[i], p = vector(), s = vector(), k = vector()
    const radius = pointOn(route, at, still, p)
    pointOn(route, at, squeezed, s)
    pointOn(route, at, pushed, k)
    stations.push({ d, p, s: s.sub(p), k: k.sub(p), r: Math.max(8.4, radius) })
  }
  for (let i = 1; i <= 29; ++i) {
    const t = i * .31 / 29, p = c.body.getPointAt(t)
    const s = moveRoot(p.clone(), c.roots.body, t, squeezed).sub(p)
    const k = moveRoot(p.clone(), c.roots.body, t, pushed).sub(p)
    stations.push({ d: descent + t * (c.length - c.starts.body), p, s, k, r: lerp(8.4, 5.4, smoothstep(t, 0, .28)) })
  }
  return stations
}

type Station = ReturnType<typeof archStations>[number]
const facing = new T.Vector3(.81, .10, .59).normalize()

/** A longitudinal window in a hollow wall. The lumen, both rolled edges of
 * the section and the three open branch stumps share the same draw. */
export function archGeometry(c: Circuit) {
  const stations = archStations(c)
  const end = stations.at(-1)!.d
  const positions: number[] = [], normals: number[] = [], motion: number[] = [], pulse: number[] = [], tags: number[] = [], index: number[] = []
  const vertex = (q: Station, p: T.Vector3, n: T.Vector3, tissue: number, u: number) => {
    positions.push(p.x, p.y, p.z)
    normals.push(n.x, n.y, n.z)
    motion.push(q.s.x, q.s.y, q.s.z)
    pulse.push(q.k.x, q.k.y, q.k.z)
    const fade = smoothstep(q.d, 6, 31) * (1 - smoothstep(q.d, end - 20, end))
    tags.push(q.d, tissue, u, fade)
    return positions.length / 3 - 1
  }
  const quad = (a: number, b: number, c: number, d: number) => index.push(a, b, c, c, b, d)
  // The first strips are inside the vessel. The window is fixed to the
  // tissue, so orbiting the model reveals its uncut back.
  const wall = 20, wet = 8
  const rows: number[][] = []
  const sections = stations.map((q, i) => {
    // Derive the frame over a short length of the path. A one-sample
    // tangent would introduce a hard corner at the change of spacing.
    const axis = vector()
    for (let j = Math.max(1, i - 5); j < Math.min(stations.length, i + 7); ++j) {
      const a = stations[j - 1], b = stations[j]
      const weight = 1 - smoothstep(Math.abs((a.d + b.d) * .5 - q.d), 0, 10)
      axis.addScaledVector(b.p.clone().sub(a.p), weight)
    }
    axis.normalize()
    const side = vector().crossVectors(axis, facing).normalize()
    const front = vector().crossVectors(side, axis)
    const close = smoothstep(q.d, end - 39, end)
    const width = lerp(1.50, 1.31, smoothstep(q.d, 55, 121)) * (1 - .68 * close)
    const r = (stations[Math.max(0, i - 1)].r + q.r * 2 + stations[Math.min(i + 1, stations.length - 1)].r) * .25
    const cut = (.78 + .09 * Math.cos(q.d * .073)) * (1 - .92 * close)
    const radial = (a: number) => front.clone().multiplyScalar(Math.cos(a)).addScaledVector(side, Math.sin(a))
    const ring = (a: number) => {
      const n = radial(a)
      const inner = r * (1 + .024 * Math.sin(3 * a + q.d * .061) + .014 * Math.cos(5 * a - q.d * .117))
      return { n, inner, outer: inner + width }
    }
    const row: number[] = []
    const add = (p: T.Vector3, n: T.Vector3, tissue: number, u = 0) => row.push(vertex(q, p, n, tissue, u))
    // Red liquid just below the edges. Its meniscus touches the lining.
    for (let j = 0; j <= wet; ++j) {
      const x = 2 * j / wet - 1, a = x > 0 ? cut : -cut
      const radius = ring(a).inner
      const p = q.p.clone().addScaledVector(side, x * radius * Math.sin(cut))
        .addScaledVector(front, radius * (Math.cos(cut) + .16 * (1 - x * x)))
      add(p, front.clone().addScaledVector(side, .47 * x).normalize(), 0, x)
    }
    for (let j = 0; j <= wall; ++j) {
      const { n, inner } = ring(lerp(cut, 2 * Math.PI - cut, j / wall))
      add(q.p.clone().addScaledVector(n, inner), n.clone().negate(), 1)
    }
    for (const sign of [-1, 1]) {
      const a = cut * sign, { n, inner, outer } = ring(a)
      const edge = radial(a - sign * Math.PI / 2)
      for (const f of [0, .16, .84, 1]) {
        const roll = f === 0 ? -1 : f === 1 ? 1 : 0
        const p = q.p.clone().addScaledVector(n, lerp(inner, outer, f)).addScaledVector(edge, roll ? 0 : .18)
        add(p, edge.clone().addScaledVector(n, roll * 1.2).normalize(), 2, f)
      }
    }
    for (let j = 0; j <= wall; ++j) {
      const { n, outer } = ring(lerp(cut, 2 * Math.PI - cut, j / wall))
      add(q.p.clone().addScaledVector(n, outer), n, 3)
    }
    if (i) {
      const last = rows[i - 1]
      let start = 0
      for (const [count, reverse] of [[wet, 0], [wall, 1], [3, 1], [3, 0], [wall, 0]]) {
        for (let j = start; j < start + count; ++j) {
          if (reverse) quad(last[j + 1], last[j], row[j + 1], row[j])
          else quad(last[j], last[j + 1], row[j], row[j + 1])
        }
        start += count + 1
      }
    }
    rows.push(row)
    return { q, r, axis }
  })

  // Common arch anatomy, in flow order. Only the origins are shown.
  function branch(at: number, direction: T.Vector3, radius: number, length: number) {
    const { q, r, axis } = sections.reduce((best, s) => Math.abs(s.q.d - at) < Math.abs(best.q.d - at) ? s : best)
    const along = direction.normalize()
    const x = vector().crossVectors(axis, along).normalize(), y = vector().crossVectors(along, x)
    const top = vector().crossVectors(facing, axis).normalize()
    const sides = 18, base = q.p.clone().addScaledVector(top, r + .8)
    // Cut the end obliquely to leave an annular edge around the dark lumen.
    let last: number[] = []
    for (const [t, scale, roll, part] of [[0, 1.30, .85, 3], [.18, 1.10, .21, 3], [.54, 1, 0, 3], [.965, 1, 0, 3],
      [1, .97, 1.25, 2], [1, .77, 1.86, 2], [.965, .73, Math.PI, 1], [.47, .75, Math.PI, 1], [0, .78, Math.PI, 1]]) {
      const row = []
      for (let j = 0; j < sides; ++j) {
        const a = j * Math.PI * 2 / sides
        const n = x.clone().multiplyScalar(Math.cos(a)).addScaledVector(y, Math.sin(a))
        const offset = n.clone().multiplyScalar(radius * scale)
        const lip = along.clone().addScaledVector(facing, .53).normalize()
        const p = base.clone().addScaledVector(along, t * (length - .58 * offset.dot(facing)))
          .add(offset).addScaledVector(axis, (t * t - t) * 3)
        // Fit the root to the curved outer surface so it cannot pierce
        // the exposed blood inside the main section.
        if (t < .3) {
          const root = q.p.clone().addScaledVector(axis, offset.dot(axis))
          const ray = p.clone().sub(root)
          p.lerp(ray.setLength(r + .58).add(root), 1 - smoothstep(t, 0, .3))
        }
        row.push(vertex(q, p, n.multiplyScalar(Math.cos(roll)).addScaledVector(t > .9 ? lip : top, Math.sin(roll)).normalize(), part, t))
      }
      if (last.length) for (let j = 0; j < sides; ++j) {
        const k = (j + 1) % sides
        quad(last[j], last[k], row[j], row[k])
      }
      last = row
    }
  }
  branch(62, new T.Vector3(-.69, .91, .16), 5.1, 13.6)
  branch(79, new T.Vector3(.03, 1, .01), 3.6, 11)
  branch(96, new T.Vector3(.37, .95, -.42), 4.1, 12)
  const mesh = new T.BufferGeometry()
  mesh.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  mesh.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
  mesh.setAttribute('aSqueeze', new T.Float32BufferAttribute(motion, 3))
  mesh.setAttribute('aKick', new T.Float32BufferAttribute(pulse, 3))
  mesh.setAttribute('aWall', new T.Float32BufferAttribute(tags, 4))
  mesh.setIndex(index)
  return mesh
}
