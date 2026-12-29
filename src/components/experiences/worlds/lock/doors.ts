import * as T from 'three'
import { batch, box, group, keyBody, mount, dial, screw, turn, type Rig } from './fixtures'
import { FLOOR, ease } from './model'
import { interior } from './interiors'
import { KEYS, MANAGER, opens } from './mechanisms'
import type { Pose } from './pose'

// A joiner's sample of three working doors on a common sloping key tray.
export const CENTRES = [-12, 6, 24]
export const DOOR_Y = 10.95,
  LATCH_X = 4.78,
  LATCH_Y = 10.15,
  FRONT = -3
const slant = 0.214,
  lip = -7.62
const surface = (z: number) => lip + (22.3 - z) * Math.tan(slant)
export function restKey(i: number) {
  const main = i === MANAGER
  const x = main ? 6 : CENTRES[i],
    z = main ? 17.72 : 6.16
  return { x, y: surface(z) + (main ? 0.54 : 0.335), z, scale: main ? 0.468 : 0.274 }
}
const reach = 12
export const carriedZ = reach

function door(parent: T.Group, x: number, i: number, rig: Rig) {
  const hinge = group(parent, x - 7, DOOR_Y, FRONT)
  const wood: T.BufferGeometry[] = [],
    metal: T.BufferGeometry[] = []
  const stock = 1 + i * 4.258
  function trim(
    dx: number,
    dy: number,
    w: number,
    h: number,
    z: number,
    d: number,
    mat: number,
    seed: number,
    r = 0.12,
  ) {
    wood.push(box(w, h, d, r, mat, seed, 2).translate(7 + dx, dy, z))
  }
  // Heartwood stiles, inset raised panels, bevels, and rails.
  trim(0, 0, 13.89, 24.64, -1.04, 1.47, 30, -stock)
  for (const side of [-1, 1]) {
    trim(side * 6.14, 0, 1.62, 24.59, -0.08, 0.78, 31, -stock - side * 0.71)
    trim(0, side * 11.37, 10.64, 1.86, -0.08, 0.78, 31, stock + side * 0.6)
  }
  trim(0, -0.8, 10.87, 2.41, -0.077, 0.772, 31, stock + 0.5)
  for (const [mid, h] of [
    [5.43, 9.85],
    [-6.23, 8.23],
  ]) {
    trim(0, mid, 10.54, h, -0.055, 0.58, 30, -stock - 2.5, 0.26)
    trim(0, mid, 8.87, h - 1.6, 0.213, 0.262, 31, -stock - 2.5, 0.117)
    for (const dir of [-1, 1]) {
      trim(dir * 4.99, mid, 0.47, h, 0.154, 0.39, 32, -stock - 5, 0.16)
      trim(0, mid + dir * (h / 2 - 0.244), 9.62, 0.46, 0.157, 0.39, 32, stock + 3, 0.16)
    }
  }
  for (const dir of [-1, 1]) {
    const a = dir * 8.5
    metal.push(
      turn(
        [
          [0, -1.5],
          [0.19, -1.5],
          [0.25, -1.42],
          [0.25, 1.42],
          [0.19, 1.5],
          [0, 1.5],
        ],
        0,
        24,
        0.44,
      ).translate(-0.06, a, 0.29),
    )
    for (const s of [-1, 1])
      metal.push(
        dial(0.217, 0.34, 0, 0.21, 20)
          .rotateX(-Math.PI / 2)
          .translate(-0.06, a + s * 1.53, 0.29),
      )
  }
  const cx = 7 + LATCH_X,
    cy = LATCH_Y - DOOR_Y
  // Rounded escutcheon and a flush keyway. Turn the inner barrel before
  // the door swings. The hinge itself is on the left-hand reveal.
  metal.push(box(3.73, 6.95, 0.43, 0.19, 17, 0.47).translate(cx, cy + 0.77, 0.52))
  metal.push(box(3.39, 6.55, 0.21, 0.091, 0, 0.17).translate(cx, cy + 0.77, 0.811))
  for (const dy of [-1.86, 3.4]) metal.push(...screw(0.215, cx, cy + dy, 0.916, x))
  metal.push(dial(1.54, 0.31, 5, 0.63, 40).translate(cx, cy, 0.91))
  metal.push(dial(1.45, 0.422, 0, 0.43, 56).translate(cx, cy, 0.94))
  const cylinder = mount(
    batch([dial(1.087, 0.17, 6, 0.24), box(0.475, 1.846, 0.077, 0.036, 20).translate(0, 0, 0.164)]),
    hinge,
    rig.metal,
    cx,
    cy,
    1.35,
  )
  metal.push(dial(0.926, 0.38, 5).translate(cx, cy + 2.24, 0.911))
  metal.push(
    turn(
      [
        [0, 0],
        [0.57, 0],
        [0.39, 0.32],
        [0.37, 0.63],
        [0.71, 0.81],
        [0.78, 1.05],
        [0.65, 1.34],
        [0.3, 1.48],
        [0, 1.52],
      ],
      0,
      34,
      0.45,
    )
      .rotateX(Math.PI / 2)
      .translate(cx, cy + 2.24, 1.16),
  )
  mount(batch(wood), hinge, rig.wood)
  mount(batch(metal), hinge, rig.metal)
  const dot = mount(dial(0.27, 0.139, 22, 0.5, 28), parent, rig.metal, x, 25.19, FRONT + 0.976)
  return { hinge, cylinder, dot }
}

