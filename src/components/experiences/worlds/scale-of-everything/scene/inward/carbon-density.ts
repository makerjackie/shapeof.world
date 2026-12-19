/**
 * The electron density of a carbon atom, from physics (no noise, no orbital lobes).
 *
 * Roothaan–Hartree–Fock ground state of C (1s² 2s² 2p², ³P) in a Slater-type basis,
 * E = −37.688618960 Eh (the Hartree–Fock limit). Exponents and coefficients as tabulated by
 * Koga, Tatewaki & Thakkar, Phys. Rev. A 47, 4510 (1993), in the format of the
 * theochem/BFit data file `data/neutral/c.slater` (same values as Bunge, Barrientos & Bunge,
 * At. Data Nucl. Data Tables 53, 113 (1993) to the digits used here).
 *
 * The density is spherically averaged (the 2p shell of a free atom averaged over its three
 * orientations), which is the standard "promolecule" picture: a molecule's density is drawn
 * as the sum of its atoms' densities. Units: bohr and electrons per bohr³.
 *
 * What the world draws from it: the column (or slab) integral along each view ray,
 *   F(b, h) = ∫_{−h}^{h} ρ(√(b² + z²)) dz      (electrons per bohr²),
 * tabulated once as log10 F on a log–log grid (`slabTable`).
 */
import { BOHR_M, CARBON_VDW_RADIUS_M } from '../../engine/inward-graph'

interface Sto {
  n: number
  zeta: number
}

const S_BASIS: Sto[] = [
  { n: 2, zeta: 18.890445 },
  { n: 1, zeta: 9.238787 },
  { n: 2, zeta: 7.517513 },
  { n: 1, zeta: 5.100368 },
  { n: 1, zeta: 3.27663 },
  { n: 2, zeta: 2.270243 },
  { n: 1, zeta: 1.192963 },
  { n: 1, zeta: 0.930957 },
]
const C_1S = [-0.000549, -0.2240196, -0.1458182, -0.6531614, -0.0040799, -0.0011082, -0.0002033, -0.0000658]
const C_2S = [-0.0001371, 0.0125129, 0.0314257, -0.1900434, -0.4731413, -0.0222123, 1.2890026, 0.0176521]
const P_BASIS: Sto[] = [
  { n: 3, zeta: 15.083626 },
  { n: 2, zeta: 6.565676 },
  { n: 3, zeta: 4.72911 },
  { n: 2, zeta: 2.494494 },
  { n: 2, zeta: 1.601933 },
  { n: 2, zeta: 1.123315 },
  { n: 2, zeta: 0.930957 },
]
const C_2P = [0.0000552, 0.0137471, 0.0162926, 0.2011747, 0.3651183, 0.3811596, 0.0951923]

const FACT = [1, 1, 2, 6, 24, 120, 720, 5040]
const norm = (b: Sto) => Math.pow(2 * b.zeta, b.n + 0.5) / Math.sqrt(FACT[2 * b.n])

function radial(basis: Sto[], c: number[], r: number): number {
  let v = 0
  for (let i = 0; i < basis.length; i++) {
    const b = basis[i]
    v += c[i] * norm(b) * Math.pow(r, b.n - 1) * Math.exp(-b.zeta * r)
  }
  return v
}

/** Radial orbitals R(r) (bohr^-3/2), normalised so ∫ R² r² dr = 1. */
export function orbitals(r: number) {
  return { s1: radial(S_BASIS, C_1S, r), s2: radial(S_BASIS, C_2S, r), p2: radial(P_BASIS, C_2P, r) }
}

/** Spherically averaged electron density (e / bohr³) at r bohr. */
export function carbonDensity(r: number): number {
  const o = orbitals(r)
  return (2 * o.s1 * o.s1 + 2 * o.s2 * o.s2 + 2 * o.p2 * o.p2) / (4 * Math.PI)
}

/** Electrons inside radius R (bohr), by quadrature. */
export function electronsWithin(R: number, steps = 20000): number {
  let sum = 0
  // r = R·t², dense near the nucleus where the 1s shell is.
  for (let i = 0; i < steps; i++) {
    const t = (i + 0.5) / steps
    const r = R * t * t
    sum += 4 * Math.PI * r * r * carbonDensity(r) * 2 * R * t
  }
  return sum / steps
}

/** F(b, h) = ∫_{−h}^{h} ρ(√(b²+z²)) dz in e/bohr² (b, h in bohr). */
export function slabColumn(b: number, h: number, steps = 400): number {
  const zMax = Math.min(h, 30)
  if (zMax <= 0) return 0
  // z = zMax·t³ concentrates samples near z = 0, where the integrand peaks for small b.
  let sum = 0
  for (let i = 0; i < steps; i++) {
    const t = (i + 0.5) / steps
    const z = zMax * t * t * t
    sum += carbonDensity(Math.hypot(b, z)) * 3 * zMax * t * t
  }
  return (2 * sum) / steps
}

export const BOHR_PER_M = 1 / BOHR_M
/** van der Waals radius of carbon in bohr (1.70 Å / a0 = 3.2125). */
export const VDW_BOHR = CARBON_VDW_RADIUS_M / BOHR_M

/** Log–log grid of the slab table. */
export const SLAB_TABLE = {
  size: 128,
  /** log10 b (bohr) range. */
  bMin: -4,
  bMax: 1.3,
  /** log10 h (bohr) range. */
  hMin: -5.5,
  hMax: 1.5,
} as const

/** log10 F(b, h) on the grid, row-major [h][b] (Float32Array of size²). */
export function slabTable(): Float32Array {
  const { size, bMin, bMax, hMin, hMax } = SLAB_TABLE
  const out = new Float32Array(size * size)
  for (let j = 0; j < size; j++) {
    const h = 10 ** (hMin + ((hMax - hMin) * j) / (size - 1))
    for (let i = 0; i < size; i++) {
      const b = 10 ** (bMin + ((bMax - bMin) * i) / (size - 1))
      out[j * size + i] = Math.log10(Math.max(1e-30, slabColumn(b, h, 160)))
    }
  }
  return out
}

/**
 * Opacity scale F0: a carbon atom's full column at its van der Waals radius gives opacity ½
 * (α = 1 − exp(−F/F0)), so the drawn edge sits where the van der Waals sphere is.
 */
export const F0 = slabColumn(VDW_BOHR, 40, 800) / Math.LN2
