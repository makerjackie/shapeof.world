import * as T from 'three'
import { Work, block, pipe, roundPlate, ball, turned } from './stock.mjs'
import { isPiece } from '../../src/lib/cabinet.ts'
import { loupe } from '../../src/components/cabinet/loupe.ts'
import { seat, footWidth, tiny } from '../../src/components/cabinet/placement.ts'

// Thin bent wire cradles in stepped, ebonised turned bases. Their contact
// points are measured on the object, so the wire follows the orientation.
export function mounts(setting) {
  const out = {}
  const walnut = 13,
    wire = 14,
    bead = 15
  for (const [id, dim] of Object.entries(setting.places)) {
    const [x, low, high, span] = dim
    const width = footWidth(id, span)
    if (!isPiece(id) || (!width && id !== 'typhoon-eye')) continue
    const { y, z, tilt, turn, roll, scale } = seat(id, dim)
    const mm = (u, v, w = 0) =>
      new T.Vector3(u, v, w)
        .multiplyScalar(scale)
        .applyEuler(new T.Euler(tilt, turn, roll, 'YXZ'))
        .add(new T.Vector3(x, y, z))
        .toArray()
    const work = (out[id] = new Work(19))
    const add = work.add.bind(work)
    const thread = (path, r, k = wire, n = 10) => add(pipe(path, r, n, 8), k)
    const upright = (x, z, start, end, r) =>
      thread(
        [
          [x, start, z],
          [x, end, z],
        ],
        r,
        wire,
        1,
      )
    const foot = (x, z, width, depth, height) => {
      const w = width / 2
      const tier = (points, mat) =>
        add(
          turned(points, 48)
            .rotateX(-Math.PI / 2)
            .scale(1, 1, depth / width),
          mat,
          x,
          low,
          z,
        )
      tier(
        [
          [0, 0],
          [w - 5, 0],
          [w - 3, 0.65],
          [w - 2, 1.7],
          [w - 2, 3.1],
          [w - 2.6, 3.75],
          [w - 5, 4.3],
          [w - 5, height - 4.35],
          [w - 1, height - 3.8],
          [w, height - 2.6],
          [w, height - 1.42],
          [w - 0.94, height - 0.62],
          [w - 2.5, height],
          [0, height],
        ],
        walnut,
      )
      tier(
        [
          [w - 5, 4.6],
          [w - 4, 4.8],
          [w - 4, 5.75],
          [w - 5, 6.1],
        ],
        wire,
      )
    }
    const ferrule = (x, z, h, r) => add(roundPlate(r, 4, 0.65, 20).rotateX(-Math.PI / 2), wire, x, low + h + 2, z)
    if (id === 'typhoon-eye') {
      add(roundPlate(8, 2.1, 0.7, 28).rotateX(Math.PI / 2), wire, x, high - 1, z)
      const p = [x, high - 4, z]
      add(ball(3.6), bead, ...p)
      const a = (0.28 * Math.PI) / 2
      const cx = 100 * (Math.cos(a) + Math.sin(a)),
        cz = 100 * (Math.cos(a) - Math.sin(a))
      for (const s of [-1, 1]) thread([p, mm(s * cx, 342, s * cz)], 0.66, wire, 1)
      continue
    }
    const height = id === 'ear' ? 15 : 13
    if (tiny(id)) {
      const { centre: c, q, r } = loupe(id, dim, setting.eye)
      const rim = (profile, k) => add(turned(profile, 80).applyQuaternion(q), k, ...c.toArray())
      rim(
        [
          [r, -3],
          [r + 0.41, -4.1],
          [r + 4.7, -4.1],
          [r + 5.9, -3.2],
          [r + 5.9, 2.5],
          [r + 4.9, 3.65],
          [r + 3, 3.78],
          [r + 1.25, 4.6],
          [r + 0.2, 4.32],
          [r, 3],
          [r, -3],
        ],
        wire,
      )
      rim(
        [
          [r + 3.71, 3.78],
          [r + 4.09, 4.11],
          [r + 4.56, 3.7],
          [r + 3.71, 3.78],
        ],
        bead,
      )
      const [ax, ay, az] = new T.Vector3(0, -r - 4, 0).applyQuaternion(q).add(c).toArray()
      const fz = (az + z) * 0.5
      foot(x, fz, width, 103, height)
      ferrule(ax, az, height, 6)
      upright(ax, az, low + height, ay, 3.2)
      add(roundPlate(5.28, 6, 0.63, 24).rotateX(-Math.PI / 2), bead, ax, ay - 2.85, az)
      ferrule(x, z - 2, height, 3)
      upright(x, z - 2, low + height, y, id === 'power-grid' ? 1.92 : 1.014)
      continue
    }
    const base = id === 'ear' ? mm(0, -52) : [x, low, z]
    foot(base[0], base[2], width, id === 'car-teardown' ? 106 : Math.min(104, Math.max(59, width * 0.51)), height)
    if (id === 'ear') {
      add(
        turned(
          [
            [0, 0],
            [17, 0],
            [17, 3.3],
            [15.9, 4.1],
            [15.9, 8.6],
            [14, 10.3],
            [12.74, 10.3],
            [11.86, 9.04],
            [11.86, 0],
          ],
          36,
        ).rotateX(-Math.PI / 2),
        wire,
        base[0],
        low + height - 0.6,
        base[2],
      )
      continue
    }
    if (id === 'car-teardown') {
      for (const side of [-1, 1]) {
        const xx = x + side * 41,
          end = y - 72
        ferrule(xx, z, height, 6.47)
        upright(xx, z, low + height, end, 2.467)
        add(roundPlate(5.46, 4.4, 0.78, 22).rotateX(-Math.PI / 2), wire, xx, end - 2.18, z)
      }
      continue
    }
    if (id === 'sewing-machine') {
      for (const side of [-1, 1]) {
        const a = mm(10.6 * side, -22.674, -3.2),
          b = mm(10.6 * side, -22.674, 2.76)
        ferrule(a[0], a[2], height, 4.196)
        upright(a[0], a[2], low + height, a[1], 1.94)
        thread([a, b], 1.974, wire, 1)
        add(ball(3.8), bead, ...b)
      }
      continue
    }
    const hook = (u, v, w, rad) => {
      const a = mm(u, v, -w),
        b = mm(u, v, w),
        c = mm(u, v + (rad * 2.9) / scale, w)
      const p = [a[0], low + height, a[2]]
      ferrule(p[0], p[2], height, rad * 2.3)
      upright(p[0], p[2], p[1], a[1] - rad * 1.97, rad)
      thread([[a[0], a[1] - rad * 2, a[2]], a, mm(u, v, 0), b, c], rad, bead)
      add(ball(rad * 1.21), bead, ...c)
    }
    if (id === 'lock') {
      // The tall pin passes through the key-ring hole. A shorter rest
      // supports the uncut side of the blade.
      const a = mm(-23.5, 3.79, -1.78),
        b = mm(-23.5, 3.79, 1.52)
      ferrule(a[0], a[2], height, 4.1)
      upright(a[0], a[2], low + height, a[1], 1.63)
      thread([a, b], 1.6, bead, 1)
      add(ball(2.7), bead, ...b)
      hook(18.2, -6.62, 1.56, 1.31)
    } else if (id === 'snowflake') {
      for (const s of [-1, 1]) hook(17 * s, -13.51, 1.81, 1.5)
    } else {
      for (const s of [-1, 1]) {
        if (id === 'moon-voyage') hook(7.147 * s, -17.93, 14.84, 1.46)
        else if (id === 'earth-spin-orbit') hook(11.5 * s, -27.985, 5.116, 1.78)
        else hook(1.88 * s, -4.25, 0.47, 1.51)
      }
    }
  }
  return out
}

export function glass() {
  const slides = new Work(800),
    paper = new Work(800)
  for (const s of [-1, 1]) slides.add(block(76, 26, 1, 0.134, 2), 50, 0, 0, s * 0.627)
  // Gummed paper folds around the short end of the pair.
  paper.add(block(10.76, 25.3, 0.144, 0.069, 1).rotateZ(0.013), 51, 31.62, 0.066, 1.201)
  paper.add(block(1.84, 25.6, 0.129, 0.052, 1).rotateZ(-0.011), 52, -35.74, 0, 1.193)
  for (const x of [31.62, -35.74]) {
    const w = x > 0 ? 10.73 : 1.84
    paper.add(block(w, 25.68, 0.133, 0.058, 1), 52, x, 0, -1.194)
    for (const sign of [1, -1]) paper.add(block(w - 0.08, 0.91, 2.53, 0.08, 1), 52, x, sign * 12.61, 0)
  }
  return { slides, paper }
}
