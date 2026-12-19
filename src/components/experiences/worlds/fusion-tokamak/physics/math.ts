/** Small numerical helpers shared by the physics modules. */

export type EllipticIntegrals = { K: number; E: number }

/**
 * Complete elliptic integrals of the first and second kind K(m), E(m) with parameter
 * m = k^2, 0 <= m < 1, by the arithmetic-geometric mean (Abramowitz & Stegun 17.6.1-4).
 * Converges quadratically; 1e-16 relative in under 10 iterations for m < 0.999999.
 */
export function ellipticKE(m: number): EllipticIntegrals {
  if (!(m >= 0 && m < 1)) throw new RangeError(`elliptic parameter out of range: ${m}`)
  let a = 1
  let b = Math.sqrt(1 - m)
  let c = Math.sqrt(m)
  let power = 0.5
  let sum = power * c * c
  for (let i = 0; i < 32 && c > 1e-17 * a; i++) {
    const nextA = 0.5 * (a + b)
    const nextB = Math.sqrt(a * b)
    c = 0.5 * (a - b)
    a = nextA
    b = nextB
    power *= 2
    sum += power * c * c
  }
  const K = Math.PI / (2 * a)
  return { K, E: K * (1 - sum) }
}

/** Wrap an angle difference into (-pi, pi]. */
export function wrapAngle(angle: number): number {
  return angle - 2 * Math.PI * Math.round(angle / (2 * Math.PI))
}

/** Seeded uniform random numbers in [0, 1) (mulberry32), so ensembles and tests are repeatable. */
export function seededRandom(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
