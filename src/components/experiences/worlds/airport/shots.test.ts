import * as T from 'three'
import { describe, expect, it, vi } from 'vitest'
import { makeFuselage } from './aircraft-hull'
import { liveries } from './aircraft-paint'
import { Skin } from './aircraft-shapes'
import { dispose } from './craft'
import { bridgeWalk } from './bridge'
import { gateWalk } from './concourse'
import { baggageTrain, beltPose, CLEAR_CHUTE, firstDolly, handoff, routeLength } from './connections'
import { DEFAULTS, flight, minuteAt, plan, preceding, queuePan, TOW, tugPose } from './model'
import { DEFAULT_ORBIT, frameNote, framing, setLens } from './shots'

// Keep the real 3D geometry. A colour map is unnecessary for line-of-sight tests.
vi.mock('./aircraft-paint', async importOriginal => ({
  ...await importOriginal<typeof import('./aircraft-paint')>(),
  fuselageMap: () => null,
}))

const sizes = [[1440, 900], [1024, 768], [844, 390], [667, 375], [390, 844], [320, 568], [768, 1024]]
const extremities = [
  [18.8, 3.6, 0], [-18.8, 5, 0], [-15.6, 11.7, 0], [-8, 5, 17.9], [-8, 5, -17.9], [13.7, 0, 0],
] as const

