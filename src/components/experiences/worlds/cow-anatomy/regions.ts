/**
 * Where the eleven Chaoshan cuts sit on the plate, in the plate's own units (2000 × 1252), after table 2 and
 * figure A.19 of the Chaozhou standard DB4451/T 9—2024. Culinary regions, not the borders of single muscles.
 * `regions.png` is the same thing as a map: grey value ÷ 16 is the number of a piece in PIECES; 0 is the rest of the animal.
 */
import type { CutId, Primal } from './cow-data'

export const PLATE = { w: 2000, h: 1252 } as const

export type Region = {
  id: CutId
  /** Its middle: labels and leader lines start here. */
  at: readonly [number, number]
  /** Where the name goes if there is no room on the region itself: always, or on small screens only. */
  beside?: readonly [number, number]
  small?: readonly [number, number]
}

/** The order is the number a cut has on the map, counted from 1. */
export const REGIONS: readonly Region[] = [
  { id: 'tongue', at: [118, 462], beside: [150, 620] },
  { id: 'neck', at: [694, 168], small: [560, 20] },
  { id: 'chuck-flap', at: [768, 306] },
  { id: 'chuck-tender', at: [752, 496] },
  { id: 'brisket', at: [596, 668], small: [380, 850] },
  { id: 'front-shank', at: [752, 745], small: [1010, 930] },
  { id: 'loin', at: [1190, 182] },
  { id: 'flank', at: [1240, 690] },
  { id: 'tender', at: [1712, 330] },
  { id: 'hind-shank', at: [1790, 700] },
  { id: 'tripe', at: [1112, 500] },
]
export const regionOf = (id: CutId) => REGIONS.find(region => region.id === id)!
/** The omasum lies inside, opposite ribs seven to eleven and on the far side, so it is only an oval and not on the map. */
export const TRIPE = { x: 1112, y: 500, rx: 118, ry: 88, turn: -8 } as const

/** The lines between the regions. */
export const LINES = [
  'M483 124L446 166L419 195L399 219L383 245L374 275L367 306L360 346L355 376L349 405L339 443L329 474',
  'M566 114L572 132L576 147L581 159L588 172L596 184L606 195L618 206L631 215L646 223L662 229L678 232L695 234L713 234L729 231L745 227L760 221L774 214L785 205L794 196L801 185L806 174L809 161L813 147L816 118',
  'M699 234L676 293L661 338L648 392L639 437L649 481L659 518L675 565', 'M646 402L681 395L704 392L729 390L755 389L779 389L801 391L821 393L852 397',
  'M675 565L633 567L606 571L574 581L541 598L516 616', 'M861 119L864 159L861 198L858 219',
  'M858 219L853 316L851 399L855 490L859 558L864 627', 'M675 565L737 593L777 608L825 620L864 627', 'M675 565L677 648L678 712L680 770', 'M864 627L857 673L851 703L843 728',
  'M858 219L972 229L1082 238L1199 245L1313 249L1395 248L1503 238', 'M1507 136L1499 175L1499 205L1503 238',
  'M1503 238L1516 333L1526 387L1538 425L1555 466L1593 536', 'M1593 536L1650 555L1709 580L1771 610L1834 635L1864 646',
] as const

/** Percent of the carcass, bone in, for each large cut (University of Tennessee Extension PB1829). Used to share out the meat between the pieces. */
export const PRIMAL_PERCENT: Record<Exclude<Primal, 'offal'>, number> = { chuck: 26.8, brisket: 3.8, shank: 3.1, ribLoin: 26.8, plateFlank: 13.5, round: 22.4 }

/** What the knife takes off the wall in one go. The neck around 脖仁 shares its dish, and long cuts come off in two. */
export type Piece = {
  /** Its number on the map. */
  id: number
  /** The dish it lands in. */
  cut: CutId
  /** First and last column: it comes off when the knife has passed the last. */
  x: readonly [number, number]
  /** The large cut it belongs to and its part of that cut, by area in the picture. Offal is not weighed. */
  of?: readonly [Exclude<Primal, 'offal'>, number]
}
export const PIECES: readonly Piece[] = [
  { id: 1, cut: 'tongue', x: [62, 150] },
  { id: 2, cut: 'neck', x: [568, 818], of: ['chuck', .0203 / .1792] },
  { id: 3, cut: 'chuck-flap', x: [646, 863], of: ['chuck', .0294 / .1792] },
  { id: 4, cut: 'chuck-tender', x: [639, 863], of: ['chuck', .0331 / .1792] },
  { id: 5, cut: 'brisket', x: [496, 679], of: ['brisket', 1] },
  { id: 6, cut: 'front-shank', x: [674, 863], of: ['shank', 1] },
  { id: 7, cut: 'loin', x: [858, 1190], of: ['ribLoin', .0275 / .0556] },
  { id: 8, cut: 'flank', x: [841, 1110], of: ['plateFlank', .1105 / .2802] },
  { id: 9, cut: 'tender', x: [1499, 1715], of: ['round', .0684 / .1706] },
  { id: 10, cut: 'hind-shank', x: [1593, 1950], of: ['round', .0351 / .1706] },
  { id: 11, cut: 'tripe', x: [994, 1230] },
  { id: 12, cut: 'neck', x: [327, 697], of: ['chuck', .0964 / .1792] },
  { id: 13, cut: 'loin', x: [1190, 1506], of: ['ribLoin', .0281 / .0556] },
  { id: 14, cut: 'flank', x: [1110, 1592], of: ['plateFlank', .1697 / .2802] },
  { id: 15, cut: 'tender', x: [1715, 1914], of: ['round', .0671 / .1706] },
]
/** The cut under a grey value of the map, or none. */
export const cutAt = (grey: number) => PIECES.find(piece => piece.id * 16 === grey)?.cut

const WHOLE = Object.values(PRIMAL_PERCENT).reduce((a, b) => a + b)
/** The part of all the meat that is in this piece, 0–1. */
export const meatIn = ({ of }: Piece) => of ? PRIMAL_PERCENT[of[0]] * of[1] / WHOLE : 0
/** The knife starts clear of the nose and has finished past the tail. */
export const KNIFE = { start: -46, end: 1990 } as const
export const isCut = (piece: Piece, column: number) => column >= piece.x[1]
/** The part of all the meat in the dishes once the knife rests at a column, 0–1: only what has come off is weighed. */
export const meatBehind = (column: number) => PIECES.reduce((sum, piece) => sum + (isCut(piece, column) ? meatIn(piece) : 0), 0)
