/**
 * Solar eclipses from NASA's published numbers.
 *
 * Fred Espenak (NASA GSFC) gives each eclipse as a handful of polynomials, the
 * Besselian elements: where the axis of the Moon's shadow crosses a plane through
 * the Earth's centre, and how wide the shadow is there. Everything below follows
 * from them: where the shadow stands, how fast it runs, and what any place sees.
 * Lengths are in equatorial Earth radii, times in milliseconds of universal time.
 */

export type EclipseId = '2009' | '2024' | '2026' | '2027' | '2028' | '2030' | '2035'

export type Elements = {
  id: EclipseId
  kind: 'total' | 'annular'
  /** NASA page these numbers come from. */
  page: string
  /** Midpoint of the polynomials, as if the clock showed universal time; `delta` corrects it. */
  t0: number
  /** Terrestrial minus universal time, seconds. */
  delta: number
  x: readonly number[]
  y: readonly number[]
  d: readonly number[]
  l1: readonly number[]
  l2: readonly number[]
  mu: readonly number[]
  f1: number
  f2: number
}

const page = (name: string) => `https://eclipse.gsfc.nasa.gov/SEbeselm/SEbeselm2001/SE${name}beselm.html`

export const ECLIPSES: Record<EclipseId, Elements> = {
  2009: { id: '2009', kind: 'total', page: page('2009Jul22T'), t0: Date.UTC(2009, 6, 22, 3), delta: 65.9, x: [0.240059, 0.5563975, -0.0000583, -0.00001], y: [-0.003283, -0.1774571, -0.0001346, 0.0000032], d: [20.26424, -0.007873, -0.000004], l1: [0.530426, 0.0000063, -0.0000128], l2: [-0.015633, 0.0000063, -0.0000127], mu: [223.38823, 15.001007], f1: 0.0046013, f2: 0.0045784 },
  2024: { id: '2024', kind: 'total', page: page('2024Apr08T'), t0: Date.UTC(2024, 3, 8, 18), delta: 70.6, x: [-0.318157, 0.5117105, 0.0000326, -0.0000085], y: [0.219747, 0.2709586, -0.0000594, -0.0000047], d: [7.5862, 0.014844, -0.000002], l1: [0.535813, 0.0000618, -0.0000128], l2: [-0.010274, 0.0000615, -0.0000127], mu: [89.59122, 15.004084], f1: 0.0046683, f2: 0.004645 },
  2026: { id: '2026', kind: 'total', page: page('2026Aug12T'), t0: Date.UTC(2026, 7, 12, 18), delta: 71.4, x: [0.475593, 0.5189288, -0.0000773, -0.0000088], y: [0.771161, -0.2301664, -0.0001245, 0.0000037], d: [14.79667, -0.012065, -0.000003], l1: [0.537954, 0.000094, -0.0000121], l2: [-0.008142, 0.0000935, -0.0000121], mu: [88.74776, 15.003093], f1: 0.0046141, f2: 0.0045911 },
  2027: { id: '2027', kind: 'total', page: page('2027Aug02T'), t0: Date.UTC(2027, 7, 2, 10), delta: 71.7, x: [-0.019645, 0.5447105, -0.0000444, -0.0000091], y: [0.160063, -0.2111569, -0.0001217, 0.0000037], d: [17.76247, -0.010181, -0.000004], l1: [0.530596, 0.0000138, -0.0000128], l2: [-0.015464, 0.0000137, -0.0000128], mu: [328.42249, 15.002093], f1: 0.0046064, f2: 0.0045834 },
  2028: { id: '2028', kind: 'total', page: page('2028Jul22T'), t0: Date.UTC(2028, 6, 22, 3), delta: 72.1, x: [-0.1543, 0.5449941, -0.0000226, -0.0000095], y: [-0.58638, -0.1746077, -0.0001022, 0.0000029], d: [20.18231, -0.007974, -0.000005], l1: [0.535236, -0.0000859, -0.0000123], l2: [-0.010847, -0.0000854, -0.0000122], mu: [223.37866, 15.001018], f1: 0.0046016, f2: 0.0045786 },
  2030: { id: '2030', kind: 'annular', page: page('2030Jun01A'), t0: Date.UTC(2030, 5, 1, 6), delta: 76.9, x: [-0.269346, 0.5056356, 0.0000191, -0.0000058], y: [0.551976, 0.0210146, -0.0001586, -0.0000001], d: [22.0613, 0.005582, -0.000006], l1: [0.566149, -0.000013, -0.0000097], l2: [0.019911, -0.0000129, -0.0000097], mu: [270.53992, 14.999707], f1: 0.004612, f2: 0.004589 },
  2035: { id: '2035', kind: 'total', page: page('2035Sep02T'), t0: Date.UTC(2035, 8, 2, 2), delta: 80.6, x: [0.134339, 0.5377713, -0.0000358, -0.000008], y: [0.348988, -0.1584657, -0.0000595, 0.0000023], d: [8.01771, -0.014783, -0.000002], l1: [0.541919, 0.0001104, -0.0000119], l2: [-0.004197, 0.0001098, -0.0000118], mu: [210.02995, 15.004648], f1: 0.0046328, f2: 0.0046097 },
}