describe('documentary camera', () => {
  it('keeps the nose, tail, both wing tips and preceding takeoff within the frame', () => {
    const lens = new T.PerspectiveCamera(37, 1, .08, 7500)
    const placeholder = new T.Vector3()
    const bounds = (p: T.Vector3) => {
      p.project(lens)
      return Math.abs(p.x) < .99 && Math.abs(p.y) < .99 && p.z > -1 && p.z < 1
    }
    for (const [w, h] of sizes) for (const occupied of [false, true]) {
      const p = plan({ ...DEFAULTS, occupied })
      for (const shot of ['approach', 'touchdown', 'taxi', 'queue', 'climb', 'service'] as const) {
        let visible = true
        for (let i = 0; i <= 40; i++) {
          const u = i / 40, s = flight(shot, u, p), phase = shot === 'queue' ? queuePan(u, p) : u
          const f = framing(shot, phase, s, placeholder, placeholder, 0, w / h, false)
          setLens(lens, f, DEFAULT_ORBIT, w, h, shot, 0)
          const pose = new T.Euler(s.roll, s.yaw, s.pitch, 'YZX')
          const base = new T.Vector3(s.x, s.y, s.z)
          for (const [x, y, z] of extremities) {
            visible &&= bounds(new T.Vector3(x, y, z).applyEuler(pose).add(base))
          }
          if (shot === 'queue' && phase < .4) {
            const lead = preceding(minuteAt(shot, u, p), p)
            for (const dx of [-17.9, 17.9]) {
              visible &&= bounds(new T.Vector3(-380 + dx, 4 + lead.y, lead.z - 8))
            }
          }
        }
        expect(visible, shot + ' ' + w + '×' + h).toBe(true)
      }
    }
  })
  it('clears the terminal, its braces and ramp light masts on every apron close-up', () => {
    const p = plan(DEFAULTS), lens = new T.PerspectiveCamera(), v = new T.Vector3()
    const start = bridgeWalk(0), joint = bridgeWalk(.64)
    const bridge = new T.Line3(new T.Vector3(start.x, 0, start.z), new T.Vector3(joint.x, 0, joint.z))
    for (const [w, h] of [...sizes, [360, 892], [412, 915], [540, 720]]) {
      for (const shot of ['dock', 'push', 'board', 'cabin', 'together'] as const) {
        let xMax = -Infinity, clearance = Infinity, tugInFrame = true, clipped = false
        for (let i = 0; i <= 160; i++) {
          const u = i / 160, s = flight(shot, u, p)
          const f = framing(shot, u, s, v, v, 0, w / h, false)
          setLens(lens, f, DEFAULT_ORBIT, w, h, shot, 0)
          xMax = Math.max(xMax, lens.position.x)
          // The orbit collision stop must never be needed for a directed shot.
          clipped ||= lens.position.distanceTo(f.center.clone().add(f.boom)) > .001
          const { x, z } = f.center, dx = lens.position.x - x, dz = lens.position.z - z
          for (const mast of [21, -33]) {
            const t = Math.max(0, Math.min(1, ((19.76 - x) * dx + (mast - z) * dz) / (dx * dx + dz * dz)))
            clearance = Math.min(clearance, Math.hypot(x + dx * t - 19.76, z + dz * t - mast))
          }
          if (shot === 'dock') {
            const eye = lens.position.clone().setY(0)
            const axis = bridge.closestPointToPoint(eye, true, new T.Vector3())
            // 1.42 m half width, plus room for the near plane.
            clearance = Math.min(clearance, eye.distanceTo(axis))
          }
          if (shot === 'push' && u <= .16) {
            const tug = tugPose(s)
            for (const pt of [new T.Vector3(tug.x, 1.32, tug.z), new T.Vector3(s.x + TOW.nose, .55, s.z)]) {
              pt.project(lens)
              tugInFrame &&= Math.abs(pt.x) < .92 && Math.abs(pt.y) < .89 && Math.abs(pt.z) < 1
            }
          }
        }
        const label = shot + ' ' + w + '×' + h
        expect(xMax, label).toBeLessThan(27)
        expect(clipped, label).toBe(false)
        expect(clearance, label).toBeGreaterThan(1.9)
        expect(tugInFrame, label).toBe(true)
      }
    }
  })
  it('tracks the bag and passenger through the apertures without shooting through a wall', () => {
    const p = plan(DEFAULTS), lens = new T.PerspectiveCamera()
    const block = (x: number, y: number, z: number, w: number, h: number, d: number) =>
      new T.Box3().setFromCenterAndSize(new T.Vector3(x, y, z), new T.Vector3(w, h, d)).expandByScalar(.07)
    const obstructions = {
      sort: [
        block(44.74, 1.28, -30.1, .24, 2.46, .86), block(43.26, 1.28, -30.1, .24, 2.46, .86),
        block(44, 2.31, -30.1, 1.77, .54, .98), block(46, 2, -27, .42, 4, .48),
        block(40.87, 2.68, -21, .1, .75, 2.25),
      ],
      board: [
        block(32.25, 7.56, -13.5, .28, .93, 3.89), block(31.95, 6.36, -11.87, .38, 3.94, .51),
        block(31.95, 6.36, -15.13, .38, 3.94, .51),
      ],
      // The underside of the fixed bridge above the road slopes from 4.06 to 3.49 m.
      dispatch: [block(0, 5.38, 0, 18.54, 3.8, 2.92)],
    }
    const bridgeAxes = new T.Matrix4().makeRotationY(-Math.atan2(3.25, 32 - 13.76))
      .multiply(new T.Matrix4().makeTranslation(-23, 0, 11.88))
    for (const shot of ['sort', 'dispatch', 'board'] as const) {
      for (const [w, h] of sizes) {
        let collision = -1
        for (let i = 0; i <= 200; i++) {
          const u = i / 200
          const s = flight(shot, u, p), walk = gateWalk(u)
          const at = shot === 'sort' ? beltPose(8 + (routeLength - 8) * u)
            : u < CLEAR_CHUTE ? handoff(u) : firstDolly(baggageTrain(u))
          const person = new T.Vector3(walk.x, walk.y + 1.04, walk.z)
          const bag = new T.Vector3(at.x, at.y + .175, at.z)
          const f = framing(shot, u, s, person, bag, +(shot === 'board'), w / h, false)
          setLens(lens, f, DEFAULT_ORBIT, w, h, shot, +(shot === 'board'))
          const from = lens.position.clone(), to = f.center.clone()
          if (shot === 'dispatch') {
            from.applyMatrix4(bridgeAxes)
            to.applyMatrix4(bridgeAxes)
          }
          const ray = new T.Ray(from, to.clone().sub(from).normalize())
          for (const box of obstructions[shot]) {
            const hit = ray.intersectBox(box, new T.Vector3())
            if (hit && hit.distanceTo(from) < from.distanceTo(to)) collision = u
          }
        }
        expect(collision, shot + ' ' + w + '×' + h).toBe(-1)
      }
    }
  })
  it('keeps the passenger in sight through the open L1 doorway as the camera crosses the roof', () => {
    // Intersect the cut shell and the working door, including the raised rim.
    // Testing screen coordinates alone misses a traveller behind the nose.
    const root = new T.Group()
    const move = makeFuselage(root, new Skin(), new Skin(), liveries[0], true)
    move(1, 1, 0, 0)
    root.updateMatrixWorld(true)
    const shell: T.Object3D[] = []
    root.traverseVisible(part => { if (part instanceof T.Mesh) shell.push(part) })
    expect(shell.length).toBeGreaterThan(2)
    const lens = new T.PerspectiveCamera(), p = plan(DEFAULTS), ray = new T.Raycaster()
    for (const [w, h] of [[360, 892], [1440, 900]]) {
      let previous = -Infinity
      for (let n = 0; n <= 120; n++) {
        const u = .76 + .002 * n
        const walk = gateWalk(u)
        const person = new T.Vector3(walk.x, walk.y + 1.04, walk.z)
        const f = framing('board', u, flight('board', u, p), person, new T.Vector3(), 1, w / h, false)
        setLens(lens, f, DEFAULT_ORBIT, w, h, 'board', 1)
        const yaw = Math.atan2(f.boom.z, f.boom.x)
        expect(yaw).toBeGreaterThanOrEqual(previous - 1e-6)
        previous = yaw
        for (const height of [-.2, 0, .4]) {
          const target = person.clone()
          target.y += height
          ray.far = lens.position.distanceTo(target)
          ray.set(lens.position, target.sub(lens.position).normalize())
          const obstruction = ray.intersectObjects(shell, false)[0]
          expect(obstruction?.object.name, w + 'px at ' + u).toBeUndefined()
        }
      }
    }
    dispose(root)
  })
  it('prevents a low manual orbit from entering the terminal but permits an overhead view', () => {
    const lens = new T.PerspectiveCamera(), v = new T.Vector3()
    for (const shot of ['service', 'dock', 'push', 'board', 'cabin', 'together'] as const) {
      const s = flight(shot, .15, plan(DEFAULTS))
      const f = framing(shot, .15, s, v, v, 0, .48, false)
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
  it('fits a stopped shot next to its note without moving the eye point', () => {
    const p = plan(DEFAULTS), lens = new T.PerspectiveCamera()
    const v = new T.Vector3()
    for (const [width, height] of [...sizes, [568, 320], [740, 720]]) {
      const side = width / height >= .9 && (width > 720 || height <= 510)
      const right = side ? width - (height < 511 ? Math.min(width * .43, 290) + 12 : 362) : width
      const bottom = side ? height : .6 * height - 96
      for (const shot of ['approach', 'touchdown', 'taxi', 'service', 'climb'] as const) {
        let fits = true
        for (let i = 0; i <= 20; i++) {
          const u = i / 20, s = flight(shot, u, p)
          const frame = framing(shot, u, s, v, v, 0, width / height, false)
          const eye = frame.boom.clone().add(frame.center)
          frameNote(frame, { right, bottom, amount: 1 }, width, height, shot)
          setLens(lens, frame, DEFAULT_ORBIT, width, height, shot, 0)
          fits &&= lens.position.distanceTo(eye) < 1e-6
          const pose = new T.Euler(s.roll, s.yaw, s.pitch, 'YZX')
          const base = new T.Vector3(s.x, s.y, s.z)
          for (const [x, y, z] of extremities) {
            const ndc = new T.Vector3(x, y, z).applyEuler(pose).add(base).project(lens)
            const sx = (ndc.x + 1) * .5 * width, sy = (1 - ndc.y) * .5 * height
            fits &&= sx > 0 && sx < right && sy > 0 && sy < bottom
          }
        }
        expect(fits, shot + ' note ' + width + '×' + height).toBe(true)
      }
    }
  })
  it('stays outside the section and keeps the subject framed while cutting', () => {
    const p = plan(DEFAULTS), lens = new T.PerspectiveCamera()
    const person = new T.Vector3(43, 5.4, -38), bag = new T.Vector3(44, 1.05, -26)
    for (const shot of ['transfer', 'sort', 'service', 'cabin', 'load', 'together'] as const) {
      const s = flight(shot, .5, p)
      for (let i = 0; i <= 24; i++) {
        const cut = i / 24
        const frame = framing(shot, .5, s, person, bag, cut, 1.6, false)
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
