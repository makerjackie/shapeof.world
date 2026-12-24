/**
 * Nine pairs of eyes. For each: where it sits on the scale, and what every material does to that light.
 * Which materials block, let through or glow follows measurements; how strongly they are drawn is chosen for the picture.
 */
import { MATTER } from './load'

export const EYES = ['radio', 'cell', 'wifi', 'mm', 'heat', 'ir', 'light', 'uv', 'xray'] as const
export type Eye = (typeof EYES)[number]
/** Where the eye stops on the scale: log10 of the frequency. */
export const PLACE: Record<Eye, number> = { radio: 8, cell: 9.12, wifi: 9.55, mm: 10.88, heat: 13.5, ir: 14.5, light: 14.74, uv: 14.95, xray: 19.16 }
/** The stretch each kind of light takes up on the scale. */
export const BAND: Record<Eye, readonly [number, number]> = { radio: [7.72, 8.85], cell: [8.85, 9.34], wifi: [9.38, 9.78], mm: [10.4, 11.48], heat: [12.9, 13.95], ir: [14.0, 14.595], light: [14.602, 14.897], uv: [14.904, 16.5], xray: [16.5, 19.6] }
export const LOW = 7.3, HIGH = 19.8
/** Halfway points between neighbours, and how far the change reaches to either side. */
export const EDGE = EYES.slice(1).map((e, i) => { const a = PLACE[EYES[i]], b = PLACE[e]; return { at: (a + b) / 2, reach: Math.min(0.55, (b - a) * 0.34) } })
/** Two neighbours and how much of the second is seen. */
export function mixAt(v: number): { a: Eye; b: Eye; k: number } {
  for (let i = 0; i < EDGE.length; i++) { const { at, reach } = EDGE[i]; if (v < at + reach) return { a: EYES[i], b: EYES[i + 1], k: Math.max(0, Math.min(1, (v - at + reach) / (2 * reach))) } }
  return { a: 'uv', b: 'xray', k: 1 }
}
export const nearest = (v: number): Eye => { const { a, b, k } = mixAt(v); return k < 0.5 ? a : b }

