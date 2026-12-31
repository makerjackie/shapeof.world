import { CLASSIC, velocity, type Point, type Rules, type Knob, KNOBS } from './model'

export const SHAPES = ['lorenz', 'rossler', 'chua', 'thomas', 'wang'] as const
export type Shape = typeof SHAPES[number]

// The labels date the papers, not the construction of the physical circuit.
export const examples = {
  lorenz: { year: 1963, h: .005, seed: [-7, -12, 21], speed: .337, warm: 2.4 },
  rossler: { year: 1976, h: .025, seed: [0, -6.78, .02], speed: 2.2, warm: 81 },
  chua: { year: 1985, h: .008, seed: [.1, 0, 0], speed: .92, warm: 25 },
  thomas: { year: 1999, h: .065, seed: [1.1, 1.25, -1.4], speed: 2.85, warm: 112 },
  wang: { year: 2009, h: .04, seed: [1, 1, 1], speed: 2.7, warm: 82 },
} satisfies Record<Shape, { year: number; h: number; seed: Point; speed: number; warm: number }>

// The last room keeps the chosen law. All scales have seven, nine, seven
// detents like the instrument. Their middle detents recover the named example.
const around = (centre: number, step: number, n = 3) =>
  Array.from({ length: 2 * n + 1 }, (_, i) => +(centre + step * (i - n)).toFixed(5))
export const scales: Record<Shape, Record<Knob, number[]>> = {
  lorenz: { sigma: around(10, .8), rho: [24, 25, 26, 27, 28, 32, 36, 40, 44], beta: [2.06, 2.26, 2.46, 8 / 3, 2.86, 3.06, 3.26] },
  rossler: { sigma: around(.2, .01), rho: around(5.7, .44, 4), beta: around(.2, .035) },
  chua: { sigma: around(15.6, .22), rho: around(28, .36, 4), beta: around(-8 / 7, .014).map((n, i) => i === 3 ? -8 / 7 : n) },
  thomas: { sigma: around(.185, .009), rho: around(.185, .006, 4), beta: around(.185, .009) },
  wang: { sigma: around(.2, .014), rho: around(-.01, .002, 4), beta: around(1, .085) },
}

export const letters: Record<Shape, Record<Knob, string>> = {
  lorenz: { sigma: 'σ', rho: 'ρ', beta: 'β' },
  rossler: { sigma: 'a', rho: 'c', beta: 'b' },
  chua: { sigma: 'α', rho: 'β', beta: 'm₀' },
  thomas: { sigma: 'b₁', rho: 'b₂', beta: 'b₃' },
  wang: { sigma: 'a', rho: 'b', beta: 'd' },
}

export function standard(shape: Shape): Rules {
  const { sigma, rho, beta } = scales[shape]
  return shape === 'lorenz' ? CLASSIC : { sigma: sigma[3], rho: rho[4], beta: beta[3] }
}

export function nameWords(shape: Shape, rules: Rules): [number, number] {
  const [a, b, c] = KNOBS.map(k => scales[shape][k].indexOf(rules[k]))
  // A permutation of all 441 settings. No clock or language-dependent seed.
  const i = ((a * 9 + b) * 7 + c) * 103 + SHAPES.indexOf(shape) * 73
  return [Math.floor(i / 21) % 21, i % 21]
}

export function field(shape: Shape, p: Point, rules = standard(shape)): Point {
  const { sigma: a, rho: b, beta: c } = rules
  const [x, y, z] = p
  switch (shape) {
    case 'lorenz': return velocity(p, rules)
    case 'rossler': return [-y - z, x + a * y, c + z * (x - b)]
    case 'chua': {
      const f = -5 / 7 * x + .5 * (c + 5 / 7) * (Math.abs(x + 1) - Math.abs(x - 1))
      return [a * (y - x - f), x - y + z, -b * y]
    }
    case 'thomas': return [Math.sin(y) - a * x, Math.sin(z) - b * y, Math.sin(x) - c * z]
    case 'wang': return [a * x + y * z, b * x - .4 * y - x * z, -c * z - x * y]
  }
}

export function evolve(shape: Shape, p: Point, h = examples[shape].h, rules = standard(shape)): Point {
  const add = ([x, y, z]: Point, dt: number): Point => [p[0] + dt * x, p[1] + dt * y, p[2] + dt * z]
  const a = field(shape, p, rules), b = field(shape, add(a, h / 2), rules)
  const c = field(shape, add(b, h / 2), rules), d = field(shape, add(c, h), rules)
  return add([a[0] + 2 * (b[0] + c[0]) + d[0], a[1] + 2 * (b[1] + c[1]) + d[1], a[2] + 2 * (b[2] + c[2]) + d[2]], h / 6)
}
