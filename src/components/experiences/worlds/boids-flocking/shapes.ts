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
  [[0.02, 0.095], [0.09, 0.118], [0.16, 0.148], [0.21, 0.146], [0.29, 0.1], [0.38, 0.03], [0.455, -0.04], [0.5, -0.092]],
  [[0.02, -0.075], [0.09, -0.088], [0.16, -0.078], [0.21, -0.07], [0.28, -0.068], [0.355, -0.074], [0.43, -0.086], [0.5, -0.092]],
  [[0.315, 0], [0.262, 0.009], [0.245, 0.024], [0.215, 0.031], [0.18, 0.034], [0.12, 0.05], [0.04, 0.056], [-0.05, 0.046], [-0.13, 0.026], [-0.18, 0.016]],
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
 * Common reed for a picture this wide (in screen heights): tall at both sides, low in the middle where the
 * buttons are. Six numbers a corner: x, y, how much it bends, how dark, which reed, spare.
 */
export function reeds(aspect: number, tall: number, low: number): Shape {
  const next = dice(19), out: number[] = [], many = Math.round(150 + aspect * 190)
  const corner = (x: number, y: number, bend: number, dark: number, seed: number) => out.push(x, y, bend, dark, seed, 0)
  /** A strip along a curve, w wide at the foot, pointed at the end. */
  const blade = (x: number, y: number, dx: number, dy: number, sag: number, w: number, from: number, to: number, dark: number, seed: number, blunt = 0) => {
    const parts = 5, mid = (t: number) => [x + dx * t, y + dy * t - sag * t * t] as const
    const wide = (t: number) => w * (blunt || Math.sin(Math.min(1, t * 1.15 + 0.32) * Math.PI) ** 0.7 * (t < 0.6 ? 1 : (1 - t) / 0.4))
    for (let i = 0; i < parts; i++) {
      const t0 = i / parts, t1 = (i + 1) / parts, a = mid(t0), b = mid(t1), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l
      const p = (m: readonly [number, number], t: number, s: number) => corner(m[0] + nx * s * wide(t), m[1] + ny * s * wide(t), from + (to - from) * t, dark, seed)
      p(a, t0, -1); p(a, t0, 1); p(b, t1, 1); p(a, t0, -1); p(b, t1, 1); p(b, t1, -1)
    }
  }
  for (let i = 0; i < many; i++) {
    const back = i < many * 0.45, x = (i % Math.round(many / 2)) / Math.round(many / 2) * aspect + (next() - 0.5) * 0.05
    // 0 in the middle of the picture, 1 at its edges.
    const edge = Math.min(1, Math.abs(x / aspect - 0.5) * 2), rise = edge ** 2.6, clump = 0.62 + 0.38 * Math.sin(x * 9.3 + 1.2) * Math.sin(x * 4.1)
    const height = (low + (tall - low) * rise * clump) * (0.62 + next() * 0.5) * (back ? 0.94 : 1), seed = next(), lean = (next() - 0.42) * 0.16 * height
    const dark = back ? 0.86 : 1, w = 0.0013 + next() * 0.0008
    blade(x, -0.02, lean, height, 0, w, 0, 1, dark, seed, 1)
    const at = (t: number) => [x + lean * t, -0.02 + height * t] as const
    for (let k = 0, n = 2 + Math.floor(next() * 3); k < n; k++) {
      const t = 0.24 + next() * 0.56, side = next() < 0.5 ? -1 : 1, long = height * (0.24 + next() * 0.24), [lx, ly] = at(t)
      blade(lx, ly, side * long * (0.5 + next() * 0.4), long * 0.72, long * (0.2 + next() * 0.62), 0.0030 + next() * 0.0022, t, Math.min(1.25, t + 0.3), dark, seed)
    }
    // The plume: soft drooping tufts around the last part of the stem.
    if (next() < 0.62 && height > low * 0.9) {
      const long = 0.026 + 0.05 * Math.min(1, height / 0.24) * (0.7 + next() * 0.5), way = next() < 0.66 ? 1 : -1
      for (let k = 0; k < 11; k++) {
        const t = 1 - (k / 11) * (long * 0.95 / height), [tx, ty] = at(t), side = k % 2 ? 1 : -1, l = long * (0.3 + 0.36 * Math.sin((k + 1.5) / 11 * Math.PI)) * (0.8 + next() * 0.4)
        blade(tx, ty, (side * 0.34 + way * 0.4) * l, l * 0.92, l * 0.42, 0.0021 + next() * 0.0012, t, Math.min(1.2, t + 0.08), dark, seed)
      }
    }
  }
  return { points: new Float32Array(out), count: out.length / 6 }
}
