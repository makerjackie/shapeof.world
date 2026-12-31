import * as T from 'three'
import { Batch, brass, finish, iron, nickel, steel, TAU, type Finish, type Point } from './geometry'
import { smooth } from './model'
import { GAUGE, RAIL_RADIUS } from './train'

const rivet = finish(0x604747, 0.32, 0.51, 3),
  tyre = finish(0x2c2022, 0.75, 0, 2)
const rims = [finish(0xffb20c, 0.25, 0.04, 10), finish(0x05c7a8, 0.28, 0.08, 6), finish(0x3988ff, 0.28, 0.06, 6)]
const mounts = finish(0x6c5450, 0.31, 0.63, 3)
export const TOP_Y = RAIL_RADIUS + 0.107,
  SIDE_Z = RAIL_RADIUS + 0.078,
  DOWN_Y = -RAIL_RADIUS - 0.083

/** Section through a single wheel, including the inner race, brake-coloured
 * side wall and six sockets. Local Z is the shaft, independent of rail direction. */
function wheel(radius: number, paint: Finish, mat: T.Material) {
  const b = new Batch()
  const rim = (path: [number, number][], f: Finish) =>
    b.lathe(
      [0, 0, 0],
      [0, 0, 1],
      path.map(([d, r]) => [d, r * radius] as [number, number]),
      f,
      40,
    )
  rim(
    [
      [-0.053, 0.78],
      [-0.052, 0.937],
      [-0.046, 0.995],
      [-0.04, 1],
      [0.034, 1],
      [0.041, 0.986],
      [0.043, 0.92],
      [0.044, 0.781],
    ],
    tyre,
  )
  if (paint === rims[1])
    rim(
      [
        [-0.037, 1.006],
        [-0.021, 1.006],
      ],
      paint,
    )
  rim(
    [
      [-0.049, 0.84],
      [-0.047, 0.898],
      [0.049, 0.907],
      [0.054, 0.88],
      [0.057, 0.81],
      [0.056, 0.6],
      [0.052, 0.52],
      [0.026, 0.484],
    ],
    paint,
  )
  rim(
    [
      [-0.04, 0.545],
      [0.05, 0.545],
      [0.053, 0.48],
      [0.045, 0.401],
    ],
    nickel,
  )
  rim(
    [
      [0.046, 0.432],
      [0.053, 0.39],
      [0.056, 0.322],
      [0.058, 0.307],
      [0.058, 0],
    ],
    iron,
  )
  for (const d of [-0.033, 0.028])
    rim(
      [
        [d, 1.001],
        [d + 0.003, 1.002],
      ],
      mounts,
    )
  for (let i = 0; i < 6; i++) {
    const t = (TAU * i) / 6,
      x = 0.686 * radius * Math.cos(t),
      y = 0.686 * radius * Math.sin(t)
    b.rod([x, y, 0.056], [x, y, 0.058], 0.0082, rivet, 12)
    b.rod([x, y, 0.057], [x, y, 0.06], 0.0059, nickel, 6, true)
  }
  b.rod([0, 0, 0.054], [0, 0, 0.069], 0.027, brass, 18, true)
  b.rod([0, 0, 0.068], [0, 0, 0.079], 0.0184, steel, 6, true)
  b.rod([0, 0, 0.079], [0, 0, 0.081], 0.0063, iron, 10)
  return new T.Mesh(b.build(), mat)
}

/** Cut away the outboard half of the bogie so all three contact patches are visible. */
export class Undercarriage {
  group = new T.Group()
  private hanger = new T.Group()
  private ride
  private guide
  private catchWheel
  constructor(mat: T.Material) {
    const fixed = new Batch(),
      arm = new Batch()
    fixed.box([-0.25, 0.322, -0.31], [1.52, 0.046, 1.04], iron, 0.008)
    fixed.box([-0.25, 0.367, -0.193], [1.51, 0.079, 0.722], finish(0xb02414, 0.26, 0.24, 6), 0.012)
    fixed.box([-0.254, 0.265, 0.047], [0.242, 0.069, 0.25], steel, 0.012)
    const strap = (b: Batch, points: Point[]) => {
      for (let i = 1; i < points.length; i++) b.beam(points[i - 1], points[i], 0.072, 0.05, mounts, 0.008)
      for (const p of points) {
        b.rod([p[0], p[1], p[2] - 0.026], [p[0], p[1], p[2] + 0.026], 0.038, mounts, 16, true)
        b.rod([p[0], p[1], p[2] + 0.019], [p[0], p[1], p[2] + 0.037], 0.02, nickel, 6, true)
      }
    }
    strap(fixed, [
      [0, TOP_Y, -0.094],
      [-0.156, 0.22, -0.094],
      [-0.24, 0.215, -0.094],
    ])
    fixed.beam([-0.24, 0.214, -0.13], [-0.24, 0.214, 0.17], 0.113, 0.064, mounts, 0.008)
    strap(fixed, [
      [-0.24, 0.214, 0.17],
      [-0.244, 0.044, 0.17],
      [-0.207, -0.032, 0.17],
    ])
    // The side roller sits slightly ahead of the other two, leaving space for its vertical spindle.
    fixed.beam([0.207, 0.123, SIDE_Z], [0.207, 0.292, SIDE_Z], 0.053, 0.052, steel, 0.007)
    fixed.box([0.207, 0.281, 0.135], [0.16, 0.036, 0.14], mounts, 0.006)
    fixed.rod([0.207, 0.267, 0.208], [0.207, 0.267, 0.226], 0.02, nickel, 6, true)
    fixed.rod([0.207, 0.082, SIDE_Z], [0.207, 0.145, SIDE_Z], 0.023, brass, 9, true)
    fixed.rod([0.207, -0.076, SIDE_Z], [0.207, 0.097, SIDE_Z], 0.018, steel, 14)
    fixed.rod([0, TOP_Y, -0.121], [0, TOP_Y, -0.039], 0.033, brass, 14)
    strap(arm, [
      [-0.23, 0.024, 0.171],
      [-0.2, -0.149, 0.171],
      [-0.14, DOWN_Y, 0.171],
    ])
    arm.beam([-0.14, DOWN_Y, 0.18], [-0.14, DOWN_Y, -0.093], 0.076, 0.05, steel, 0.008)
    arm.beam([-0.14, DOWN_Y, -0.093], [0, DOWN_Y, -0.093], 0.073, 0.048, iron, 0.009)
    arm.rod([0, DOWN_Y, -0.118], [0, DOWN_Y, -0.04], 0.026, brass, 14)
    this.ride = wheel(0.107, rims[0], mat)
    this.guide = wheel(0.078, rims[1], mat)
    this.catchWheel = wheel(0.083, rims[2], mat)
    this.ride.position.y = TOP_Y
    this.guide.position.set(0.207, 0, SIDE_Z)
    this.guide.rotation.x = Math.PI * 0.5
    this.catchWheel.position.y = DOWN_Y
    this.hanger.add(new T.Mesh(arm.build(), mat), this.catchWheel)
    this.group.add(new T.Mesh(fixed.build(), mat), this.ride, this.guide, this.hanger)
    this.group.position.z = GAUGE
  }
  update(off: number, distance: number) {
    const t = smooth(off)
    this.hanger.visible = t < 1
    this.hanger.position.set(-0.124 * t, -0.647 * t, 0.34 * t)
    this.hanger.rotation.z = -0.43 * t
    this.ride.rotation.z = -distance / 0.107
    this.guide.rotation.z = distance / 0.078
    this.catchWheel.rotation.z = distance / 0.083
  }
}