export const EARTH_KM = 6378.137
const FLAT = 1 / 298.257, E2 = FLAT * (2 - FLAT), RAD = Math.PI / 180

export type Vec = [number, number, number]
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const poly = (c: readonly number[], t: number) => c.reduceRight((sum, k) => sum * t + k, 0)

/** The shadow at one moment. Vectors are fixed to the turning Earth: x towards 0° E, z towards the north pole. */
export type Shadow = {
  /** Shadow axis on the plane through the Earth's centre: east and north. */
  x: number
  y: number
  /** Radius of the light outer shadow and of the dark core on that plane; the core is negative while total. */
  l1: number
  l2: number
  f1: number
  f2: number
  /** Along the axis, from the Earth towards the Moon and Sun; and that plane's east and north. */
  axis: Vec
  east: Vec
  north: Vec
}

export function shadowAt(e: Elements, time: number): Shadow {
  const t = (time - e.t0) / 3_600_000 + e.delta / 3600
  const d = poly(e.d, t) * RAD, lon = -(poly(e.mu, t) - 1.002738 * 15 * e.delta / 3600) * RAD
  const cd = Math.cos(d), sd = Math.sin(d), cl = Math.cos(lon), sl = Math.sin(lon)
  return { x: poly(e.x, t), y: poly(e.y, t), l1: poly(e.l1, t), l2: poly(e.l2, t), f1: e.f1, f2: e.f2, axis: [cd * cl, cd * sl, sd], east: [-sl, cl, 0], north: [-sd * cl, -sd * sl, cd] }
}

/** Point on the sea-level Earth. */
export function groundPoint(lat: number, lon: number): Vec {
  const s = Math.sin(lat * RAD), c = Math.cos(lat * RAD), n = 1 / Math.sqrt(1 - E2 * s * s)
  return [n * c * Math.cos(lon * RAD), n * c * Math.sin(lon * RAD), n * (1 - E2) * s]
}

/** Where the middle of the shadow touches the ground, or null while it misses the Earth. */
export function shadowCentre(s: Shadow): { lat: number; lon: number; point: Vec } | null {
  const foot: Vec = [0, 1, 2].map(i => s.x * s.east[i] + s.y * s.north[i]) as Vec
  const q = 1 / (1 - E2), a = s.axis[0] ** 2 + s.axis[1] ** 2 + s.axis[2] ** 2 * q
  const b = foot[0] * s.axis[0] + foot[1] * s.axis[1] + foot[2] * s.axis[2] * q, c = foot[0] ** 2 + foot[1] ** 2 + foot[2] ** 2 * q - 1
  const root = b * b - a * c
  if (root < 0) return null
  const along = (-b + Math.sqrt(root)) / a, point = foot.map((v, i) => v + along * s.axis[i]) as Vec
  return { lat: Math.atan2(point[2] * q, Math.hypot(point[0], point[1])) / RAD, lon: Math.atan2(point[1], point[0]) / RAD, point }
}

