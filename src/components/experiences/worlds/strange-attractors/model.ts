/** Lorenz (1963), eqs. 25–27. Coordinates and integration time are dimensionless. */
export type Point = [number, number, number]
export type Rules = { sigma: number; rho: number; beta: number }
export const CLASSIC: Rules = { sigma: 10, rho: 28, beta: 8 / 3 }
export const STEP = .005
export const FINE_STEP = .00125
export const integrationStep = (rules: Rules) => rules.rho > 50 ? FINE_STEP : STEP
export type Side = 'left' | 'right'
export type Knob = keyof Rules

// Indexed settings, not a linear scale. The last few teeth straddle the
// intermittency transition studied by Manneville & Pomeau (1980).
export const DIALS: Record<Knob, readonly number[]> = {
  sigma: [6, 8, 9, 10, 11, 12, 14],
  rho: [.2, 12, 28, 160, 165, 166, 166.1, 167, 170],
  beta: [1.5, 2, 2.5, 8 / 3, 3, 3.5, 4],
}
export const KNOBS = ['sigma', 'rho', 'beta'] as const

export function turn(rules: Rules, key: Knob, index: number, scale = DIALS): Rules {
  const stops = scale[key]
  return { ...rules, [key]: stops[Math.max(0, Math.min(stops.length - 1, Math.round(index)))] }
}

export function velocity([x, y, z]: Point, { sigma, rho, beta }: Rules): Point {
  return [sigma * (y - x), x * (rho - z) - y, x * y - beta * z]
}

function offset(p: Point, v: Point, h: number): Point {
  return [p[0] + h * v[0], p[1] + h * v[1], p[2] + h * v[2]]
}

/** Double-precision reference. The float implementation runs per particle in flow.ts. */
export function rk4(p: Point, rules = CLASSIC, h = integrationStep(rules)): Point {
  const a = velocity(p, rules)
  const b = velocity(offset(p, a, h / 2), rules)
  const c = velocity(offset(p, b, h / 2), rules)
  const d = velocity(offset(p, c, h), rules)
  return [
    p[0] + h / 6 * (a[0] + 2 * (b[0] + c[0]) + d[0]),
    p[1] + h / 6 * (a[1] + 2 * (b[1] + c[1]) + d[1]),
    p[2] + h / 6 * (a[2] + 2 * (b[2] + c[2]) + d[2]),
  ]
}

// Lorenz's Table 2. The sign of x at each local z maximum records a circuit.
// Merely counting sign changes would make the answers alternate forever.
export function crest(before: Point, after: Point, rules = CLASSIC): Side | null {
  const rising = before[0] * before[1] - rules.beta * before[2]
  const now = after[0] * after[1] - rules.beta * after[2]
  return rising > 0 && now <= 0 ? (after[0] < 0 ? 'left' : 'right') : null
}

export type Score = { hits: number; tries: number; prediction: Side | null; result: Side | null }
export const emptyScore: Score = { hits: 0, tries: 0, prediction: null, result: null }

export function settle(score: Score, wing: Side): Score {
  if (!score.prediction) return score
  return {
    tries: score.tries + 1,
    hits: score.hits + Number(wing === score.prediction),
    result: wing,
    prediction: null,
  }
}

export const HISTORY = 3400
export const ORIGIN: Point = [-7, -12, 21]

/** A circular history of a single particle. Nothing here describes a future point. */
export class Grain {
  p: Point = ORIGIN
  readonly history = new Float32Array(HISTORY * 4)
  private segment = 0
  head = 0
  length = 0

  constructor() {
    // Integrate through the initial transient before exposing the last 17 time units.
    for (let i = 0; i < HISTORY + 1558; i++) this.step()
  }

  place(point: Point) {
    this.p = point
    // Keep the old exposure faintly visible, without drawing any invented
    // connection across a lift. While the pointer is down only its tip moves.
    if (this.length === 1) this.head = (this.head + HISTORY - 1) % HISTORY
    else this.segment++
    this.length = 0
    this.record()
  }

  step() {
    const old = this.p
    this.p = rk4(old)
    this.record()
    return crest(old, this.p)
  }

  private record() {
    this.history.set(this.p, this.head * 4)
    this.history[this.head * 4 + 3] = this.segment
    this.head = (this.head + 1) % HISTORY
    this.length = Math.min(HISTORY, this.length + 1)
  }
}
