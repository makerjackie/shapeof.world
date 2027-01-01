import { Work, pipe } from './stock.mjs'
import { grid, random, egg } from './form.mjs'

export function leaf() {
  const ginkgo = new Work(868)
  const rand = random(1729)
  const tears = [
    [-0.527, 2.43, 0.027],
    [-0.245, 4.6, 0.021],
    [0.037, 12.796, 0.092],
    [0.435, 3.074, 0.024],
    [0.69, 2.73, 0.02],
  ]
  const split = (s) => tears.reduce((d, [a, z, w]) => d + z * Math.exp(-(Math.abs((s - a) / w) ** 1.14)), 0)
  // Two slightly unequal lobes. The small folds are shallow enough
  // to survive pressing, including a curled margin beside the cleft.
  const N = 252,
    M = 14
  const points = Array.from({ length: N + 1 }, (_, i) => {
    const s = (i * 2) / N - 1
    const r =
      35.52 -
      11.21 * Math.abs(s) ** 1.75 -
      split(s) +
      0.63 * Math.sin(s * 19.23) +
      0.31 * Math.cos(s * 43.55) +
      0.25 * Math.sin(s * 86.32) +
      0.38 * Math.cos(s * 9.8) +
      0.289 * s +
      (rand() - 0.5) * 0.62
    return [s, r]
  })
  const at = (i, f) => {
    const [s, r] = points[i]
    const a = s * (0.786 + 0.627 * f) + 0.018 * Math.sin(s * 4.34) * f
    const ripple = 0.216 * Math.sin(s * 48 + f * 1.31) + 0.114 * Math.sin(s * 86.71) + 0.043 * Math.cos(s * 181 + f * 4)
    const d = 0.613 + (r - 0.613) * f
    const x = d * Math.sin(a) * 0.835
    const y = 1.496 + Math.cos(a) * d
    const z = f * (ripple + 0.288 * Math.sin(s * 11.44 + f * 1.431)) + 0.351 * f ** 7 * Math.cos(s * 21.71)
    return [x, y, z]
  }
  const surface = grid(N, M, (u, f, i) => at(i, f))
  const p = surface.attributes.position,
    n = surface.attributes.normal
  const ids = Array.from({ length: p.count }, (_, i) =>
    ginkgo.point(
      p.getX(i),
      p.getY(i),
      p.getZ(i),
      n.getX(i),
      n.getY(i),
      n.getZ(i),
      200 + Math.floor(i / (N + 1)) * 32,
      ((i % (N + 1)) / N) * 16,
    ),
  )
  for (const index of surface.index.array) ginkgo.index.push(ids[index])
  const stem = [
    [0, 2.496, 0],
    [0.2, -2.22, 0.09],
    [0.46, -9.144, 0.19],
    [0.018, -18.45, 0.12],
    [-1.17, -25.612, 0.029],
    [-2.343, -31.24, -0.013],
    [-3.414, -35.11, -0.066],
    [-3.756, -36.13, -0.161],
  ]
  ginkgo.add(pipe(stem, 0.435, 28, 10), 191)
  ginkgo.add(egg(0.572, 0.673, 0.492, 16, 10).rotateZ(-0.29), 191, -3.74, -36.016, -0.147)
  return { ginkgo }
}
