/** Millimetres. The shoulder stops at x=0. The plug turns about +X and the springs push along -Y. */
const inch = 25.4
export const CUTS = [2, 8, 3, 7, 4] as const
export const PITCH = 0.1562 * inch
export const STATIONS = CUTS.map((_, i) => (0.231 + i * 0.1562) * inch)
export const STEP = 0.015 * inch
export const PLUG = 0.25 * inch
export const PIN = (0.115 * inch) / 2
export const BORE = 1.51
export const SHELL = PLUG + 0.07
export const FACE = 0.68 * inch
export const OFFSET = 6.55
export const FLOOR = OFFSET - FACE
export const BARREL = (1.15 * inch) / 2
export const THREAD = inch / 32
export const LENGTH = inch
export const REST = -2.34
export const SPRING_SEAT = 19.96
export const WIRE = 0.175
export const COILS = 8
export const TOLERANCE = 0.055
export const TIP_RADIUS = 0.5
// Even a depth-zero last cut must keep its full flat before the ramp.
// The ramp terminates below the rest height so the nose meets its slope.
export const TIP = 26.8
export const RAMP = 0.995
export const TIP_HEIGHT = -2.42
export const bladeEnd = (x: number) => TIP_HEIGHT + RAMP * (TIP - x)
export const STOCK = 0.343 * inch - PLUG
export const MOUTH = [1, 24.5, -1.78] as const
export const TRAVEL = TIP + 1.65
export const SLOT = 1.16
export const ROOF = 2.55
export const BACK = LENGTH + 1.5
export const THREAD_ROOT = BARREL - 0.41
export const FLAT = 0.031 * inch
export const SLOPE = Math.tan((40 * Math.PI) / 180)
export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))
export const ease = (v: number) => {
  const t = clamp(v)
  return t * t * (3 - 2 * t)
}
export const root = (cut: number) => (0.335 - 0.015 * cut) * inch - PLUG
export const lower = (cut: number) => (0.165 + 0.015 * cut) * inch
export const upper = (cut: number) => (cut < 4 ? 0.235 : cut < 7 ? 0.2 : 0.165) * inch
export const GOAL = CUTS.map(root)
export const LOWERS = CUTS.map(lower)
export const UPPERS = CUTS.map(upper)

/** The rounded nose blends tangentially into a 45 degree flank. */
export function nose(r: number) {
  const a = TIP_RADIUS / Math.SQRT2
  return r <= a ? TIP_RADIUS - Math.sqrt(TIP_RADIUS ** 2 - r ** 2) : r + TIP_RADIUS - 2 * a
}

export const LEDGE = REST + nose(SLOT)
export type Point = [number, number]
/** Lower envelope of five flat-bottomed cuts, the blank and the lead-in ramp.
 * Intersect straight lines rather than sampling the blade. These are also the exact
 * vertices passed to the modeller, including all short flats and peaks. */
export function profile(cuts: readonly number[]): Point[] {
  const blank = STOCK
  const ramps: Point[] = [
    [0, blank],
    [-RAMP, bladeEnd(0)],
  ]
  const corners = [0, TIP]
  for (const [i, cut] of cuts.entries()) {
    const x = STATIONS[i],
      y = root(cut)
    const l = x - FLAT / 2,
      r = x + FLAT / 2
    corners.push(l, r)
    ramps.push([-SLOPE, y + l * SLOPE], [SLOPE, y - r * SLOPE], [0, y])
  }
  for (const [s, b] of ramps)
    for (const [p, q] of ramps) {
      if (s === p) continue
      const x = (q - b) / (s - p)
      if (x > 0 && x < TIP) corners.push(x)
    }
  const out: Point[] = []
  for (const x of corners.sort((a, b) => a - b)) {
    const y = Math.min(
      blank,
      bladeEnd(x),
      ...cuts.map((cut, i) => root(cut) + SLOPE * Math.max(0, Math.abs(x - STATIONS[i]) - FLAT / 2)),
    )
    const b = out.at(-1),
      a = out.at(-2)
    if (b && x - b[0] < 1e-7) continue
    if (a && b && Math.abs((b[1] - a[1]) * (x - b[0]) - (y - b[1]) * (b[0] - a[0])) < 1e-8) out.pop()
    out.push([x, y])
  }
  return out
}
export const BLADE = profile(CUTS)

