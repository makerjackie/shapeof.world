import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'

import catalog from '~/data/worlds/catalog/cosmos/black-hole-flyby'
import { getWorldSearchProfile } from '~/data/world-search-profiles'
import { decodeShareState, encodeShareState } from '~/lib/share-state'
import { safetyCurve } from './black-hole-flyby-audio'
import { unpackStars } from './backdrop'
import { aim, gaze, place, seen, viewFrom } from './camera'
import { HOVER, nextLook, readJourney, scene, shareJourney, stopFor, stops } from './journey'
import { edgeOfShadow, Lens, theta } from './lens'
import { drift, fall, fallClock, hoverClock, inSpace, letGo, onTrack, pass, RADIUS_KM, speedOf, trackPass, weightAt } from './orbit'
import { extraPerHour, hoverAt, hoverShare } from './readout'
import { enginePan, firstShot, fly, photoPose, ringPose, stand, throughWindow, type Shot } from './shots'
import { unpackShip } from './ship'
import { SkyWalk } from './sky-walk'
import { findSpots, follow } from './trace'
import { dot, sum, unit, type V3 } from './turns'

describe('light near the black hole', () => {
  it('gives the shadow its known size', () => {
    // far away the edge of the shadow sits 3√3/2 radii beside the centre, 2.6 times the hole itself
    expect(Math.sin(edgeOfShadow(1e6)) * 1e6).toBeCloseTo(2.598, 3)
    expect(edgeOfShadow(1.5) * 180 / Math.PI).toBeCloseTo(90, 3)
    expect(edgeOfShadow(1.1)).toBeGreaterThan(Math.PI / 2)
  })

  it('bends weak rays by Einstein’s angle', () => {
    const r = 1e5, b = 2000, a = Math.asin(b / r), straight = a
    // light from infinity to a distant eye: the bending is 2 / b, less the small part beyond the eye
    expect((straight - theta(a, r)) * b).toBeCloseTo(2, 1)
  })

  it('follows rays the same way in both pictures', () => {
    // the disc view steps along each ray, the Milky Way view uses the exact integral; both must agree on what is captured
    for (const r of [6, 12, 34]) {
      const p: V3 = [r, 0, .001], edge = edgeOfShadow(r)
      const look = (a: number): V3 => [-Math.cos(a), 0, Math.sin(a)]
      expect(follow([p[0], 0, 0], [look(edge * .985)[0], look(edge * .985)[2], 0], 1)).toBe('shadow')
      expect(follow([p[0], 0, 0], [look(edge * 1.015)[0], look(edge * 1.015)[2], 0], 1)).not.toBe('shadow')
    }
  })

  it('has a table that undoes itself', () => {
    const lens = new Lens()
    lens.update(30)
    const i = 1500, th = -Math.PI + 2 * Math.PI * i / 2047
    expect(theta(lens.back[4 * i], 30)).toBeCloseTo(th, 3)
    expect(lens.ring).toBeGreaterThan(lens.shadow)
  })
})

describe('the ring that is really a flat disc', () => {
  const view = viewFrom(ringPose('far', 1.6))

  it('shows the upper face above and the lower face below', () => {
    const spots = findSpots(view, 1.6)
    expect(spots.over!.y).toBeGreaterThan(.2)
    expect(spots.under!.y).toBeLessThan(-.1)
    expect(Math.abs(spots.over!.x)).toBeLessThan(.1)
  })

  it('falls flat when light goes straight', () => {
    const flat = findSpots({ ...view, mass: 0 }, 1.6)
    expect(flat.under).toBeUndefined()
    expect(flat.over!.y).toBeLessThan(.15)
    expect(flat.near).toBeDefined()
  })

  it('sinks a little with every step of the slider', () => {
    const heights = [1, .8, .6, .4, .2, 0].map(bend => findSpots({ ...view, mass: bend * bend }, 1.6).over!.y)
    heights.slice(1).forEach((y, i) => expect(y).toBeLessThan(heights[i]))
  })

  it('ends the opening on the same view', () => {
    expect(photoPose(1, 1.6)).toEqual(ringPose('far', 1.6))
  })
})

