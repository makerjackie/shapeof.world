/**
 * Swiss lever escapement, solved from its own outlines.
 *
 * Local frame, millimetres, seen from the bridge side: escape wheel at the
 * origin, pallet staff straight above it, balance staff above that. The escape
 * wheel turns clockwise. Angles are counter-clockwise positive.
 *
 * The balance moves the fork through the impulse pin. The escape wheel, always
 * pushed forward by the mainspring, stands wherever the pallet stones stop it,
 * so its motion comes out of the contact and cannot pass through a stone.
 */
export type P2 = readonly [number, number]
const RAD = Math.PI / 180
export const polar = (r: number, degrees: number): P2 => [r * Math.cos(degrees * RAD), r * Math.sin(degrees * RAD)]
export function turn([x, y]: P2, degrees: number, [cx, cy]: P2 = [0, 0]): P2 {
  const c = Math.cos(degrees * RAD), s = Math.sin(degrees * RAD)
  return [cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c]
}

export const TEETH = 15
export const PITCH = 360 / TEETH
/** One beat lets half a tooth pitch through. */
export const BEAT = PITCH / 2
/** Toe (the corner that locks) and heel (the corner that leaves last). */
export const TOE_R = 2.3, HEEL_R = 2.372, TOOTH_WIDTH = 4.4
/** The fork rests against its banking at ±6°. */
export const BANK = 6
/** Depth of lock at rest, and right after a tooth lands. */
export const LOCK = 2, FIRST_LOCK = 1.15
/** Draw: the locking face leans so that a locked tooth pulls the stone in. */
export const DRAW = 13
const STONE_ARC = 6.1, ENTRY = 123.5, EXIT = 63.5

export const PALLET: P2 = [0, TOE_R / Math.cos(30 * RAD)]
export const LEVER = 5.4
export const STAFF: P2 = [0, PALLET[1] + LEVER]
/** The pin leaves the fork slot this far from the centre line; twice this is the lift angle. */
export const HALF_LIFT = 26
export const PIN_R = LEVER * Math.tan(BANK * RAD) / (Math.sin(HALF_LIFT * RAD) + Math.cos(HALF_LIFT * RAD) * Math.tan(BANK * RAD))
export const PIN_RADIUS = 0.15

/** Fork angle while the pin is in the slot; resting on a banking otherwise. */
export function forkAngle(balance: number): number {
  const a = Math.max(-HALF_LIFT, Math.min(HALF_LIFT, balance)) * RAD
  return -Math.atan2(PIN_R * Math.sin(a), LEVER - PIN_R * Math.cos(a)) / RAD
}

/** One club tooth, toe at angle 0, trailing side counter-clockwise. */
export const TOOTH: P2[] = [
  polar(TOE_R, 0), polar(HEEL_R, TOOTH_WIDTH), polar(HEEL_R - 0.1, TOOTH_WIDTH + 0.5),
  polar(2.17, 5), polar(2.07, 6), polar(1.96, 8.1), polar(1.86, 11.6), polar(1.79, 15.4), polar(1.74, 18.6),
  polar(1.74, 7.6), polar(1.82, 6.1), polar(1.98, 4.0),
]

/** Stones in the fork's own frame (fork centred), as [lock corner, let-off corner, back, back]. */
function stone(side: 'entry' | 'exit'): P2[] {
  const sign = side === 'entry' ? 1 : -1, at = side === 'entry' ? ENTRY : EXIT
  const lock = turn(polar(TOE_R, at), -sign * (BANK - LOCK), PALLET)
  const off = turn(polar(HEEL_R, at - STONE_ARC), sign * (BANK - LOCK + FIRST_LOCK), PALLET)
  // The neutral locking face is square to the line from the pallet staff.
  const dx = lock[0] - PALLET[0], dy = lock[1] - PALLET[1], n = Math.hypot(dx, dy)
  const up: P2 = side === 'entry' ? [dy / -n * -1, dx / n * -1] : [dy / n * -1, dx / n]
  const along = up[1] > 0 ? up : [-up[0], -up[1]] as P2
  const face = turn(along, -DRAW)
  const length = 1.02
  return [lock, off, [off[0] + face[0] * length, off[1] + face[1] * length], [lock[0] + face[0] * length, lock[1] + face[1] * length]]
}
export const ENTRY_STONE = stone('entry')
export const EXIT_STONE = stone('exit')

function cross(a: P2, b: P2, p: P2) { return (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) }
export function inside(poly: readonly P2[], p: P2): boolean {
  let hit = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j]
    if (yi > p[1] !== yj > p[1] && p[0] < (xj - xi) * (p[1] - yi) / (yj - yi) + xi) hit = !hit
  }
  return hit
}
export function overlaps(a: readonly P2[], b: readonly P2[]): boolean {
  if (a.some(p => inside(b, p)) || b.some(p => inside(a, p))) return true
  for (let i = 0; i < a.length; i++) for (let j = 0; j < b.length; j++) {
    const a0 = a[i], a1 = a[(i + 1) % a.length], b0 = b[j], b1 = b[(j + 1) % b.length]
    if (cross(a0, a1, b0) * cross(a0, a1, b1) < 0 && cross(b0, b1, a0) * cross(b0, b1, a1) < 0) return true
  }
  return false
}
export function stonesAt(fork: number) {
  return { entry: ENTRY_STONE.map(p => turn(p, fork, PALLET)), exit: EXIT_STONE.map(p => turn(p, fork, PALLET)) }
}
/** Closest toe to the selected locking face. Return the spots in each part's
 * own coordinates so the accent stays on the real bevel when the view turns.
 * The distance is a true in-plane gap in mm, including during the drop. */