/** Lowest nonintersecting height. On each segment maximise blade(x) - nose(|x-centre|).
 * For |slope| < 1 the maximum is at the circular tangency or a segment endpoint.
 * The ledge of the bore supports the pin when no tooth reaches it. */
export function contact(centre: number, edge: readonly Point[] = BLADE) {
  let h = REST
  for (let i = 1; i < edge.length; i++) {
    const [l, y] = edge[i - 1],
      [r, end] = edge[i]
    if (l > centre + PIN) break
    if (r < centre - PIN) continue
    const m = (end - y) / (r - l)
    const x = clamp(centre + (TIP_RADIUS * m) / Math.hypot(1, m), l, r)
    h = Math.max(h, y + m * (x - l) - nose(Math.abs(x - centre)))
  }
  return h
}

/** Travel is measured from the withdrawn position, towards the lock. */
export const supported = (travel: number, edge: readonly Point[] = BLADE) =>
  STATIONS.map(x => contact(x + TRAVEL - clamp(travel, 0, TRAVEL), edge))
export const seam = (i: number, y: number) => y + LOWERS[i]
export const aligned = (i: number, y: number) => Math.abs(seam(i, y) - PLUG) <= TOLERANCE
export const canTurn = (heights: readonly number[]) =>
  heights.length === CUTS.length && CUTS.every((_, i) => aligned(i, heights[i]))
export const springLength = (i: number, y: number) => SPRING_SEAT - seam(i, y) - UPPERS[i]

/** Rounded cam outline seen from behind, as (Y, Z). The very same points
 * cut the mesh and drive the flat underside of the sliding follower. */
const corners: Point[] = [
  [-4, -3.25],
  [-1, -5.4],
  [3.45, -4.32],
  [6.25, -2.66],
  [14.5, -2.66],
  [15.38, -1.84],
  [15.38, 1.84],
  [14.5, 2.66],
  [6.25, 2.66],
  [3.45, 4.32],
  [-1, 5.4],
  [-4, 3.25],
]
export const CAM = corners.flatMap(([y, z], i) => {
  const handle = (offset: number) => {
    const [a, b] = corners[(i + offset + corners.length) % corners.length]
    const k = Math.min(0.44, 1.05 / Math.hypot(a - y, b - z))
    return [(a - y) * k, (b - z) * k]
  }
  const [ay, az] = handle(-1),
    [by, bz] = handle(1)
  return Array.from({ length: 8 }, (_, j): Point => {
    const t = j / 7
    return [y + ay * (1 - t) ** 2 + by * t * t, z + az * (1 - t) ** 2 + bz * t * t]
  })
})
// Only the part of the cam under the follower can support it. The highest
// point can be a vertex or an intersection with one of the two guide edges.
export const PAD = [-2.55, 4.15] as const
export function camHeight(angle: number) {
  const c = Math.cos(angle),
    s = Math.sin(angle)
  let h = -Infinity
  const [ay, az] = CAM[CAM.length - 1]
  let py = ay * c - az * s,
    pz = ay * s + az * c
  for (const [y, z] of CAM) {
    const qy = y * c - z * s,
      qz = y * s + z * c
    if (qz >= PAD[0] && qz <= PAD[1]) h = Math.max(h, qy)
    for (const edge of PAD) {
      if ((edge - pz) * (edge - qz) < 0) h = Math.max(h, py + ((qy - py) * (edge - pz)) / (qz - pz))
    }
    py = qy
    pz = qz
  }
  return h
}