describe('the spaceship', () => {
  it('hovers with the weight and the clock of the model', () => {
    expect(RADIUS_KM / 1e8).toBeCloseTo(191.97, 1)
    expect(weightAt(9.5)).toBeCloseTo(2.8, 1)
    expect(hoverClock(4 / 3)).toBeCloseTo(2, 6)
    expect(extraPerHour(hoverClock(9.5), false)).toBe('3 分 26 秒')
    expect(extraPerHour(hoverClock(9.5), true)).toBe('3 min 26 s')
    expect(extraPerHour(hoverClock(1.1), false)).toBe('2 小时 19 分')
  })

  it('keeps energy and never falls in or flies off with the engine out', () => {
    let f = letGo(drift.r, drift.speed, drift.off), low = f.r, high = f.r
    for (let i = 0; i < 3000; i++) { f = fall(f, 2); low = Math.min(low, f.r); high = Math.max(high, f.r) }
    expect(low).toBeGreaterThan(13.7) // outside the gas
    expect(high).toBeLessThan(28)
    expect(f.angle).toBeGreaterThan(4 * 2 * Math.PI)
    const energy = (f.rate ** 2 + (1 - 1 / f.r) * (1 + (f.spin / f.r) ** 2)) ** .5
    expect(energy).toBeCloseTo(f.energy, 5)
    expect(fallClock(f)).toBeGreaterThan(1)
  })

  it('passes by, turns at the nearest point and leaves', () => {
    const { track, nearest } = trackPass(), close = onTrack(track, nearest)
    expect(close.r).toBeGreaterThan(6)
    expect(close.r).toBeLessThan(9)
    expect(track[0].r).toBe(pass.r)
    expect(track[track.length - 1].r).toBeGreaterThan(pass.end)
    // it crosses the plane of the disc only beyond the rim, and is high above the dense part of the gas
    for (let i = 0; i <= 400; i++) {
      const { p } = inSpace(onTrack(track, i / 400), pass.tilt, close.angle, 30), out = Math.hypot(p[0], p[1])
      if (out < 13.6) expect(p[2]).toBeGreaterThan(.15)
      if (out < 10.5) expect(p[2]).toBeGreaterThan(.95)
    }
  })

  it('would be swallowed if aimed too close to the centre', () => {
    expect(fall(letGo(40, .2, .2), 600).r).toBeLessThan(1.1)
  })

  it('knows its own speed', () => {
    const { out, around } = speedOf(letGo(18, .18, 1.3))
    expect(Math.hypot(out, around)).toBeCloseTo(.18, 6)
    const { p, beta } = inSpace(letGo(18, .18, 1.3), 24, .9)
    expect(Math.hypot(...beta)).toBeCloseTo(.18, 6)
    expect(dot(beta, unit(p))).toBeCloseTo(out, 6)
  })

  it('sees things crowd towards where it is going', () => {
    const side = seen([0, 1, 0], [.5, 0, 0])
    expect(Math.hypot(...side)).toBeCloseTo(1, 6)
    expect(side[0]).toBeCloseTo(.5, 6)
  })

  it('has a slider that runs from close to far', () => {
    expect(hoverAt(0)).toBe(HOVER.min)
    expect(hoverAt(1)).toBe(HOVER.max)
    expect(hoverAt(hoverShare(9.5))).toBeCloseTo(9.5, 1)
  })

  it('stands where the picture wants it', () => {
    const view = viewFrom({ R: 30, el: 8, az: 40, yaw: 10, pitch: -4, roll: 3, fov: 50, exposure: 1 }), nose = unit([.3, .9, .1]), up: V3 = [0, 0, 1], { eye } = stand(view, 1.6, { nose, up, engine: 0 }, .4, -.3, 80)
    expect(Math.hypot(...eye)).toBeCloseTo(80, 6)
    // from the eye to the middle of the ship, back on the screen
    const y = unit([up[0] - nose[2] * nose[0], up[1] - nose[2] * nose[1], up[2] - nose[2] * nose[2]]), x: V3 = [y[1] * nose[2] - y[2] * nose[1], y[2] * nose[0] - y[0] * nose[2], y[0] * nose[1] - y[1] * nose[0]]
    const to = [0, 1, 2].map(i => -(eye[0] * x[i] + eye[1] * y[i] + eye[2] * nose[i])) as unknown as V3, deep = dot(to, view.f)
    expect(dot(to, view.r) / deep / view.tanY / 1.6).toBeCloseTo(.4, 6)
    expect(dot(to, view.u) / deep / view.tanY).toBeCloseTo(-.3, 6)
  })

  it('flies from one view to the next without a jump', () => {
    const from = firstShot(1.6, 0, 0), to = { view: viewFrom(ringPose('near', 1.6)), craft: null, room: null }
    for (const [t, end] of [[0, from], [1, to]] as const) {
      const { view } = fly(from, to, t)
      for (const key of ['p', 'f', 'u', 'r'] as const) expect(dot(unit(view[key]), unit(end.view[key]))).toBeCloseTo(1, 6)
      expect(view.tanY).toBeCloseTo(end.view.tanY, 6)
      expect(view.ship).toBe(end.view.ship)
    }
    let last = fly(from, to, 0).view
    for (let i = 1; i <= 100; i++) { const { view } = fly(from, to, i / 100); expect(dot(view.f, last.f)).toBeGreaterThan(.99); expect(Math.hypot(...view.p)).toBeGreaterThan(11); last = view }
  })

  it('keeps a full eye turn within the baked panorama at all device angles', () => {
    for (const [aspect, fov] of [[.46, 92], [1, 66], [1.6, 66], [2.2, 66], [2.4, 27]]) {
      const view = viewFrom({ ...ringPose('near', aspect), yaw: 50, pitch: 134, fov }, { shift: aspect > 2 ? [.31, .12] : [0, 0] })
      for (const yaw of [-360, 0, 360]) for (const pitch of [-80, 0, 80]) {
        const eye = throughWindow(view, aspect, { yaw, pitch })
        for (const dx of [-1, 0, 1]) for (const dy of [-1, 0, 1]) {
          const ray = unit(sum([(dx - view.shift[0]) * view.tanY * aspect, eye.r], [(dy - view.shift[1]) * view.tanY, eye.u], [1, eye.f]))
          expect(Math.abs(Math.atan2(dot(ray, view.r), dot(ray, view.f))) * 180 / Math.PI).toBeLessThan(86)
          expect(Math.abs(Math.asin(dot(ray, view.u))) * 180 / Math.PI).toBeLessThan(49)
        }
      }
    }
  })

  it('turns the camera to any wanted direction', () => {
    const p = place(12, 9, 40), wanted = unit([.3, -.8, .2]), { yaw, pitch } = aim(p, wanted)
    expect(dot(gaze(p, yaw, pitch, 0).f, wanted)).toBeCloseTo(1, 6)
  })
})

