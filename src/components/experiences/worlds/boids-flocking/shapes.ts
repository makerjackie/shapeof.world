/** The outlines of the birds and the reeds, as triangles. A bird is one wingspan wide and flies towards +y. */

export type Shape = { points: Float32Array<ArrayBuffer>; count: number }
type Corner = readonly [x: number, y: number, z: number]

/** Five numbers a corner: x, y, z, 1 on a wing, and how far out the wrist is. */
function bird(wrist: number, lead: readonly (readonly [number, number])[], trail: readonly (readonly [number, number])[], body: readonly (readonly [y: number, half: number])[], tail: readonly Corner[]): Shape {
  const out: number[] = []
  const face = (wing: number, ...corners: Corner[]) => { for (const [x, y, z] of corners) out.push(x, y, z, wing, wrist) }
  for (const side of [-1, 1]) {
    for (let i = 0; i + 1 < lead.length; i++) {
      const a: Corner = [side * lead[i][0], lead[i][1], 0], b: Corner = [side * lead[i + 1][0], lead[i + 1][1], 0]
      const c: Corner = [side * trail[i][0], trail[i][1], 0], d: Corner = [side * trail[i + 1][0], trail[i + 1][1], 0]
      face(1, a, b, c)
      if (d[0] !== b[0] || d[1] !== b[1]) face(1, b, d, c)
    }
  }
  // The body is two flat outlines, one lying and one standing, so it shows from the side as well.
  for (let i = 0; i + 1 < body.length; i++) {
    const [y0, r0] = body[i], [y1, r1] = body[i + 1]
    for (const lying of [true, false]) {
      const at = (y: number, r: number): Corner => lying ? [r, y, 0] : [0, y, r]
      if (r0 > 0) face(0, at(y0, -r0), at(y0, r0), at(y1, r1))
      if (r1 > 0) face(0, at(y0, -r0), at(y1, r1), at(y1, -r1))
    }
  }
  for (let i = 0; i + 2 < tail.length; i++) face(0, tail[0], tail[i + 1], tail[i + 2])
  return { points: new Float32Array(out), count: out.length / 5 }
}

/** A starling: short square tail, pointed three-cornered wings. */
export const STARLING = bird(0.2,
  [[0.02, 0.1], [0.19, 0.145], [0.5, -0.055]],
  [[0.02, -0.075], [0.2, -0.06], [0.5, -0.055]],
  [[0.27, 0], [0.13, 0.05], [-0.1, 0.045], [-0.17, 0.02]],
  [[-0.02, -0.14, 0], [0.02, -0.14, 0], [0.055, -0.27, 0], [-0.055, -0.27, 0]])

/** The same bird for looking at from close by. */
export const STARLING_NEAR = bird(0.19,
  [[0.02, 0.095], [0.1, 0.122], [0.175, 0.15], [0.225, 0.14], [0.33, 0.072], [0.44, -0.024], [0.5, -0.092]],
  [[0.02, -0.075], [0.1, -0.088], [0.18, -0.074], [0.235, -0.068], [0.32, -0.07], [0.41, -0.082], [0.5, -0.092]],
  [[0.315, 0], [0.258, 0.01], [0.238, 0.027], [0.185, 0.035], [0.11, 0.052], [-0.03, 0.05], [-0.13, 0.026], [-0.18, 0.016]],
  [[-0.018, -0.12, 0], [0.018, -0.12, 0], [0.046, -0.272, 0], [0, -0.262, 0], [-0.046, -0.272, 0]])

/** A peregrine: long wings bent at the wrist and drawn to a point, a heavy chest, a long tail. */
export const FALCON = bird(0.2,
  [[0.03, 0.095], [0.1, 0.125], [0.17, 0.158], [0.215, 0.15], [0.3, 0.075], [0.39, -0.03], [0.46, -0.125], [0.5, -0.19]],
  [[0.03, -0.085], [0.1, -0.082], [0.17, -0.062], [0.22, -0.055], [0.29, -0.078], [0.365, -0.118], [0.44, -0.163], [0.5, -0.19]],
  [[0.232, 0], [0.222, 0.018], [0.195, 0.034], [0.165, 0.038], [0.12, 0.054], [0.05, 0.062], [-0.04, 0.05], [-0.12, 0.03], [-0.18, 0.022]],
  [[-0.022, -0.12, 0], [0.022, -0.12, 0], [0.04, -0.3, 0], [0, -0.312, 0], [-0.04, -0.3, 0]])

