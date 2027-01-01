import { Work, samples, tau, pipe, bead, block, roundPlate, path, relief } from './stock.mjs'
import { grid, ovalBand, egg } from './form.mjs'

// Two forgings turn on the same shouldered screw at y = 4.8.
// The narrow facet behind each cutting edge is ground on the *outside*.
export const pivot = 4.8
export function scissors() {
  const parts = { left: new Work(570), right: new Work(570), screw: new Work(570) }
  const a = parts.screw.add.bind(parts.screw)
  for (const s of [-1, 1]) {
    const arm = s < 0 ? parts.left : parts.right
    const add = (g, k, x = 0, y = 0, z = 0) => {
      if (s > 0) g.rotateY(Math.PI)
      arm.add(g, k, -s * x, y, -s * z)
    }
    // An oval bow with two reeded beads and worn feather punches.
    const band = (g, k) => add(g.rotateZ(-0.207), k, -10.6, -32.081)
    band(ovalBand(9.21, 11.58, 2.86, 3.29, 0.85), 100)
    for (const face of [1, -1]) {
      for (const r of [9.93, 8.47]) band(ovalBand(r, r + 2.37, 0.186, 0.17, 0.073).translate(0, 0, face * 1.625), 101)
      for (let i = 0; i < 32; i++) {
        const t = ((i + 0.103) * tau) / 32
        band(
          egg(0.147, 0.435, 0.082, 7, 4)
            .rotateZ(0.47 + t)
            .translate(9.18 * Math.cos(t), 11.55 * Math.sin(t), 1.641 * face),
          102,
        )
      }
    }
    // Hand-filed shanks taper into the hinge. Positive and negative
    // faces step down gradually where the two halves nest together.
    const shank = path([
      [-9.1, -20.89],
      [-6.34, -16],
      [-4.56, -10.4],
      [-3.28, -3.1],
      [-2.8, 2.1],
      [-3.05, 4.71],
      [-2.79, 6],
      [-1.11, 7.41],
      [1.34, 7.56],
      [2.75, 5.96],
      [3, 4.15],
      [1.7, 0.8],
      [0.23, -2.8],
      [-1.23, -9.2],
      [-2.4, -15.9],
      [-2, -20.2],
      [-0.7, -21.8],
      [-1.85, -23.55],
      [-5.67, -21.79],
    ])
    const shaft = relief(shank, 1.47, 0.288, 3)
    const p = shaft.attributes.position
    for (let i = 0; i < p.count; i++) {
      const k = Math.min(1, Math.max(0, (-p.getY(i) - 5) / 12))
      p.setZ(i, (p.getZ(i) + 0.748) * (1 - k * 0.31) + k * (p.getZ(i) - 0.747))
    }
    add(shaft, 100)
    add(egg(1.78, 1.19, 1.03, 24, 12), 100, -1.89, -22.8, 0.08)
    add(egg(1.15, 0.86, 0.86, 18, 10), 102, -1.01, -22.8, 0.08)
    for (const j of [-1, 1]) {
      add(
        pipe(
          [
            [-6.61, -20.61, 1.19 * j + 0.33],
            [-3.93, -14, 1.18 * j + 0.38],
            [-2.66, -8, 1.36 * j + 0.16],
            [-1.77, -0.76, 0.712 * j + 0.736],
          ],
          0.116,
          18,
          6,
        ),
        101,
      )
      add(
        pipe(
          [
            [-2.16, -20.5, 1.27 * j + 0.25],
            [-3.76, -17.07, 1.15 * j + 0.4],
            [-3.05, -12.85, 1.1 * j + 0.41],
          ],
          0.147,
          13,
          6,
        ),
        102,
      )
    }
    // Closed blades with a real spine, hollow grind and narrow bevel.
    const blade = [
      [-0.053, 0.007],
      [-0.016, 0.19],
      [-0.136, 0.35],
      [-0.55, 0.722],
      [-0.83, 0.801],
      [-0.948, 0.803],
      [-0.996, 0.69],
      [-1, 0.096],
      [-0.92, 0.018],
    ]
    for (let j = 0; j < blade.length; j++) {
      const edge = grid(1, 18, (t, f) => {
        const [u, z] = blade[(j + t) % blade.length]
        const k = 0.028 + 0.972 * (1 - f ** 1.421) ** 0.83
        const span = 4.07 * k - 1.033 * Math.exp(-f * 19)
        return [-u * span, 5.39 + f * 39.61, 0.009 + z * (0.062 + 1.692 * k)]
      })
      add(edge, j < 3 ? 104 : j === 5 ? 106 : 103)
    }
    add(roundPlate(3.44, 1.4, 0.35), 103, 0, pivot, 0.731)
    add(bead(2.67, 0.172, 42), 101, 0, pivot, 1.469)
  }
  a(roundPlate(1.57, 3.24, 0.17), 103, 0, pivot, 0)
  a(roundPlate(2.13, 0.521, 0.15, 48), 100, 0, pivot, -1.6)
  a(roundPlate(2.36, 0.49, 0.14, 48), 101, 0, pivot, 1.65)
  a(roundPlate(1.91, 0.54, 0.176, 48), 103, 0, pivot, 1.906)
  a(block(3.68, 0.351, 0.045, 0.021, 1).rotateZ(0.43), 105, 0, pivot, 2.177)
  return parts
}
