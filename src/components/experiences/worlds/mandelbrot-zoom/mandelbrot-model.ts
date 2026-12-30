import { fixed, real, reference, shift, site, type Site } from './precision'

export type Point = { x: number; y: number }
export type Chapter = 'coast' | 'bead' | 'scatter' | 'dive' | 'islet' | 'free'
export type Camera = { center: Site; depth: number; flat: number }
export type Frame = {
  w: number; h: number; anchor: Point; scale: number
  cos: number; sin: number; tilt: number; home: Site
}

export const DEEPEST = 32
export const INLET = 2.58
export const DESCENT = 3.81
/** Chosen by following small escape distances through the upper bay. */
export const COURSE = site('-0.7606989385377824767095336964567950106919032245699056',
  '0.0894330792700378225970200229860109867471742794061686')
// Separate legs of one survey. All centres are sites on the parameter
// plane. The last one solves P_c^75(0)=0. See SOURCES.md for selection.
export const ELEPHANT = site('0.299668816789483705499451106320345405060877064512441267400078',
  '0.017376814176841922905649117675941763629066481770398273252869')
export const FORK = site('-0.145432340328882053498437553799202052684563759387396480863175',
  '1.036558813171355452082507432295431161278331240944615918530868')
// At this branch point, Z₉ = −Z₅. Four iterates later the orbit
// returns to the same point on a repelling cycle.
export const CORONA = site('-0.562202621523037212744969596262961926232336058760910204738301',
  '0.642817149072775248899624656627830941472997397735663969378003')
export const ISLET = site('-1.780603673962230654014391252161244989676836667064367830750669',
  '-0.011421918856163961350444359995102353266216883785054878295899')
export const ISLET_PERIOD = 75
export const LANDING = { x: -.30, y: -.020 }
export const LEGS = [COURSE, ELEPHANT, FORK, CORONA, ISLET]
export const CROSSINGS = [6.93, 11.45, 16.56, 21.46]
export const TRIANGLE = { x: -.12256116687665365, y: .7448617666197442 }
export const STAR = { x: -.504340175446244, y: .562765761452982 }
export const SPIRAL = { x: .33135, y: -.17023 }

export function squareAdd({ x, y }: Point, c: Point): Point {
  return { x: x * x - y * y + c.x, y: 2 * x * y + c.y }
}

/** The bead is already at z₁=c. The zeroth point (0) isn't a jump from c. */
export function trace(c: Point, limit = 64) {
  const points = [c]
  let z = c, escaped = 0
  for (let i = 1; i <= limit; i++) {
    if (z.x * z.x + z.y * z.y > 4) { escaped = i; break }
    if (i === limit) break
    z = squareAdd(z, c)
    points.push(z)
  }
  // Once escape is certain, follow the actual orbit beyond the edge of the page.
  while (escaped && z.x * z.x + z.y * z.y < 256) {
    z = squareAdd(z, c)
    points.push(z)
  }
  return { points, escaped }
}

export function escapeIterations(cx: number, cy: number, max = 1600) {
  let x = 0, y = 0
  for (let i = 1; i <= max; i++) {
    const next = x * x - y * y + cx
    y = 2 * x * y + cy
    x = next
    if (x * x + y * y > 4) return i
  }
  return max
}

/** A repeat at the critical point, not just two close samples in a slowly converging spiral. */
export function period(c: Point, max = 16) {
  let z = c
  for (let n = 1; n <= max; ++n) {
    if (z.x * z.x + z.y * z.y > 4) return null
    if (Math.hypot(z.x, z.y) < 1e-12) return n
    z = squareAdd(z, c)
  }
  return null
}

/** A periodic example completes a lap on its first return. For a spiral
 * count full turns around the attracting fixed point of z²+c, if present. */
