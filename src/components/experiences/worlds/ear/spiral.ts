import { Vector3 } from 'three'
import { clamp, ease, LENGTH, mix, SECTIONS, TAU, TURNS } from './model'

/** Viewed from the apex, a right cochlea turns counterclockwise going in.
 * Sample the taper in *arc length*. A fixed angle is much shorter towards the apex. */
function path() {
  const points: Vector3[] = [],
    arc = [0],
    turns = TAU * TURNS
  for (let j = 0; j <= 4096; j++) {
    const t = j / 4096,
      r = 0.52 + 3.52 * (1 - t) ** 1.32,
      a = turns * t - Math.PI / 2
    const p = new Vector3(r * Math.cos(a), r * Math.sin(a), 2.72 * t)
    if (j) arc.push(arc[j - 1] + p.distanceTo(points[j - 1]))
    points.push(p)
  }
  // The shelf below the partition joins neighbouring turns along the same
  // azimuth. The fourth channel stores the arc fraction one turn further in.
  const connections: number[] = []
  let i = 1
  const samples = Array.from({ length: SECTIONS + 1 }, (_, j) => {
    const target = (arc.at(-1)! * j) / SECTIONS
    while (arc[i] < target) i++
    const fraction = (target - arc[i - 1]) / (arc[i] - arc[i - 1])
    const next = i - 1 + fraction + 4096 / TURNS
    const k = Math.floor(next)
    connections.push(next >= 4096 ? 1 + (next - 4096) / 4096 : mix(arc[k], arc[k + 1], next - k) / arc[4096])
    return points[i - 1].clone().lerp(points[i], fraction)
  })
  let previous = 0
  return samples.slice(1).map((p, j) => {
    const dir = p.clone().sub(samples[j]).normalize()
    let angle = Math.atan2(dir.y, dir.x)
    while (angle < previous - Math.PI) angle += TAU
    previous = angle
    return { angle, pitch: Math.asin(dir.z), connection: connections[j] }
  })
}

const curve = path()
export const ROW = 4 * (SECTIONS + 1)

/** Integrate a unit tangent rather than interpolating a spiral with a line.
 * The unwound part stays put and the coiled end rolls along it. Every segment
 * has the same length at every pose, including during a reversal. */
export function unwind(data: Float32Array, opened: number) {
  const u = clamp(opened),
    a = u * SECTIONS
  const begin = curve[Math.min(SECTIONS - 1, Math.floor(a))]
  const end = curve[Math.min(SECTIONS - 1, Math.ceil(a))]
  const turn = mix(begin.angle, end.angle, a % 1) * ease(u * 12)
  const p = new Vector3(),
    tangent = new Vector3(),
    side = new Vector3(),
    up = new Vector3()
  const min = new Vector3(Infinity, Infinity, Infinity),
    max = min.clone().negate()
  for (let j = 0; j <= SECTIONS; j++) {
    const q = curve[Math.min(j, SECTIONS - 1)],
      t = Math.max(q.angle - turn, 0)
    const phi = q.pitch * ease(t * 2) * (1 - u ** 6)
    tangent.set(Math.cos(t) * Math.cos(phi), Math.sin(t) * Math.cos(phi), Math.sin(phi))
    side.set(-Math.sin(t), Math.cos(t), 0)
    up.crossVectors(tangent, side)
    p.toArray(data, j * 4)
    data[j * 4 + 3] = q.connection
    side.toArray(data, j * 4 + ROW)
    up.toArray(data, j * 4 + ROW * 2)
    min.min(p)
    max.max(p)
    p.addScaledVector(tangent, LENGTH / SECTIONS)
  }
  const origin = min.clone().lerp(max, 0.5)
  for (let j = 0; j <= SECTIONS; j++) {
    data[4 * j] -= origin.x
    data[4 * j + 1] -= origin.y
    data[4 * j + 2] -= origin.z
  }
  return max.sub(min)
}