type Matter = (typeof MATTER)[number]
/** x: how much gets through (0 = solid), y: how much it shines back, z: rim, w: polish. */
export type Look = readonly [through: number, back: number, rim: number, polish: number]
type Table = Partial<Record<Matter, Look>> & { rest: Look }
/** Things that are left out altogether have `through` above 1. */
const NONE: Look = [2, 0, 0, 0]
export const LOOKS: Record<Eye, Table> = {
  radio: { rest: [0.97, 0.05, 0.30, 0], concrete: [0.94, 0.06, 0.20, 0], brick: [0.95, 0.05, 0.20, 0], cut: [0.72, 0.30, 0, 0], metal: [0.70, 0.45, 0.6, 0], flesh: [0.80, 0.16, 0.6, 0], water: [0.95, 0.03, 0.10, 0], bone: NONE, plaster: [0.985, 0.012, 0.04, 0], roof: [0.96, 0.02, 0.14, 0], cloth: [0.985, 0.008, 0.07, 0], lamp: [0.985, 0.01, 0.08, 0], mesh: NONE, dress: [0.86, 0.08, 0.35, 0], pyjama: [0.50, 0.12, 0.4, 0] },
  cell: { rest: [0.93, 0.045, 0.14, 0], concrete: [0.62, 0.10, 0.10, 0], brick: [0.74, 0.09, 0.10, 0], cut: [0.42, 0.11, 0, 0], metal: [0, 0.62, 0.3, 1], flesh: [0, 0.16, 0.35, 0], water: [0, 0.14, 0.25, 0], bone: NONE, plaster: [0.94, 0.16, 0.05, 0], roof: [0.80, 0.06, 0.12, 0], cloth: [0.95, 0.05, 0.12, 0], wood: [0.88, 0.09, 0.14, 0], fur: [0, 0.14, 0.4, 0], food: [0.4, 0.1, 0.2, 0], mesh: NONE, dress: [0.52, 0.16, 0.40, 0], pyjama: [0, 0.16, 0.45, 0] },
  wifi: { rest: [0.72, 0.26, 0.2, 0], concrete: [0.52, 0.10, 0.08, 0], brick: [0.70, 0.12, 0.10, 0], cut: [0.42, 0.16, 0, 0], metal: [0, 0.8, 0.3, 1], flesh: [0, 0.05, 0.60, 0], water: [0, 0.10, 0.35, 0], bone: NONE, plaster: [0.80, 0.50, 0.03, 0], roof: [0.74, 0.10, 0.14, 0], cloth: [0.66, 0.20, 0.30, 0], wood: [0.50, 0.36, 0.20, 0], ceramic: [0.62, 0.40, 0.25, 0], paper: [0.70, 0.30, 0.1, 0], fur: [0, 0.12, 0.6, 0], food: [0.3, 0.2, 0.2, 0], mesh: NONE, plant: [0.35, 0.30, 0.25, 0], hair: [0.35, 0.12, 0.4, 0], dress: [0.50, 0.16, 0.50, 0], pyjama: [0, 0.13, 0.60, 0] },
  mm: { rest: [0.75, 0.22, 0.1, 0], concrete: [0, 0.40, 0.1, 0], brick: [0, 0.42, 0.1, 0], cut: [0, 0.10, 0, 0], roof: [0, 0.34, 0.1, 0], metal: [0, 1, 0.4, 1], flesh: [0, 1, 0.1, 0], fur: [0, 0.92, 0.1, 0], water: [0, 0.55, 0.2, 0.4], bone: NONE, plaster: [0.72, 0.34, 0.02, 0], cloth: [0.86, 0.16, 0.10, 0], wood: [0.62, 0.34, 0.08, 0], hair: [0.5, 0.45, 0.1, 0], ceramic: [0, 0.46, 0.15, 0.2], food: [0, 0.5, 0.1, 0], plant: [0, 0.52, 0.1, 0], glass: [0.7, 0.2, 0.3, 0.3], soil: [0, 0.35, 0, 0], mesh: [0, 0.05, 0, 0], dress: [0.50, 0.40, 0.55, 0], pyjama: [0, 0.5, 0.2, 0] },
  heat: { rest: [0, 1, 0, 0], bone: NONE, mesh: [0, 1, 0, 0] },
  ir: { rest: [0, 0.6, 0, 0], glass: [0.92, 0.04, 0.3, 0], water: [0, 0.03, 0.15, 0.4], bone: NONE, plant: [0, 0.88, 0, 0], cloth: [0, 0.68, 0, 0], hair: [0, 0.30, 0, 0], fur: [0, 0.66, 0, 0], flesh: [0, 0.62, 0, 0], screen: [0, 0.05, 0.2, 1], metal: [0, 0.6, 0.1, 1], plastic: [0, 0.35, 0, 0], soil: [0, 0.3, 0, 0], roof: [0, 0.4, 0, 0], mesh: [0.8, 0.05, 0, 0], dress: [0, 0.68, 0, 0], pyjama: [0, 0.68, 0, 0] },
  light: { rest: [0, 1, 0, 0], glass: [0.90, 0.05, 0.4, 1], water: [0.72, 0.30, 0.35, 1], bone: NONE, metal: [0, 1, 0.1, 1], ceramic: [0, 1, 0.12, 0.35], screen: [0, 0.4, 0.2, 1], mesh: [0.62, 0.05, 0, 0] },
  uv: { rest: [0, 0.10, 0, 0], glass: [0.85, 0.05, 0.4, 1], water: [0.7, 0.10, 0.2, 1], bone: NONE, metal: [0, 0.75, 0.15, 1], plaster: [0, 0.10, 0, 0], concrete: [0, 0.16, 0, 0], cloth: [0, 0.16, 0, 0], flesh: [0, 0.13, 0, 0], ceramic: [0, 0.2, 0.1, 0.3], plant: [0, 0.10, 0, 0], hair: [0, 0.05, 0, 0], fur: [0, 0.14, 0, 0], paper: [0, 0.07, 0, 0], mesh: [0.62, 0.05, 0, 0], dress: [0, 0.16, 0, 0], pyjama: [0, 0.16, 0, 0] },
  xray: { rest: [0.5, 0, 0, 0], cut: NONE },
}
export const look = (eye: Eye, m: number): Look => LOOKS[eye][MATTER[m]] ?? LOOKS[eye].rest
/** For X-rays: share swallowed by each centimetre at about 60 keV (NIST tables, common densities). The building itself is drawn a hundred times thinner, or it would hide everything. */
export const DENSE: Record<Matter, number> = { concrete: 0.006, brick: 0.0045, plaster: 0.008, wood: 0.055, cloth: 0.012, glass: 0.55, metal: 6, water: 0.16, flesh: 0.10, bone: 0.72, plastic: 0.16, plant: 0.14, ceramic: 0.30, paper: 0.05, screen: 0.5, lamp: 0.12, hair: 0.02, soil: 0.2, roof: 0.006, mesh: 0, food: 0.17, cut: 0, fur: 0.10, rubber: 0.2, dress: 0.012, pyjama: 0.012 }
/** The three radio eyes: a long and a short wave each, where they come from, and how the strength becomes brightness. */
export type RadioEye = Extract<Eye, 'radio' | 'cell' | 'wifi'>
export const isRadio = (e: Eye): e is RadioEye => e === 'radio' || e === 'cell' || e === 'wifi'
export const RADIO: Record<RadioEye, { hz: readonly [number, number]; box: readonly [number, number, number, number]; dx: readonly [number, number]; ink: readonly [readonly [number, number, number], readonly [number, number, number]]; floor: number; span: number; bend: number; gain: number }> = {
  radio: { hz: [89e6, 107e6], box: [-16, 26, -7, 19], dx: [0.09, 0.09], ink: [[1, 0.17, 0.035], [1, 0.56, 0.12]], floor: -17, span: 22, bend: 1.7, gain: 0.8 },
  cell: { hz: [8.0e8, 3.5e9], box: [-4.6, 13.4, -1.7, 11], dx: [0.036, 0.0114], ink: [[1, 0.10, 0.34], [0.42, 0.26, 1]], floor: -34, span: 40, bend: 2.6, gain: 0.8 },
  wifi: { hz: [2.437e9, 5.2e9], box: [-1.1, 10.7, -0.7, 9.0], dx: [0.0132, 0.0076], ink: [[1, 0.40, 0.045], [0.045, 0.46, 1]], floor: -41, span: 50, bend: 2.5, gain: 1.75 },
}
