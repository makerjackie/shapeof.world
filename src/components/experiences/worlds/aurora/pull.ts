/** The way out: from the height of the space station to where the whole magnetic field fits into the picture. */
import { Vector3 } from 'three'
import { mix, smooth } from './air'

/** An eye in the frame of place.ts, in Earth radii. `fov` in degrees, from the bottom of the picture to the top. */
export type Eye = { at: Vector3; ahead: Vector3; up: Vector3; fov: number }

export const pullSeconds = 8.5
/** Until `near` the curtains are drawn as they hang; between the two the picture passes over to the small Earth. */
export const handOver = { near: 0.17, far: 0.3 } as const

/** Part of the way, 0 to 1. Height grows by the same share each moment; the look swings from the lights ahead to the Earth and at last to the middle of the field. */
export function pullOut(from: Eye, to: Eye, look: Vector3, t: number): Eye {
  const s = smooth(0, 1, t), near = from.at.length(), far = to.at.length(), high = Math.exp(mix(Math.log(near - 1), Math.log(far - 1), s))
  const a = from.at.clone().divideScalar(near), b = to.at.clone().divideScalar(far), wide = Math.acos(Math.min(1, Math.max(-1, a.dot(b)))), k = smooth(0.3, 1, t), sine = Math.sin(wide)
  const way = sine < 1e-4 ? a : a.multiplyScalar(Math.sin((1 - k) * wide) / sine).addScaledVector(b, Math.sin(k * wide) / sine), at = way.multiplyScalar(1 + high)
  const lights = from.at.clone().addScaledVector(from.ahead, 0.24), goal = lights.multiplyScalar(1 - smooth(0, 0.42, t)).addScaledVector(look, smooth(0.5, 1, t))
  return { at, ahead: goal.sub(at).normalize(), up: from.up.clone().lerp(to.up, smooth(0, 0.4, t)).normalize(), fov: mix(from.fov, to.fov, s) }
}