export function lockingContact(wheel: number, fork: number, side: Side) {
  const stone = side === 'entry' ? ENTRY_STONE : EXIT_STONE
  const a = turn(stone[0], fork, PALLET), b = turn(stone[3], fork, PALLET)
  const k = Math.round((Math.atan2(a[1], a[0]) / RAD - wheel) / PITCH)
  const tooth = ((k % TEETH) + TEETH) % TEETH, toe = polar(TOE_R, wheel + k * PITCH)
  const dx = b[0] - a[0], dy = b[1] - a[1], x = toe[0] - a[0], y = toe[1] - a[1]
  const t = Math.max(0, Math.min(1, (x * dx + y * dy) / (dx * dx + dy * dy)))
  const face: P2 = [
    stone[0][0] - PALLET[0] + t * (stone[3][0] - stone[0][0]),
    stone[0][1] - PALLET[1] + t * (stone[3][1] - stone[0][1]),
  ]
  return { tooth, tip: polar(TOE_R, tooth * PITCH), face, gap: Math.hypot(x - dx * t, y - dy * t) }
}
export function touching(wheel: number, fork: number): 'entry' | 'exit' | null {
  const { entry, exit } = stonesAt(fork)
  for (let i = 0; i < TEETH; i++) {
    const at = wheel + i * PITCH, facing = ((at % 360) + 360) % 360
    if (facing < 25 || facing > 155) continue
    const tooth = TOOTH.map(p => turn(p, at))
    if (overlaps(tooth, entry)) return 'entry'
    if (overlaps(tooth, exit)) return 'exit'
  }
  return null
}
/** Furthest the wheel can turn clockwise from a free position before a stone stops it. */
export function restAgainst(free: number, fork: number): number {
  let from = free
  const step = 0.1
  for (let i = 0; i < PITCH / step; i++) {
    if (touching(from - step, fork)) {
      let a = from, b = from - step
      for (let k = 0; k < 16; k++) { const m = (a + b) / 2; if (touching(m, fork)) b = m; else a = m }
      return a
    }
    from -= step
  }
  return from
}

export type Side = 'entry' | 'exit'
export type Stage = 'swing' | 'unlock' | 'impulse' | 'drop' | 'lock'
/** While a tooth falls free the balance turns this much further. Chosen for display. */
export const DROP_SWING = 3.5
const STEP = 0.25, SPAN = HALF_LIFT + 2
type Table = { travel: Float32Array; unlocked: number; released: number }

/** Wheel travel through one crossing, in degrees forward from the previous rest. */
function solve(side: Side): Table {
  const dir = side === 'entry' ? 1 : -1
  let at = 0
  while (touching(at, dir * BANK)) at += 0.25
  at = restAgainst(at, dir * BANK)
  const start = at, count = Math.round(2 * SPAN / STEP) + 1, solid = new Float32Array(count)
  let unlocked = 0, released = 0, best = 0
  for (let i = 0; i < count; i++) {
    const swing = -SPAN + i * STEP, fork = forkAngle(dir * swing)
    at = restAgainst(at + 0.12, fork)
    solid[i] = start - at
    if (solid[i] < best) { best = solid[i]; unlocked = swing }
    if (!released && touching(at - 0.02, fork) !== side) released = swing
  }
  const last = Math.floor((released - STEP + SPAN) / STEP + 1e-6), from = solid[last]
  const travel = solid.map((value, i) => {
    const fallen = (i - last) * STEP / DROP_SWING
    return i <= last || fallen >= 1 ? value : from + (value - from) * fallen * fallen
  })
  return { travel, unlocked, released: -SPAN + last * STEP }
}
let tables: Record<Side, Table> | undefined
const table = (side: Side) => (tables ??= { entry: solve('entry'), exit: solve('exit') })[side]

/** Where the wheel rests with the entry stone locked. */
export const ENTRY_REST = (() => { let a = 0; while (touching(a, BANK)) a += 0.25; return restAgainst(a, BANK) })()

/**
 * `swing` is the balance angle measured in its direction of travel: negative on
 * the way to the centre, positive after it. Returns degrees moved forward.
 */
export function wheelTravel(side: Side, swing: number): number {
  const { travel } = table(side)
  if (swing <= -SPAN) return 0
  if (swing >= SPAN) return travel[travel.length - 1]
  const x = (swing + SPAN) / STEP, i = Math.min(travel.length - 2, Math.floor(x))
  return travel[i] + (travel[i + 1] - travel[i]) * (x - i)
}
/** Balance angles at which each stage of a crossing begins. */
export function stageMarks(side: Side) {
  const { unlocked, released } = table(side)
  return { unlock: -HALF_LIFT, impulse: unlocked, drop: released, lock: released + DROP_SWING, free: HALF_LIFT }
}
export function stageAt(side: Side, swing: number): Stage {
  const m = stageMarks(side)
  return swing < m.unlock || swing > m.free ? 'swing' : swing < m.impulse ? 'unlock' : swing < m.drop ? 'impulse' : swing < m.lock ? 'drop' : 'lock'
}
