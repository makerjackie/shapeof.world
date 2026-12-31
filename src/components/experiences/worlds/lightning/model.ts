/** Metres and microseconds. These are examples for a downward negative flash.
 * See SOURCES.md for the measurements and the limits of the two-scale model. */
export type Point = { x: number; y: number }
export type Layout = { rodX: number; rodHeight: number; treeHeight: number; personX: number }
export type Site = 'tree' | 'tower' | 'rod' | 'person' | 'soil'
export type Tip = Point & { site: Site }
export const START: Layout = { rodX: -2, rodHeight: 10, treeHeight: 15, personX: 7 }
export const UMBRELLA = 2.12
export const TREE = 21,
  TOWER = -23,
  TANK_TOP = 18,
  ROOF = 6
export const bounds = {
  rodX: [-16, 12],
  rodHeight: [4, 24],
  treeHeight: [8, 28],
  personX: [0, 16],
} as const
export const NEAR = 104,
  AIR_STEP = 12,
  AIR_ROWS = 84,
  CLOUD = NEAR + AIR_ROWS * AIR_STEP
export const STEP_US = 1,
  RETURN_SPEED = 100,
  LIGHT_SPEED = 299.792458 // metres per microsecond
export const SLOW = { air: 1000, reach: 8000, return: 160000 }
export const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x))
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const smooth = (x: number) => clamp(x) ** 2 * (3 - 2 * clamp(x))
export const gap = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
export const onRoof = (x: number) => x >= -16 && x <= -5

/** A rod and the walker must remain independently selectable on a small screen. */
export function movedLayout(before: Layout, part: 'rod' | 'tree' | 'person', dx: number, dy: number) {
  const fit = (k: keyof Layout, n: number) => clamp(Math.round(n * 2) / 2, bounds[k][0], bounds[k][1])
  const { rodX, personX } = before
  const separate = (k: 'personX' | 'rodX', obstacle: number) => {
    const x = fit(k, before[k] + dx)
    if (Math.abs(x - obstacle) >= 3.5) return x
    const dir = x > obstacle ? 1 : -1
    const first = fit(k, obstacle + 3.5 * dir)
    return Math.abs(first - obstacle) >= 3.5 ? first : fit(k, obstacle - 3.5 * dir)
  }
  if (part === 'person') return { ...before, personX: separate('personX', rodX) }
  if (part === 'tree') return { ...before, treeHeight: fit('treeHeight', before.treeHeight - dy) }
  return { ...before, rodX: separate('rodX', personX), rodHeight: fit('rodHeight', before.rodHeight - dy) }
}

export function tips(p: Layout): Tip[] {
  return [
    { site: 'tower', x: TOWER, y: TANK_TOP },
    { site: 'rod', x: p.rodX, y: p.rodHeight + (onRoof(p.rodX) ? ROOF : 0) },
    { site: 'tree', x: TREE, y: p.treeHeight },
    { site: 'person', x: p.personX, y: UMBRELLA },
  ]
}

// Independent pseudo-random streams keep a replay unchanged when only the camera moves.
export function random(seed: number) {
  let s = seed | 0
  return () => {
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export type Mark = Point & { us: number }
export type Edge = { a: Mark; b: Mark; main: boolean }
export type Air = { edges: Edge[]; end: Mark; duration: number }
export type Reach = {
  down: Mark[]
  up: { site: Site; path: Mark[] }[]
  joined: Site
  junction: Mark
  duration: number
}
export type Flash = { seed: number; air: Air; reach: Reach }

/** Stop short of the umbrella on screen, also on a shared link or a seek.
 * This is a staging rule, not a safe distance or a warning interval. */
export function reachLimit(reach: Reach) {
  if (reach.joined !== 'person') return 1
  const stop = reach.down.find((mark) => mark.y <= 32)?.us ?? reach.duration * 0.74
  return Math.min(0.79, stop / reach.duration)
}

export const length = (path: readonly Point[]) => path.reduce((s, p, i) => (i ? s + gap(p, path[i - 1]) : 0), 0)

export function returnPath({ air, reach }: Flash): Point[] {
  return [...reach.down].reverse().concat(
    air.edges
      .filter((e) => e.main)
      .map((e) => e.a)
      .reverse(),
  )
}

export function atFront(path: readonly Point[], distance: number): Point {
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1],
      b = path[i],
      len = gap(a, b)
    if (distance <= len) {
      const k = clamp(distance / (len || 1))
      return { x: mix(a.x, b.x, k), y: mix(a.y, b.y, k) }
    }
    distance -= len
  }
  return path[path.length - 1]
}

export const realDuration = (f: Flash, phase: keyof typeof SLOW) =>
  phase === 'air' ? f.air.duration : phase === 'reach' ? f.reach.duration : length(returnPath(f)) / RETURN_SPEED

/** Limit the large-area light envelope, including while scrubbing or switching chapters.
 * A complete rise and fall takes at least 0.9 s, and much longer with reduced motion. */
export function exposure(now: number, wanted: number, dt: number, reduced: boolean) {
  const bound = Math.min(0.05, dt) / (reduced ? 1.45 : 0.45)
  return now + clamp(wanted - now, -bound, bound)
}

export function strokeLight(progress: number, hold: number, calm: boolean) {
  const level = smooth(progress / 0.53) * (0.64 + 0.36 * progress)
  return level * (1 - smooth((hold - (calm ? 0.18 : 0.33)) / (calm ? 1.68 : 0.67)))
}
