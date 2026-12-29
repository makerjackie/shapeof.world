import * as T from 'three'
import { describe, expect, it } from 'vitest'
import { baggageTrain, beltPose, firstDolly, routeLength } from './connections'
import { checkIn } from './counter'
import { flight, LABS, momentAt, ON_TIME, over, plan, TOW, tugPose, type Lab } from './model'
import { DEFAULT_ORBIT, frameNote, framing, setLens } from './shots'

const sizes = [[1440, 900], [1024, 768], [844, 390], [667, 375], [390, 844], [320, 568], [768, 1024]]
const extremities = [
  [18.8, 3.6, 0], [-18.8, 5, 0], [-15.6, 11.7, 0], [-8, 5, 17.9], [-8, 5, -17.9], [13.7, 0, 0],
] as const
const labs = Object.keys(LABS) as Lab[]

describe('documentary camera', () => {
  it('keeps the nose, tail and both wing tips of the departing jet within the frame', () => {
    const lens = new T.PerspectiveCamera(37, 1, .08, 7500), none = new T.Vector3()
    for (const [w, h] of sizes) {
      let visible = true
      for (let i = 0; i <= 40; i++) {
        const u = i / 40, s = flight('climb', u, ON_TIME)
        setLens(lens, framing('climb', u, s, none, 0, w / h, false), DEFAULT_ORBIT, w, h, 'climb', 0)
        const pose = new T.Euler(s.roll, s.yaw, s.pitch, 'YZX'), base = new T.Vector3(s.x, s.y, s.z)
        for (const [x, y, z] of extremities) {
          const p = new T.Vector3(x, y, z).applyEuler(pose).add(base).project(lens)
          visible &&= Math.abs(p.x) < .99 && Math.abs(p.y) < .99 && p.z > -1 && p.z < 1
        }
      }
      expect(visible, 'climb ' + w + '×' + h).toBe(true)
    }
  })
  it('shows the vehicle, the bridge, the jet and the sky in the steps where something can be held', () => {
    const lens = new T.PerspectiveCamera(), none = new T.Vector3()
    for (const [w, h] of sizes) for (const lab of labs) for (const open of [0, 1]) {
      const s = flight(lab, 0, ON_TIME), label = lab + ' ' + w + '×' + h
      const f = framing(lab, momentAt(lab, LABS[lab].arrive), s, none, open, w / h, false)
      setLens(lens, f, DEFAULT_ORBIT, w, h, lab, open)
      const train = firstDolly(baggageTrain(.8))
      const seen = [[18, 4, 0], [-6, 6, 0], [21, 7, -11.8], lab === 'delay' ? [train.x, 1.4, train.z] : [-8, 1.9, 20.6]]
      for (const [x, y, z] of seen) {
        const p = new T.Vector3(x, y, z).project(lens)
        expect(Math.abs(p.x), label).toBeLessThan(.97)
        expect(p.y, label).toBeGreaterThan(-.8)
        expect(p.y, label).toBeLessThan(.8)
      }
      // A point far away at eye level marks the horizon.
      const eye = lens.position
      const far = new T.Vector3(eye.x, eye.y, eye.z - 6000).project(lens)
      expect(far.y, label).toBeLessThan(.93)
    }
  })
  it('clears the terminal and the ramp light masts at the pushback, with the tug in frame', () => {
    const lens = new T.PerspectiveCamera(), v = new T.Vector3()
    for (const [w, h] of [...sizes, [360, 892], [412, 915], [540, 720]]) {
      let xMax = -Infinity, clearance = Infinity, tugInFrame = true, clipped = false
      for (let i = 0; i <= 160; i++) {
        const u = i / 160, s = flight('push', u, ON_TIME)
        const f = framing('push', u, s, v, 0, w / h, false)
        setLens(lens, f, DEFAULT_ORBIT, w, h, 'push', 0)
        xMax = Math.max(xMax, lens.position.x)
        // The orbit collision stop must never be needed for a directed shot.
        clipped ||= lens.position.distanceTo(f.center.clone().add(f.boom)) > .001
        const { x, z } = f.center, dx = lens.position.x - x, dz = lens.position.z - z
        for (const mast of [21, -33]) {
          const t = Math.max(0, Math.min(1, ((19.76 - x) * dx + (mast - z) * dz) / (dx * dx + dz * dz)))
          clearance = Math.min(clearance, Math.hypot(x + dx * t - 19.76, z + dz * t - mast))
        }
        if (u <= .16) {
          const tug = tugPose(s)
          for (const pt of [new T.Vector3(tug.x, 1.32, tug.z), new T.Vector3(s.x + TOW.nose, .55, s.z)]) {
            pt.project(lens)
            tugInFrame &&= Math.abs(pt.x) < .92 && Math.abs(pt.y) < .89 && Math.abs(pt.z) < 1
          }
        }
      }
      const label = 'push ' + w + '×' + h
      expect(xMax, label).toBeLessThan(27)
      expect(clipped, label).toBe(false)
      expect(clearance, label).toBeGreaterThan(1.9)
      expect(tugInFrame, label).toBe(true)
    }
  })
  it('follows the bag through the scanner without shooting through a wall', () => {
    const lens = new T.PerspectiveCamera()
    const block = (x: number, y: number, z: number, w: number, h: number, d: number) =>
      new T.Box3().setFromCenterAndSize(new T.Vector3(x, y, z), new T.Vector3(w, h, d)).expandByScalar(.07)
    const obstructions = [
      block(44.74, 1.28, -30.1, .24, 2.46, .86), block(43.26, 1.28, -30.1, .24, 2.46, .86),
      block(44, 2.31, -30.1, 1.77, .54, .98), block(46, 2, -27, .42, 4, .48),
      block(40.87, 2.68, -21, .1, .75, 2.25),
    ]
    for (const [w, h] of sizes) {
      let collision = -1
      for (let i = 0; i <= 200; i++) {
        const u = i / 200, at = beltPose(8 + (routeLength - 8) * u)
        const f = framing('sort', u, flight('sort', u, ON_TIME), new T.Vector3(at.x, at.y + .175, at.z), 0, w / h, false)
        setLens(lens, f, DEFAULT_ORBIT, w, h, 'sort', 0)
        const ray = new T.Ray(lens.position.clone(), f.center.clone().sub(lens.position).normalize())
        for (const box of obstructions) {
          const hit = ray.intersectBox(box, new T.Vector3())
          if (hit && hit.distanceTo(ray.origin) < ray.origin.distanceTo(f.center)) collision = u
        }
      }
      expect(collision, 'sort ' + w + '×' + h).toBe(-1)
    }
  })
  it('keeps the case on the scale and the waiting jet in one frame at the counter', () => {
    const lens = new T.PerspectiveCamera(), none = new T.Vector3(), at = checkIn(.3)
    for (const [w, h] of sizes) for (const u of [0, .5, 1]) {
      setLens(lens, framing('counter', u, flight('counter', u, ON_TIME), none, 0, w / h, false), DEFAULT_ORBIT, w, h, 'counter', 0)
      for (const [x, y, z] of [[at.x, at.y + .17, at.z], [18.8, 3.6, 0]]) {
        const p = new T.Vector3(x, y, z).project(lens)
        expect(Math.abs(p.x), 'counter ' + w + '×' + h).toBeLessThan(.9)
        expect(Math.abs(p.y), 'counter ' + w + '×' + h).toBeLessThan(.8)
      }
      expect(lens.position.y).toBeGreaterThan(4.7)
    }
  })
  it('prevents a low manual orbit from entering the terminal but permits an overhead view', () => {
    const lens = new T.PerspectiveCamera(), v = new T.Vector3()
    for (const shot of ['delay', 'fuel', 'push'] as const) {
      const f = framing(shot, .15, flight(shot, .15, plan({ task: 'bags', delay: 0 })), v, 0, .48, false)
      const pole = new T.Spherical().setFromVector3(f.boom)
      const orbit = { turn: Math.PI / 2 - pole.theta, lift: Math.PI / 2 - pole.phi, zoom: 3 }
      const radius = setLens(lens, f, orbit, 390, 844, shot, 0)
      expect(lens.position.x).toBeCloseTo(26.75)
      expect(radius).toBeCloseTo(lens.position.distanceTo(f.center))
      orbit.lift = .211 - pole.phi
      setLens(lens, f, orbit, 390, 844, shot, 0)
      expect(lens.position.distanceTo(f.center)).toBeCloseTo(pole.radius * 3)
    }
  })
  it('fits the departing jet next to its note without moving the eye point', () => {
    const lens = new T.PerspectiveCamera(), v = new T.Vector3()
    for (const [width, height] of [...sizes, [568, 320], [740, 720]]) {
      const side = width / height >= .9 && (width > 720 || height <= 510)
      const right = side ? width - (height < 511 ? Math.min(width * .43, 290) + 12 : 362) : width
      const bottom = side ? height : .6 * height - 96
      let fits = true
      for (let i = 0; i <= 20; i++) {
        const u = i / 20, s = flight('climb', u, ON_TIME)
        const frame = framing('climb', u, s, v, 0, width / height, false)
        const eye = frame.boom.clone().add(frame.center)
        frameNote(frame, { right, bottom, amount: 1 }, width, height, 'climb')
        setLens(lens, frame, DEFAULT_ORBIT, width, height, 'climb', 0)
        fits &&= lens.position.distanceTo(eye) < 1e-6
        const pose = new T.Euler(s.roll, s.yaw, s.pitch, 'YZX'), base = new T.Vector3(s.x, s.y, s.z)
        for (const [x, y, z] of extremities) {
          const ndc = new T.Vector3(x, y, z).applyEuler(pose).add(base).project(lens)
          const sx = (ndc.x + 1) * .5 * width, sy = (1 - ndc.y) * .5 * height
          fits &&= sx > 0 && sx < right && sy > 0 && sy < bottom
        }
      }
      expect(fits, 'climb note ' + width + '×' + height).toBe(true)
    }
  })
  it('stays outside the section and keeps the subject framed while cutting', () => {
    const lens = new T.PerspectiveCamera(), bag = new T.Vector3(44, 1.05, -26)
    for (const shot of ['sort', 'load', 'delay', 'fuel', 'climb'] as const) {
      const u = shot === 'delay' || shot === 'fuel' ? momentAt(shot, over(ON_TIME)) : .5
      const s = flight(shot, u, ON_TIME)
      for (let i = 0; i <= 24; i++) {
        const cut = i / 24
        const frame = framing(shot, u, s, bag, cut, 1.6, false)
        const radius = setLens(lens, frame, DEFAULT_ORBIT, 1440, 900, shot, cut)
        expect(radius).toBeGreaterThan(1.8)
        expect(lens.position.y).toBeGreaterThan(0)
        const a = frame.center.clone().project(lens)
        expect((1 + a.x) / 2).toBeCloseTo(frame.x, 5)
        expect((1 - a.y) / 2).toBeCloseTo(frame.y, 5)
      }
    }
  })
})
