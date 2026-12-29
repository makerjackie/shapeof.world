import type { Point } from './light'

/**
 * Where the big drop is on the page. The Sun is off to the right, so its light comes in from the right and the rainbow
 * leaves to the right again, clear of the words on the left.
 */
export type Place = { cx: number; cy: number; radius: number; sun: number }

const DEG = Math.PI / 180

/** The camera is tilted so that this is how steeply the sunlight comes down in the picture: both beams stay long. */
const SLANT = 20

/** Little room: words, drop and controls have to share a short page. */
export const tight = (width: number, height: number) => height < (height > width ? 700 : 511)

export function dropPlace(width: number, height: number): Place {
  const short = tight(width, height)
  if (height > width) {
    const radius = Math.min(width * .36, height * (short ? .145 : .168))
    return { cx: Math.max(width * .41, radius + 18), cy: height * (short ? .55 : .5), radius, sun: SLANT }
  }
  const radius = Math.min(height * (short ? .255 : .27), width * .19)
  return { cx: width * (short ? .64 : .5), cy: height * (short ? .42 : .455), radius, sun: SLANT }
}

/** The way the light travels, on a page whose y goes up. */
export const lightWay = (sun: number): Point => [-Math.cos(sun * DEG), -Math.sin(sun * DEG)]

/** From the drop's own frame, in which light travels along +x, to the page. */
export function toPage({ cx, cy, radius, sun }: Place, [x, y]: Point): Point {
  const [ax, ay] = lightWay(sun)
  return [cx + radius * (x * ax + y * ay), cy - radius * (x * ay - y * ax)]
}

/** How far a drag moves the beam away from the middle of the drop. */
export function dragAcross({ radius, sun }: Pick<Place, 'radius' | 'sun'>, dx: number, dy: number) {
  const [ax, ay] = lightWay(sun)
  return (dx * ay + dy * ax) / radius
}