describe('flight itinerary', () => {
  it('reaches each stop directly, including through a share link', () => {
    expect(stops).toEqual(['see', 'near', 'cabin', 'drift', 'pass', 'arch', 'faces', 'sky', 'photo', 'free'])
    for (const stop of stops) {
      const { wish, dials, position } = scene(stop, false)
      expect(stopFor(wish)).toBe(stop)
      const wire = encodeShareState(shareJourney(wish, dials, position))
      const restored = readJourney(decodeShareState(wire), false)
      expect(stopFor(restored.wish)).toBe(stop)
      expect(restored.dials).toEqual(dials)
      expect(restored.wish.look).toBe(wish.look)
      expect(restored.wish.tint).toBe(wish.tint)
      expect(scene(stop, true).wish.playing).toBe(false)
    }
  })

  it('cycles all ship cameras during a flyby without changing legs', () => {
    const { wish } = scene('pass', false)
    const order = [wish.look]
    for (let i = 0; i < 3; i++) {
      wish.look = nextLook(wish.look)
      order.push(wish.look)
      expect(stopFor(wish)).toBe('pass')
    }
    expect(order).toEqual(['front', 'cabin', 'round', 'front'])
  })

  it('keeps the free camera and validates legacy parameters', () => {
    const { wish, position, dials } = readJourney({ mode: 'ship', ship: '0', leg: 'pass', r: '1.45' }, false)
    expect(stopFor(wish)).toBe('free')
    expect(wish.leg).toBe('hover')
    const state = { ...position, az: 735, el: -54.8, zoom: 5.8 }
    const restored = readJourney(decodeShareState(encodeShareState(shareJourney(wish, dials, state))), true)
    expect(restored.position).toMatchObject({ az: 15, el: -54.8, zoom: 5.8 })
    const bad = readJourney({ mode: 'ship', look: 'free', r: '-3', zoom: '1000', pace: 'NaN' }, false)
    expect(bad.wish.hover).toBe(HOVER.min)
    expect(bad.position.zoom * bad.wish.hover).toBeCloseTo(HOVER.max)
    expect(bad.wish.pace).toBe(1)
    expect(stopFor(readJourney({ mode: 'bogus' }, false).wish)).toBe('see')
  })

  it('does not require extra wheel travel after the cabin zoom reaches its stops', () => {
    const cabin = (zoom: string) => readJourney({ mode: 'ship', look: 'cabin', zoom }, true)
    expect(cabin('.03').position.zoom).toBe(1)
    expect(cabin('12').position.zoom).toBe(2.6)
  })

  it('registers even a complete single-frame touch swipe, without drift in reduced motion', () => {
    const sky = new SkyWalk()
    sky.resize(390, 844)
    sky.calm = true
    sky.restart()
    const before = sky.hole
    sky.grab(0, 0, 1)
    sky.pull(.7, .1)
    sky.drop()
    const after = sky.hole
    expect(dot(before, after)).toBeLessThan(.99)
    sky.step(2)
    expect(dot(after, sky.hole)).toBeCloseTo(1)
    expect(sky.held).toBe(false)
  })

  it('keeps the direction of a dragged sky and the distance of its lens', () => {
    const sky = new SkyWalk()
    sky.resize(390, 844)
    sky.restart()
    sky.nudge(8, 12)
    sky.zoomBy(1.7)
    sky.step(.4)
    const { eye, hole, r } = sky, { wish, dials, position } = scene('sky', false)
    wish.gone = true
    const restored = readJourney(decodeShareState(encodeShareState(shareJourney(wish, dials, { ...position, sky: { eye, hole, r } }))), true)
    expect(restored.wish.gone).toBe(true)
    const resumed = new SkyWalk()
    resumed.resize(390, 844)
    resumed.restore(restored.position.sky!)
    resumed.step(.01)
    expect(dot(resumed.hole, sky.hole)).toBeCloseTo(1, 6)
    expect(resumed.r).toBeCloseTo(r, 3)
    expect(Math.hypot(...resumed.eye)).toBeCloseTo(1, 6)
    expect(readJourney({ mode: 'sky', qx: '0', qy: '0', hz: 'NaN' }, false).position.sky).toBeUndefined()
  })

  it('keeps an uninterrupted view when leaving the cabin for the sky', () => {
    const ship = firstShot(1.6, 0, 0)
    const { f, r, u } = ship.view
    const cabin: Shot = { ...ship, room: { window: { x: r, y: u, z: f }, push: 0, sway: [0, 0] } }
    const sky = { view: viewFrom(ringPose('near', 1.6)), craft: null, room: null }
    for (let i = 0, last = 1; i <= 100; i++) {
      const { view } = fly(cabin, sky, i / 100)
      expect(view.fade).toBe(1)
      expect(view.ship).toBeLessThanOrEqual(last)
      last = view.ship
    }
    const a = fly(ship, cabin, .3), b = fly(a, ship, 0)
    expect(b.view.fade).toBeCloseTo(a.view.fade)
    const dark = fly(ship, cabin, .46)
    expect(dark.view.fade).toBe(0)
    expect(fly(dark, ship, .15).view.fade).toBeGreaterThan(.1)
    expect(fly(dark, ship, .7).view.fade).toBe(1)
    expect(fly(cabin, sky, 1).room).toBeNull()
    expect(fly(cabin, sky, 1).craft).toBeNull()
  })
})

