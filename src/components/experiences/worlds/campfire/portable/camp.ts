import type { Vec3 } from '../fields'
import { mesher, randomFrom } from './hearth'
import { BENCHES, LID, NEW_LOG } from './layout'

const tau = Math.PI * 2
const unit = (x: number, y: number, z: number): Vec3 => {
  const k = 1 / (Math.hypot(x, y, z) || 1)
  return [x * k, y * k, z * k]
}

/**
 * What the fire lights: two logs to sit on, tree trunks, leaves and grass, and
 * the two things a visitor can bring, a birch log and a steel cover. Scenery
 * only. The solver knows the new log and the cover through bed.ts and grid.ts.
 * Surface codes: 6 birch bark, 7 its cut ends, 8 steel, 9 trunk, 10 leaves and
 * grass, 11 and 12 the seats.
 */
export function buildCamp() {
  const { vertex, surface, timber, mesh } = mesher()
  const random = randomFrom(2207)
  timber(NEW_LOG, .37, 6)
  BENCHES.forEach((log, i) => timber(log, .21 + .4 * i, 11))

  surface(84, 20, (s, t) => {
    const q = t * Math.PI / 2, a = s * tau
    const r = LID.r * Math.sin(q) ** .86, y = .012 + LID.h * Math.cos(q)
    vertex(Math.cos(a) * r, y, Math.sin(a) * r,
      unit(Math.cos(a) * Math.sin(q) / LID.r, Math.cos(q) / LID.h, Math.sin(a) * Math.sin(q) / LID.r), s, t, 0, 8.3)
  })
  const tube = (cols: number, rows: number, along: (s: number) => { p: Vec3; out: Vec3; side: Vec3 }, r: number) =>
    surface(rows, cols, (v, s) => {
      const { p, out, side } = along(s), c = Math.cos(v * tau), d = Math.sin(v * tau)
      const n: Vec3 = [out[0] * c + side[0] * d, out[1] * c + side[1] * d, out[2] * c + side[2] * d]
      vertex(p[0] + n[0] * r, p[1] + n[1] * r, p[2] + n[2] * r, n, s, v, 1, 8.7)
    })
  tube(84, 8, s => {
    const c = Math.cos(s * tau), d = Math.sin(s * tau)
    return { p: [c * LID.r, .013, d * LID.r], out: [c, 0, d], side: [0, 1, 0] }
  }, .012)
  tube(20, 10, s => {
    const c = Math.cos(s * Math.PI), d = Math.sin(s * Math.PI)
    return { p: [c * .075, LID.h + .006 + d * .07, 0], out: [c, d, 0], side: [0, 0, 1] }
  }, .0095)

  const trees = 21
  for (let i = 0; i < trees; i++) {
    const at = (i + .1 + random() * .8) / trees * tau, r = 5 + 3.6 * random() ** 1.2
    const wide = .08 + .15 * random(), salt = .04 + .9 * random()
    const lean = [(random() - .5) * .06, (random() - .5) * .06], x = Math.cos(at) * r, z = Math.sin(at) * r
    surface(24, 13, (s, t) => {
      const a = s * tau, y = -.05 + 7.4 * t * t
      const root = 1 + .85 * Math.exp(-y * 4.6) * (1 + .4 * Math.cos(a * 4 + i))
      const girth = wide * root * (1 - .045 * y) * (1 + .045 * Math.sin(a * 7 + i * 2 + y))
      vertex(x + Math.cos(a) * girth + lean[0] * y, y, z + Math.sin(a) * girth + lean[1] * y,
        [Math.cos(a), 0, Math.sin(a)], s, y, wide, 9 + salt)
    })
  }

  for (let i = 0; i < 760; i++) {
    const at = random() * tau, r = .93 + 2.9 * random() ** 1.45, size = .017 + .028 * random()
    const x = Math.cos(at) * r, z = Math.sin(at) * r, yaw = random() * tau, c = Math.cos(yaw), d = Math.sin(yaw)
    const tilt = (random() - .5) * .8, curl = .2 + random() * .9, hue = random() * 3.99, salt = random() * .96
    surface(2, 4, (s, t) => {
      const across = (s - .5) * 2 * size * .5 * Math.sin(Math.PI * Math.min(.98, t + .02)) ** .8
      const along = (t - .5) * 2 * size
      const y = .003 + size * (.18 + curl * (t - .5) ** 2 + .7 * Math.abs(s - .5)) + tilt * across
      vertex(x + c * across + d * along, y, z + c * along - d * across,
        unit(-tilt * c + (s - .5) * .8, 1, tilt * d + (t - .5) * curl), s, t, hue, 10 + salt)
    })
  }
  for (let i = 0; i < 330; i++) {
    const at = random() * tau, r = 1.5 + 3.4 * random() ** 1.1, x = Math.cos(at) * r, z = Math.sin(at) * r
    for (let j = 0; j < 6; j++) {
      const yaw = random() * tau, c = Math.cos(yaw), d = Math.sin(yaw), high = .045 + .12 * random(), bend = high * (.2 + .7 * random())
      const X = x + (random() - .5) * .07, Z = z + (random() - .5) * .07, salt = random() * .96
      surface(1, 3, (s, t) => {
        const w = (s - .5) * .0065 * (1 - t * .92)
        vertex(X + c * w + d * bend * t * t, -.004 + high * t, Z + c * bend * t * t - d * w, unit(-d * .8, .55, -c * .8), s, t, 4, 10 + salt)
      })
    }
  }
  return mesh()
}
