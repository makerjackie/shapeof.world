import { mix, smooth } from '../model'
import type { V } from '../geometry'

/** Two links close the leg between a planted foot and a descending pelvis.
 * The seated knee stays just beyond the edge of the waiting-room cushion. */
export function waitingKnee(side: number, hip: V, ankle: V, size: number, sit: number): V {
  const dy = hip[1] - ankle[1], dz = ankle[2] - hip[2]
  const span = Math.hypot(dy, dz)
  const straight = Math.hypot(.823 / 2, (.035 * side + .005) / 2, .029)
  const upper = mix(straight, Math.hypot(.445, .095 - .057 / size), sit)
  const lower = mix(straight, Math.hypot(.524 / size - .092, .033 + .024 * side), sit)
  const along = .5 + (upper ** 2 - lower ** 2) / (2 * span ** 2)
  const out = Math.sqrt(Math.max(0, upper ** 2 - (span * along) ** 2)) / span
  return [side * mix(.097, .102, sit), hip[1] - along * dy + out * dz, hip[2] + along * dz + out * dy]
}

/** Hands swing clear of the seat arms, then settle on either side of the bag. */
export function waitingArms(
  side: number, width: number, hip: number, shoulder: V, shoulderZ: number,
  sway: number, sit: number, bow: number, palm: number,
): [V, V, V] {
  const bag = side === 1
  const unfold = smooth(.06, .97, sit)
  const elbow: V = [
    side * mix(.218 * width + (bag ? .018 : 0), bag ? .228 : .196, sit),
    mix(hip + .176, shoulder[1] - .278, sit) - .032 * bow,
    shoulderZ - .049 + .04 * sit + .017 * bow,
  ]
  const wrist: V = [
    side * mix(.204 * width + (bag ? .068 : 0), bag ? .212 : .124, unfold),
    hip + mix(-.077 + .006 * sway, bag ? .145 : .122, palm) - .015 * bow,
    shoulderZ + mix(.057, bag ? .269 : .262, palm) + .031 * bow,
  ]
  const fingers: V = [
    wrist[0] - side * mix(.009, bag ? .068 : .038, palm),
    wrist[1] - mix(.133, bag ? .061 : .044, palm),
    wrist[2] + mix(.033, bag ? .1 : .118, palm),
  ]
  return [elbow, wrist, fingers]
}
