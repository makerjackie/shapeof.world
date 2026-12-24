/** Many possible futures: the same sideways speed, but everything else as uncertain as the measurements are. */
import { dice } from './galaxies'
import { halos, place, run, seen, type Body, type Seen } from './orbit'
import { perSpeed, sideways } from './dance'

export const FUTURES = 100
/** Points kept of every path, 0.05 billion years apart. */
export const POINTS = 201
export type Future = { merged: number | null; near: number; /** Andromeda as seen from the centre of our galaxy. */ trail: Float32Array }

/** Values and errors: Sawala et al. (2025), table 1; concentration of Andromeda and drift of M33: Wu et al. (2026). `spread` is the error of the sideways speed itself. */
export function future(across: number, spread: number, i: number): Future {
  const rnd = dice(4100 + i * 7919), bell = () => { for (;;) { const z = Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(6.2831853 * rnd()); if (Math.abs(z) < 2) return z } }
  const shake = (s: Seen, far: number, east: number, north: number, away: number): Seen => ({ ...s, modulus: s.modulus + far * bell(), east: s.east + east * bell(), north: s.north + north * bell(), away: s.away + away * bell() })
  const mass = [(1 + 0.2 * bell()) * 1e12, (1.3 + 0.4 * bell()) * 1e12, (3 + bell()) * 1e11, (1.5 + 0.5 * bell()) * 1e11], e = spread * perSpeed
  const bodies: Body[] = [
    { mass: mass[0], concentration: 10 + 2 * bell(), at: [0, 0, 0], v: [0, 0, 0] },
    { mass: mass[1], concentration: halos.andromeda.concentration + 2.5 * bell(), ...place(shake(sideways(across), 0.032, e, e, 1)) },
    { mass: mass[2], concentration: 10 + 2 * bell(), ...place(shake(seen.m33, 0.07, 2.36, 2.31, 1.8)) },
    { mass: mass[3], concentration: 10 + 2 * bell(), ...place(shake(seen.lmc, 0.026, 20, 47, 3.4)) },
  ]
  const r = run(bodies, { step: 0.005, until: 10, soft: 20, drag: 1, meet: 20 }, 10), trail = new Float32Array(POINTS * 3)
  for (let k = 0; k < POINTS; k++) for (let c = 0; c < 3; c++) trail[k * 3 + c] = r.track[(k * 4 + 1) * 3 + c] - r.track[k * 12 + c]
  return { merged: r.merged, near: r.nearest.apart, trail }
}

/** Hubble: van der Marel et al. (2012). Gaia 2021: the drift of Salomon et al. (2021) with the motion of the Sun that Sawala et al. (2025) use; Salomon's own value is 82 ± 31. The two of 2026: Wu et al. and, from the numbers of the Gaia Collaboration, Sawala et al. */
export const measured = [
  { id: 'hubble', across: 17, spread: 17 },
  { id: 'gaia', across: 67, spread: 34 },
  { id: 'slow', across: 19, spread: 8 },
  { id: 'fast', across: 181, spread: 20 },
] as const
export type Measured = (typeof measured)[number]['id']
