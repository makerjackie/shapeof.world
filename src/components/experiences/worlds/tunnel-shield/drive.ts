import { clamp, shield, screwFrom, screwTo } from './model.ts'

export const circle = 2 * Math.PI
export const radians = Math.PI / 180
export const shoe = -6.91
export const cutterRate = (shield.cutterRpm * circle) / 60
export const slope = Math.hypot(...screwFrom.map((x, i) => x - screwTo[i]))
export const travelTime = 11.4
export const pushTime = 4.8
// Leave a full beat for the cat to yawn, settle and look up before returning to the bowl.
export const leaveAwning = 17.106
export const reachBowl = leaveAwning + 1.495
export const finaleTime = 19.98
export const ease = (n: number) => {
  const u = clamp(n, 0, 1)
  return u * u * (3 - 2 * u)
}
export const part = (x: number, a: number, b: number) => ease((x - a) / (b - a))
export const mix = (a: number, b: number, u: number) => a + (b - a) * u

// Integrate a smooth deceleration analytically so the cutter has the same
// orientation when approached live, scrubbed backwards or opened by a link.
export function breakthroughAngle(seconds: number) {
  const t = clamp(seconds, 0, finaleTime)
  const u = clamp((t - 2.52) / 1.87, 0, 1)
  return 0.117 - cutterRate * (Math.min(t, 2.52) + 1.87 * (u - u ** 3 + 0.5 * u ** 4))
}

// Only the visual angle is enlarged. The differential stroke changes the
// heading towards the shorter side. The feet stay put on the previous ring.
export const bendScale = 20
export function stroke(fraction: number, steering: number, y = 0) {
  const u = clamp(fraction, 0, 1)
  const extension = shield.width * u
  const yaw = 0.004 * clamp(steering) * part(u, 0.13, 1)
  return { extension, yaw, length: extension - y * Math.sin(yaw) }
}

// Crown key, two neighbours and three standard segments. Cast both sides of
// each tapered joint from the same function so the ring closes at every x.
export const sequence = [3, 2, 4, 1, 5, 0] as const
export function bounds(index: number, x = 0) {
  const taper = x * 0.021
  let start = -0.5 * shield.segments[0] * radians
  for (let k = 0; k < index; k++) start += shield.segments[k] * radians
  const end = start + shield.segments[index] * radians
  return {
    start: start + (index === 0 ? -taper : index === 1 ? taper : 0),
    end: end + (index === 0 ? taper : index === 5 ? -taper : 0),
  }
}
export const centerAngle = (index: number) => {
  const { start, end } = bounds(index)
  return (start + end) * 0.5
}

// The exposed edge of one travelling plug. In the screw a particular clod
// advances one pitch per revolution in this ideal, non-slipping illustration.
export const feedEnd = 1.14,
  outlet = 6.34,
  beltStart = 6.67,
  beltEnd = 10.06,
  land = 10.61
export function clodAt(t: number) {
  const u = clamp((t - feedEnd) / (outlet - feedEnd), 0, 1)
  const turns = shield.flights * u
  // The screw is already turning when the marked clod enters it and
  // continues feeding the belt after that clod has fallen out.
  const phase = (shield.flights * circle * (t - feedEnd)) / (outlet - feedEnd)
  const spin = 0.089 * Math.sin(turns * circle)
  const run = (screwTo[0] - screwFrom[0]) / slope
  const rise = (screwFrom[1] - screwTo[1]) / slope
  const at = {
    x: mix(screwTo[0], screwFrom[0], u) + spin * rise,
    y: mix(screwTo[1], screwFrom[1], u) + spin * run,
    z: 0.427 + 0.033 * Math.cos(turns * circle),
    phase,
    size: 1,
    distance: u * slope,
  }
  if (t < feedEnd) {
    const q = part(t, 0, feedEnd)
    at.x = mix(-0.883, at.x, q)
    at.y = mix(-0.39, at.y, q)
    at.z = mix(0.505, at.z, q)
  } else if (t > outlet && t < beltStart) {
    const f = (t - outlet) / (beltStart - outlet)
    at.x -= 0.436 * f
    at.distance += 0.436 * f
    at.y = mix(screwFrom[1], 0.632, f * f)
    at.z -= 0.175 * f
  } else if (t >= beltStart) {
    const s = clamp((t - beltStart) / (beltEnd - beltStart), 0, 1)
    const f = clamp((t - beltEnd) / (land - beltEnd), 0, 1)
    const bounce = Math.max(0, t - land)
    at.x = mix(screwFrom[0] - 0.436, -20.43, s) - 1.735 * f - 0.115 * part(bounce, 0, 0.38)
    at.y =
      0.632 -
      1.481 * f * f +
      0.007 * Math.sin(s * circle * 15) +
      0.125 * Math.abs(Math.sin(bounce * 16)) * Math.exp(-8 * bounce)
    at.z = 0.285 + 0.032 * Math.sin(s * 34) + 0.141 * f
    at.distance += 0.436 + 10.688 * s + 1.735 * f
  }
  return at
}

// Unwrapped signed angle since the last blade crossed a seam in the face.
// The cutter rolls over it first. The scraper follows the axle by 337 mm.
// The three roller mounts lie 24 mm to one side of each radial centreline.
export function crossing(angle: number, radius: number, cut: number, direction: number, roller = false) {
  const pitch = circle / 6
  const a = (-angle - cut) * direction - (roller ? direction * Math.atan2(0.024, radius) : Math.atan2(0.337, radius))
  return ((a % pitch) + pitch) % pitch
}

// Once released, each clod rolls back through the opening and gravity
// finishes the fall even if the viewer lets go of the cutter wheel.
export function peeled(age: number, radius: number, cut: number, direction: number) {
  const shear = part(age, 0, 0.338)
  const fall = clamp(age - 0.238, 0, 0.446)
  const v = -cut - direction * (0.061 * shear + 0.181 * fall)
  return {
    x: 0.322 - 0.522 * shear - 1.081 * fall,
    y: radius * Math.cos(v) - 0.5 * 9.81 * fall * fall,
    z: radius * Math.sin(v),
    spin: 1.37 * shear + 7.1 * fall,
    size: 1 - part(age, 0.437, 0.638),
  }
}
