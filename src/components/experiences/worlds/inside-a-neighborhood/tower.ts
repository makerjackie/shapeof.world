import * as T from 'three'
import { box, group, mat } from './kit'
import { lerp } from './model'
import { DECK, floorY, LEVELS, type Assembly, type Frame } from './plan'
import { envelope } from './tower/facade'
import { cutShaft, makeHall, porch } from './tower/hall'
import { makeLift } from './tower/lift'
import { concrete, pale, Panels, stone } from './tower/palette'
import { roof } from './tower/roof'

/** Deck over the car park below the tower. The core and both lifts pass through it. */
function lowerDeck(parent: T.Group) {
  const deck = new Panels()
  for (const [x, z, w, d] of [[6, .7, 24, 10.4], [-.58, -6.054, 4.436, 3.109], [11.604, -6.054, 6.398, 3.109], [-.58, -9.206, 4.436, 3.189], [11.604, -9.206, 6.398, 3.189], [5.02, -6.054, 6.765, 3.109]]) {
    deck.add(x, -1.125, z, w, .35, d, concrete, 'slab')
    deck.add(x, -.475, z, w, .95, d, 0x967b60, 'slab')
  }
  for (const x of [-5.79, 2.21, 10.21, 17.79]) deck.add(x, -1.584, .70, .392, .576, 10.4, concrete, 'beam')
  for (const z of [-4.27, 4.29]) deck.add(6, -1.579, z, 24, .581, .378, concrete, 'beam')
  return deck.build(parent)
}
/** Floors and walls of the core, where the tower is cut open behind the flats. */
const CUT_Z = -6.35
function openCore(parent: T.Group) {
  const cut = new Panels()
  for (let f = 1; f <= LEVELS + 1; f++) {
    const y = floorY(f), tone = 0xd9cdb9
    for (const [a, b] of [[-5.9, 1.55], [8.45, 17.9]]) cut.add((a + b) / 2, y - .1, -8.5, b - a, .2, 4.3, tone, 'slab')
    if (f > LEVELS) continue
    cut.add(12.1, y + 1.48, -8.1, .14, 2.9, 3.5, pale, 'wall')
    cut.add(8.5, y + 1.48, -8.6, .16, 2.9, 4, pale, 'wall')
    cut.add(10.3, y + 1.07, -9.9, 1.0, 2.1, .1, 0xa9805c, 'wall')
    cut.add(10.3, y + 1.48, -10.2, 3.5, 2.9, .1, 0xe6dccb, 'wall')
    cut.add(10.3, y + .52, -10.14, 3.4, 1.04, .02, 0xa9bfae, 'wall')
    cut.add(10.3, y + 2.78, -8.4, .9, .06, .22, 0xfff2cf, 'wall')
    // The far ends of the corridor: plain walls with a door and a notice board.
    cut.add(-2.5, y + 1.48, -10.2, 6.7, 2.9, .1, 0xe6dccb, 'wall')
    cut.add(-3.9, y + 1.07, -10.1, 1.0, 2.1, .1, 0xa9805c, 'wall')
    cut.add(-1.2, y + 1.6, -10.1, 1.1, .75, .06, f % 3 ? 0x7f9d8e : 0xc98a5b, 'wall')
    cut.add(15, y + 1.48, -10.2, 5.7, 2.9, .1, 0xe6dccb, 'wall')
    cut.add(14.6, y + 1.07, -10.1, 1.0, 2.1, .1, 0xa9805c, 'wall')
  }
  // What people keep outside their doors: red couplets, a mat, a shoe cabinet, a plant.
  const homes = [[10.3, -9.85], [-3.9, -10.05], [14.6, -10.05]]
  for (let f = 1; f <= LEVELS; f++) {
    const y = floorY(f)
    for (const [x, w] of [[-2.5, 6.7], [15, 5.7]]) {
      cut.add(x, y + .52, -10.14, w, 1.04, .02, 0xa9bfae, 'wall')
      cut.add(x, y + 1.05, -10.13, w, .035, .03, 0x7d9685, 'wall')
      cut.add(x, y + .05, -10.12, w, .1, .05, 0x7a6a58, 'wall')
    }
    homes.forEach(([x, z], i) => {
      const k = (f * 7 + i * 5) % 6, red = 0xc63a2a
      for (const s of [-1, 1]) cut.add(x + s * .54, y + 1.1, z - .02, .09, 2.2, .12, 0x6f4a30, 'wall')
      cut.add(x, y + 2.2, z - .02, 1.17, .1, .12, 0x6f4a30, 'wall')
      for (const [h, t] of [[1.62, .74], [.56, .78]]) cut.add(x, y + h, z + .01, .7, t, .03, 0x96683f, 'wall')
      cut.add(x + .39, y + 1.02, z + .05, .06, .26, .07, 0xd9b36c, 'wall')
      cut.add(x, y + 1.98, z + .03, .05, .05, .03, 0x2c2a28, 'wall')
      // Seen from afar the red would shout louder than the lift, so higher up only a few doors have it.
      if (f <= 2 ? k !== 4 : k === 1) {
        for (const s of [-1, 1]) cut.add(x + s * .75, y + 1.28, z - .04, .2, 1.5, .03, red, 'wall')
        cut.add(x, y + 2.42, z - .04, 1.1, .22, .03, red, 'wall')
        cut.add(x, y + 1.62, z + .04, .34, .34, .02, red, 'wall')
        cut.add(x, y + 1.62, z + .055, .17, .17, .01, 0xf2c766, 'wall')
      }
      cut.add(x, y + .015, z + .5, .95, .03, .56, [0x8c5a43, 0x4f6f68, 0x6d6257][k % 3], 'wall')
      if (k % 2) {
        cut.add(x + (i ? 1.42 : -1.3), y + .42, z + .1, .82, .84, .32, 0xd8c3a0, 'wall')
        for (const s of [-1, 1]) cut.add(x + (i ? 1.42 : -1.3) + s * .2, y + .42, z + .27, .37, .74, .02, 0xeadbbf, 'wall')
      }
      for (const s of [-1, 1]) if (k < 4) cut.add(x + .15 + s * .11, y + .07, z + .86, .1, .1, .27, [0x2f3b46, 0xb8573c, 0xe8e2d4, 0x3f6b62][k], 'wall')
      if (i) cut.add(x, y + 2.79, z + 1.5, .5, .05, .5, 0xfff2cf, 'wall')
    })
  }
  for (const f of [1, LEVELS]) cut.add(2.361, floorY(f) - .11, -6.05, 5.7, .18, 2.7, stone, 'slab')
  return cut.build(parent)
}

