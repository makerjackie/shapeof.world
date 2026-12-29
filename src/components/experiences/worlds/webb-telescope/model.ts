/**
 * Flight sequence and rigid-body constraints. Distances in metres, angles in radians.
 * +Y points to the cold side, +Z along the boresight. Facing the mirror, port
 * (+V2) appears on the right (+X). Day numbers follow NASA's "Launch + N days".
 * See SOURCES.md for published dimensions, reconstruction and time conventions.
 */
export type Side = -1 | 1
export type Point = [number, number, number]
// Direction from the deployed observatory towards the Sun, before normalisation.
export const SUN: Point = [-.19, -1, .15]
export const SIDES = [-1, 1] as const
export const DEG = Math.PI / 180
export const clamp = (x: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x))
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export function ease(a: number, b: number, t: number) {
  const u = clamp((t - a) / (b - a))
  return u * u * (3 - 2 * u)
}

export const FAIRING = { diameter: 5.4, height: 17, payload: 4.57, floor: -2.55, shoulder: 7.45 }
export const OPTICS = {
  flat: 1.32, gap: .007, radius: 15.8797, conic: -.9967, secondary: .738,
  secondaryRadius: 1.7789, separation: 7.169, lift: 1.22,
}
export const SHIELD = { length: 21.197, width: 14.162, layers: 5, centreGap: .04, rimGap: .254 }
export const SOLAR = { panels: 5, length: 6, width: 2.15, pin: .025 }
export const DISH = .6

// These intervals allocate hand travel, not elapsed time. A reader can stop
// within a short operation (including any one of the five tensioning passes).
export const EVENTS = [
  ['solar',     0, .082, 0],
  ['antenna', .082, .138, 1],
  ['forward', .138, .237, 3],
  ['aft',     .237, .320, 3],
  ['tower',   .320, .372, 4],
  ['flap',    .372, .411, 5],
  ['covers',  .411, .457, 5],
  ['portBoom', .457, .551, 6],
  ['starboardBoom', .551, .635, 6],
  ['layer1', .635, .667, 9],
  ['layer2', .667, .695, 9],
  ['layer3', .695, .723, 9],
  ['layer4', .723, .751, 10],
  ['layer5', .751, .779, 10],
  ['tripod', .779, .861, 11],
  ['radiator', .861, .895, 12],
  ['portWing', .895, .949, 13],
  ['starboardWing', .949, 1, 14],
] as const
export type Mechanism = typeof EVENTS[number][0]
export type Motion = Record<Mechanism, number>

export function flight(time: number) {
  const t = clamp(time)
  const motion = {} as Motion
  let day: number = 0
  for (const [name, start, end, date] of EVENTS) {
    motion[name] = ease(start, end, t)
    if (t > start) day = date
  }
  return {
    t, day, ...motion,
    lift: motion.tower * OPTICS.lift,
    tight: [motion.layer1, motion.layer2, motion.layer3, motion.layer4, motion.layer5],
  }
}
export type Flight = ReturnType<typeof flight>

export const vertex = { y: 3.83, z: .52 }
export const hinge = { x: 1.657, z: -.218, sweep: 103 * DEG }
export const pitch = OPTICS.flat + OPTICS.gap
export const hexRadius = OPTICS.flat / Math.sqrt(3)

export function mirrorLayout() {
  const parts: { x: number; y: number; wing: Side | 0 }[] = []
  for (let column = -2; column <= 2; column++) {
    const top = 2 - Math.abs(column) / 2
    for (let row = -top; row <= top; row++) {
      if (column === 0 && row === 0) continue
      parts.push({ x: Math.sqrt(3) / 2 * pitch * column, y: pitch * row, wing: column === -2 ? -1 : column === 2 ? 1 : 0 })
    }
  }
  return parts
}

/** Approximate arc length to projected radius, then sag of the actual conic.
 * Every segment is a different off-axis patch of this one parent surface. */
export function primary(x: number, y: number, back = 0): Point {
  const { radius: R, conic: k } = OPTICS
  const scale = 1 - (x * x + y * y) / (6 * R * R)
  x *= scale
  y *= scale
  const r2 = x * x + y * y
  return [x, y, r2 / (R + Math.sqrt(R * R - (1 + k) * r2)) - back]
}

