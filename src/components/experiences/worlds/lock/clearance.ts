import * as T from 'three'
import { batch, box, circle, dial, group, mount, screw, slab, turn, type Rig } from './fixtures'
import { finish, spring } from './hardware'
import { FLOOR, PIN, STATIONS, WIRE } from './model'
import { CLEARANCE, clearance, HALF, SPOOL_PROFILE, SPOOL_BORE, binding } from './mechanisms'
import type { Pose } from './pose'

/** Face-on view of a section at the boundary. The pins are ends of
 * cylinders. A real annular gap remains between each end and its bore. */
export function bores(rig: Rig) {
  const plate = group()
  const { metal } = rig
  const y = 6.3,
    w = 12.75,
    r = PIN + CLEARANCE,
    middle = STATIONS[2]
  const rim = 0.05
  const body = slab(
    [
      [-w + 0.72, -4.6],
      [w - 0.72, -4.6],
      [w, -3.9],
      [w, 3.9],
      [w - 0.72, 4.6],
      [-w + 0.72, 4.6],
      [-w, 3.9],
      [-w, -3.9],
    ],
    3.14,
    rim,
    7,
    STATIONS.map(x => circle(x - middle, 0, r + rim, 84)),
  )
  // Behind the sawn face the two round halves and the mouths of the
  // keyway are visible. Keep the little bevel on the *outside* of the bore.
  const frame = [
    body.translate(middle, y, -1.57),
    box(24.4, 9.8, 1.24, 0.35, 5).translate(middle, y, -3.78),
    box(22.2, 4.56, 0.88, 0.36, 20).translate(middle, y, -2.58),
    box(25.96, 10.35, 0.57, 0.25, 0).translate(middle, y, -4.65),
    box(22.77, 16.56, 5.42, 0.61, 17).translate(middle, y - 2.93, -7.59),
    box(25.53, 7.74, 8.6, 0.63, 17).translate(middle, FLOOR + 3.86, -5.28),
    box(26.35, 0.66, 11.2, 0.22, 0).translate(middle, -3, -5.28),
  ]
  for (const sign of [-1, 1]) {
    frame.push(
      box(21.74, 0.201, 0.11, 0.042, 5).translate(middle, y + sign * 2.95, 0.01),
      box(21.6, 0.061, 0.14, 0.022, 0, 1).translate(middle, y + sign * 3.056, 0.002),
      box(24.45, 0.49, 3.02, 0.155, 4, 0.37).translate(middle, y + sign * 4.89, -1.66),
    )
    for (const s of [-1, 1]) frame.push(...screw(0.406, middle + sign * 11.62, y + s * 3.36, 0.002, s + sign * 0.61))
  }
  mount(batch(frame), plate, metal)
  const pins = STATIONS.map(x => {
    const end = mount(dial(PIN, 2.55, 21, 0.14, 104), plate, metal, x, y, -2.183)
    const trace = finish(new T.TorusGeometry(r + 0.012, 0.106, 10, 54, 1.81), 22)
    const light = mount(trace, plate, metal, x, y, 0.067)
    light.rotation.z = (Math.PI - 1.81) / 2
    return { end, light }
  })
  function update(p: Pose) {
    const v = clearance(p.sample)
    for (const [i, { end, light }] of pins.entries()) {
      end.position.y = y + v.offsets[i] + v.travel
      light.visible = v.distances[i] < 0.00007
    }
  }
  return { root: plate, update }
}

/** Axial section of the relieved driver. Only the narrow waist can
 * straddle the boundary. The larger rims still captive in both bores
 * limit the small angular play. */
export function spool(rig: Rig) {
  const root = group()
  const fixed = group(root),
    lower = group(root)
  const x = STATIONS[2],
    y = 6.34,
    r = SPOOL_BORE
  const housing = (part: T.Group, sign: number) => {
    const a = sign > 0 ? 7 : 1
    const level = y + sign * 2.92
    const parts = [
      box(13.76, 5.66, 2.46, 0.14, 8).translate(x, level, -3),
      box(13.55, 5.68, 0.34, 0.112, 20).translate(x, level, -1.63),
    ]
    for (const dir of [-1, 1]) {
      const w = 5.08
      const dx = x + dir * (r + w / 2)
      parts.push(
        box(w, 5.68, 1.97, 0.085, a, 0.26).translate(dx, level, -0.95),
        box(0.28, 5.52, 0.15, 0.063, 8).translate(x + dir * (r + 0.12), level, -0.023),
        box(w - 0.35, 0.133, 0.063, 0.024, 6, 0.8).translate(dx, y + sign * 0.176, 0.036),
        ...screw(0.38, dx + dir * 1.4, level, 0.054, sign * 1.11 + dir),
      )
    }
    mount(batch(parts), part, rig.metal)
  }
  housing(fixed, 1)
  housing(lower, -1)
  const bottom = y - 5.76
  const pedestal = [
    box(13.39, bottom - FLOOR, 5.63, 0.19, 17, 0.26).translate(x, (bottom + FLOOR) / 2, -2.96),
    box(13.68, 1.52, 6.17, 0.14, 4, 0.37).translate(x, FLOOR + 0.76, -2.96),
    box(14.31, 0.718, 7.87, 0.125, 0, 0.44).translate(x, FLOOR + 0.359, -2.96),
    box(13.51, 1.3, 4.66, 0.21, 7, 0.34).translate(x, y + 7.86, -0.86),
    box(13.39, 1.71, 1.23, 0.075, 17).translate(x, y + 6.5, -3.26),
  ]
  for (const s of [-1, 1]) pedestal.push(box(5.03, 2.35, 2.61, 0.114, 8).translate(x + s * 4.4, bottom - 1.175, -0.71))
  mount(batch(pedestal), fixed, rig.metal)
  const stem = group(root, x, y)
  mount(turn(SPOOL_PROFILE, 10, 80, 0.2), stem, rig.metal)
  const foot = mount(
    turn(
      [
        [0, -5],
        [PIN, -5],
        [PIN, -0.15],
        [PIN - 0.03, -0.055],
        [PIN - 0.13, 0],
        [0, 0],
      ],
      9,
    ),
    lower,
    rig.metal,
    x,
    y - HALF,
  )
  const coil = mount(spring(6), fixed, rig.metal)
  coil.frustumCulled = false
  const touch = [-1, 1].map(() => mount(box(0.154, 0.755, 0.158, 0.066, 22), root, rig.metal, 0, 0, 0.392))
  function update(p: Pose) {
    const { tilt, x: half, y: reach, base, slack } = binding(p.spool)
    lower.position.x = 2 * half
    foot.position.x = x - half + HALF * Math.sin(tilt)
    foot.position.y = y - base
    stem.position.x = x + half
    stem.rotation.z = tilt
    // The first turn bears on the tilted flat. The top turn stays up
    // against the stationary cap and only the pitch changes.
    const seat = HALF * Math.cos(tilt) + 1.095 * Math.cos(0.57) * Math.tan(tilt)
    coil.position.set(x + half - HALF * Math.sin(tilt), y + seat, 0)
    coil.scale.y = 7.21 - seat - WIRE
    touch.forEach((m, k) => {
      m.visible = slack < 0.001
      m.position.x = k === 0 ? x - r + 2 * half - 0.056 : x + r + 0.056
      m.position.y = y + (k === 0 ? -reach : reach)
    })
  }
  return { root, update }
}
