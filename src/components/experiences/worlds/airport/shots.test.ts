import * as T from 'three'
import { describe, expect, it } from 'vitest'
import { DEFAULTS, flight, minuteAt, plan, preceding, queuePan } from './model'
import { DEFAULT_ORBIT, frameNote, framing, setLens } from './shots'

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
