/** Coordinates on the paper have +y up. See SOURCES.md for the drawing and the periods. */
export type Complex = { re: number; im: number }
export const TAU = 2 * Math.PI
export const RATIO = 6
export const PERIOD = Math.log(RATIO)
export const LENGTH = 6 * PERIOD

export function complexExp(z: Complex): Complex {
  const e = Math.exp(z.re)
  return { re: e * Math.cos(z.im), im: e * Math.sin(z.im) }
}

export function complexLog(z: Complex): Complex {
  return { re: Math.log(Math.hypot(z.re, z.im)), im: Math.atan2(z.im, z.re) }
}

/** One trip around the print must advance a whole number of repeats on the strip. */
export function join(turns: number, ratio = RATIO) {
  const length = Math.log(ratio), slope = turns * length / TAU
  const logScale = length / (1 + slope ** 2)
  return {
    slope,
    tilt: Math.atan(slope),
    contraction: 1 / Math.hypot(1, slope),
    scale: Math.exp(logScale),
    angle: slope * logScale,
  }
}

/** Pull the ink back by α = 1 − ik. The displayed strip itself turns through +atan(k). */
export function inkAt(w: Complex, k: number): Complex {
  return { re: w.re + k * w.im, im: w.im - k * w.re }
}

/**
 * A logarithmic strip curved through 2πa. Translation by −1 before division keeps
 * the rightmost point fixed. At a=0 the removable singularity is the flat strip.
 */
export function bend(w: Complex, a: number): Complex {
  if (a === 0) return w
  const arg = w.im * a
  return {
    re: (Math.expm1(w.re * a) * Math.cos(arg) - 2 * Math.sin(arg / 2) ** 2) / a,
    im: Math.exp(w.re * a) * Math.sin(arg) / a,
  }
}

/** The inverse evaluated by the fragment shader, on the cut branch. */
export function unbend(p: Complex, a: number): Complex {
  if (a === 0) return p
  const x = a * p.re, y = a * p.im
  const re = Math.abs(x) + Math.abs(y) < .3
    ? .5 * Math.log1p(2 * x + x * x + y * y)
    : Math.log(Math.hypot(1 + x, y))
  return { re: re / a, im: Math.atan2(y, 1 + x) / a }
}

/**
 * Leave 3.3% of a turn open to see the slit. The eased drag slows the two
 * fast-moving tips near the cut. Close the slit before extending the corners.
 * These are staging choices. The map at every bend is still B_a.
 */
export function sheetShape(flat: number, mount: number) {
  const a = .967 * (1 - flat) ** 2 * (1 + flat)
  const close = Math.min(1, mount / .4)
  return {
    curve: a + (1 - a) * close,
    square: Math.max(0, (mount - .4) / .6),
  }
}

/** Extrema of the bent rectangle [−LENGTH, 0] × [−π, π]. */
export function outline(a: number) {
  const right = 0
  const left = bend({ re: a < .5 ? -LENGTH : 0, im: Math.PI }, a).re
  const top = bend({ re: 0, im: a < .5 ? Math.PI : Math.PI / (2 * a) }, a).im
  return { center: (left + right) / 2, width: right - left, height: 2 * top }
}

// Keep the arguments fed to the GPU small, even after arbitrarily many pinches.
export function wrap(value: number, span: number) {
  return value - span * Math.round(value / span)
}

export function zoomPhase(logZoom: number, turn: number, slope: number) {
  const p = inkAt({ re: -logZoom, im: -turn }, slope)
  return { re: wrap(p.re, PERIOD), im: wrap(p.im, TAU) }
}
