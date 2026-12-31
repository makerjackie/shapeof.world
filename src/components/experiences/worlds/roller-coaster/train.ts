import * as T from 'three'
import { Batch, brass, bulb, cream, enamel, finish, gold, iron, nickel, oxblood, steel, TAU, V, type Finish, type Point } from './geometry'
import { Passengers, type Acting } from './riders'
import { AXLE } from './experiments'
import { Lamps } from './light'
import { CIRCLE, clamp, HILL_END, load, mix, OFFSETS, smooth, type Rail } from './model'

const leather = finish(0x963e2f, 0.425, 0.046, 2),
  seam = finish(0xb7653c, 0.54, 0.04, 2)
const piping = finish(0x4a1c1b, 0.5, 0.04, 2),
  rubber = finish(0x212126, 0.76),
  red = finish(0xbe2013, 0.28, 0.22)
const chassis = finish(0x34333a, 0.4, 0.44, 3)
const pow = (x: number, n: number) => Math.sign(x) * Math.abs(x) ** n
export const GAUGE = 0.7,
  RAIL_RADIUS = 0.088
const bodyWidth = 0.89

/** A pressed open shell. All of the pinstripes follow its compound curvature. */
function body(lead: boolean, near: boolean, open = false) {
  const b = new Batch(),
    lamps = new Lamps()
  const sides = near ? 80 : 36
  function ring(a: number, y: number, extent: number, lip = 0): Point {
    const u = pow(Math.cos(a), 0.48),
      w = pow(Math.sin(a), 0.48)
    const hood = lead && u > 0
    const length = hood ? 1.34 - Math.pow(w, 2) * 0.2 : 0.955
    const kick = 0.12 * Math.max(0, -u) ** 4 + (lead ? 0.135 : 0.055) * Math.max(0, u) ** 6
    const arch = 0.061 * Math.sin(Math.PI * clamp((y - 0.39) / 0.98))
    const cut = open && w > 0 ? smooth((0.9 - Math.abs(u + 0.097)) / 0.19) * smooth(w * 1.54) : 0
    const wall = y + kick * lip
    return [u * length * extent, mix(wall, 0.345 + (wall - 0.345) * 0.131, cut), w * extent * (bodyWidth + arch - (hood ? 0.1 * u * u : 0))]
  }
  function band(f: Finish, rows: [number, number, number][]) {
    b.grid(rows.length, sides, (i, j) => {
      const [y, r, t] = rows[i]
      const p = ring((j * TAU) / sides, y, r, t)
      b.point(p, f, 0.69 + 0.31 * smooth((y - 0.35) / 0.23), [p[0] + 0.42 * p[2], p[1], 0])
    })
  }
  function stripe(y: number, e: number, rise: number, r: number, f: Finish) {
    const outline = Array.from({ length: sides }, (_, i) => ring((i * TAU) / sides, y, e, rise))
    b.tube(outline, r, f, near ? 8 : 4, true)
  }
  // Deep valance, bright waist and a rolled edge around the opening.
  band(red, [
    [0.348, 0.73, 0],
    [0.36, 0.87, 0],
    [0.393, 0.94, 0],
    [0.445, 0.972, 0.05],
    [0.535, 0.994, 0.18],
    [0.584, 1, 0.3],
  ])
  band(cream, [
    [0.584, 1, 0.3],
    [0.691, 1, 0.49],
  ])
  band(gold, [
    [0.691, 1, 0.49],
    [0.752, 1, 0.55],
    [0.893, 0.991, 0.69],
    [1.018, 0.968, 0.9],
    [1.11, 0.93, 1],
    [1.15, 0.89, 1],
  ])
  band(piping, [
    [1.15, 0.89, 1],
    [1.16, 0.865, 1],
    [1.14, 0.83, 1],
    [0.53, 0.78, 0],
  ])
  b.box([0, open ? 0.393 : 0.51, 0], [1.6, 0.054, 1.41], piping)
  b.box([0, 0.309, 0], [1.92, 0.132, 1.36], chassis, 0.022)
  if (near) {
    // Flanged chassis and inspection strips under the rolled lower edge.
    for (const side of [-1, 1]) {
      b.box([-0.03, 0.318, side * 0.72], [1.71, 0.086, 0.144], steel, 0.024)
      b.box([-0.03, 0.345, side * 0.803], [1.78, 0.051, 0.042], oxblood, 0.008)
      for (const x of [-0.79, -0.53, -0.25, 0, 0.25, 0.53, 0.79])
        b.rod([x, 0.326, side * 0.785], [x, 0.326, side * 0.829], 0.017, nickel, 6, true)
    }
  }
  stripe(1.145, 0.886, 1, 0.03, brass)
  stripe(0.574, 1, 0.3, 0.018, nickel)
  if (near) {
    stripe(0.693, 1, 0.49, 0.012, brass)
    stripe(0.423, 0.966, 0.032, 0.022, nickel)
    stripe(0.728, 1.002, 0.53, 0.0048, red)
  }
  for (const side of [-1, 1]) {
    const z = side * 0.39
    // Individual seat, stitched edge and fluted, gently reclined back.
    if (open) continue
    b.ball([-0.13, 0.835, z], [0.44, 0.134, 0.35], leather, near ? 20 : 10, near ? 10 : 5)
    // A low, fluted back ends at the shoulders. Leave room for the knot
    // and for the view of the three riders from the rear seat.
    const back = 1.207
    const outline = (a: number): Point => {
      const dz = 0.346 * pow(Math.cos(a), 0.5),
        dy = 0.306 * pow(Math.sin(a), 0.49)
      return [-0.442 - 0.19 * dy, back + dy - 0.026 * dz * dz, z + dz]
    }
    const count = near ? 36 : 16
    const pad: [number, number][] = [
      [-0.219, 0.001],
      [-0.216, 0.422],
      [-0.196, 0.811],
      [-0.18, 0.94],
      [-0.138, 1],
      [-0.05, 1],
      [0.001, 0.97],
      [0.042, 0.87],
      [0.06, 0.01],
    ]
    b.grid(pad.length, count, (i, j) => {
      const [x, y, u] = outline((TAU * j) / count),
        [offset, k] = pad[i]
      b.point([x + offset, back + (y - back) * k, z + (u - z) * k], leather, i < 3 ? 0.48 : 1)
    })
    if (near) {
      b.tube(
        Array.from({ length: count }, (_, i) => outline((TAU * i) / count)),
        0.009,
        seam,
        6,
        true,
      )
      // Stitched pleats are part of the cushion surface. Each flute rolls into its seam.
      b.grid(
        12,
        65,
        (i, j) => {
          const u = j / 32 - 1,
            v = i / 5.5 - 1
          const pleat = Math.abs(Math.sin((j * Math.PI) / 8)) ** 0.56
          const dy = v * (0.254 - 0.049 * u ** 6)
          const bulge = 0.059 + 0.023 * pleat - 0.026 * v ** 8 - 0.028 * u ** 8
          b.point([-0.442 - 0.19 * dy + bulge, back + dy, z + 0.282 * u], leather, 0.67 + 0.33 * pleat)
        },
        false,
      )
      for (const dz of [-0.14, 0.14]) b.ball([-0.392, 1.284, z + dz], [0.017, 0.02, 0.02], piping, 8, 4)
    }
    // A pivot on each side, with a curved brass grab rail and the padded lap bar.
    const api = side * 0.693
    b.tube(
      [
        [0.578, 0.839, api],
        [0.63, 1.016, api],
        [0.62, 1.294, api],
        [0.57, 1.35, api],
        [0.48, 1.377, api],
        [0.214, 1.405, api],
        [0.119, 1.366, api],
      ],
      0.038,
      brass,
      near ? 10 : 6,
    )
    b.rod([0.117, 1.358, side * 0.68], [0.117, 1.358, side * 0.052], 0.075, piping, near ? 14 : 7, true)
    b.rod([0.117, 1.358, side * 0.72], [0.117, 1.358, 0.695 * side], 0.048, brass, 8)
    if (near) {
      for (const sign of [-1, 1]) {
        const x = sign * 0.617,
          zz = side * (0.917 - (lead && sign > 0 ? 0.028 : 0))
        b.lathe(
          [x, 0.703, zz],
          [0, 0, side],
          [
            [0, 0.033],
            [0.021, 0.03],
            [0.028, 0.021],
            [0.031, 0],
          ],
          brass,
          8,
        )
      }
      const handle: Point[] = [
        [-0.39, 1.129, side * 0.795],
        [-0.38, 1.207, side * 0.816],
        [-0.354, 1.233, side * 0.817],
        [-0.31, 1.242, side * 0.818],
        [0.22, 1.221, side * 0.818],
        [0.28, 1.193, side * 0.815],
        [0.3, 1.139, side * 0.805],
      ]
      b.tube(handle, 0.018, nickel, 8)
    }
    // A small raised sunburst on the side enamel.
    const z0 = side * 0.94
    b.lathe(
      [-0.17, 0.932, z0 - 0.024 * side],
      [0, 0, side],
      [
        [0, 0.144],
        [0.026, 0.142],
        [0.036, 0.13],
        [0.037, 0],
      ],
      brass,
      near ? 28 : 12,
    )
    b.rod([-0.17, 0.932, z0 + 0.013 * side], [-0.17, 0.932, z0 + 0.018 * side], 0.118, red, near ? 24 : 10, true)
    {
      const k = b.length
      b.point([-0.17, 0.932, z0 + 0.025 * side], cream)
      for (let i = 0; i < 16; i++) {
        const a = (i * TAU) / 16,
          r = i % 2 ? 0.032 : i % 4 ? 0.066 : 0.102
        b.point([-0.17 + r * Math.cos(a), 0.932 + r * Math.sin(a), z0 + 0.024 * side], cream)
        b.tri(k, k + 1 + i, k + 1 + ((i + 1) % 16))
      }
      if (near)
        for (let j = 0; j < 3; j++) {
          const x = -0.67 + j * 0.066
          b.tube(
            [
              [x, 0.86, z0 - 0.014 * side],
              [x + 0.029, 0.975, z0 - 0.026 * side],
            ],
            0.012,
            brass,
            6,
          )
        }
    }
  }
  if (!open) b.rod([0.129, 1.358, -0.69], [0.129, 1.358, 0.69], 0.034, brass, 10)
  if (lead) {
    // Two headlights in turned bezels and the three bright ribs of the prow.
    for (const side of [-1, 1]) {
      const origin: Point = [1.21, 0.979, side * 0.412],
        axis: Point = [1, 0.16, side * 0.29]
      b.lathe(
        origin,
        axis,
        [
          [-0.065, 0.155],
          [0.04, 0.159],
          [0.085, 0.151],
          [0.106, 0.128],
          [0.098, 0.105],
        ],
        nickel,
        near ? 32 : 14,
      )
      b.lathe(
        origin,
        axis,
        [
          [0.091, 0.115],
          [0.104, 0.102],
          [0.123, 0.07],
          [0.129, 0.012],
          [0.13, 0],
        ],
        bulb,
        near ? 28 : 12,
      )
      lamps.add([1.36, 1.003, side * 0.452], near ? 1.37 : 3.12)
      if (!near) lamps.add([0.862, 0.89, side * 0.954], 1.98)
      const c: Point[] = [
        [1.02, 1.147, side * 0.534],
        [1.016, 1.29, side * 0.542],
        [0.98, 1.347, side * 0.539],
        [0.91, 1.371, side * 0.539],
        [0.898, 1.373, 0],
      ]
      b.tube(c, 0.025, brass, near ? 10 : 5)
    }
    for (let i = 0; i < 3; i++) {
      const width = 0.295 - i * 0.044
      b.tube(
        Array.from({ length: 13 }, (_, j) => {
          const u = j / 6 - 1
          return [1.355 - i * 0.012 - 0.036 * u * u, 0.815 + i * 0.077 + 0.031 * u * u, width * u] as Point
        }),
        0.019,
        nickel,
        near ? 9 : 4,
      )
    }
    b.lathe(
      [1.21, 1.149, 0],
      [0.7, 0.72, 0],
      [
        [0, 0.093],
        [0.05, 0.093],
        [0.065, 0.08],
        [0.072, 0],
      ],
      brass,
      18,
    )
  }
  return { shell: b.build(), lamps }
}