/** How the Moon covers the Sun from one place. Angles are measured in Sun radii. */
export type View = {
  /** Offset of the Moon's centre from the Sun's: towards celestial east and north. */
  dx: number
  dy: number
  gap: number
  /** Size of the Moon against the Sun. */
  ratio: number
  /** Share of the Sun's width covered, NASA's "magnitude". */
  magnitude: number
  /** Share of the Sun's area covered. */
  covered: number
  /** Height of the Sun above the horizon and its compass bearing, degrees. */
  altitude: number
  azimuth: number
  l1: number
  l2: number
  /** Distance to the shadow axis on the plane. */
  miss: number
}

export function viewFrom(s: Shadow, lat: number, lon: number): View {
  const p = groundPoint(lat, lon), l1 = s.l1 - dot(p, s.axis) * s.f1, l2 = s.l2 - dot(p, s.axis) * s.f2
  const u = s.x - dot(p, s.east), v = s.y - dot(p, s.north), scale = 2 / (l1 + l2), miss = Math.hypot(u, v), ratio = (l1 - l2) / (l1 + l2)
  const { up, e, n } = compass(lat, lon)
  return {
    dx: u * scale, dy: v * scale, gap: miss * scale, ratio, l1, l2, miss,
    magnitude: miss < Math.abs(l2) ? ratio : Math.max(0, (l1 - miss) / (l1 + l2)),
    covered: coveredShare(miss * scale, ratio),
    altitude: Math.asin(dot(up, s.axis)) / RAD,
    azimuth: (Math.atan2(dot(e, s.axis), dot(n, s.axis)) / RAD + 360) % 360,
  }
}

/** Up, east and north at a place, fixed to the turning Earth. */
export function compass(lat: number, lon: number): { up: Vec; e: Vec; n: Vec } {
  const a = lat * RAD, o = lon * RAD
  return { up: [Math.cos(a) * Math.cos(o), Math.cos(a) * Math.sin(o), Math.sin(a)], e: [-Math.sin(o), Math.cos(o), 0], n: [-Math.sin(a) * Math.cos(o), -Math.sin(a) * Math.sin(o), Math.cos(a)] }
}

/** Share of a disc of radius 1 hidden by one of radius r whose centre is `gap` away. */
export function coveredShare(gap: number, r: number): number {
  if (gap >= 1 + r) return 0
  if (gap <= Math.abs(1 - r)) return Math.min(1, r * r)
  const a = Math.acos((gap * gap + 1 - r * r) / (2 * gap)), b = Math.acos((gap * gap + r * r - 1) / (2 * gap * r))
  return (a - Math.sin(a) * Math.cos(a) + r * r * (b - Math.sin(b) * Math.cos(b))) / Math.PI
}

export type Contacts = {
  /** First and last bite. */
  first: number
  last: number
  /** The Sun fully covered, or a full ring: null where the eclipse stays partial. */
  inStart: number | null
  inEnd: number | null
  /** Deepest moment. */
  most: number
  best: View
}

/** All the moments one place sees, or null where the Moon never touches the Sun. Ignores whether the Sun is up. */
export function contactsAt(e: Elements, lat: number, lon: number): Contacts | null {
  const see = (t: number) => viewFrom(shadowAt(e, t), lat, lon)
  let most = e.t0
  for (let span = 3 * 3_600_000; span > 5; span *= 0.4) {
    let best = Infinity, at = most
    for (let i = -6; i <= 6; i++) { const t = most + (i / 6) * span, m = see(t).miss; if (m < best) { best = m; at = t } }
    most = at
  }
  const best = see(most)
  if (best.miss >= best.l1) return null
  const cross = (side: -1 | 1, edge: (v: View) => number) => {
    let near = most, far = most + side * 2.6 * 3_600_000
    for (let i = 0; i < 40; i++) { const mid = (near + far) / 2, v = see(mid); if (v.miss < edge(v)) near = mid; else far = mid }
    return near
  }
  const inside = best.miss < Math.abs(best.l2)
  return {
    first: cross(-1, v => v.l1), last: cross(1, v => v.l1), most, best,
    inStart: inside ? cross(-1, v => Math.abs(v.l2)) : null, inEnd: inside ? cross(1, v => Math.abs(v.l2)) : null,
  }
}

