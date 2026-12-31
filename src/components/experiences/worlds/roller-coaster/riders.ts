import * as T from 'three'
import { Batch, brass, finish, nickel, V, type Point } from './geometry'
import { clamp, smooth } from './model'

// Four articulated passengers. The arm, torso and neck pivots turn about their own
// pins. Only the scarf tails deform continuously, in the local wind of each car.
const maple = finish(0xffcc86, 0.39, 0.013, 11),
  beech = finish(0xe0a15b, 0.46, 0, 11)
const dark = finish(0x914a28, 0.49, 0, 11),
  wool = finish(0xffffff, 0.76, 0, 12)
const swatches = [0xeb241d, 0x0cb1ae, 0xf69114, 0x536cce]
const pin = (b: Batch, x: number, y: number, z: number, r: number, side: number) => {
  b.lathe(
    [x, y, z],
    [0, 0, side],
    [
      [-0.011, r],
      [0.006, r],
      [0.011, r * 0.76],
      [0.012, 0],
    ],
    brass,
    10,
  )
  b.rod([x, y, z + 0.012 * side], [x, y, z + 0.015 * side], r * 0.38, nickel, 6, true)
}

function head(near: boolean) {
  const b = new Batch()
  b.ball([0.028, 0.19, 0], [0.182, 0.199, 0.18], maple, near ? 26 : 10, near ? 17 : 6)
  if (near) {
    // A flush cap over the end of each brass dowel, with the same grain as the blank.
    for (const dir of [-1, 1]) {
      b.lathe(
        [0.015, 0.17, 0.166 * dir],
        [0, 0, dir],
        [
          [0, 0.052],
          [0.009, 0.047],
          [0.016, 0.039],
          [0.017, 0],
        ],
        beech,
        14,
      )
      pin(b, 0.015, 0.17, 0.18 * dir, 0.025, dir)
    }
    b.lathe(
      [0.016, 0.074, 0],
      [0, -1, 0],
      [
        [0, 0.104],
        [0.046, 0.083],
        [0.06, 0.07],
        [0.094, 0.064],
      ],
      dark,
      14,
    )
  }
  return b.build()
}

function body(near: boolean) {
  const b = new Batch(),
    n = near ? 16 : 8
  b.ball([0, 0.094, 0], [0.134, 0.106, 0.159], beech, n, near ? 8 : 4)
  b.lathe(
    [0, 0, 0],
    [0, 1, 0],
    [
      [0.13, 0.095],
      [0.15, 0.113],
      [0.238, 0.111],
      [0.367, 0.144],
      [0.439, 0.156],
      [0.516, 0.132],
      [0.574, 0.084],
      [0.586, 0.058],
    ],
    maple,
    n,
  )
  b.rod([0, 0.563, 0], [0, 0.69, 0], 0.071, beech, n)
  b.rod([0, 0.177, 0], [0, 0.198, 0], 0.114, brass, n)
  for (const s of [-1, 1]) {
    // Segmented arms in a relaxed bent posture; the shoulder follows the seat.
    const point = (x: number, y: number, z: number): Point => [x, y, z * s]
    const shoulder = point(0, 0.427, 0.162),
      elbow = point(0.139, 0.274, 0.198),
      wrist = point(0.326, 0.309, 0.19)
    b.ball(shoulder, [0.082, 0.079, 0.078], beech, n, near ? 6 : 3)
    b.rod(shoulder, elbow, 0.061, maple, n)
    b.ball(elbow, [0.064, 0.064, 0.054], beech, n, near ? 6 : 3)
    b.rod(elbow, wrist, 0.05, maple, n)
    b.ball(wrist, [0.066, 0.056, 0.046], beech, n, near ? 6 : 3)
    if (near) {
      pin(b, 0, 0.427, 0.234 * s, 0.04, s)
      pin(b, 0.139, 0.274, 0.246 * s, 0.029, s)
      b.rod(point(0.255, 0.294, 0.194), point(0.275, 0.299, 0.193), 0.055, brass, n)
    }
  }
  return b.build()
}
function knees(near: boolean) {
  const b = new Batch(),
    n = near ? 12 : 6
  for (const side of [-1, 1]) {
    const z = 0.108 * side
    b.rod([0.006, 0.097, z], [0.378, 0.112, z], 0.09, maple, n)
    b.ball([0.378, 0.112, z], [0.083, 0.083, 0.09], beech, n, near ? 7 : 4)
    b.rod([0.378, 0.113, z], [0.435, -0.238, z], 0.065, maple, n)
    b.ball([0.478, -0.249, z], [0.126, 0.061, 0.067], dark, n, near ? 7 : 4)
    if (near) {
      pin(b, 0.378, 0.112, z + side * 0.084, 0.048, side)
      b.rod([0.415, -0.13, z], [0.417, -0.148, z], 0.067, brass, n)
    }
  }
  return b.build()
}

function scarf(near: boolean) {
  const b = new Batch()
  b.lathe(
    [0, 0, 0],
    [0, 1, 0],
    [
      [-0.049, 0.111],
      [-0.033, 0.139],
      [0.011, 0.157],
      [0.044, 0.149],
      [0.058, 0.097],
    ],
    wool,
    near ? 21 : 8,
  )
  b.ball([-0.097, 0.016, 0.101], [0.067, 0.064, 0.063], wool, near ? 11 : 6, near ? 6 : 3)
  return b.build()
}

