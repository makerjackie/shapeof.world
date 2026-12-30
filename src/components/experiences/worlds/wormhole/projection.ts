import { END, MOUTH, radius, START, startOfArc } from './model'

export type Chapter = 'court' | 'walk' | 'throw' | 'cross' | 'back' | 'size' | 'length' | 'edge' | 'close'
export const HOME = {
  yaw: 0, travel: 0, compare: 0, centre: 0, pitch: 0, turn: 0,
  size: MOUTH.rho, throat: MOUTH.a, edge: MOUTH.M, open: 1,
}
export type Pose = typeof HOME
export const limits = {
  size: [.68, 1.24], throat: [.008, 3.2], edge: [.018, .48],
} as const
export const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v))
export const lerp = (a: number, b: number, t: number) => a + t * (b - a)
export function smooth(a: number, b: number, x: number) {
  const t = clamp((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}

// Clipped area of a centred circle in the positive quadrant of a rectangle.
// Integrate y = sqrt(r² - x²) only after it falls below the top of the box.
function quarter(x: number, y: number, r: number) {
  const hi = Math.min(x, r), lo = Math.min(hi, Math.sqrt(Math.max(0, r * r - y * y)))
  if (hi === lo) return lo * y
  const area = (s: number) => (s * Math.sqrt(Math.max(0, r * r - s * s)) + r * r * Math.asin(s / r)) / 2
  return lo * y + area(hi) - area(lo)
}

export function coverage(w: number, h: number, x: number, y: number, r: number) {
  if (r <= 0) return 0
  const area = quarter(x, y, r) + quarter(w - x, y, r) + quarter(x, h - y, r) + quarter(w - x, h - y, r)
  return clamp(area / (w * h))
}

// During a turn, the cone of rays reaching the other side cuts an
// off-axis conic out of the film. Integrate visible vertical chords so
// panning across the mouth carries its sound with it, including at the edges.
export function turnedCoverage(w: number, h: number, x: number, y: number, f: number, r: number, turn: number) {
  const sine = Math.sin(turn*Math.PI), cosine = Math.cos(turn*Math.PI)
  const cos2 = 1-1/(r*r)
  let area = 0
  const strips = 96
  for (let i=0;i<strips;i++) {
    const u = (i+.5)*w/strips-x
    const z = u*sine-f*cosine
    if (z <= 0) continue
    const v2 = z*z/cos2 - u*u - f*f
    if (v2 <= 0) continue
    const v = Math.sqrt(v2)
    area += Math.min(y,v) + Math.min(h-y,v)
  }
  return clamp(area/(strips*h))
}

export function frame(width: number, height: number, pose: Pose) {
  const { travel, yaw, compare, centre } = pose
  const tall = width < height * .9, short = height <= 510 && !tall
  const small = tall && height < 710
  const { size, throat, edge, open, pitch } = pose
  const distance = lerp(START, END, travel)
  const turn = pose.turn * smooth(.66, .99, travel)
  const reverse = turn !== 0
  const looking = smooth(.53, 1, Math.abs(turn))
  const a = throat / size, M = edge / size
  const metric = { rho: 1, a, M }
  // Keep the locations of both viewpoints fixed while changing the
  // geometry. A longer tube adds proper distance between them. Travel
  // traverses that extra distance, it doesn't teleport over the tube.
  let along = distance
  if (size !== 1 || throat !== MOUTH.a || edge !== MOUTH.M) {
    const side = distance < 0 ? START : END
    const station = startOfArc(radius(side) / size,metric)
    along = distance * station / Math.abs(side)
  }
  const l = reverse ? -along : along
  const r = radius(l,metric)
  // Shift the film plane rather than aiming away from the hole. Its exact
  // circle on the observer's sky then stays a circle on the display as well.
  const mainX = tall ? .585 : .637
  const openY = tall ? (small ? .569 : .542) : short ? .387 : .384
  const initial = Math.min(width * (tall ? .336 : .241), height * (tall ? small ? .219 : .243 : short ? .266 : .272))
  const pair = Math.min(width * (tall ? .284 : .184), height * (tall ? .202 : short ? .27 : .294))
  const q = smooth(0, .47, travel)
  const head = smooth(.25, .90, travel)
  const aim = lerp(lerp(mainX, .5, Math.max(q, centre)), tall ? .692 : .653, compare)
  const cx = width * lerp(lerp(aim, tall ? .5 : .596, pitch), tall ? .5 : .611, looking)
  const top = lerp(lerp(openY, tall ? .537 : .49, centre), tall ? .531 : .482, compare)
  const baseY = lerp(lerp(top, tall ? .58 : .581, head), tall ? .487 : .419, pitch)
  const cy = height * (1 - lerp(baseY, tall ? .523 : .422, looking))
  const f0 = lerp(initial, pair, compare) * Math.sqrt(radius(START) ** 2 - 1)
  const f1 = lerp(f0, Math.min(height * (tall ? .63 : .673), width * 1.12), head)
  const target = Math.min(width * (tall ? .394 : .292), height * (tall ? .233 : short ? .287 : .323))
  const f = lerp(lerp(f1, f0 * 1.06, pitch), target * Math.sqrt(radius(END) ** 2 - 1), looking)
  // The caption sits above the comparison on a wide screen. Keep room
  // for a wrapped title and clear the bamboo chair on the right.
  const lift = tall ? -Math.min(pair*.028,height*.007) : height * (short ? -.008 : .027)
  const flat = [width * (tall ? .169 : .157), cy + lift,
    pair * (tall ? .353 : .458) * Math.max(.0001, compare), compare]
  const angle = yaw + (tall ? .126+.164*compare : -.095)
  const aperture = r > open ? f * open / Math.sqrt(r * r - open * open) : Infinity
  const area = l >= -a ? 1 : coverage(width, height, cx, cy, aperture)
  const fraction = !reverse ? area : 1 - (Math.abs(turn)===1 ? area : turnedCoverage(width,height,cx,cy,f,r,turn))
  return { l, r, a, M, size, open, reverse, turn, aperture, f, cx, cy, width, height, flat, angle, yaw, fraction }
}
export type Frame = ReturnType<typeof frame>
