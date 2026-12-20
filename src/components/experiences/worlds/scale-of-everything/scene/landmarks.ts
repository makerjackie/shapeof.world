/**
 * Named places that are not nodes of the scale graph (West Lake, the planets, the nearest stars,
 * the heliopause, the DNA under HOME…): a position in a node's frame (metres), a size that
 * decides when the name is readable (world-labels.ts windows), and a bilingual name.
 *
 * Positions:
 * - ground: east/north/up metres from the field (30.25° N, 120.12° E, sun.ts), 111.32 km per
 *   degree of latitude and 111.32·cos φ per degree of longitude, dropped by d²/2R onto the sphere;
 * - heliosphere: the planets' heliocentric places on the epoch (engine/ephemeris.ts);
 * - solar-neighbourhood: RA/Dec/distance (SIMBAD) in galactic axes, Sun at the origin;
 * - milky-way: the satellites' galactocentric places (scene/cosmic/satellites.ts).
 */
import { PLANETS, planetHeliocentric, planetOrbit } from '../engine/ephemeris'
import type { Vec3 } from '../engine/math'
import type { NodeId } from '../engine/scale-graph'
import { galacticDirFromRaDec, KPC_M, PARSEC_M, R_OBSERVABLE_UNIVERSE_M } from '../engine/spike-graph'
import { EPOCH_JD, FIELD_LAT_DEG, FIELD_LON_DEG } from '../engine/sun'
import { galactocentricKpc } from './cosmic/satellites'

export interface Landmark {
  key: string
  node: NodeId
  /** Metres in the node's frame. */
  at: Vec3
  /** Size that sets the name's window (radius-like, metres). */
  sizeM: number
  /** log10(size on screen / screen height) window (0.3-wide fades at both ends). */
  window: readonly [number, number]
  zh: string
  en: string
}

const R_EARTH = 6.371e6
const DEG = Math.PI / 180
/** Field-relative east/north/up (m) of a latitude/longitude. */
function enuOf(latDeg: number, lonDeg: number): Vec3 {
  const e = (lonDeg - FIELD_LON_DEG) * 111_320 * Math.cos(FIELD_LAT_DEG * DEG)
  const n = (latDeg - FIELD_LAT_DEG) * 110_850
  return [e, n, -(e * e + n * n) / (2 * R_EARTH)]
}

function starAt(raDeg: number, decDeg: number, pc: number): Vec3 {
  const d = galacticDirFromRaDec(raDeg, decDeg)
  return [d[0] * pc * PARSEC_M, d[1] * pc * PARSEC_M, d[2] * pc * PARSEC_M]
}

const kpc = (v: Vec3): Vec3 => [v[0] * KPC_M, v[1] * KPC_M, v[2] * KPC_M]

function meanRadius(pts: readonly (readonly number[])[]): number {
  return pts.reduce((s, q) => s + Math.hypot(q[0], q[1], q[2]), 0) / pts.length
}

let cache: Landmark[] | null = null
export function landmarks(): Landmark[] {
  if (cache) return cache
  const AU = 1.495978707e11
  const out: Landmark[] = [
    // Around the field (ground frame).
    { key: 'west-lake', node: 'ground', at: enuOf(30.245, 120.145), sizeM: 1500, window: [-1.35, -0.2], zh: '西湖', en: 'West Lake' },
    { key: 'qiantang', node: 'ground', at: enuOf(30.212, 120.165), sizeM: 2500, window: [-1.35, -0.3], zh: '钱塘江', en: 'Qiantang River' },
    { key: 'hangzhou', node: 'ground', at: enuOf(30.29, 120.17), sizeM: 9000, window: [-1.3, -0.25], zh: '杭州', en: 'Hangzhou' },
    { key: 'taihu', node: 'ground', at: enuOf(31.2, 120.22), sizeM: 30000, window: [-1.4, -0.3], zh: '太湖', en: 'Lake Tai' },
    { key: 'hangzhou-bay', node: 'ground', at: enuOf(30.45, 121.05), sizeM: 35000, window: [-1.4, -0.3], zh: '杭州湾', en: 'Hangzhou Bay' },
    { key: 'shanghai', node: 'ground', at: enuOf(31.23, 121.47), sizeM: 25000, window: [-1.4, -0.35], zh: '上海', en: 'Shanghai' },
    { key: 'east-china-sea', node: 'ground', at: enuOf(29.3, 123.6), sizeM: 3e5, window: [-1.15, -0.3], zh: '东海', en: 'East China Sea' },
    // The heliosphere's edge and the Oort cloud (schematic), around the Sun.
    { key: 'heliopause', node: 'heliosphere', at: [0, 0, 0], sizeM: 120 * AU, window: [-1.1, -0.2], zh: '日球层顶（示意，约 120 天文单位）', en: 'Heliopause (schematic, ~120 au)' },
    { key: 'oort', node: 'heliosphere', at: [0, 0, 0], sizeM: 3e4 * AU, window: [-1.2, -0.25], zh: '奥尔特云（示意）', en: 'Oort cloud (schematic)' },
    // The nearest bright stars (SIMBAD places, HYG distances).
    { key: 'alpha-cen', node: 'solar-neighbourhood', at: starAt(219.902, -60.834, 1.3319), sizeM: 1.3319 * PARSEC_M, window: [-1.5, 0.1], zh: '半人马座 α（含比邻星）', en: 'Alpha Centauri (with Proxima)' },
    { key: 'sirius', node: 'solar-neighbourhood', at: starAt(101.287, -16.716, 2.637), sizeM: 2.637 * PARSEC_M, window: [-1.5, 0.1], zh: '天狼星', en: 'Sirius' },
    // The Local Group's satellites (galactocentric).
    { key: 'lmc', node: 'milky-way', at: kpc(galactocentricKpc(80.894, -69.756, 49.6)), sizeM: 50 * KPC_M, window: [-1.6, -0.3], zh: '大麦哲伦云', en: 'Large Magellanic Cloud' },
    { key: 'smc', node: 'milky-way', at: kpc(galactocentricKpc(13.187, -72.829, 62.4)), sizeM: 60 * KPC_M, window: [-1.6, -0.3], zh: '小麦哲伦云', en: 'Small Magellanic Cloud' },
    { key: 'm33', node: 'milky-way', at: kpc(galactocentricKpc(23.462, 30.66, 840)), sizeM: 700 * KPC_M, window: [-1.5, -0.2], zh: '三角座星系（示意）', en: 'Triangulum Galaxy (schematic)' },
    // The double helix under HOME (the followed carbon is on its backbone).
    { key: 'dna', node: 'carbon', at: [0, 0, 0], sizeM: 1e-9, window: [-0.95, -0.3], zh: 'DNA 双螺旋', en: 'DNA double helix' },
    // The edge of the observable universe, once the eye is outside it.
    { key: 'cmb', node: 'observable-universe', at: [0, 0, 0], sizeM: R_OBSERVABLE_UNIVERSE_M, window: [-0.8, 0.6], zh: '宇宙微波背景：可观测宇宙的边缘（颜色为约定）', en: 'Cosmic microwave background: the edge of the observable universe (colours are a convention)' },
  ]
  // The planets (heliosphere frame: J2000 ecliptic, Sun at the origin), named while their orbits read.
  for (const p of PLANETS) {
    const a = meanRadius(planetOrbit(p.id, EPOCH_JD, 64))
    out.push({ key: `planet-${p.id}`, node: 'heliosphere', at: planetHeliocentric(p.id, EPOCH_JD) as Vec3, sizeM: a, window: [-1.0, 0.25], zh: p.zh, en: p.en })
  }
  return (cache = out)
}