/** Bearings, rim, urethane tyre and axle. The low-detail set keeps the three contact faces. */
function bogie(near: boolean) {
  const b = new Batch()
  for (const dir of [-1, 1]) {
    const z = dir * GAUGE
    b.beam([0, 0.255, dir * 0.517], [0, 0.255, dir * 0.992], 0.168, 0.09, chassis, 0.012)
    b.beam([0, -0.226, dir * 0.961], [0, 0.284, dir * 0.961], 0.163, 0.072, iron, 0.015)
    for (const sign of [-1, 1]) {
      const radius = sign === 1 ? 0.107 : 0.083
      const y = sign * (RAIL_RADIUS + radius + 0.001)
      const axis: Point = [0, 0, dir]
      b.lathe(
        [0, y, z],
        axis,
        [
          [-0.054, radius * 0.9],
          [-0.048, radius],
          [0.047, radius],
          [0.058, radius * 0.9],
          [0.058, radius * 0.72],
        ],
        rubber,
        near ? 18 : 8,
      )
      b.lathe(
        [0, y, z],
        axis,
        [
          [0.05, radius * 0.82],
          [0.063, radius * 0.8],
          [0.067, 0.038],
          [0.067, 0],
        ],
        steel,
        near ? 16 : 7,
      )
      b.rod([0, y, z + dir * 0.058], [0, y, dir * 1.01], 0.036, brass, 8)
      b.rod([0, y, dir * 1.003], [0, y, dir * 1.029], 0.051, nickel, 6, true)
      if (near) {
        for (const x of [-0.053, 0.053]) b.rod([x, y - 0.031, dir * 0.98], [x, y - 0.031, dir * 1.009], 0.013, steel, 6, true)
      }
    }
    const side = dir * (GAUGE + RAIL_RADIUS + 0.079)
    b.lathe(
      [0, 0, side],
      [0, 1, 0],
      [
        [-0.06, 0.072],
        [-0.048, 0.078],
        [0.048, 0.078],
        [0.058, 0.069],
        [0.058, 0],
      ],
      rubber,
      near ? 16 : 8,
    )
    b.rod([0, -0.101, side], [0, 0.1, side], 0.023, steel)
    b.box([0, 0.09, 0.921 * dir], [0.116, 0.043, 0.172], enamel, 0.009)
    b.rod([0, 0.071, dir * 0.995], [0, 0.071, dir * 1.009], 0.03, brass, 6, true)
  }
  return b.build()
}

