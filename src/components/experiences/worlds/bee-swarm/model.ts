/** Millimetres on the bees, metres in the orchard, seconds on both clocks.
 * Bearings are clockwise from the solar azimuth. All measurements in SOURCES.md. */
export const shots = ['cluster', 'scout', 'measure', 'dance', 'vote', 'quorum', 'flight'] as const
export type Shot = (typeof shots)[number]
export type Site = { metres: number; bearing: number }
export type Point = { x: number; y: number }
export const PI = Math.PI, DEG = PI / 180
export const NEAR = 100, FAR = 1700
export const FIRST: Site = { metres: 410, bearing: 41 * DEG }
export const SECOND: Site = { metres: 1310, bearing: -52 * DEG }
export const clamp = (x: number, min = 0, max = 1) => Math.min(max, Math.max(min, x))
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const smooth = (v: number) => { const t = clamp(v); return t * t * (3 - 2 * t) }
export const wrap = (rad: number) => Math.atan2(Math.sin(rad), Math.cos(rad))
export function random(seed: number) {
  const draw = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  draw.state=()=>seed>>>0
  return draw
}

// Kohl & Rutschmann (2021), Table 2. The return is not part of the distance signal.
export function timing(metres: number) {
  const km = clamp(metres, NEAR, FAR) / 1000
  const waggle = .1993 - (2.0018 / .6717) * Math.expm1(-.6717 * km)
  const back = 1.3712 + .5238 * km
  return { waggle, back, circuit: waggle + back }
}

/** Position on a vertical surface with +y up. */
export function along(angle: number, forward: number, right = 0): Point {
  return { x: Math.sin(angle) * forward + Math.cos(angle) * right, y: Math.cos(angle) * forward - Math.sin(angle) * right }
}
const add = (a: Point, b: Point) => ({ x: a.x + b.x, y: a.y + b.y })

// Landgraf et al. (2011), Table 1. These are means, not constants of the species.
export const HZ = 12.67, SPEED = 15.04
const SIDE = 2.64 / 2, TURN = 13.89 * DEG / 2
const DIVERGENCE = 22.11 * DEG

/** Alternating scatter. Consecutive left/right pairs bracket the bearing.
 * The spread at 230 m comes from feeder dances. The taper is illustrative. */
export function scatter(metres: number, run: number) {
  const variability = 1 + .2 * Math.sin(Math.floor(run / 2) * 2.4)
  return (run % 2 ? -1 : 1) * DIVERGENCE / 2 * Math.sqrt(230 / Math.max(230, metres)) * variability
}

export type Pose = Point & { angle: number; waggle: number; rocking: number; run: number; heading: number }
/** During a drag let the user inspect the mean heading at the foot of the run.
 * Ease from there into the first real (slightly off-axis) run when released. */
export function aim(site: Site, centred = false): Pose {
  const distance = centred ? 0 : -SPEED * timing(site.metres).waggle * .5
  return { ...along(site.bearing,distance), angle:site.bearing, heading:site.bearing, waggle:0, rocking:0, run:0 }
}

export function interpolatePose(from: Pose, to: Pose, t: number): Pose {
  const amount = smooth(t)
  return {
    x: mix(from.x,to.x,amount), y: mix(from.y,to.y,amount),
    angle: from.angle + wrap(to.angle - from.angle) * amount,
    heading: to.heading, waggle: mix(from.waggle,to.waggle,amount),
    rocking: mix(from.rocking,to.rocking,amount), run: to.run,
  }
}
function cubic(p: Point, a: Point, b: Point, q: Point, t: number) {
  const u = 1 - t
  const coord = (i: 'x' | 'y') => u ** 3 * p[i] + 3 * u * u * t * a[i] + 3 * u * t * t * b[i] + t ** 3 * q[i]
  const tangent = (i: 'x' | 'y') => u * u * (a[i] - p[i]) + 2 * u * t * (b[i] - a[i]) + t * t * (q[i] - b[i])
  return { x: coord('x'), y: coord('y'), angle: Math.atan2(tangent('x'), tangent('y')) }
}

/** Two returns go round opposite sides. Both straight runs go the same way.
 * Each return meets the next run at its actual start and tangent, including scatter. */
export function dance(site: Site, seconds: number): Pose {
  const { bearing, metres } = site
  const { circuit, waggle, back } = timing(metres)
  const run = Math.floor(seconds / circuit), t = seconds - run * circuit
  const half = SPEED * waggle / 2, heading = bearing + scatter(metres, run)
  if (t < waggle) {
    const amount = smooth(Math.min(t, waggle - t) / .08)
    const rocking = Math.sin(2 * PI * HZ * t) * amount
    return { ...along(heading, SPEED * t - half, -SIDE * rocking), angle: heading + rocking * TURN, waggle: amount, rocking, run, heading }
  }
  const next = bearing + scatter(metres, run + 1)
  const side = run % 2 ? -1 : 1, progress = (t - waggle) / back
  const reach = 3.5 + half * .09, mid = along(bearing, 0, side * (6.1 + .12 * half))
  const pose = progress < .5
    ? cubic(along(heading, half), along(heading, half + reach), add(mid, along(bearing, half * .8 + 2)), mid, 2 * progress)
    : cubic(mid, add(mid, along(bearing, -half * .8 - 2)), along(next, -half - reach), along(next, -half), 2 * progress - 1)
  return { ...pose, waggle: 0, rocking: 0, run, heading }
}

export function pointToSite(dx: number, up: number, minRadius: number, maxRadius: number, previous: number): Site {
  const radius = Math.hypot(dx, up)
  const metres = Math.round(mix(NEAR, FAR, clamp((radius - minRadius) / (maxRadius - minRadius))) / 10) * 10
  return { bearing: radius < 1 ? previous : Math.atan2(dx, up), metres }
}
export function sitePoint(site: Site, minRadius: number, maxRadius: number) {
  return along(site.bearing, mix(minRadius, maxRadius, (site.metres - NEAR) / (FAR - NEAR)))
}
