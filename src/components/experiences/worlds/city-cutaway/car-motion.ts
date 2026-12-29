/** A fictional fastback. Dimensions in metres, measured from the midpoint
 * between wheel axles. The same contact centres drive the splash animation. */
export const HERO = { lane: 4.8, axle: 1.43, track: .805, radius: .352, length: 4.76 } as const

/** Cars enter at the western edge of the block and leave over the bridge. */
export const loop = 148
export const wrap = (x: number) => (((x + 64) % loop) + loop) % loop - 64
export const heroX = (distance: number) => wrap(distance - 3.5)

/** The same two axles reach the low spot on every pass. Both vehicles use
 * this wheelbase. The closest one owns the spray, reflection and audio. */
export const trailingOffset = 58
export function crossingX(distance:number) {
  const lead=heroX(distance), next=wrap(distance+trailingOffset)
  return Math.abs(lead)<Math.abs(next)?lead:next
}
