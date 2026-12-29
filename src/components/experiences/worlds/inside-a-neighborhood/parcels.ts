import * as T from 'three'
import { bake, box, group, mat, pipe, rod, shade, type Ink } from './kit'
import { bound, lerp, smooth } from './model'
import type { P } from './plan'
import type { Action } from './household'
import { resident } from './tower/passenger'

export const LOCKER: P = [-6.4, .04, 27.7]
type Door = { x: number; y: number; w: number; h: number }
/** Four sizes of door around a touch screen, as on a real bank of lockers. */
const doors: Door[] = []
const columns = [-3, -2.4, -1.8, -1.2, -.6, .6, 1.2, 1.8, 2.4, 3]
columns.forEach((x, i) => {
  const heights = i % 3 === 0 ? [.52, .52, .34, .34, .2] : i % 3 === 1 ? [.34, .34, .34, .2, .2, .2, .3] : [.2, .2, .2, .34, .34, .32, .32]
  let y = .16
  for (const h of heights) { doors.push({ x, y: y + h / 2, w: .57, h: h - .022 }); y += h }
})
const kraft = [0xc08a55, 0xb57d49, 0xcf9e68, 0xd7d1c4, 0x9d7044]
/** Doors the courier fills, in order, and doors that visitors open. */
const filled = [4, 27, 12, 38, 19, 9, 45, 31, 2, 52, 23, 15].map(i => i % doors.length)
const mine = [33, 7, 41, 18].map(i => i % doors.length)
const CYCLE = 3.4

