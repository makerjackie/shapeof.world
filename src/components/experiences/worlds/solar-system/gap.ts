/**
 * The stop between the Earth and the Moon. The camera backs away from the Earth until the Moon comes into view and
 * leaves the empty space alone for a moment. Then the seven other planets move into it, one after another. Sizes and
 * distances share one scale from beginning to end. Time runs from 0 to 1.
 */
import { ROW } from './model'

const clamp = (x: number) => Math.min(1, Math.max(0, x))
const FIRST = .42, LAST = .93, EACH = .15
/** Both worlds are in the picture and nothing lies between them. */
export const EMPTY = .36
/** How far the camera has backed away: 0 beside the Earth, 1 with the Moon in view. */
export const retreat = (at: number) => { const t = clamp(at / .31); return t * t * (3 - 2 * t) }
/** How far planet number i of the row has come, 0 outside the picture and 1 in its place. */
export const arrival = (at: number, i: number) => 1 - (1 - clamp((at - FIRST - i * (LAST - FIRST - EACH) / (ROW.length - 1)) / EACH)) ** 3
export const settled = (at: number) => ROW.filter((_, i) => arrival(at, i) > .999).length
