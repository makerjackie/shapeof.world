import { FACE, SIDE, type Pair, type Strike } from './model'
import type { Note } from './performance'

/** In the row order of the 1979 survey published by Shanghai Museum, pp.
 * 90–92. V.D. columns, in Hz, not frequencies inferred from pitch labels.
 * Its last two lower groups and the bo form one group in the museum's
 * current list. Thus table rows 61, 62–65 are kept in their physical order. */
const frequencies = [
  // Upper tier, three groups of niuzhong
  [1990,2339], [1393.4,1784.2], [1100,1377.4], [731,918.2], [651,812], [520,619],
  [1390,1678.7], [1101,1306.8], [822.7,998], [683.5,818.9], [543.5,642.6], [410.1,500.5],
  [1781,2117], [1243,1447], [944,1140], [731.7,890], [599.3,716.4], [471.9,571.2], [365.1,446.6],
  // Middle tier: short studs, smooth cheeks, long studs
  [1786,2135.8], [1328.9,1530], [1147.6,1382.3], [865.5,1037], [636.2,767], [569.9,694.6],
  [505.4,601], [425.2,541.2], [380.8,476], [322.1,406.9], [286.8,345.7],
  [1699.8,2064.8], [1307,1554], [1167,1382.6], [854.3,1022.6], [637.6,767.9], [573.6,690],
  [512.9,605.9], [429,545.8], [381.5,473.2], [367.2,469.3], [317.9,404.3], [284.8,342.5],
  [867.3,1023.7], [723.8,901.8], [644.5,776.7], [579.4,692.4], [429.6,518.7],
  [320.3,382.7], [285.3,344.8], [257.7,306.2], [217.3,273.4], [192.4,244.4],
  // Lower tier: L1, L2, the gift from Chu and L3
  [65.1,78], [67.8,80.1], [118.4,154.6],
  [193.4,238.4], [181.9,228.8], [160.6,204.3], [141.5,174.1], [129.8,155.3],
  [90,101.4], [103.9,137.7], [99,115.7], [80.3,99.9], [75.7,91.5],
] as const

export type Bell = Pair & { row: number }
export const CHIMES: Bell[] = frequencies.map(([face,side],i)=>({row:i+1,face,side}))
export const PLAYABLE = CHIMES.slice(47,52)
export const SWEEP = CHIMES.map(bell=>({
  bell, strike:(bell.row===1 ? SIDE : FACE) as Strike,
})).sort((a,b)=>a.bell[a.strike]-b.bell[b.strike])

/** An original unanswered phrase, with space for the next voice.
 * The five large central notes are approximately E D C A G, left to right. */
export const CALL: Note[] = [
  [0,4,.83], [810,8,.59], [1980,2,.69], [2620,0,.78], [3470,4,.52],
  [5080,6,.67], [5980,8,.49], [7170,4,.78], [7850,0,.52], [8640,2,.68],
].map(([ms,key,force])=>({ms,key,force}))