describe('packed hull and directional shadows', () => {
  it('keeps the same geometry if the fine light map cannot be fetched', () => {
    const bytes = (file: string) => {
      const data = readFileSync(resolve(import.meta.dirname, 'assets', file))
      expect(data.length).toBeLessThan(300000)
      return Uint8Array.from(gunzipSync(data)).buffer
    }
    const body = bytes('ship.gz'), light = bytes('ship-light.gz')
    const ship = unpackShip(body, light), base = unpackShip(body), count = ship.corners.length / 36
    expect(count).toBeGreaterThan(70000)
    expect(light.byteLength).toBe(12 * count)
    expect(ship.faces.length % 3).toBe(0)
    expect(ship.faces.every((v, i) => v < count && v === base.faces[i])).toBe(true)
    let higher = 0, changedBase = false
    for (let i = 0; i < ship.corners.length; i++) {
      if (i % 36 < 24) changedBase ||= ship.corners[i] !== base.corners[i]
      else if (ship.corners[i] && !base.corners[i]) higher++
    }
    expect(changedBase).toBe(false)
    expect(base.addLight(light.slice(1))).toBe(false)
    expect(base.addLight(light)).toBe(true)
    expect(base.corners.every((byte, i) => byte === ship.corners[i])).toBe(true)
    expect(higher).toBeGreaterThan(count)
    expect(() => unpackShip(body.slice(0, -1))).toThrow('Bad hull length')
  })
})