export function laps(points: Point[], cycle: number | null) {
  if (cycle) return points.map((_, n) => Math.floor(n / cycle))
  const result = points.map(() => 0)
  const c = points[0], a = 1 - 4 * c.x, b = -4 * c.y, r = Math.hypot(a, b)
  const x = (1 - Math.sqrt((r + a) / 2)) / 2
  const y = -Math.sign(b) * Math.sqrt((r - a) / 2) / 2
  if (4 * (x * x + y * y) >= 1) return result
  let turns = 0
  for (let i = 1; i < points.length; ++i) {
    const u = points[i - 1].x - x, v = points[i - 1].y - y
    const p = points[i].x - x, q = points[i].y - y
    if (Math.hypot(p, q) > 1e-10) turns += Math.atan2(u * q - v * p, u * p + v * q)
    result[i] = Math.floor(Math.abs(turns) / (2 * Math.PI))
  }
  return result
}

export function framing(w: number, h: number): Frame {
  const upright = w / h < .9, short = h <= 510
  const angle = upright ? 1.13 : .62
  const cos = Math.cos(angle), sin = Math.sin(angle)
  const anchor = { x: w * (upright ? .51 : .651), y: h * (upright ? .542 : short ? .456 : .432) }
  const scale = upright ? Math.min(w * .432, h * .23) : Math.min(w * .303, h * (short ? .407 : .453))
  const u = upright ? -.06 : -.38, v = upright ? -.37 : -.03
  return { w, h, anchor, scale, cos, sin, tilt: upright ? .845 : .735,
    home: { re: fixed(cos * u + sin * v), im: fixed(cos * v - sin * u) } }
}

export const coast = (f: Frame): Camera => ({ center: f.home, depth: 0, flat: 0 })
export function dive(depth: number, leg = CROSSINGS.filter(at => depth >= at).length): Camera {
  const aim = LEGS[leg]
  // Follow the curl as it recedes into Elephant Valley. Offsets below
  // are in the complex plane. A shared view keeps the exact same centre.
  const center = aim === ISLET ? shift(aim, LANDING.x*10**-DEEPEST, LANDING.y*10**-DEEPEST)
    : aim === ELEPHANT ? shift(aim, .571*10**-depth, .36*10**-depth) : aim
  return { center, depth, flat: 0 }
}
// Two live camera positions at the same magnification briefly dissolve
// as we turn to another bay. A paused view always resolves to one site.
export function crossing(depth: number) {
  const i = CROSSINGS.findIndex(at => Math.abs(depth - at) < .52)
  if (i < 0) return
  const offset = depth - CROSSINGS[i]
  // At halfway the textures exchange roles. Reverse the sign so the
  // new coast continues to spread outward from the same focal point.
  return { other: dive(depth, offset < 0 ? i + 1 : i), weight: ease(.5 - Math.abs(offset) / 1.04),
    spread: offset < 0 ? 1 : -1 }
}
/** Match the linear size without rotating either coastline. Under the
 * substitution w=Uz, the first-return map becomes w² + UV(c-C). */
export function silhouette({ ux, uy, vx, vy }: { ux: number; uy: number; vx: number; vy: number }): Camera {
  const ratio = Math.hypot(ux,uy) * Math.hypot(vx,vy) * 10**-DEEPEST
  return { center: { re: fixed(LANDING.x*ratio), im: fixed(LANDING.y*ratio) }, depth: -Math.log10(ratio), flat: 0 }
}

export function bead(f: Frame): Camera {
  const portrait = f.w < .9 * f.h
  const rise = portrait ? .025 : .018
  const depth = portrait && f.h > 2 * f.w ? -.028 : f.h < 520 ? -.108 : -.077
  return { center: shift(f.home, f.sin * rise, f.cos * rise), depth, flat: 1 }
}

export function projection(f: Frame, camera: Camera) {
  return { stretch: f.tilt + (1 - f.tilt) * camera.flat, scale: f.scale * 10 ** camera.depth }
}
export function project(f: Frame, camera: Camera, p: Point): Point {
  const { stretch, scale } = projection(f, camera)
  const x = p.x - real(camera.center.re), y = p.y - real(camera.center.im)
  return { x: f.anchor.x + (f.cos * x - f.sin * y) * scale,
    y: f.anchor.y - (f.sin * x + f.cos * y) * scale * stretch }
}
function offset(f: Frame, camera: Camera, p: Point) {
  const { stretch, scale } = projection(f, camera)
  const u = (p.x - f.anchor.x) / scale, v = (f.anchor.y - p.y) / (scale * stretch)
  return { x: f.cos * u + f.sin * v, y: f.cos * v - f.sin * u }
}
export function pointAt(f: Frame, camera: Camera, p: Point) {
  const { x, y } = offset(f, camera, p)
  return shift(camera.center, x, y)
}