export function wingAngle(side: Side, f: Flight) {
  return side * hinge.sweep * (1 - (side > 0 ? f.portWing : f.starboardWing))
}

export function pivotX([x, y, z]: Point, axis: Point, angle: number): Point {
  const s = Math.sin(angle), c = Math.cos(angle)
  return [x, axis[1] + (y - axis[1]) * c - (z - axis[2]) * s, axis[2] + (y - axis[1]) * s + (z - axis[2]) * c]
}

// The two lower tubes and the secondary housing rotate as one rigid body.
// The single top strut has an elbow. In the YZ plane these form a four-bar.
export const shaftEccentricity = .092
const foot: Point = [0, -2.73, .38]
export const crown: Point = [0, 3.67, -.16]
const ear: Point = [0, .34, 7.36]
const distance = (a: Point, b: Point) => Math.hypot(a[1] - b[1], a[2] - b[2])
const total = distance(crown, ear), inner = total * .42365, outer = total - inner
const sweepRadius = distance(ear, foot)

/** Intersection of two circles, restricted to the physical branch of the linkage. */
function link(a: Point, b: Point, l: number, r: number, branch: Side): Point {
  const d = distance(a, b)
  const along = (l * l + d * d - r * r) / (2 * d)
  const cross = branch * Math.sqrt(Math.max(0, l * l - along * along))
  const y = (b[1] - a[1]) / d, z = (b[2] - a[2]) / d
  return [0, a[1] + along * y - cross * z, a[2] + along * z + cross * y]
}
const folded = link(crown, pivotX(ear, foot, -67.65 * DEG), inner, outer, -1)
const driveStart = Math.atan2(folded[1] - crown[1], folded[2] - crown[2])
const driveEnd = Math.atan2(ear[1] - crown[1], ear[2] - crown[2]) - 2 * Math.PI

export function tripod(open: number) {
  // Drive the *upper* inboard hinge. Interpolating the mirror itself would
  // stretch the rods and miss the long arc above the telescope.
  const a = lerp(driveStart, driveEnd, open)
  const knee: Point = [0, crown[1] + inner * Math.sin(a), crown[2] + inner * Math.cos(a)]
  const joint = link(foot, knee, sweepRadius, outer, 1)
  const angle = Math.atan2(joint[2] - foot[2], joint[1] - foot[1]) - Math.atan2(ear[2] - foot[2], ear[1] - foot[1])
  const centre = pivotX([0, 0, OPTICS.separation], foot, angle)
  const pair = (side: Side) => ({
    base: [side * 1.32, foot[1], foot[2]] as Point,
    head: pivotX([side * .255, -.255, 7.29], foot, angle),
  })
  const shaft = (a: Point, b: Point) => {
    const d = shaftEccentricity/distance(a,b)
    const offset = (p: Point): Point => [p[0], p[1]+(b[2]-a[2])*d, p[2]-(b[1]-a[1])*d]
    return [offset(a),offset(b)]
  }
  return { crown, knee, joint, centre, angle, left: pair(-1), right: pair(1),
    rods: [...shaft(crown,knee), ...shaft(knee,joint)] }
}

/** Zigzag panels share endpoints. The front face of every cell ends up
 * pointing towards the Sun. The hinges leave room for the folded skins. */
export function arrayPose(open: number) {
  const panels = []
  let y = -1.51, z = -1.50
  const length = SOLAR.length / SOLAR.panels
  for (let i = 0; i < SOLAR.panels; i++) {
    const sign = i % 2 ? -1 : 1
    const angle = lerp(sign*89.45*DEG, .055, open)
    // Opposite offsets on either edge put the *pins* on the shared axes.
    // Without them the faces would intersect near the folds of the stack.
    const pin = sign * SOLAR.pin
    const dy = length * Math.sin(angle) - 2 * pin * Math.cos(angle)
    const dz = -length * Math.cos(angle) - 2 * pin * Math.sin(angle)
    panels.push({ y: y+dy/2, z: z+dz/2, angle, pin })
    y += dy
    z += dz
  }
  return panels
}
