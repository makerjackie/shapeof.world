import type { Section } from './section'
import { project, type Lens, type Pose } from './optics'

export const radius = (l: Lens) => l.tall
  ? Math.min(.438 * l.width, .214 * l.height)
  : Math.min(.248 * l.width, .342 * l.height)

export function focusPoint(l: Lens, pose: Pose, s: Section) {
  return project(l, pose, [s.x, (s.heights[0] + s.heights[2]) / 2, s.z])
}

// Compare the on-screen width per unit in the loupe with one unit along
// the long edge of the plate at the focus. The latter has constant depth.
export function enlargement(l: Lens, pose: Pose, s: Section, zoom: number) {
  const depth = focusPoint(l, pose, s)[2]
  const px = pose.scale * l.camera[2] / (6.2 + depth)
  return radius(l) * .906 * fieldOfView(s, zoom).scale / px
}


export const WIDTH = 768
const sin = Math.sin(.746), cos = Math.cos(.746)
const ease = (t: number) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t) }

// Rotate *both* axes in the plane, and enlarge them by exactly the same
// factor. Keep the lower pair in the field as its neighbour moves past
// the brass rim. Neither the measured gap nor a trajectory is exaggerated.
export function fieldOfView(section: Section, zoom: number) {
  const y = section.heights, wide = y[2] - y[0], fine = y[1] - y[0]
  const middle = .83 / wide, last = 1.52 / fine
  const scale = zoom <= 1
    ? middle * Math.pow(Math.min(1, 1.24 / middle), 1 - zoom)
    : middle * Math.pow(last / middle, zoom - 1)
  const center = fine * .5 + .47 * wide * (1 - ease((zoom - 1.01) / .176))
  return { scale, center }
}

// Short line segments between consecutive solved intersections. A column
// outside the sampled interval has no ink. No reflected or duplicated curve.
export function scan(section: Section, zoom: number, pixels: Float32Array) {
  const { scale, center } = fieldOfView(section, zoom)
  const width = pixels.length / 4
  pixels.fill(4)
  for (let j = 0; j < 4; j++) {
    const path = section.strands[j]
    let index = 0
    for (let i = 0; i < width; i++) {
      const u = (2 * (i + .5) / width - 1) / scale
      while (index + 2 < path.length && path[index + 2] * cos + (path[index + 3] - center) * sin < u) index += 2
      if (index + 2 >= path.length) break
      const x = path[index], y = path[index + 1] - center
      const dx = path[index + 2] - x, dy = path[index + 3] - path[index + 1]
      const t = (u - cos * x - sin * y) / (cos * dx + sin * dy)
      if (t >= 0 && t <= 1) pixels[4 * i + j] = ((y + t * dy) * cos - (x + t * dx) * sin) * scale
    }
  }
}
