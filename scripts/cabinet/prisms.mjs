import { Work, path, relief, tau, turned } from './stock.mjs'
import { grid } from './form.mjs'

export function prism() {
  const g = new Work(2000)
  const b = 0.184,
    h = (12.5 * Math.sqrt(3)) / 2
  const u = 12.5 - Math.sqrt(3) * b
  g.add(
    relief(
      path([
        [-u, -h + b],
        [u, -h + b],
        [0, h - 2 * b],
      ]),
      25,
      b,
      4,
    ),
    160,
  )
  return { crystal: g }
}
export function reflector() {
  const glass = new Work(1543)
  const height = 14.4
  // Intersection of a round aperture with three mutually perpendicular
  // planes. Their normals have a common axial component -1/sqrt(3).
  glass.add(
    turned(
      [
        [19, height - 0.37],
        [18.946, height - 0.22],
        [18.746, height - 0.056],
        [18.554, height],
        [0, height],
      ],
      144,
    ),
    161,
  )
  for (let face = 0; face < 3; face++) {
    const at = (t) => Math.PI / 2 + ((face + t - 0.5) * tau) / 3
    const z = (t) => -height + 19 * Math.SQRT2 * Math.cos(((t - 0.5) * tau) / 3)
    const side = grid(48, 1, (t, v) => {
      const a = at(t)
      return [19 * Math.cos(a), 19 * Math.sin(a), z(t) * (1 - v) + (height - 0.37) * v]
    })
    glass.add(side, 162)
    const plane = grid(48, 1, (t, f) => {
      const a = at(t)
      return [19 * f * Math.cos(a), 19 * f * Math.sin(a), -height + (z(t) + height) * f]
    })
    const first = plane.attributes.normal
    const a = at(0.5)
    for (let i = 0; i < first.count; i++)
      first.setXYZ(i, Math.sqrt(2 / 3) * Math.cos(a), Math.sqrt(2 / 3) * Math.sin(a), -Math.sqrt(1 / 3))
    glass.add(plane, 163)
  }
  return { crystal: glass }
}
