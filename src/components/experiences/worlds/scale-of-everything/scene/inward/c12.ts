/**
 * The carbon-12 nucleus: 6 protons and 6 neutrons.
 *
 * Nucleons are not hard balls: each is drawn as a soft Gaussian density whose rms radius is
 * the proton charge radius, 0.84075 fm (CODATA 2022). Where they sit is a model choice
 * (quantum nucleons have no fixed positions): the alpha-cluster picture of ¹²C, three
 * ⁴He-like clusters (2 p + 2 n each) on an equilateral triangle (Brink 1966; e.g. Epelbaum et
 * al., PRL 109, 252501 (2012) for the cluster structure). The cluster size is the ⁴He
 * point-proton rms radius √(1.6755² − 0.84075²) ≈ 1.449 fm; the triangle is then scaled so
 * the charge radius √(⟨R²⟩ₚ + rₚ²) equals the measured 2.4702 fm (Angeli & Marinova 2013).
 * Labelled 示意 (schematic) in the world.
 */
import { C12_CHARGE_RADIUS_M, PROTON_CHARGE_RADIUS_M } from '../../engine/inward-graph'
import { rng } from '../../engine/probes'

export interface Nucleon {
  /** Position in fm. */
  p: [number, number, number]
  proton: boolean
}

/** ⁴He rms charge radius 1.6755 fm (Angeli & Marinova 2013). */
const HE4_CHARGE_RADIUS_FM = 1.6755
const RP_FM = PROTON_CHARGE_RADIUS_M * 1e15
const RC_FM = C12_CHARGE_RADIUS_M * 1e15
/** Gaussian width σ of one nucleon (fm): rms radius √3·σ = rₚ. */
export const NUCLEON_SIGMA_FM = RP_FM / Math.sqrt(3)

function rotate(v: [number, number, number], q: [number, number, number, number]): [number, number, number] {
  const [x, y, z, w] = q
  const ix = w * v[0] + y * v[2] - z * v[1]
  const iy = w * v[1] + z * v[0] - x * v[2]
  const iz = w * v[2] + x * v[1] - y * v[0]
  const iw = -x * v[0] - y * v[1] - z * v[2]
  return [ix * w + iw * -x + iy * -z - iz * -y, iy * w + iw * -y + iz * -x - ix * -z, iz * w + iw * -z + ix * -y - iy * -x]
}

export function chargeRadiusFm(ns: readonly Nucleon[]): number {
  const ps = ns.filter((n) => n.proton)
  const r2 = ps.reduce((s, n) => s + n.p[0] ** 2 + n.p[1] ** 2 + n.p[2] ** 2, 0) / ps.length
  return Math.sqrt(r2 + RP_FM * RP_FM)
}

export function c12Nucleons(): Nucleon[] {
  const a = Math.sqrt(HE4_CHARGE_RADIUS_FM ** 2 - RP_FM ** 2)
  const tet: [number, number, number][] = [
    [1, 1, 1],
    [1, -1, -1],
    [-1, 1, -1],
    [-1, -1, 1],
  ].map((v) => v.map((c) => (c * a) / Math.sqrt(3)) as [number, number, number])
  const build = (d: number): Nucleon[] => {
    const out: Nucleon[] = []
    const rr = rng(12)
    for (let k = 0; k < 3; k++) {
      const ang = (k * 2 * Math.PI) / 3 + 0.3
      const c: [number, number, number] = [d * Math.cos(ang), d * Math.sin(ang), (k - 1) * 0.12]
      const axis = [rr() - 0.5, rr() - 0.5, rr() - 0.5]
      const al = Math.hypot(axis[0], axis[1], axis[2])
      const th = rr() * Math.PI
      const q: [number, number, number, number] = [(axis[0] / al) * Math.sin(th / 2), (axis[1] / al) * Math.sin(th / 2), (axis[2] / al) * Math.sin(th / 2), Math.cos(th / 2)]
      tet.forEach((v, i) => {
        const w = rotate(v, q)
        out.push({ p: [c[0] + w[0], c[1] + w[1], c[2] + w[2]], proton: i % 2 === 0 })
      })
    }
    return out
  }
  // Solve for the triangle size that gives the measured charge radius (monotonic in d).
  let lo = 0
  let hi = 4
  for (let it = 0; it < 60; it++) {
    const mid = (lo + hi) / 2
    if (chargeRadiusFm(build(mid)) < RC_FM) lo = mid
    else hi = mid
  }
  return build((lo + hi) / 2)
}