export function cabinet(rig: Rig) {
  const root = group()
  const radiance = new T.Vector3()
  rig.wood.uniforms.uHome = { value: radiance }
  const furniture: T.BufferGeometry[] = []
  const hinges = CENTRES.map((x, i) => {
    furniture.push(box(17.94, 28.4, 1.12, 0.19, 32, -1.51 - i).translate(x, DOOR_Y, -13.43))
    furniture.push(box(14.1, 24.65, 0.58, 0.165, 33, -1.15 - i).translate(x, DOOR_Y, -12.66))
    for (const y of [-1.75, 23.92]) furniture.push(box(14.31, 1.13, 10.35, 0.187, 30, 4.31 + i).translate(x, y, -7.86))
    furniture.push(...interior(x, i))
    return door(root, x, i, rig)
  })
  for (const x of [-21, -3, 15, 33]) {
    furniture.push(box(3.83, 29.2, 10.17, 0.243, 32, -12.73 - x * 0.043).translate(x, DOOR_Y - 0.8, -7.93))
    furniture.push(box(2.84, 27.4, 0.51, 0.212, 31, -15 - x * 0.11).translate(x, DOOR_Y, -2.66))
    furniture.push(box(1.89, 27.28, 0.32, 0.124, 30, -22 - x * 0.14).translate(x, DOOR_Y, -2.28))
  }
  furniture.push(
    box(57.42, 1.79, 11.25, 0.21, 30, 13.27).translate(6, 25.19, -7.71),
    box(59, 1.27, 12.68, 0.32, 31, 10.83).translate(6, 26.39, -7.78),
    box(57.42, 7.19, 11.21, 0.31, 30, 2.23).translate(6, -5.46, -7.84),
    box(58.29, 1.39, 38.19, 0.28, 32, 3.14).translate(6, FLOOR + 0.69, 5.28),
  )
  // The display is a single rack. Its lower ledge catches the brass bow.
  const tray = box(57.6, 1.81, 27.55, 0.26, 32, 4.34).rotateX(slant)
  furniture.push(tray.translate(6, surface(11.59) - 0.9 / Math.cos(slant), 11.59))
  for (const sign of [-1, 1])
    furniture.push(
      box(1.5, 3.24, 27.54, 0.26, 31, 11.81 + sign)
        .rotateX(slant)
        .translate(6 + sign * 28.2, surface(11.57) - 0.77, 11.57),
    )
  for (const z of [11.08, 24.18])
    furniture.push(box(55.2, 1.27, 0.83, 0.19, 31, 1.92 + z).translate(6, surface(z) + 0.41, z))
  mount(batch(furniture), root, rig.wood)
  // Shallow brass rests underneath the four keys.
  const keys = KEYS.map((cuts, i) => {
    const key = keyBody(rig, root, cuts, i === MANAGER).body
    const at = restKey(i),
      length = at.scale * 55
    const rest = mount(
      box(length, 0.214, 0.83, 0.077, 17, 0.3),
      root,
      rig.metal,
      at.x,
      surface(at.z + at.scale * 10.84) + 0.08,
      at.z + at.scale * 10.84,
    )
    rest.rotation.x = slant
    const glint = mount(
      box(length * 0.751, 0.178, 0.62, 0.08, 22),
      root,
      rig.metal,
      rest.position.x,
      rest.position.y + 0.216,
      rest.position.z + 0.321,
    )
    glint.rotation.x = slant
    return { key, at, glint }
  })
  function update(p: Pose) {
    const t = p.swing
    const at = p.trial
    const near = ease(t / 0.245) * ease((1 - t) / 0.358)
    const fitted = ease((t - 0.23) / 0.12) * ease((0.64 - t) / 0.136)
    const turn = ease((t - 0.35) / 0.102) * ease((0.63 - t) / 0.124)
    const opening = ease((t - 0.616) / 0.384)
    const success = at >= 0 && opens(at, KEYS[p.key])
    const catchAt = ease((t - 0.452) / 0.021) * ease((0.571 - t) / 0.091)
    const recoil = success ? 0 : catchAt
    for (const [i, { hinge, cylinder, dot }] of hinges.entries()) {
      const old = (p.opened & (1 << i)) !== 0
      const ajar = i === at ? (success ? opening : 0) : Number(old)
      hinge.rotation.y = -1.236 * ajar
      radiance.setComponent(i, ease((ajar - 0.05) / 0.87))
      cylinder.rotation.z = i === at ? -turn * (success ? 1.57 : 0.116) + 0.12 * recoil : 0
      const targeted = p.door === i && (!!p.carry || p.pick >= 0 || p.rejected)
      dot.visible = !!((p.visited >> i) & 1) || targeted
      dot.scale.setScalar(targeted ? 1.76 : 1)
    }
    for (const [i, { key, at: home, glint }] of keys.entries()) {
      const chosen = p.key === i
      const free = chosen && p.carry
      const f = chosen ? near : 0
      const held = free ? 1 - ease((t - 0.15) / 0.49) : 0
      const mass = home.scale + (0.36 - home.scale) * held
      const x = at >= 0 ? CENTRES[at] + LATCH_X : 0
      const lerp = T.MathUtils.lerp
      const hand = free ? p.carry! : home
      const depth = lerp(home.z, reach, held)
      key.scale.setScalar(lerp(mass, 0.197, f))
      // The blade approaches along the barrel axis, then comes all the
      // way back out before the door swings into its path.
      key.position.set(
        lerp(lerp(home.x, hand.x, held), x, f),
        lerp(lerp(home.y, hand.y, held), LATCH_Y, f),
        lerp(depth, FRONT + 7.07 - 5.52 * fitted + 0.6 * recoil, f) + Math.sin(Math.PI * f) * 6.55,
      )
      key.rotation.set(
        lerp(-Math.PI / 2 + slant, -0.14, held) * (1 - f) - turn * (success ? 1.57 : 0.116) * f + 0.12 * recoil * f,
        f * Math.PI * 0.5,
        0,
        'YXZ',
      )
      glint.visible = chosen && !free && f < 0.23
    }
  }
  return { root, update }
}
