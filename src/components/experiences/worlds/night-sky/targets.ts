import { Body, type AstroTime } from 'astronomy-engine'
import { project, type View } from './camera'
import type { Field } from './field'
import {
  bodyAt,
  clamp,
  dot,
  horizontal,
  PLANETS,
  rotate,
  starVector,
  type lightsAt,
  type Sky,
  type Star,
  type Vec,
} from './model'
import { extinction, limitingMagnitude } from './pollution'

type ObjectInfo = { star: Star; index: number } | { body: Body; dist: number; phase: number; time: AstroTime }
export type Target = ObjectInfo & { x: number; y: number; mag: number; height: number }
type Lights = ReturnType<typeof lightsAt>

export function pick(
  field: Field,
  sky: Sky,
  lights: Lights,
  view: View,
  w: number,
  h: number,
  city: boolean,
  finger?: { x: number; y: number },
  covered?: (x: number, y: number) => boolean,
) {
  if (finger && covered?.(finger.x / w, finger.y / h)) return
  let best = Infinity,
    result: Target | undefined
  const choose = (ray: Vec, height: number, mag: number, item: ObjectInfo) => {
    if (height < 0) return
    const q = project(view, w / h, ray)
    if (q.x < 0.012 || q.x > 0.988 || q.y < 0.065 || q.y > 0.87) return
    const d = finger
      ? Math.hypot(w * q.x - finger.x, h * q.y - finger.y)
      : Math.hypot((q.x - 0.5) * w, (q.y - 0.43) * h) * 0.032
    if (finger && d > clamp(18 - mag, 12, 26)) return
    const cost = d + (finger ? 0.94 : 2) * clamp(mag, -2, 7)
    if (cost < best && !covered?.(q.x, q.y)) {
      best = cost
      result = { ...q, ...item, mag, height }
    }
  }
  for (const [body, obj, mag] of [
    [Body.Sun, lights.sun, -26],
    [Body.Moon, lights.moon, -12],
  ] as const) {
    if (body === Body.Moon && lights.fraction < 0.002) continue
    choose(obj.ray, obj.apparent, mag, { body, dist: obj.dist, phase: lights.fraction, time: sky.time })
  }
  const visible = (ray: Vec, alt: number, mag: number) => {
    if (alt < 0) return false
    const dim = extinction(alt) + mag
    if (city && dim > limitingMagnitude(1)) return false
    const sun = lights.sun.alt
    const glare = (lo: number, hi: number) => {
      const k = clamp((sun - lo) / (hi - lo), 0, 1)
      return k * k * (3 - 2 * k)
    }
    const lunar = lights.fraction ** 2.1 * Math.sqrt(clamp(lights.moon.ray[2] * 1.4, 0, 1))
    const separation = Math.sqrt(Math.max(0, 2 - 2 * dot(lights.moon.ray, ray)))
    if (separation < lights.moonRadius) return false
    return dim + 0.11 + 8.5 * glare(-17, -2) + 5 * glare(-4, 4) + lunar * (2.4 + 4 * Math.exp(-4 * separation)) < 7.8
  }
  PLANETS.forEach(([body], i) => {
    const p = bodyAt(sky, body),
      mag = lights.planets[5 * i + 3]
    if (visible(p.ray, p.apparent, mag))
      choose(p.ray, p.apparent, mag, { body, dist: p.dist, phase: 1, time: sky.time })
  })
  if (lights.sun.alt > 2) return result
  // The catalogue is ordered by brightness. Bright stars have a slightly
  // larger touch target, but an exact tap can still resolve close pairs.
  for (let i = 0; i < field.stars.length; i++) {
    const star = field.stars[i]
    if (star.mag > (city ? 2.2 : finger ? 7.2 : 3.6)) break
    const pos = rotate(sky.rotation, starVector(sky, star))
    if (pos[2] < -0.014) continue
    const { ray, apparent } = horizontal(pos)
    if (visible(ray, apparent, star.mag)) choose(ray, apparent, star.mag, { star, index: i })
  }
  return result
}
