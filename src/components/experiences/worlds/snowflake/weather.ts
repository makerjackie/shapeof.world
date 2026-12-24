/** From weather to growth: which settings of the rule stand for which temperature and humidity. Tuned by eye so that the shapes fall where Nakaya and Libbrecht found them; see SOURCE.md. */
import type { Air } from './grow'

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a: number, b: number, t: number) => a + (b - a) * t
/** A bump of height 1 at `at`, falling to nothing `side` degrees away. */
const bump = (t: number, at: number, side: number) => { const x = clamp(1 - Math.abs(t - at) / side); return x * x * (3 - 2 * x) }

/** How strongly crystals branch: most at -15. */
export const starry = (t: number) => bump(t, -15, 5.5)
/** How strongly they grow into columns: most at -5, a little below -25. */
export const tall = (t: number) => Math.max(bump(t, -5.6, 3.6), 0.55 * clamp((-t - 23) / 6))

/** `h` runs from 0, barely enough vapour to grow, to 1, a thick cloud. */
export function air(t: number, h: number): Air & { /** Steps of the rule in a minute. */ pace: number } {
  const s = starry(t), hh = clamp(h)
  return {
    rho: mix(mix(0.5, 0.86, hh), mix(0.36, 0.66, hh), s ** 0.7),
    beta: mix(2.1, 1.28, s ** 0.8), alpha: mix(0.3, 0.08, s), theta: mix(0.035, 0.025, s),
    kappa: 0.002, mu: mix(0.06, 0.07, s), gamma: 0.00005,
    pace: mix(900, Math.min(1500, Math.exp(4.87 + 3.1 * (1 - hh) ** 1.4)), s),
  }
}
