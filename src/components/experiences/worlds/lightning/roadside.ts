import { Batch, SURFACE, tint, type V } from './mesh'
import { roadX } from './trees'
import { random } from './model'

/** A black roadster on its rear stand. The wheels, guard and dynamo lamp
 * catch the sky even when the rest of the bike is in silhouette. */
export function roadside(b: Batch) {
  const { wood, enamel, zinc, grass } = SURFACE
  const black = tint(0x161718),
    steel = tint(0x787770),
    paint = tint(0x274041),
    amber = tint(0xc49458)
  const z = 81.6,
    x = roadX(z) + 3.59
  const at = (u: number, v: number, w = 0): V => [x + u * 1.15 + 0.21 * w, 1.175 * v, z + u * 0.21 - w * 1.15 - v * 0.12]
  const tube = (a: V, c: V, r = 0.024, color = paint, k: typeof enamel | typeof wood | typeof zinc = enamel, n = 6) =>
    b.pole(a, c, r, r, color, k, n)
  const rear = at(0.561, 0.368),
    front = at(-0.561, 0.368),
    crank = at(0.136, 0.318),
    seat = at(0.286, 0.902),
    top = at(-0.333, 0.827),
    fork = at(-0.426, 0.594)
  for (const d of [-1, 1]) {
    const mid = 0.561 * d
    const rim = (a: number, r: number, side = 0) => at(mid + Math.cos(a) * r, 0.368 + Math.sin(a) * r, side)
    for (let i = 0; i < 40; i++) {
      const a = (i * Math.PI) / 20,
        t = a + Math.PI / 20
      tube(rim(a, 0.344), rim(t, 0.344), 0.026, black, wood)
      tube(rim(a, 0.312, -0.006), rim(t, 0.312, -0.006), 0.012, steel)
      if (i % 2 === 0) tube(at(mid, 0.368, 0.032 * (i % 4 ? 1 : -1)), rim(a + 0.11, 0.31), 0.003, steel, zinc, 3)
      if (i < 18) tube(rim(a, 0.384), rim(t, 0.384), 0.015, steel)
    }
    tube(at(mid, 0.368, -0.052), at(mid, 0.368, 0.052), 0.035, steel)
    tube(at(-0.554, 0.368, 0.046 * d), fork, 0.016)
    tube(at(0.558, 0.368, 0.046 * d), crank, 0.013)
    tube(at(0.558, 0.368, 0.046 * d), seat, 0.012)
    tube(at(0.558, 0.368, 0.049 * d), at(0.727, 0.821, 0.062 * d), 0.009, steel)
    tube(at(0.344, 0.821, 0.068 * d), at(0.836, 0.821, 0.068 * d), 0.013, steel)
    tube(at(0.527, 0.354, 0.053 * d), at(0.662, 0.014, 0.193 * d), 0.015, steel)
    tube(at(-0.31, 1.032), at(-0.321, 1.13, 0.281 * d), 0.018, steel)
    tube(at(-0.321, 1.13, 0.281 * d), at(-0.197, 1.122, 0.281 * d), 0.023, black, wood)
    tube(crank, at(0.136 + 0.114 * d, 0.318 + 0.102 * d, -0.085 * d), 0.012, steel)
    tube(
      at(0.136 + 0.114 * d, 0.318 + 0.102 * d, -0.089 * d),
      at(0.134 + 0.114 * d, 0.318 + 0.102 * d, -0.162 * d),
      0.027,
      black,
      wood,
    )
    tube(at(-0.837, 0.848, 0.116 * d), at(-0.518, 0.817, 0.113 * d), 0.011, amber, enamel)
    for (let j = 0; j <= 7; j++) {
      const v = j / 7
      tube(
        at(-0.838 - 0.045 * v, 0.848 + 0.268 * v, 0.113 * d + 0.034 * v * d),
        at(-0.517 + 0.023 * v, 0.818 + 0.289 * v, 0.113 * d + 0.034 * v * d),
        0.007,
        amber,
        wood,
        4,
      )
    }
    for (let j = 0; j < 6; j++) {
      const a = -0.835 + j * 0.063
      tube(at(a, 0.821, 0.114 * d), at(a + (j - 3) * 0.014, 1.1, 0.145 * d), 0.008, amber, enamel, 4)
    }
  }
  tube(crank, seat)
  tube(seat, top, 0.022)
  tube(fork, crank, 0.022)
  tube(fork, at(-0.278, 1.05), 0.021, steel)
  tube(at(0.21, 0.923), at(0.396, 0.945), 0.043, black, wood)
  tube(at(0.824, 0.816), at(0.848, 0.82), 0.033, tint(0xa74925), SURFACE.enamel)
  tube(at(-0.66, 0.784), at(-0.766, 0.791), 0.046, steel)
  for (let j = 0; j < 24; j++) {
    const p = (i: number) =>
      at(0.136 + 0.102 * Math.cos((i * Math.PI) / 12), 0.318 + 0.102 * Math.sin((i * Math.PI) / 12), -0.064)
    tube(p(j), p(j + 1), 0.008, steel)
  }
  tube(at(0.136, 0.422, -0.061), at(0.563, 0.411, -0.061), 0.014)
  tube(at(0.136, 0.218, -0.061), at(0.563, 0.327, -0.061), 0.007)

  // Turned galvanised pail resting on its lip at the other verge.
  const bx = roadX(79.8) - 2.45
  b.lathe(
    bx,
    79.8,
    [
      [0.006, 0.278],
      [0.032, 0.289],
      [0.059, 0.277],
      [0.435, 0.212],
      [0.462, 0.218],
      [0.475, 0.203],
      [0.469, 0],
    ],
    tint(0x797a72),
    enamel,
    24,
  )
  for (const v of [0.069, 0.103, 0.37])
    b.lathe(
      bx,
      79.8,
      [
        [v, 0.282 - v * 0.153],
        [v + 0.016, 0.279 - v * 0.153],
      ],
      steel,
      zinc,
      24,
    )
  b.cable([bx - 0.244, 0.159, 79.83], [bx + 0.241, 0.155, 79.84], 0.138, 0.013, steel)

  // Broad leaves by the camera have a bent midrib and a light-facing fold.
  const rand = random(774)
  for (let i = 0; i < 126; i++) {
    const side = i % 2 ? 1 : -1,
      Z = 73 + rand() * 26,
      X = roadX(Z) + side * (4.25 + rand() ** 1.6 * 19)
    if (side > 0 && Math.abs(Z - z) < 2.4 && X < x + 1.37) continue
    const h = 0.8 + rand() * 1.18
    b.pole([X, 0, Z], [X + 0.11, h, Z], 0.026, 0.016, tint(0x696638), grass, 4)
    for (let j = 0; j < 6; j++) {
      const angle = j * 2.41 + Z,
        dx = Math.cos(angle),
        dz = Math.sin(angle)
      const rise = 0.27 + rand() * 0.48,
        len = 0.62 + rand() * 0.63
      const base = h * (0.16 + 0.114 * j)
      const N: V = [-0.52 * dz, 0.7, 0.52 * dx]
      const c = tint(j % 2 ? 0x536130 : 0x657138, 0.67 + 0.42 * rand())
      for (let row = 0; row <= 6; row++) {
        const f = row / 6,
          w = (0.009 + 0.088 * Math.sin(f * 3.08) ** 0.62) * (1 - 0.16 * f)
        const a = X + dx * len * f,
          y = base + rise * (1.2 * Math.sin(2.48 * f) - 0.96 * f ** 4),
          d = Z + dz * len * f
        const k = b.vertex([a + dz * w, y - 0.024, d - dx * w], N, c, grass, 0, 0.48 + f * 0.51)
        b.vertex([a, y, d], N, c, grass, 0.5, 0.44 + f * 0.42)
        b.vertex([a - dz * w, y - 0.029, d + dx * w], [-N[0], 0.7, -N[2]], c, grass, 1, 0.48 + f * 0.51)
        if (row) {
          b.quad(k - 3, k - 2, k + 1, k)
          b.quad(k - 2, k - 1, k + 2, k + 1)
        }
      }
    }
  }
}