export function parcels(parent: T.Object3D) {
  const root = group(parent, LOCKER), fixed = group(root)
  const body = 0x2f6f80, dark = 0x24333a, pale = 0xe9e6dc, orange = 0xe88a3a
  box(fixed, [0, .06, -.02], [7, .12, 1.7], 0xc8c0b0, .02)
  box(fixed, [0, 1.13, -.42], [6.75, 2.02, .06], dark)
  for (const y of [.135, 2.16]) box(fixed, [0, y, -.12], [6.75, .05, .66], body, .01)
  for (const x of [-3.33, -.9, .9, 3.33]) box(fixed, [x, 1.14, -.12], [.07, 2.04, .66], body, .008)
  box(fixed, [0, 1.14, .16], [1.74, 2, .1], body, .02)
  box(fixed, [0, 1.42, .222], [.86, .6, .03], dark, .02)
  box(fixed, [0, .84, .222], [.62, .16, .03], pale, .01)
  for (let i = 0; i < 12; i++) box(fixed, [-.2 + (i % 4) * .133, .87 - Math.floor(i / 4) * .045, .242], [.09, .028, .012], dark, .004)
  // A roof on four posts, so that parcels stay dry.
  for (const x of [-3.5, 3.5]) for (const z of [-.5, 1.15]) rod(fixed, [x, .1, z], [x, 2.72, z], .045, dark)
  box(fixed, [0, 2.78, .32], [7.6, .1, 2.2], 0x59686c, .03)
  box(fixed, [0, 2.71, 1.4], [7.6, .16, .05], orange, .01)
  shade(fixed, [0, .125, .5], 7.4, 1.6, .4)
  // Cells: dark boxes behind the doors, some with a parcel in them already.
  doors.forEach(({ x, y, w, h }, i) => {
    box(fixed, [x, y, -.38], [w, h, .02], 0x3d5158)
    if (i % 5 === 1 && !filled.includes(i) && !mine.includes(i)) box(fixed, [x, y - h * .16, -.14], [w * .7, h * .6, .36], kraft[i % 5], .01)
  })
  const front = mat(0xffffff, .42, .12)
  const leaves = doors.map(({ x, y, w, h }, i) => {
    const hinge = group(root, [x - w / 2, y, .2])
    box(hinge, [w / 2, 0, 0], [w, h, .025], i % 7 === 3 ? 0xf0a24e : pale, .008)
    box(hinge, [w - .06, 0, .018], [.03, Math.min(.12, h * .5), .014], 0x8a979a, .004)
    return bake(hinge)
  })
  front.dispose()
  // The courier's three-wheeler, loaded to the roof.
  const trike = group(fixed, [4.7, .02, 1.5]); trike.rotation.y = -.5
  const wheel = (x: number, z: number) => {
    rod(trike, [x - .05, .27, z], [x + .05, .27, z], .27, 0x22282a, undefined, 24)
    rod(trike, [x - .06, .27, z], [x + .06, .27, z], .14, 0xa9b4b6, undefined, 18)
  }
  wheel(0, 1.42); wheel(-.52, -.42); wheel(.52, -.42)
  box(trike, [0, .5, -.35], [1.22, .1, 1.7], dark, .02)
  for (const s of [-1, 1]) box(trike, [s * .6, 1.08, -.35], [.05, 1.1, 1.7], orange, .02)
  box(trike, [0, 1.08, .48], [1.22, 1.1, .05], orange, .02)
  box(trike, [0, 1.65, -.35], [1.28, .06, 1.76], 0xf3efe4, .02)
  for (let i = 0; i < 9; i++) box(trike, [-.36 + (i % 3) * .36, .72 + Math.floor(i / 3) * .3, -.86 + (i % 2) * .12], [.32, .27, .42], kraft[i % 5], .012)
  box(trike, [0, .74, .82], [.42, .12, .52], dark, .05)
  rod(trike, [0, .3, 1.42], [0, 1.12, 1.08], .035, dark)
  pipe(trike, [[-.32, 1.12, .98], [-.06, 1.16, 1.08], [.06, 1.16, 1.08], [.32, 1.12, .98]], .02, dark, undefined, .05)
  box(trike, [0, .62, 1.24], [.4, .5, .08], orange, .03)
  shade(trike, [0, .03, .1], 2.4, 4, .5)
  bake(fixed)

  const parcel = (ink: Ink) => {
    const g = group(root)
    box(g, [0, 0, 0], [.4, .2, .3], ink, .012)
    box(g, [0, .101, 0], [.07, .004, .302], 0xead9ae)
    box(g, [.1, .102, .06], [.13, .004, .09], 0xf8f6ef)
    return bake(g)
  }
  const flying = parcel(kraft[0]), given = parcel(kraft[2])
  const glow = new T.MeshStandardMaterial({ color: 0x16282c, emissive: 0x7fe0d0, emissiveIntensity: .9 })
  const screen = box(root, [0, 1.42, .24], [.76, .5, .012], glow, .01)
  screen.castShadow = false
  const light = new T.MeshBasicMaterial({ color: 0xffb04a, transparent: true, opacity: 0, depthWrite: false })
  const halo = box(root, [0, 0, .17], [1, 1, .02], light)
  halo.castShadow = false
  root.traverse(o => { o.raycast = () => {} })
  const courier = resident(root, false, { cloth: 0x2f7f9a, pants: 0x2a333d, cap: 0x2f7f9a })
  const visitor = resident(root, false, { cloth: 0xc8553d, pants: 0x39485c })
  const stand = (x: number, z: number, yaw: number, steps = 0, pace = 0): Action => ({ x, z, yaw, steps, pace, look: 0, nod: 0, reach: 0, lean: 0 })
  return {
    root,
    /** `act` runs 0..1 while a parcel is collected, `trial` picks the door. */
    update(show: boolean, t: number, act: number, trial: number) {
      flying.visible = given.visible = halo.visible = false
      if (!show) {
        courier(.12, t, stand(2, 1.22, Math.PI), false); visitor(.12, t, stand(-.4, 1.02, Math.PI), false)
        return
      }
      const at = new Array<number>(doors.length).fill(0)
      // The courier fills one compartment after another.
      const n = Math.floor(t / CYCLE), u = t / CYCLE - n
      const now = doors[filled[n % filled.length]], before = doors[filled[(n + filled.length - 1) % filled.length]]
      at[filled[n % filled.length]] = smooth(u, .14, .3) * (1 - smooth(u, .74, .9))
      const clampX = (x: number) => Math.max(1.35, x + .55)
      const x0 = clampX(before.x), x1 = clampX(now.x), walk = smooth(u, 0, .3)
      const cx = lerp(x0, x1, walk), pace = bound(Math.abs(x1 - x0)) * Math.sin(Math.PI * walk)
      const put = smooth(u, .3, .58), away = smooth(u, .62, .7)
      const from: P = [cx - .12, 1.1, .82], to: P = [now.x, now.y, .04]
      const box_: P = [lerp(from[0], to[0], put), lerp(from[1], to[1], put) + .1 * Math.sin(Math.PI * put), lerp(from[2], to[2], put)]
      flying.position.set(...box_)
      flying.visible = u < .84
      const hold = 1 - away
      const c = stand(cx, 1.22, Math.PI + .6 * pace * Math.sign(x1 - x0) * -1, Math.abs(cx) * 1.5, pace * .8)
      c.reach = c.support = Math.max(.25, hold)
      c.hand = [box_[0] + .2, box_[1] - .04, box_[2] + .14]; c.left = [box_[0] - .2, box_[1] - .04, box_[2] + .14]
      c.lean = .5 * smooth(1.2 - now.y, 0, .9) * put * hold; c.nod = .25 + .3 * smooth(1.2 - now.y, 0, .9) * put
      courier(.12, t, c)
      // Whoever comes to collect stands at the screen until a door springs open.
      const door = doors[mine[(Math.max(1, trial) - 1) % mine.length]], index = doors.indexOf(door)
      const side = door.x < 0 ? .5 : -.5
      const typing = 1 - smooth(act, 0, .12), go = smooth(act, .06, .3), take = smooth(act, .42, .58), back = smooth(act, .62, .82)
      at[index] = act > 0 ? smooth(act, .1, .2) * (1 - smooth(act, .74, .86)) : 0
      const vx = lerp(-.35, door.x + side, go), step = act > 0 ? Math.sin(Math.PI * go) : 0
      const body = stand(vx, 1.02 + .5 * back, Math.PI + side * -.3 * step + (.9 + .8 * back) * back, vx * 1.4 + back * .5, bound(step * 1.4))
      const reach: P = [door.x, door.y, .12], hands: P = [vx + .1, 1.12, 1.02 + .5 * back + .32 * Math.cos(back * 1.7)]
      const held: P = [lerp(reach[0], hands[0], take), lerp(reach[1], hands[1], take), lerp(reach[2], hands[2] - .55 * (1 - back), take)]
      given.visible = act > .1
      given.position.set(...held)
      given.rotation.y = back * 1.6
      body.reach = act > 0 ? Math.max(smooth(act, .26, .42), typing) : 1
      body.hand = act > .2 ? [held[0] + .16, held[1] - .05, held[2] + .12] : [-.12 + .08 * Math.sin(t * 5), .92 + .05 * Math.sin(t * 7.3), .27]
      body.left = [held[0] - .16, held[1] - .05, held[2] + .12]; body.support = smooth(act, .36, .5)
      body.nod = .3; body.lean = .42 * smooth(1.2 - door.y, 0, .9) * smooth(act, .3, .42) * (1 - take)
      visitor(.12, t + 3, body)
      halo.visible = at[index] > .02
      halo.position.set(door.x, door.y, .13); halo.scale.set(door.w, door.h, 1)
      light.opacity = at[index] * .75
      leaves.forEach((leaf, i) => { leaf.rotation.y = -at[i] * 1.9 })
      glow.emissiveIntensity = .8 + .15 * Math.sin(t * 2)
    },
  }
}