function ribbons(near: boolean, mat: T.Material) {
  const b = new Batch()
  const n = near ? 21 : 9
  for (let i = 0; i < 4; i++) {
    const cloth = finish(swatches[i], 0.68, 0, 12)
    const stitch = finish(0xffe8c0, 0.71, 0, 12)
    for (let side = 0; side < 2; side++)
      b.grid(
        n + 1,
        3,
        (a, k) => {
          b.point([a / n, k - 1, side], near && (a === n - 4 || a === n - 2) ? stitch : cloth, k === 1 ? 1 : 0.75, [a / n, k * 0.05, 0])
        },
        false,
      )
  }
  const mesh = new T.Mesh(b.build(), mat)
  mesh.frustumCulled = false
  mesh.layers.set(1)
  const pos = mesh.geometry.getAttribute('position'),
    normal = mesh.geometry.getAttribute('normal')
  const p = V(),
    d = V()
  return {
    mesh,
    set(i: number, m: T.Matrix4, v: number, time: number, angle: number) {
      const speed = smooth(Math.abs(v) / 19)
      const flow = 0.19 + 0.81 * speed,
        sideWind = Math.cos(i * 3.7 + time * 1.6)
      for (let s = 0; s < 2; s++) {
        const length = (s ? 0.56 : 0.93) * (1 + speed * 0.24)
        for (let a = 0; a <= n; a++) {
          const u = a / n,
            phase = u * 7.3 - time * (4.2 + speed * 11.6) + i * 7.3 + s * 0.64
          const curl = Math.sin(phase) + 0.22 * Math.sin(phase * 2.3)
          // A loose tail droops under gravity. As airspeed builds, the knot
          // stays put while the free end streams back over the seat.
          const behind = (0.65 + 0.35 * flow) * u * length
          const sag = (1 - speed) * Math.cos(angle) * u * u * 0.27
          const fold = (0.21 + 0.26 * u) * Math.cos(phase * 0.7 + s * 0.6)
          const y = 0.028 + 0.102 * Math.sin(u * 2.7) + u * (0.063 + 0.092 * flow) * curl - sag
          const z = 0.126 + 0.063 * s + 0.273 * smooth(u / 0.343) + u * (0.084 + 0.053 * sideWind + 0.051 * Math.cos(phase * 0.9))
          const w = (s ? 0.044 : 0.056) * (1 - 0.32 * u)
          d.set(0.15 * curl, Math.sin(fold), Math.cos(fold)).transformDirection(m)
          for (let j = 0; j < 3; j++) {
            const k = 3 * ((i * 2 + s) * (n + 1) + a) + j
            const dy = (j - 1) * w
            p.set(
              -0.082 - behind + (a === n && j === 1 ? 0.029 : 0),
              y + dy * Math.cos(fold),
              z - dy * Math.sin(fold) + (j === 1 ? 0.008 : 0),
            ).applyMatrix4(m)
            pos.setXYZ(k, p.x, p.y, p.z)
            normal.setXYZ(k, d.x, d.y, d.z)
          }
        }
      }
      if (i === 3) pos.needsUpdate = normal.needsUpdate = true
    },
  }
}

export type Acting = {
  speed: number
  time: number
  slouch?: number
  height?: number
  hide?: number
}

export class Passengers {
  readonly group = new T.Group()
  private readonly heads
  private readonly chests
  private readonly legs
  private readonly wool
  private readonly tails
  private base = new T.Matrix4()
  private turn = new T.Matrix4()
  private pivot = new T.Matrix4()
  constructor(near: boolean, material: T.Material) {
    const part = (geo: T.BufferGeometry) => {
      const set = new T.InstancedMesh(geo, material, 4)
      set.frustumCulled = false
      this.group.add(set)
      return set
    }
    this.heads = part(head(near))
    this.chests = part(body(near))
    this.legs = part(knees(near))
    this.wool = part(scarf(near))
    swatches.forEach((c, i) => this.wool.setColorAt(i, new T.Color(c)))
    this.tails = ribbons(near, material)
    this.group.add(this.tails.mesh)
  }
  sit(i: number, frame: T.Matrix4, g: number, angle: number, acting: Acting) {
    const { speed, time, slouch = 0 } = acting
    const heavy = clamp((g - 1) / 3.8),
      light = clamp(1 - g)
    const pitch = -0.018 + 0.17 * light - 0.105 * heavy + 0.066 * Math.sin(3 * i - 0.7)
    const leg = i === 0 && acting.height !== undefined ? acting.height : 0.945 + 0.133 * clamp(-g * 3) - 0.026 * heavy
    const size = i === acting.hide ? 0 : 1 - 0.05 * (i % 3)
    const { base, pivot, turn } = this
    base.makeTranslation(-0.145, leg, 0.375)
    base.scale(V(size, size, size))
    base.premultiply(frame)
    this.legs.setMatrixAt(i, base)
    pivot
      .makeRotationZ(pitch)
      .scale(V(1, 1 - 0.115 * heavy + 0.053 * light, 1))
      .premultiply(base)
    this.chests.setMatrixAt(i, pivot)
    base.makeTranslation(0, 0.592, 0).premultiply(pivot)
    this.wool.setMatrixAt(i, base)
    this.tails.set(i, base, speed, time, angle)
    const bank = (i % 2 === 0 ? 1 : -1) * (0.05 + 0.18 * light + 0.21 * heavy + slouch * 0.41)
    const nod =
      Math.sin(angle) * 0.14 * Math.min(1, Math.abs(speed) / 13) - 0.218 * heavy + 0.18 * light - 0.13 + slouch * (i === 1 ? 0.69 : -0.55)
    turn
      .makeRotationFromEuler(new T.Euler(bank, 0.091 * (i - 1), nod))
      .setPosition(-0.044 * heavy, 0.67, 0)
      .premultiply(pivot)
    this.heads.setMatrixAt(i, turn)
    if (i === 3) for (const set of [this.heads, this.chests, this.legs, this.wool]) set.instanceMatrix.needsUpdate = true
  }
}
