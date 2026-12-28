/**
 * What a fed beef steer turns into, by weight. Two sources, both percent of live weight in the end:
 *
 * - South Dakota State University Extension, "How Much Meat Can You Expect from a Fed Steer?":
 *   1,200 lb alive, a 750 lb carcass, and from it 490 lb of boneless trimmed beef, 150 lb of fat, 110 lb of bone.
 * - What leaves before the carcass is weighed: FAO, "Slaughterhouses" (X6114E), table 3, and for the hide the
 *   FAO range for cattle of 6–8% (X6552E). Whatever those two do not cover is "water and the rest":
 *   blood, feed still in the stomachs, water lost on the way.
 */
export const STEER_LB = { live: 1200, carcass: 750, meat: 490, fat: 150, bone: 110 } as const
export const BEFORE_CARCASS_PERCENT = { offal: 16, hide: 7.5 } as const

/** The animal on the wall. */
export const LIVE_KG = 600
/** One helping of raw boneless beef, a round figure for comparison. */
export const HELPING_G = 100

/** From the head to the tail, the order in which the animal is divided on the page. */
export const SHARES = ['offal', 'other', 'hide', 'bone', 'fat', 'meat'] as const
export type Share = (typeof SHARES)[number]

const near5 = (kg: number) => Math.round(kg / 5) * 5

/** To the nearest five kilograms: the sources are averages and say so. The last group closes the sum. */
export function shareKg(live = LIVE_KG): Record<Share, number> {
  const of = (lb: number) => near5((live * lb) / STEER_LB.live)
  const meat = of(STEER_LB.meat), fat = of(STEER_LB.fat), bone = of(STEER_LB.bone)
  const hide = near5((live * BEFORE_CARCASS_PERCENT.hide) / 100), offal = near5((live * BEFORE_CARCASS_PERCENT.offal) / 100)
  return { offal, other: live - meat - fat - bone - hide - offal, hide, bone, fat, meat }
}

export const helpings = (kg: number) => Math.floor((kg * 1000) / HELPING_G)
/** One helping a day, in whole years. */
export const yearsOfHelpings = (kg: number) => Math.floor(helpings(kg) / 365)

/** Hotpot dunks at 100–125 g each, from the Chaozhou standard. */
export function servings(kgLow: number, kgHigh: number) {
  return { low: Math.floor((kgLow * 1000) / 125), high: Math.floor((kgHigh * 1000) / 100) }
}

/** Running total of the picture's own area from left to right, at every 2.5%: `AREA[n]` is the column where n / 40 of the animal lies behind. */
export const AREA = [0, 143, 219, 295, 372, 444, 506, 562, 610, 652, 688, 718, 752, 791, 831, 863, 894, 934, 986, 1038, 1089, 1140, 1190, 1239, 1287, 1336, 1387, 1440, 1494, 1544, 1586, 1623, 1658, 1691, 1727, 1766, 1807, 1842, 1871, 1907, 1962] as const

/** The column that has this much of the animal, 0–1, on its left. */
export function columnAt(part: number) {
  const at = Math.max(0, Math.min(1, part)) * (AREA.length - 1), i = Math.min(AREA.length - 2, Math.floor(at))
  return AREA[i] + (AREA[i + 1] - AREA[i]) * (at - i)
}

/** Where the animal is divided so that each piece has the area its weight says: seven columns for six pieces. */
export function divisions(live = LIVE_KG) {
  const kg = shareKg(live)
  let sum = 0
  return [0, ...SHARES.map(name => Math.round(columnAt((sum += kg[name]) / live)))]
}
