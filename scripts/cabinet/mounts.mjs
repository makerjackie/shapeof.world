import * as T from 'three'
import { Work, block, pipe, roundPlate, ball, turned } from './stock.mjs'
import { seat } from '../../src/components/cabinet/placement.ts'

// Thin bent wire cradles in stepped, ebonised turned bases. Their contact
// points are measured on the object, so the wire follows the orientation.
export function mounts(setting) {
  const out = {}
  const walnut = 13,
    wire = 14,
    bead = 15
  for (const [id, dim] of Object.entries(setting.places)) {
    const [x, low, high, span] = dim
    const { y, z, tilt, turn, roll, scale } = seat(id, dim)
    const mm = (u, v, w = 0) =>
      new T.Vector3(u, v, w)
        .multiplyScalar(scale)
        .applyEuler(new T.Euler(tilt, turn, roll, 'YXZ'))
        .add(new T.Vector3(x, y, z))
        .toArray()
    const work = (out[id] = new Work(20))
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
    const height = id === 'qingming-scroll' ? 11 : 13
    const width = id === 'lock' ? span * 0.78 : id === 'snowflake' ? span * 0.57 : span * 0.71
    foot(x, z, width, width * 0.43, height)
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
      const a = mm(-23.50, 3.79, -1.78),
        b = mm(-23.50, 3.79, 1.52)
      ferrule(a[0], a[2], height, 4.1)
      upright(a[0], a[2], low + height, a[1], 1.63)
      thread([a, b], 1.6, bead, 1)
      add(ball(2.7), bead, ...b)
      hook(18.2, -6.62, 1.56, 1.31)
    } else if (id === 'snowflake') {
      for (const s of [-1, 1]) hook(17 * s, -13.51, 1.81, 1.5)
    } else {
      const coin = id === 'qingming-scroll'
      for (const s of [-1, 1]) {
        if (coin) hook(7.6 * s, -15.71, 1.88, 1.35)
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
