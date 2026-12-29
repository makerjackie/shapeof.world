import { Euler, Vector3 } from 'three'
import { clamp, ease } from './model'

// Seconds from the onset of the same rustle, including the middle gust
// when the loose blade brushes the tip of the one still on the branch.
export const CONTACT = 1.461
export const RUSTLE = 3.86
export const twilight = (t: number) => 0.25 * ease(t / 1.5) + 0.75 * ease((t - 1.81) / 1.78)

const flutter = (t: number, rate: number, decay: number) => (t <= 0 ? 0 : Math.sin(t * rate) * Math.exp(-t * decay))
const leafAxis = new Vector3(1, 0, 0)
const still = new Euler(0.39, -0.108, 0.52, 'ZYX')
const touch = new Euler(-0.32, 0.143, -2.52, 'ZYX')

/**
 * Relative to the point of contact in a camera-aligned frame. The two poses
 * share a 3D tip, not just a projected location. The anchored leaf rotates
 * at its petiole, the falling one about its centre. A brief impulse sends
 * the latter towards the lens, clear of the branch as their paths cross.
 */
export function flight(time: number, aspect: number) {
  const d = time - CONTACT
  const narrow = aspect < 0.9
  const span = narrow ? Math.min(0.276, aspect * 0.523) : 0.322
  const scale = narrow ? 0.84 * span : 0.912 * span
  const hit = new Vector3(((narrow ? 0.21 : 0.371) - 0.5) * aspect, narrow ? -0.176 : -0.096, 0)
  const rebound = flutter(d, 14.7, 4.2)
  const fluttering = flutter(d, 10.61, 2.8)
  const reach = clamp(aspect / 0.92, 0.45, 1.25)
  const sway = 0.017 * Math.sin(4.5 * d)
  const stem = hit.clone().addScaledVector(leafAxis.clone().applyEuler(still), -scale)
  const attached = new Euler(
    still.x + 0.066 * Math.sin(3.1 * d) + 0.243 * fluttering,
    still.y + 0.061 * rebound,
    still.z + sway - 0.276 * rebound,
    'ZYX',
  )
  const rotation = new Euler(
    touch.x + 0.759 * Math.sin(d * 4.469) - 0.41 * Math.sin(d * 6.67) + 0.325 * fluttering,
    touch.y + 0.236 * Math.sin(d * 3.676) - 0.09 * rebound,
    touch.z + 0.349 * Math.sin(d * 3.803) - 0.257 * rebound - 0.126 * d,
    'ZYX',
  )
  const centre = hit.clone().addScaledVector(leafAxis.clone().applyEuler(touch), -span * 0.5)
  centre.x += reach * (-0.181 * d + 0.028 * Math.sin(3.71 * d) - 0.057 * Math.sin(2.135 * d))
  centre.y += -0.332 * d + 0.032 * Math.sin(4.46 * d) - 0.049 * d * Math.abs(d) + 0.065 * fluttering
  centre.z += 0.035 * Math.sin(4.17 * d) + 0.055 * d + 0.094 * ease(d / 0.37)
  const root = centre.addScaledVector(leafAxis.clone().applyEuler(rotation), -span * 0.5)
  return { root, rotation, span, stem, attached, scale }
}
