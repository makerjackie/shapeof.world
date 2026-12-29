import * as T from 'three'
import { LOBBY } from './bridge'
import { Batch, group, painted, panel, pi } from './craft'
import { envelope, fade, lerp } from './model'

const steel = '#b9c1c4', rubber = '#23262a', teal = '#0b5560', oak = '#b07f4e', ink = '#1a2228'
export const COUNTER = { z: .6, belt: LOBBY + .41, scale: 37.15, hatch: 34.35, back: 32.95 } as const

/** Where the case is along the belt: up onto the scale, a pause while it is
 * weighed, then on through the rubber curtain and down to the floor below. */
export function checkIn(u: number) {
  const x = u < .3 ? lerp(39.1, COUNTER.scale, fade(u, 0, .16)) : lerp(COUNTER.scale, 33.35, fade(u, .4, .9))
  return { x, y: COUNTER.belt, z: COUNTER.z, yaw: .05, weighed: u > .17 && u < .94 }
}

/** The last bag desk before closing, beside the window. The desk, its weight
 * display and the opening in the wall belong to Bayport, not to a real airline. */
export function bagDrop(parent: T.Group) {
  const root = group(parent), b = new Batch()
  const { z, belt, hatch, back } = COUNTER
  const map = painted(64, 256, (g, w, h) => {
    g.fillStyle = '#26292d'; g.fillRect(0, 0, w, h)
    for (let y = 0; y < h; y += 4) { g.fillStyle = y % 8 ? '#2c3034' : '#212427'; g.fillRect(0, y, w, 2) }
    g.fillStyle = '#4a4f54'; g.fillRect(0, 118, w, 3)
  }, true)
  map.repeat.set(1, 3)
  const surface = new T.MeshStandardMaterial({ map, roughness: .62, metalness: .05 })
  const strip = (from: number, to: number) => {
    const m = new T.Mesh(new T.PlaneGeometry(.72, from - to), surface)
    m.position.set((from + to) / 2, belt, z); m.rotation.set(-pi / 2, 0, pi / 2)
    m.receiveShadow = true; root.add(m)
  }
  strip(40.1, 36.42); strip(36.34, back + .1)
  for (const [from, to] of [[40.12, 36.4], [36.36, back]]) {
    const x = (from + to) / 2, w = from - to
    b.box(x, belt - .1, z, w, .16, .74, rubber, 'matte')
    for (const k of [-1, 1]) {
      b.box(x, belt - .045, z + k * .41, w, .15, .06, steel, 'steel')
      b.box(x, LOBBY + .19, z + k * .37, w - .06, .24, .03, '#6d777c', 'steel')
    }
    b.box(x, LOBBY + .05, z, w - .16, .1, .62, ink, 'matte')
  }
  // The low hood in front of the glass. Everything beyond it goes downstairs.
  const middle = (hatch + back) / 2, deep = hatch - back
  for (const k of [-1, 1]) b.box(middle, LOBBY + .55, z + k * .58, deep, 1.1, .2, '#dfe2df')
  b.box(middle, LOBBY + 1.13, z, deep + .06, .1, 1.42, '#e6e8e4')
  b.box(middle, LOBBY + 1.19, z, deep + .1, .03, 1.46, oak, 'paint')
  b.box(hatch + .012, LOBBY + 1.02, z, .03, .12, 1.36, teal)
  b.box(back + .05, LOBBY + .72, z, .06, .72, .96, '#0b0e10', 'matte')
  b.box(middle, LOBBY + 1.07, z, deep - .1, .012, .94, '#15181a', 'matte')
  // The agent's desk. The post is already empty, its lamp still on.
  const dx = 36.9, dz = z - 1.46
  b.box(dx, LOBBY + .5, dz, 1.5, 1, .66, teal)
  b.box(dx, LOBBY + .08, dz, 1.54, .16, .7, ink)
  b.box(dx, LOBBY + 1.03, dz, 1.66, .06, .82, oak, 'paint')
  b.box(dx + .77, LOBBY + .56, dz, .02, .5, .5, '#11707c')
  b.box(dx + .3, LOBBY + 1.21, dz - .1, .05, .3, .05, steel, 'steel')
  b.box(dx + .34, LOBBY + 1.46, dz - .06, .05, .36, .56, ink)
  b.box(dx - .32, LOBBY + 1.09, dz + .08, .3, .05, .2, '#e6e2d4')
  b.finish(root, true)
  const face = (on: boolean) => painted(384, 224, (g, w, h) => {
    g.fillStyle = '#0c1417'; g.fillRect(0, 0, w, h)
    g.fillStyle = '#ffc65c'; g.textAlign = 'center'
    g.font = 'bold 104px Helvetica Neue, Arial'; g.fillText(on ? '18.4' : '0.0', w / 2 - 22, 118)
    g.font = 'bold 38px Helvetica Neue, Arial'; g.fillText('kg', w / 2 + 118, 116)
    g.fillStyle = on ? '#8fe6cd' : '#56666c'; g.font = 'bold 42px Helvetica Neue, Arial'
    g.fillText('A12', w / 2, 190)
  })
  const reading = [face(false), face(true)].map(t => panel(root, t, .5, .3, [dx + .37, LOBBY + 1.46, dz - .06], pi / 2, 0, true))
  const strips: T.Group[] = []
  const skin = new Batch()
  skin.box(0, -.31, 0, .012, .62, .118, '#17191b', 'matte')
  const [proto] = skin.finish(group(), true)
  for (let i = 0; i < 8; i++) {
    const hinge = group(root, hatch - .03, belt + .64, z - .434 + i * .124)
    hinge.add(i ? proto.clone() : proto); strips.push(hinge)
  }
  return (shown: boolean, u: number) => {
    root.visible = shown
    if (!shown) return
    const at = checkIn(u)
    for (const [i, hinge] of strips.entries())
      hinge.rotation.z = -1.02 * envelope(at.x, hatch - 1.02, hatch - .34, hatch + .2, hatch + .5) + .03 * Math.sin(i * 2.1 + u * 9)
    map.offset.y = -at.x * .33
    reading[0].visible = !at.weighed; reading[1].visible = at.weighed
  }
}