/** A repeatable stream of numbers from 0 to 1. */
export function dice(seed: number) {
  let s = seed >>> 0
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}

/**
 * Common reed for a picture this wide (in screen heights): tall and thick at both sides, a few low tips in the
 * middle where the water is. Six numbers a corner: x, y, how much it bends, how dark, which reed, spare.
 */
export function reeds(aspect: number, tall: number, low: number): Shape {
  const next = dice(23), out: number[] = [], many = Math.round(110 + aspect * 150)
  const corner = (x: number, y: number, bend: number, dark: number, seed: number) => out.push(x, y, bend, dark, seed, 0)
  /** A strip along a drooping curve, w wide at the foot, drawn out to a point unless it is blunt. */
  const blade = (x: number, y: number, dx: number, dy: number, sag: number, w: number, from: number, to: number, dark: number, seed: number, parts = 5, blunt = false) => {
    const mid = (t: number) => [x + dx * t, y + dy * t - sag * t * t] as const, wide = (t: number) => blunt ? w * (1 - t * 0.45) : w * Math.min(1, 0.45 + t * 2.4) * (1 - t) ** 0.75
    for (let i = 0; i < parts; i++) {
      const t0 = i / parts, t1 = (i + 1) / parts, a = mid(t0), b = mid(t1), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l
      const p = (m: readonly [number, number], t: number, s: number) => corner(m[0] + nx * s * wide(t), m[1] + ny * s * wide(t), from + (to - from) * t, dark, seed)
      p(a, t0, -1); p(a, t0, 1); p(b, t1, 1); p(a, t0, -1); p(b, t1, 1); p(b, t1, -1)
    }
  }
  for (let i = 0; i < many; i++) {
    const back = i < many * 0.4, side = i % 2
    // Most of them stand at the sides; every sixth anywhere.
    const across = i % 6 === 0 ? next() : side ? 1 - next() ** 1.7 * 0.5 : next() ** 1.7 * 0.5, x = across * aspect
    const edge = Math.abs(across - 0.5) * 2, clump = 0.66 + 0.34 * Math.sin(x * 11.3 + 1.2) * Math.sin(x * 4.7 + 0.4)
    const height = (low + (tall - low) * edge ** 3.1 * clump) * (0.5 + next() * 0.62) * (back ? 0.9 : 1), seed = next(), lean = (next() - 0.4) * 0.2 * height, bow = height * 0.05 * next()
    const dark = back ? 0.8 : 1, w = 0.0009 + 0.0007 * next()
    blade(x, -0.02, lean, height + bow, bow, w, 0, 1, dark, seed, 5, true)
    const at = (t: number) => [x + lean * t, -0.02 + (height + bow) * t - bow * t * t] as const
    for (let k = 0, n = 2 + Math.floor(next() * 2.6); k < n; k++) {
      const t = 0.16 + next() * 0.6, way = (k % 2 ? 1 : -1) * (next() < 0.85 ? 1 : -1), long = height * (0.3 + next() * 0.3), [lx, ly] = at(t), droop = next() ** 1.6
      blade(lx, ly, way * long * (0.28 + next() * 0.4), long * (0.85 + droop * 0.5), long * droop * 1.15, 0.0013 + 0.0014 * next(), t, Math.min(1.3, t + 0.4), dark, seed, 6)
    }
    // The plume: a soft one-sided brush that nods away from the wind.
    if (next() < 0.55 && height > low * 0.95) {
      const long = Math.min(0.085, height * 0.27) * (0.75 + next() * 0.45), way = next() < 0.8 ? 1 : -1, hairs = 15
      for (let k = 0; k < hairs; k++) {
        const u = k / (hairs - 1), t = 1 - u * long * 0.8 / height, [tx, ty] = at(t), l = long * (0.3 + 0.34 * Math.sin((0.16 + u * 0.8) * Math.PI)) * (0.8 + next() * 0.4), turn = way * (0.3 + 0.34 * next()) - (k % 3 === 0 ? way * 0.42 : 0)
        blade(tx, ty, turn * l, l * 1.02, l * 0.46, 0.0011 + 0.0007 * next(), t, Math.min(1.25, t + 0.12), dark, seed, 3)
      }
    }
  }
  return { points: new Float32Array(out), count: out.length / 6 }
}
