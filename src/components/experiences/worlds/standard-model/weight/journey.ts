/** The way in, as plain numbers: how wide the picture is at every second, what it shows there, and what the scale says. */
import { bodyKg, leftoverKg } from './weight-model'

/** Seconds, and the width of the picture in powers of ten of a metre. */
const WAY: readonly (readonly [number, number])[] = [
  [0, -0.26], [1.5, -0.95], [2.9, -2.1], [4.2, -3.1], [5.5, -3.95], [6.7, -4.6], [7.5, -6.5], [8.3, -7.15], [9.1, -8.0], [10.1, -8.65],
  [11.3, -9.3], [12.4, -9.85], [13.4, -11.4], [14.4, -13.4], [15.6, -14.02], [16.8, -14.3], [18, -14.68],
]
export const SECONDS = WAY[WAY.length - 1][0]
export const FAR = WAY[0][1], NEAR = WAY[WAY.length - 1][1]

const slopes = (() => {
  const d = WAY.slice(1).map(([t, y], i) => (y - WAY[i][1]) / (t - WAY[i][0]))
  // Fritsch and Carlson: a smooth curve that never turns back.
  return WAY.map((_, i) => i === 0 ? 0 : i === WAY.length - 1 ? 0 : 2 / (1 / d[i - 1] + 1 / d[i]))
})()

/** Log10 of the width of the picture in metres, `s` seconds into the dive. */
export function widthAt(s: number): number {
  const t = Math.min(Math.max(s, 0), SECONDS), i = Math.max(1, WAY.findIndex(w => w[0] >= t)), [t0, y0] = WAY[i - 1], [t1, y1] = WAY[i], h = t1 - t0, u = (t - t0) / h
  return y0 * (1 + 2 * u) * (1 - u) ** 2 + slopes[i - 1] * h * u * (1 - u) ** 2 + y1 * u * u * (3 - 2 * u) + slopes[i] * h * u * u * (u - 1)
}

export const LEVELS = ['foot', 'skin', 'cell', 'molecule', 'atom', 'nucleus', 'proton'] as const
export type Level = typeof LEVELS[number]
/** Each level begins where the picture is this wide. */
const BEGINS: Record<Level, number> = { foot: 9, skin: -1.05, cell: -3.45, molecule: -6.6, atom: -9.35, nucleus: -13.75, proton: -14.42 }
export function levelAt(log: number): Level {
  let at: Level = 'foot'
  for (const level of LEVELS) if (log <= BEGINS[level]) at = level
  return at
}

/** 0.034 m becomes 3 厘米 / 3 cm, one figure only: the picture is moving. */
export function sayWidth(log: number, en: boolean): string {
  const units: [number, string, string][] = [[-2, '厘米', 'cm'], [-3, '毫米', 'mm'], [-6, '微米', 'µm'], [-9, '纳米', 'nm'], [-12, '皮米', 'pm'], [-15, '飞米', 'fm']]
  const [power, zh, english] = units.find(([p]) => log >= p) ?? units[units.length - 1], n = 10 ** (log - power), step = 10 ** Math.floor(Math.log10(Math.max(n, 1)))
  return `${n < 1 ? n.toFixed(1) : Math.round(n / step) * step} ${en ? english : zh}`
}

/** What the scale shows once this share of the energy is left. The rest masses of quarks and electrons never go. */
export const kgAt = (energy: number) => leftoverKg + (bodyKg - leftoverKg) * Math.min(Math.max(energy, 0), 1)
export const sayKg = (kg: number) => kg < 9.95 ? kg.toFixed(kg < 0.995 ? 2 : 1) : String(Math.round(kg))