describe('flight sound', () => {
  it('keeps normal levels linear and high peaks below -2.5 dBFS', () => {
    const curve = safetyCurve(), mid = (curve.length - 1) / 2
    expect(curve[mid]).toBe(0)
    expect(curve[mid * 1.25]).toBeCloseTo(.25)
    expect(20 * Math.log10(curve.at(-1)!)).toBeLessThan(-2.5)
    let monotone = true
    for (let i = 1; i < curve.length; i++) {
      if (curve[i] < curve[i - 1] || curve[i] !== -curve[curve.length - 1 - i]) monotone = false
    }
    expect(monotone).toBe(true)
  })

  it('moves the engine sound to the same side as the craft', () => {
    const base = firstShot(1.6, 0, 0), { view } = base
    for (const x of [-.6, .6]) {
      const craft = stand(view, 1.6, { nose: view.f, up: view.u, engine: 1 }, x, 0, 190)
      expect(Math.sign(enginePan({ ...base, craft }, 1.6))).toBe(Math.sign(x))
    }
    expect(enginePan({ ...base, craft: null }, 1.6)).toBe(0)
  })
})

describe('star list', () => {
  it('unpacks neighbours, colour and brightness', () => {
    const n = 2, packed = new Uint8Array(4 + 7 * n)
    new DataView(packed.buffer).setUint32(0, n, true)
    const keys = [5 * 16384 + 7, 5 * 16384 + 9], gaps = [keys[0], keys[1] - keys[0]]
    gaps.forEach((gap, i) => { packed[4 + i] = gap & 255; packed[4 + n + i] = gap >> 8 & 255; packed[4 + 2 * n + i] = gap >> 16 })
    packed.set([10, 20], 4 + 3 * n); packed.set([200, 100], 4 + 6 * n)
    const { x, y, rgbm } = unpackStars(packed.buffer)
    expect([...x]).toEqual([7, 9])
    expect([...y]).toEqual([5, 5])
    expect([rgbm[0], rgbm[4], rgbm[3], rgbm[7]]).toEqual([10, 20, 200, 100])
  })
})

describe('words', () => {
  const root = resolve(import.meta.dirname), world = readFileSync(resolve(root, 'BlackHoleFlyby.tsx'), 'utf8')
  const english: Record<string, string> = JSON.parse(readFileSync(resolve(root, '../../../../i18n/experience-en-overrides/black-hole-flyby.json'), 'utf8'))
  const everything = [world, JSON.stringify(catalog), JSON.stringify(getWorldSearchProfile('black-hole-flyby')), JSON.stringify(english)].join('\n')

  it('says that the hole does not spin and the disc is drawn ideally thin', () => {
    expect(world).toContain('这是一个不自转的黑洞')
    expect(world).toContain('盘画得像纸一样薄')
  })

  it('says that nothing could be heard out there', () => {
    expect(world).toContain('太空里听不见声音')
  })

  it('says that the clear picture is computed, not a photograph', () => {
    expect(world).toContain('把模拟画面模糊到 2019 年望远镜的分辨率')
    expect(world).toContain('每一条光线都由程序算出')
  })

  it('always names the photographers of the Milky Way', () => {
    const credit = world.slice(world.indexOf('function Credit'), world.indexOf('/** Names on the picture'))
    for (const part of ['ESO/S. Brunier', 'ESO/S. Guisard', 'www.eso.org/~sguisard', 'CC BY 4.0', '有改动']) expect(credit).toContain(part)
    expect(credit).not.toContain('data-experience-overlay')
    expect(world).toContain('\n      <Credit tx={tx} />\n')
    // Phones hide that line below the buttons, so the card has to carry it as well.
    const card = world.slice(world.indexOf('{panel && !failed && ('), world.indexOf('<StepBar'))
    expect(card).toContain('<Credit tx={tx} />')
  })

  it('does not repeat what the old version got wrong', () => {
    for (const wrong of ['甩过去', '一点光。', '一粒金色', '深空', '背面被黑洞挡住', '更偏蓝', '真实：光会弯', 'fling', 'point of light', 'golden point', 'deep space', 'far side is hidden']) expect(everything).not.toContain(wrong)
    expect(JSON.stringify(getWorldSearchProfile('black-hole-flyby'))).toContain('2.6')
  })

  it('has English for every line on screen', () => {
    const lines = [...world.matchAll(/tx\('([^']+)'\)/g)].map(match => match[1])
    expect(lines.length).toBeGreaterThan(60)
    const known = JSON.parse(readFileSync(resolve(root, '../../../../i18n/experience-en/black-hole-flyby.json'), 'utf8')) as Record<string, string>
    for (const line of lines) expect(known[line], line).toBeTruthy()
  })
})