/** The tower. A part is built the first time it is needed. */
export function createTower(): Assembly {
  const root = new T.Group()
  const above = new T.Plane(new T.Vector3(0, -1, 0), 1000), front = new T.Plane(new T.Vector3(0, 0, -1), 1000)
  const level = (setup: (g: T.Group) => (v: Frame) => void) => {
    const g = group(root)
    let draw: undefined | ((v: Frame) => void)
    return (v: Frame, shown: boolean, stay = false) => {
      g.visible = shown
      if (!shown) return
      draw ??= setup(g)
      g.position.y = stay ? -root.position.y : 0
      draw(v)
    }
  }
  const skin = level(g => {
    const shell = envelope(g), gate = porch(g), terrace = roof(g)
    g.traverse(o => {
      const m = (o as T.Mesh).material
      if (!m || Array.isArray(m) || m.userData.ambient) return
      m.clippingPlanes = [above, front]
      m.clipShadows = true
    })
    return v => { shell(v); gate(v); terrace(v) }
  })
  const lid = level(g => {
    box(g, [6, DECK - .33, -2.45], [24.1, .24, 16.6], 0xcfc3b0)
    box(g, [12.2, DECK - .2, -.1], [11.4, .03, 8.6], mat(0xb99773, .8, 0))
    return () => {}
  })
  const ceiling = level(g => { lowerDeck(g); return () => {} })
  const basement = level(g => makeHall(g, true))
  const landing = level(g => makeHall(g, false))
  const core = level(g => { openCore(g); return () => {} })
  const lift = level(g => {
    const hall = cutShaft(g), car = makeLift(g)
    return v => { hall(v); car(v) }
  })
  return { root, update(v) {
    const riding = v.place === 'core' && v.focus === 'lift', upstairs = v.place === 'core' && !riding
    const below = v.place === 'garage' || v.place === 'drive', opened = v.step === 'lift'
    above.constant = v.place === 'flat' ? DECK - .24 : 1000
    front.constant = opened ? lerp(7, CUT_Z, v.opened ?? 1) : 1000
    skin(v, !below && !upstairs && !(riding && !opened))
    lid(v, v.place === 'flat')
    core(v, riding)
    ceiling(v, v.place === 'site' || v.place === 'flat' || below && v.camera[1] < -1.3)
    basement(v, below || v.rise > 0, true)
    landing(v, upstairs)
    lift(v, riding)
  } }
}
