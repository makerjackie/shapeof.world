/**
 * Where the eleven Chaoshan cuts sit on the plate, in the plate's own units (2000 × 1252).
 * Culinary regions drawn for this page, not the borders of single muscles. `regions.png` holds the
 * same regions as a map: grey value ÷ 20 is the place in REGIONS, counted from 1; 0 is the rest of the animal.
 */
import type { CutId, Primal } from './cow-data'

export const PLATE = { w: 2000, h: 1252 } as const

export type Region = {
  id: CutId
  /** First and last column. */
  x: readonly [number, number]
  /** Columns with 10, 25, 50, 75 and 90% of the region behind them. */
  half: readonly [number, number, number, number, number]
  /** Its middle: labels and leader lines start here. */
  at: readonly [number, number]
  /** Where the name goes if there is no room on the region itself: always, or on small screens only. */
  beside?: readonly [number, number]
  small?: readonly [number, number]
}

export const REGIONS: readonly Region[] = [
  { id: 'tongue', x: [62, 150], half: [75, 88, 106, 124, 137], at: [118, 462], beside: [150, 620], small: [150, 660] },
  { id: 'neck', x: [327, 701], half: [404, 457, 524, 594, 637], at: [520, 350] },
  { id: 'chuck-flap', x: [660, 863], half: [696, 723, 768, 814, 843], at: [768, 160] },
  { id: 'chuck-tender', x: [639, 863], half: [681, 714, 763, 809, 837], at: [758, 400] },
  { id: 'brisket', x: [496, 679], half: [545, 579, 616, 647, 665], at: [606, 662], small: [380, 850] },
  { id: 'front-shank', x: [674, 863], half: [691, 710, 743, 782, 818], at: [762, 735], small: [1130, 930] },
  { id: 'loin', x: [858, 1506], half: [928, 1028, 1193, 1352, 1442], at: [1190, 182] },
  { id: 'flank', x: [841, 1592], half: [905, 1010, 1181, 1347, 1455], at: [1130, 650] },
  { id: 'tender', x: [1499, 1914], half: [1563, 1622, 1713, 1797, 1852], at: [1712, 330] },
  { id: 'hind-shank', x: [1593, 1950], half: [1685, 1742, 1805, 1858, 1903], at: [1790, 700], small: [1400, 1090] },
  { id: 'tripe', x: [1102, 1375], half: [1144, 1183, 1238, 1294, 1333], at: [1238, 470] },
]
export const regionOf = (id: CutId) => REGIONS.find(region => region.id === id)!
/** Tripe is inside the animal, so it has no place on the map; it is drawn as an oval. */
export const TRIPE = { x: 1238, y: 480, rx: 139, ry: 76, turn: -12 } as const

/** The lines between the regions. */
export const LINES = [
  'M483 124L446 166L419 195L399 219L383 245L374 275L367 306L360 346L355 376L349 405L339 443L329 474',
  'M659 108L671 145L679 169L692 200L702 225', 'M702 225L676 293L661 338L648 392L639 437L649 481L659 518L675 565',
  'M675 565L633 567L606 571L574 581L541 598L506 625L477 649', 'M702 225L749 216L792 213L823 215L858 219', 'M861 119L864 159L861 198L858 219',
  'M858 219L853 316L851 399L855 490L859 558L864 627', 'M675 565L737 593L777 608L825 620L864 627', 'M675 565L677 648L678 712L680 788', 'M864 627L857 673L851 703L841 735',
  'M858 219L972 229L1082 238L1199 245L1313 249L1395 248L1503 238', 'M1507 136L1499 175L1499 205L1503 238',
  'M1503 238L1516 333L1526 387L1538 425L1555 466L1593 536', 'M1593 536L1650 555L1709 580L1771 610L1834 635L1864 646',
] as const

/** Percent of the carcass, bone in, for each large cut (University of Tennessee Extension PB1829). Used to share out the meat as the knife passes. */
export const PRIMAL_PERCENT: Record<Exclude<Primal, 'offal'>, number> = { chuck: 26.8, brisket: 3.8, shank: 3.1, ribLoin: 26.8, plateFlank: 13.5, round: 22.4 }
/** How a large cut is spread over the regions drawn inside it, by their area in the picture. */
const WITHIN: Partial<Record<CutId, [Exclude<Primal, 'offal'>, number]>> = {
  neck: ['chuck', .1043 / .1792], 'chuck-flap': ['chuck', .0166 / .1792], 'chuck-tender': ['chuck', .0583 / .1792], brisket: ['brisket', 1], 'front-shank': ['shank', 1],
  loin: ['ribLoin', 1], flank: ['plateFlank', 1], tender: ['round', .1356 / .1707], 'hind-shank': ['round', .0351 / .1707],
}
const WHOLE = Object.values(PRIMAL_PERCENT).reduce((a, b) => a + b)

/** How much of a region lies left of a column, 0–1. */
export function behind(region: Region, column: number) {
  const xs = [region.x[0], ...region.half, region.x[1]], parts = [0, .1, .25, .5, .75, .9, 1]
  if (column <= xs[0]) return 0
  for (let i = 1; i < xs.length; i++) if (column < xs[i]) return parts[i - 1] + (parts[i] - parts[i - 1]) * (column - xs[i - 1]) / (xs[i] - xs[i - 1])
  return 1
}
/** The part of all the meat that the knife has passed, 0–1. Tongue and tripe are offal and add nothing. */
export function meatBehind(column: number) {
  let sum = 0
  for (const region of REGIONS) { const part = WITHIN[region.id]; if (part) sum += PRIMAL_PERCENT[part[0]] * part[1] * behind(region, column) }
  return sum / WHOLE
}
/** The knife starts clear of the nose and has finished past the tail. */
export const KNIFE = { start: -46, end: 1990 } as const
export const isCut = (region: Region, column: number) => column >= region.x[1]
