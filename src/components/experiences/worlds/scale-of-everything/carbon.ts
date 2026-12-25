/**
 * The electrons of a carbon atom, from physics: the Hartree-Fock ground state in Koga, Kanayama, Watanabe and Thakkar,
 * Int. J. Quantum Chem. 71, 491 (1999). Averaged over all directions. Units: bohr, and electrons in a cubic bohr.
 */
const S: [n: number, zeta: number][] = [[2, 18.890445], [1, 9.238787], [2, 7.517513], [1, 5.100368], [1, 3.27663], [2, 2.270243], [1, 1.192963], [1, 0.930957]]
const C1 = [-0.000549, -0.2240196, -0.1458182, -0.6531614, -0.0040799, -0.0011082, -0.0002033, -0.0000658], C2 = [-0.0001371, 0.0125129, 0.0314257, -0.1900434, -0.4731413, -0.0222123, 1.2890026, 0.0176521]
const P: [n: number, zeta: number][] = [[3, 15.083626], [2, 6.565676], [3, 4.72911], [2, 2.494494], [2, 1.601933], [2, 1.123315], [2, 0.930957]], CP = [0.0000552, 0.0137471, 0.0162926, 0.2011747, 0.3651183, 0.3811596, 0.0951923]
const FACT = [1, 1, 2, 6, 24, 120, 720]
const radial = (basis: [number, number][], c: number[], r: number) => basis.reduce((sum, [n, z], i) => sum + c[i] * (Math.pow(2 * z, n + 0.5) / Math.sqrt(FACT[2 * n])) * Math.pow(r, n - 1) * Math.exp(-z * r), 0)
export const density = (r: number) => (2 * radial(S, C1, r) ** 2 + 2 * radial(S, C2, r) ** 2 + 2 * radial(P, CP, r) ** 2) / (4 * Math.PI)
export const BOHR = 5.29177210544e-11
/** Electrons inside a ball of this radius. */
export function within(R: number, steps = 6000) { let sum = 0; for (let i = 0; i < steps; i++) { const t = (i + 0.5) / steps, r = R * t * t; sum += 4 * Math.PI * r * r * density(r) * 2 * R * t } return sum / steps }
/** Electrons lined up behind one spot, b away from the middle. */
export function column(b: number, steps = 160) { let sum = 0; for (let i = 0; i < steps; i++) { const t = (i + 0.5) / steps, z = 30 * t * t * t; sum += density(Math.hypot(b, z)) * 90 * t * t } return (2 * sum) / steps }

export type Nucleon = { p: [number, number, number]; proton: boolean }
/** A proton's charge radius (CODATA 2022) and carbon-12's (Angeli and Marinova 2013), in femtometres. */
export const PROTON = 0.84075, CARBON = 2.4702
export const chargeRadius = (all: readonly Nucleon[]) => { const ps = all.filter(n => n.proton); return Math.sqrt(ps.reduce((s, n) => s + n.p[0] ** 2 + n.p[1] ** 2 + n.p[2] ** 2, 0) / ps.length + PROTON * PROTON) }
/** Six protons and six neutrons as three groups of four, spread so that the whole has the measured size. Their places are a sketch: in truth they have none. */
export function nucleus(): Nucleon[] {
  const a = Math.sqrt(1.6755 ** 2 - PROTON ** 2) / Math.sqrt(3), corners = [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]]
  const build = (d: number) => [0, 1, 2].flatMap(k => { const g = (k * 2 * Math.PI) / 3 + 0.3, tilt = 0.62 + k * 0.5, c = Math.cos(g), s = Math.sin(g), ct = Math.cos(tilt), st = Math.sin(tilt); return corners.map(([x, y, z], i): Nucleon => { const y1 = (y * ct - z * st) * a, z1 = (y * st + z * ct) * a, x1 = x * a; return { p: [d * c + x1 * c - y1 * s, d * s + x1 * s + y1 * c, (k - 1) * 0.35 + z1], proton: i % 2 === 0 } }) })
  let lo = 0, hi = 4; for (let i = 0; i < 50; i++) { const mid = (lo + hi) / 2; if (chargeRadius(build(mid)) < CARBON) lo = mid; else hi = mid } return build(lo)
}
