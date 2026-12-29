import type { View } from './camera'
import { catalogue, clamp, direction, dot, RAD, readStar, RECORD, rotate, type Sky, type Star, type Vec } from './model'

/** Keep the astrometry on the GPU during time scrubbing. The scalar
 * starVector and the vertex shader propagate the same tangent vectors. */
export class Field {
  readonly stars: Star[]
  readonly index = new Map<number, number>()
  readonly motion: Float32Array
  readonly sources: Float32Array
  readonly trails: Float32Array
  constructor(data: ArrayBuffer, sky: Sky) {
    this.trails = catalogue(data, sky)
    const view = new DataView(data)
    this.stars = Array.from({ length: view.byteLength / RECORD }, (_, i) => readStar(view, i))
    this.motion = new Float32Array(this.stars.length * 3)
    this.sources = this.trails.slice()
    this.stars.forEach((s, i) => {
      this.index.set(s.hip, i)
      this.sources.set(direction(-s.ra, s.dec), 5 * i)
      const east = direction(-s.ra - 90, 0),
        north = direction(-s.ra, s.dec + 90)
      for (let j = 0; j < 3; j++) this.motion[3 * i + j] = ((s.east * east[j] + s.north * north[j]) * RAD) / 3_600_000
    })
  }
  find(hip: number) {
    return this.stars[this.index.get(hip)!]
  }
}

/** Group exposures by angular distance from the visible pole. A strip
 * stays on one small circle throughout a sidereal day. Even when the
 * photographer gestures backwards no off-frame ring can enter the shot.
 * Leave room for refraction, the halo and the width of the strip. */
export function trailGeometry(points: Float32Array, origin: Sky) {
  const side = origin.observer.latitude < 0 ? -1 : 1
  const rings: Array<{ distance: number; index: number }> = []
  for (let i = 0; i < points.length; i += 5) {
    const dir: Vec = [points[i], points[i + 1], points[i + 2]]
    const k = side * dot(rotate(origin.rotation, dir), origin.pole)
    if (k < -0.65 || points[i + 3] > 5.32 + 1.89 * clamp((k - 0.81) / 0.16, 0, 1)) continue
    rings.push({ distance: Math.acos(clamp(k, -1, 1)), index: i })
  }
  rings.sort((a, b) => a.distance - b.distance)
  const vertices = new Float32Array(5 * rings.length)
  const radii = new Float32Array(rings.length)
  rings.forEach(({ distance, index }, i) => {
    radii[i] = distance
    vertices.set(points.subarray(index, index + 5), 5 * i)
  })
  function count(sky: Sky, camera: View, aspect: number) {
    // During a transition the interpolated rotation may not share the
    // original pole. In that case draw the whole set until the move ends.
    if (sky.rotation !== origin.rotation) return radii.length
    const axis = direction(camera.az, camera.alt)
    const offset = Math.acos(clamp(side * dot(axis, sky.pole), -1, 1))
    const dx = Math.max(camera.x, 1 - camera.x) * aspect
    const dy = Math.max(camera.y, 1 - camera.y)
    const angle = 2 * Math.atan(Math.hypot(dx, dy) / (2 * camera.focal))
    const limit = angle + offset + 2.5 * RAD
    let lo = 0,
      hi = radii.length
    while (lo < hi) {
      const middle = (lo + hi) >> 1
      if (radii[middle] <= limit) lo = middle + 1
      else hi = middle
    }
    return lo
  }
  return { vertices, count }
}