export type Run = { time: number; lat: number; lon: number; /** km/s over the ground */ speed: number; /** km across the path */ width: number; /** s of totality or ring on the centre line */ lasts: number; altitude: number; azimuth: number }

/** The middle of the shadow at one moment: place, speed, width of the track, how long it stays dark there. */
export function runAt(e: Elements, time: number): Run | null {
  const s = shadowAt(e, time), c = shadowCentre(s), step = 10_000
  if (!c) return null
  const a = shadowCentre(shadowAt(e, time - step)), b = shadowCentre(shadowAt(e, time + step))
  const p = b ?? c, q = a ?? c, span = ((b ? step : 0) + (a ? step : 0)) / 1000
  const speed = span ? Math.hypot(p.point[0] - q.point[0], p.point[1] - q.point[1], p.point[2] - q.point[2]) * EARTH_KM / span : 0
  // Drift of the shadow over a person standing on the centre line, in Earth radii per hour.
  const w = (t: number) => { const h = shadowAt(e, t); return [h.x - dot(c.point, h.east), h.y - dot(c.point, h.north)] }
  const w0 = w(time - step), w1 = w(time + step), du = (w1[0] - w0[0]) * 180, dv = (w1[1] - w0[1]) * 180, n = Math.hypot(du, dv)
  const xi = dot(c.point, s.east), eta = dot(c.point, s.north), zeta = dot(c.point, s.axis), l2 = Math.abs(s.l2 - zeta * s.f2)
  const view = viewFrom(s, c.lat, c.lon)
  return { time, lat: c.lat, lon: c.lon, speed, width: 2 * EARTH_KM * l2 / Math.sqrt(zeta * zeta + ((xi * du + eta * dv) / n) ** 2), lasts: 2 * l2 / n * 3600, altitude: view.altitude, azimuth: view.azimuth }
}

/** First and last moment the middle of the shadow is on the Earth. */
export function trackOf(e: Elements): [number, number] {
  const on = (t: number) => shadowCentre(shadowAt(e, t)) !== null
  let mid = e.t0
  for (let i = 0; i <= 60 && !on(mid); i++) mid = e.t0 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 300_000
  const edge = (side: -1 | 1) => { let a = mid, b = mid + side * 3 * 3_600_000; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (on(m)) a = m; else b = m } return a }
  return [edge(-1), edge(1)]
}

/** Centre line and both edges of the track, `count` steps from first touch to last. */
export function pathOf(e: Elements, count = 160): { centre: Vec[]; left: Vec[]; right: Vec[] } {
  const [from, to] = trackOf(e), centre: Vec[] = [], left: Vec[] = [], right: Vec[] = []
  for (let i = 0; i <= count; i++) {
    const time = from + (to - from) * (i / count), c = shadowCentre(shadowAt(e, time))
    if (!c) continue
    const before = shadowCentre(shadowAt(e, time - 20_000)) ?? c, after = shadowCentre(shadowAt(e, time + 20_000)) ?? c
    const go: Vec = [0, 1, 2].map(k => after.point[k] - before.point[k]) as Vec, p = c.point
    const side: Vec = [go[1] * p[2] - go[2] * p[1], go[2] * p[0] - go[0] * p[2], go[0] * p[1] - go[1] * p[0]], long = Math.hypot(...side) || 1
    const half = (runAt(e, time)?.width ?? 0) / 2 / EARTH_KM
    centre.push(p); left.push(p.map((v, k) => v + side[k] / long * half) as Vec); right.push(p.map((v, k) => v - side[k] / long * half) as Vec)
  }
  return { centre, left, right }
}