/** One equation for a drag, a pinch, a wheel gesture, or a mixture of them. */
export function gesture(f: Frame, camera: Camera, from: Point, to: Point, ratio: number): Camera {
  const depth = Math.max(0, Math.min(DEEPEST, camera.depth + Math.log10(ratio)))
  const a = pointAt(f, camera, from)
  const b = offset(f, { ...camera, depth }, to)
  const center = shift(a, -b.x, -b.y)
  if (Math.abs(real(center.re) + .5) > 2.4 || Math.abs(real(center.im)) > 1.9) return camera
  return { ...camera, center, depth }
}

/** A small, non-authoritative survey used only to offer a way back after
 * the user has zoomed into a uniform patch of rock or water. */
export function needsShore(f: Frame, camera: Camera) {
  // A point just off the tiny island may need several 75-hop returns
  // before it escapes. A 320-hop survey mistook the whole view for land.
  const budget = camera.depth >= 20 ? 2048 : camera.depth > 10 ? 768 : 320
  let low = budget, high = 0
  for (let row = 1; row <= 7; row++) {
    for (let col = 1; col <= 7; col++) {
      const p = pointAt(f, camera, { x: col * f.w / 8, y: row * f.h / 8 })
      const n = camera.depth > 10 ? reference(p, budget).end : escapeIterations(real(p.re), real(p.im), budget)
      low = Math.min(low, n)
      high = Math.max(high, n)
      if (high - low > 6) return false
    }
  }
  return true
}

/** At fixed focus the next view is a subset of the previous field.
 * No extrapolation, camera changes, or large magnification jumps. */
export function fieldCrop(from: Camera, to: Camera) {
  const d = to.depth - from.depth
  return from.flat === to.flat && from.center.re === to.center.re && from.center.im === to.center.im &&
    d > 0 && d <= .035 ? 10 ** -d : 1
}

export const ease = (t: number) => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t)
export function fly(a: Camera, b: Camera, t: number): Camera {
  if (t <= 0) return a
  if (t >= 1) return b
  const u = ease(t), depth = a.depth + (b.depth - a.depth) * u
  // Interpolate in screen space. Always add the small offset to the deeper
  // endpoint, never subtract two nearly equal doubles to recover it.
  const [near, far, k] = a.depth > b.depth ? [a, b, u] : [b, a, 1 - u]
  const fraction = k * 10 ** (far.depth - depth)
  const center = shift(near.center, real(far.center.re - near.center.re) * fraction, real(far.center.im - near.center.im) * fraction)
  return { depth, center, flat: a.flat + (b.flat - a.flat) * u }
}

export const LIGHT = 299792458
export const YEAR = 86400 * 365.25
export const paperWidth = (depth: number) => .21 * 10 ** depth
export const EARTH_DIAMETER = 2 * 6371.0084 * 1000
export const AU = 149597870700
export const LIGHT_YEAR = LIGHT * YEAR

export function comparison(depth: number) {
  const m = paperWidth(depth)
  if (m < 1) return { value: 100 * m, unit: '厘米' }
  if (m < 1000) return { value: m, unit: '米' }
  if (m < EARTH_DIAMETER) return { value: m / 1000, unit: '公里' }
  if (m < AU) return { value: m / EARTH_DIAMETER, unit: '地球直径' }
  if (m < LIGHT_YEAR) return { value: m / AU, unit: '日地距离' }
  if (m < LIGHT_YEAR * 1e6) return { value: m / LIGHT_YEAR, unit: '光年' }
  return { value: m / LIGHT_YEAR, unit: '年' }
}
