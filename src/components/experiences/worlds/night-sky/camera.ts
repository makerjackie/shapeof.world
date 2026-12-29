import { clamp, direction, horizontal, RAD, rotate, wrap, type lightsAt, type Sky, type Vec } from './model'

export type View = { az: number; alt: number; x: number; y: number; focal: number }

export function camera(sky: Sky, lights: ReturnType<typeof lightsAt>, tall: boolean, trails: boolean): View {
  const lat = sky.observer.latitude
  if (trails) {
    // Place the optical axis through the pole when possible. A stereographic
    // lens then maps every small circle around it to a concentric circle.
    const alt = clamp(Math.abs(lat), tall ? 31 : 23, tall ? 56 : 45)
    const y = tall ? .51 : .435
    return {
      az: lat < 0 ? 180 : 0, alt, x: tall ? .5 : .565, y,
      focal: (.90 - y) / (2 * Math.tan(alt * RAD * .5)),
    }
  }
  const here = (ra: number, dec: number) => horizontal(rotate(sky.rotation, direction(-ra, dec)))
  const belt = here(84, -1), centre = here(266.4, -29)
  const { moon, sun } = lights
  // Frame what's up tonight. The sky itself is never moved to suit the camera.
  let target = lat < 0 ? 0 : 180
  if (sun.alt > -13) target = moon.alt > 7 && moon.alt < 58 && lights.fraction > .02 ? moon.az : sun.az
  else if (lights.fraction > .78 && moon.alt > 9 && moon.alt < 70) target = moon.az
  else if (centre.alt > 11 && centre.alt < 66) target = centre.az
  else if (belt.alt > 18 && belt.alt < 70) target = belt.az
  else if (moon.alt > 13 && moon.alt < 55 && lights.fraction > .16) target = moon.az
  else {
    // The Milky Way runs through all of these fields.
    const fields = [here(310, 42), here(162, -59), here(22, 61), here(100, -10)]
    target = fields.sort((a,b) => Math.abs(a.alt - 37) - Math.abs(b.alt - 37))[0].az
  }
  if (target === moon.az) {
    // Let a low crescent fill more of the view by tightening the whole lens.
    const alt = clamp(.75 * moon.alt, 10, 46)
    const focal = (tall ? .41 : .46) / (2 * Math.tan(.5 * RAD * alt))
    const x = tall ? (sun.alt > -13 ? (lat > 0 ? .39 : .61) : .52) : .665
    return { az: target, alt, x, y: .5 + .054 * clamp((21 - alt) / 8,0,1), focal }
  }
  const winter = target === belt.az
  const x = winter ? (tall ? .565 : .676) : (tall ? .51 : .645)
  const alt = (tall ? 37 : 30) + (winter ? (tall ? 5 : 7) : 0)
  const focal = (tall ? .38 : .43) / (2 * Math.tan(alt * RAD * .5))
  return { az: target, alt, x, y: .5, focal }
}

export function interpolate(from: View, to: View, k: number): View {
  const mix = (a: number, b: number) => a + k * (b - a)
  return {
    az: from.az + k * (wrap(to.az - from.az + 180) - 180), alt: mix(from.alt, to.alt),
    x: mix(from.x, to.x), y: mix(from.y, to.y), focal: mix(from.focal, to.focal),
  }
}

export function basis(view: View) {
  return [...direction(view.az + 90, 0), ...direction(view.az, view.alt + 90), ...direction(view.az, view.alt)]
}

// Undo the same stereographic lens the shaders use, so a star follows the finger.
export function unproject(view: View, w: number, h: number, x: number, y: number): Vec {
  const f = 2 * h * view.focal
  const a = (x - w * view.x) / f, b = (h * view.y - y) / f, r = a * a + b * b
  return [2 * a / (1+r), 2 * b / (1+r), (1-r) / (1+r)]
}
export function grab(view: View, start: Vec, end: Vec): View {
  const anchor = horizontal(rotate(basis(view), start))
  const [x,y,z] = end
  // For a ray beyond the zenith the inverse sine has two solutions. Stay
  // on the original side, even for a zero-length drag after a pinch.
  const pitch = Math.asin(clamp(Math.sin(anchor.alt * RAD) / Math.max(1e-8, Math.hypot(y,z)), -1, 1))
  const behind = start[2] * Math.cos(view.alt * RAD) < start[1] * Math.sin(view.alt * RAD)
  const degrees = ((behind ? Math.PI - pitch : pitch) - Math.atan2(y,z)) / RAD
  const alt = clamp(wrap(degrees - view.alt + 180) + view.alt - 180, 7, 89.9)
  const az = anchor.az - Math.atan2(x, z * Math.cos(alt * RAD) - y * Math.sin(alt * RAD)) / RAD
  // At the zenith azimuth is undefined. Blend into the angle swept by
  // the pointer itself, keeping the horizon level instead of rolling it.
  const t = clamp((anchor.alt - 67) / 17, 0, 1)
  const sweep = (i: number) => 2 * (Math.atan2(start[i],1+start[2]) - Math.atan2(end[i],1+end[2])) / RAD
  const delta = wrap(view.az + sweep(0) - az + 180) - 180
  return { ...view, alt: clamp(alt + t * (view.alt + sweep(1) - alt), 7, 89.9), az: wrap(az + t * delta) }
}
