import * as T from 'three'
import { LOBBY } from './bridge'
import { Batch, group, painted, panel, pi } from './craft'
import { envelope, fade, lerp } from './model'

const steel = '#b9c1c4', rubber = '#23262a', teal = '#0b5560', oak = '#b07f4e', ink = '#1a2228'
/** The belt runs along the window. `z` is where the case stops to be weighed. */
export const COUNTER = { x: 36.6, z: 3.2, belt: LOBBY + .41, hatch: 1.25, end: -1.7, start: 7.6 } as const

/** Where the case is along the belt: onto the scale, a pause while it is
 * weighed, then on through the rubber curtain and down to the floor below. */
export function checkIn(u: number) {
  const { x, z, belt } = COUNTER
  const at = u < .3 ? lerp(6.9, z, fade(u, 0, .17)) : lerp(z, .1, fade(u, .42, .9))
  return { x, y: belt, z: at, yaw: pi / 2 + .06, weighed: u > .18 && u < .94 }
}

/** The last bag drop before closing, in front of the jet it belongs to. The
 * belt, its display and the hood belong to Bayport, not to a real airline. */
export function bagDrop(parent: T.Group) {
  const root = group(parent), b = new Batch()
  const { x, z, belt, hatch, end, start } = COUNTER
  const map = painted(64, 256, (g, w, h) => {
    g.fillStyle = '#26292d'; g.fillRect(0, 0, w, h)
    for (let y = 0; y < h; y += 4) { g.fillStyle = y % 8 ? '#2c3034' : '#212427'; g.fillRect(0, y, w, 2) }
    g.fillStyle = '#4a4f54'; g.fillRect(0, 118, w, 3)
  }, true)
  map.repeat.set(1, 3)
  const surface = new T.MeshStandardMaterial({ map, roughness: .5, metalness: .05 })
  for (const [from, to] of [[start, 4.02], [3.98, 2.42], [2.38, end + .1]]) {
    const middle = (from + to) / 2, w = from - to
    const m = new T.Mesh(new T.PlaneGeometry(.72, w), surface)
    m.position.set(x, belt, middle); m.rotation.x = -pi / 2
    m.receiveShadow = true; root.add(m)
    b.box(x, belt - .1, middle, .74, .16, w, rubber, 'matte')
    for (const k of [-1, 1]) {
      b.box(x + k * .41, belt - .045, middle, .06, .15, w, steel, 'steel')
      b.box(x + k * .37, LOBBY + .19, middle, .03, .24, w - .06, '#8d979b', 'steel')
    }
    b.box(x, LOBBY + .05, middle, .62, .1, w - .16, ink, 'matte')
  }
  // The hood. Everything beyond it goes downstairs.
  const middle = (hatch + end) / 2, deep = hatch - end, top = LOBBY + .98
  for (const k of [-1, 1]) b.box(x + k * .57, LOBBY + .47, middle, .18, .94, deep, k > 0 ? teal : '#dfe2df')
  b.box(x, top, middle, 1.36, .08, deep + .04, '#e6e8e4')
  b.box(x, top + .055, middle, 1.42, .035, deep + .1, oak, 'paint')
  b.box(x, top - .1, hatch - .01, .98, .13, .04, '#dfe2df')
  b.box(x, belt + .22, end + .05, .96, .46, .06, '#0b0e10', 'matte')
  for (let i = 0; i < 9; i++) b.box(x + .665, LOBBY + .47, hatch - .25 - i * .3, .012, .86, .012, '#0a4650', 'matte')
  // A slim post carries the weight and the gate.
  const px = x - .72, pz = 1.95
  b.box(px, LOBBY + .02, pz, .34, .04, .34, ink)
  b.beam([px, LOBBY + .04, pz], [px, LOBBY + 1.02, pz], .028, steel)
  b.box(px, LOBBY + 1.22, pz, .05, .42, .66, ink)
  b.finish(root, true)
  const face = (on: boolean) => painted(384, 224, (g, w, h) => {
    g.fillStyle = '#0c1417'; g.fillRect(0, 0, w, h)
    g.fillStyle = '#ffc65c'; g.textAlign = 'center'
    g.font = 'bold 104px Helvetica Neue, Arial'; g.fillText(on ? '18.4' : '0.0', w / 2 - 22, 118)
    g.font = 'bold 38px Helvetica Neue, Arial'; g.fillText('kg', w / 2 + 118, 116)
    g.fillStyle = on ? '#8fe6cd' : '#56666c'; g.font = 'bold 42px Helvetica Neue, Arial'
    g.fillText('A12', w / 2, 190)
  })
  const reading = [face(false), face(true)].map(t => panel(root, t, .6, .35, [px + .03, LOBBY + 1.22, pz], pi / 2, 0, true))
  const strips: T.Group[] = []
  const skin = new Batch()
  skin.box(0, -.24, 0, .1, .48, .012, '#17191b', 'matte')
  const [proto] = skin.finish(group(), true)
  for (let i = 0; i < 8; i++) {
    const hinge = group(root, x - .37 + i * .106, belt + .49, hatch - .05)
    hinge.add(i ? proto.clone() : proto); strips.push(hinge)
  }
  return (shown: boolean, u: number) => {
    root.visible = shown
    if (!shown) return
    const at = checkIn(u)
    for (const [i, hinge] of strips.entries())
      hinge.rotation.x = 1.1 * envelope(at.z, hatch - .95, hatch - .35, hatch + .22, hatch + .5) + .03 * Math.sin(i * 2.1 + u * 9)
    map.offset.y = at.z * .8
    reading[0].visible = !at.weighed; reading[1].visible = at.weighed
  }
}
