/** Numbers for Changbai Mountain. Where each comes from is in SOURCE.md. No drawing here. */

/** Foot and top of the northern slope on the Chinese side, metres (Chen et al. 2025; Zhang et al. 2017). */
export const FOOT = 740, TOP = 2691
/** Lower edge of each belt, metres: conifers, Erman's birch, tundra (Yu et al. 2014, in Chen et al. 2025). */
export const BELTS = { conifer: 1100, birch: 1700, tundra: 2000 } as const
/** Yearly mean falls from 4.9 °C at 713 m to −7.3 °C at 2691 m: 0.62 °C for every 100 m. */
const LOW = { height: 713, degrees: 4.9 }, HIGH = { height: 2691, degrees: -7.3 }
export const LAPSE = (LOW.degrees - HIGH.degrees) / (HIGH.height - LOW.height)
export const temperature = (height: number) => LOW.degrees - (height - LOW.height) * LAPSE
/** One degree is worth 167 m of climbing or 145 km towards the pole (Jump, Mátyás and Peñuelas 2009). */
export const METRES_PER_DEGREE = 167, KM_PER_DEGREE = 145
export const MAX_WARMING = 4

export type Belt = 'broadleaf' | 'conifer' | 'birch' | 'tundra' | 'rock'
/** The belt a height would belong to once trees have caught up with the warmth. */
export function beltAt(height: number, warming = 0): Belt {
  const cooler = height - warming * METRES_PER_DEGREE
  if (cooler < BELTS.conifer) return 'broadleaf'
  if (cooler < BELTS.birch) return 'conifer'
  if (cooler < BELTS.tundra) return 'birch'
  return height < 2500 ? 'tundra' : 'rock'
}
export const treeline = (warming: number) => BELTS.tundra + warming * METRES_PER_DEGREE

/** Land above each height, km², measured on the open 30 m elevation tiles, the lake left out. 2000 m to 2700 m, every 50 m. */
const ABOVE = [120.45, 101.5, 82.86, 67, 53.43, 40.39, 31.17, 23.59, 17.62, 12.28, 7.85, 4.28, 1.79, .59, .06]
export function landAbove(height: number): number {
  const at = Math.min(ABOVE.length - 1, Math.max(0, (height - BELTS.tundra) / 50)), i = Math.min(ABOVE.length - 2, Math.floor(at))
  return ABOVE[i] + (ABOVE[i + 1] - ABOVE[i]) * (at - i)
}
/** Share of today's treeless ground that would still be too cold for trees. */
export const tundraLeft = (warming: number) => landAbove(treeline(warming)) / ABOVE[0]
/** How far north on level ground it is as much colder as at this height. */
export const kilometresNorth = (height: number) => Math.max(0, (height - FOOT) * LAPSE * KM_PER_DEGREE)