/** Both rails follow this offset in plan so the entrance and exit miss each other. */
export function lane(rail: Rail, s: number) {
  if (rail.start !== 0) return 0
  // Leave the straight at the foot of the second hill on a common tangent.
  if (rail.side === 1 && s < 0) return 2.25 * smooth(1 + s / (CIRCLE - HILL_END))
  return rail.side * mix(2.25, -2.25, smooth(s / rail.end))
}

export class Coaches {
  readonly front
  readonly other
  readonly wheels
  constructor(
    readonly near: boolean,
    open = false,
  ) {
    this.front = body(true, near, open)
    this.other = body(false, near)
    this.wheels = bogie(near)
  }
  dispose() {
    this.front.shell.dispose()
    this.other.shell.dispose()
    this.wheels.dispose()
  }
}

export class TrainMesh {
  group = new T.Group()
  readonly lead: T.Mesh
  private people: Passengers
  private cars: T.InstancedMesh
  private trucks: T.InstancedMesh
  private bars: T.InstancedMesh
  private bounds = new T.Sphere(V(), 5.79)
  private frame = new T.Matrix4()
  constructor(parts: Coaches, finish: T.Material, glow: T.ShaderMaterial) {
    this.people = new Passengers(parts.near, finish)
    this.group.add(this.people.group)
    this.lead = new T.Mesh(parts.front.shell, finish)
    this.lead.add(parts.front.lamps.build(glow))
    this.cars = new T.InstancedMesh(parts.other.shell, finish, OFFSETS.length - 1)
    this.trucks = new T.InstancedMesh(parts.wheels, finish, OFFSETS.length * 2)
    const bar = new Batch()
    bar.rod([0, 0, 0], [1, 0, 0], 0.093, iron, 9)
    for (const x of [0.16, 0.84]) {
      bar.lathe(
        [x, 0, 0],
        [1, 0, 0],
        [
          [-0.104, 0.097],
          [-0.053, 0.135],
          [0.053, 0.135],
          [0.105, 0.096],
        ],
        steel,
        9,
      )
      bar.rod([x, -0.14, 0], [x, 0.134, 0], 0.031, brass, 6, true)
    }
    this.bars = new T.InstancedMesh(bar.build(), finish, OFFSETS.length - 1)
    this.trucks.boundingSphere = this.cars.boundingSphere = this.bars.boundingSphere = this.bounds
    this.group.add(this.lead, this.cars, this.trucks, this.bars)
  }
  position(rail: Rail, s: number, acting: Acting = { speed: 0, time: 0 }) {
    const center = rail.at(s)
    this.bounds.center.set(center.x, center.y, lane(rail, s))
    const a = V(),
      b = V(),
      last = V(),
      front = V(),
      frame = this.frame
    const axis = V(1, 0, 0),
      rotation = new T.Quaternion(),
      link = new T.Matrix4()
    OFFSETS.forEach((offset, i) => {
      const mid = s + offset
      for (let j = 0; j < 2; j++) {
        const d = mid + (j ? AXLE : -AXLE),
          p = rail.at(d),
          z = lane(rail, d)
        const point = (j ? b : a).set(p.x, p.y, z)
        frame.makeRotationZ(p.angle).setPosition(point)
        this.trucks.setMatrixAt(2 * i + j, frame)
      }
      const theta = Math.atan2(b.y - a.y, b.x - a.x)
      const yaw = -Math.atan2(b.z - a.z, Math.hypot(b.y - a.y, b.x - a.x))
      frame.makeRotationFromEuler(new T.Euler(0, yaw, theta, 'ZYX')).setPosition(a.lerp(b, 0.5))
      if (!i) {
        this.lead.position.copy(a)
        this.lead.quaternion.setFromRotationMatrix(frame)
      } else {
        this.cars.setMatrixAt(i - 1, frame)
        // Join the actual chassis pivots. The distance changes subtly as the train bends.
        front.set(0.836, 0.32, 0).applyMatrix4(frame)
        last.sub(front)
        const length = last.length()
        rotation.setFromUnitVectors(axis, last.normalize())
        this.bars.setMatrixAt(i - 1, link.compose(front, rotation, b.set(length, 1, 1)))
      }
      this.people.sit(i, frame, load(rail.at(mid), acting.speed), theta, acting)
      last.set(-0.836, 0.32, 0).applyMatrix4(frame)
    })
    this.cars.instanceMatrix.needsUpdate = this.trucks.instanceMatrix.needsUpdate = this.bars.instanceMatrix.needsUpdate = true
  }
}
