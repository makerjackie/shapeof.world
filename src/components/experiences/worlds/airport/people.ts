import * as T from 'three'
import { clamp, envelope, lerp, ramp, smooth } from './model'
import { shadowPaint } from './vehicle-parts'

export type PersonKind = 'hero' | 'pax' | 'crew'
type Point = [number, number, number]
type Joint = [parent: number, x: number, y: number, z: number]
type Binding = number | [first: number, second: number, blend: number]
type Ring = [y: number, depth: number, width: number, x?: number, z?: number, tone?: number]

const H = 0.886, K = 0.479, A = 0.081
const PELVIS = 0, TORSO = 1, HEAD = 2
const leg = 0.089, shoulder = 0.196
// Absolute rest positions in metres. Each leg and arm has its own three-joint chain.
const joints: Joint[] = [[-1, 0, H, 0], [PELVIS, 0, 1.002, 0], [TORSO, 0.012, 1.435, 0]]
const limbs = [-1, 1].map(s => {
  const hip = joints.length
  joints.push([PELVIS, 0, H, s * leg], [hip, 0, K, s * leg], [hip + 1, 0, A, s * leg])
  const arm = joints.length
  joints.push([TORSO, 0.008, 1.344, s * shoulder], [arm, 0.008, 1.066, s * shoulder],
    [arm + 1, 0.008, 0.826, s * shoulder])
  return { s, hip, knee: hip + 1, foot: hip + 2, arm, elbow: arm + 1, hand: arm + 2 }
})

const PONYTAIL = joints.length
joints.push([HEAD, -0.12, 1.49, 0.011])
const TICKET = joints.length
joints.push([limbs[1].hand, 0.018, 0.759, shoulder])
const twoPi = 2 * Math.PI
const tones = new Map<number, T.Color>()
function paint(color: number) {
  if (!tones.has(color)) tones.set(color, new T.Color(color))
  return tones.get(color)!
}

/** A row can straddle a joint. This keeps the kneecap, sleeve and collar connected. */
class Tailor {
  private p: number[] = []
  private c: number[] = []
  private index: number[] = []
  private bone: number[] = []
  private weight: number[] = []
  constructor(private readonly staticPose: boolean) {}

  private vertex(x: number, y: number, z: number, tint: number, light: number, bind: Binding) {
    const color = paint(tint)
    this.p.push(x, y, z)
    this.c.push(color.r * light, color.g * light, color.b * light)
    if (this.staticPose) return
    if (typeof bind === 'number') {
      this.bone.push(bind, 0, 0, 0)
      this.weight.push(1, 0, 0, 0)
    } else {
      this.bone.push(bind[0], bind[1], 0, 0)
      this.weight.push(1 - bind[2], bind[2], 0, 0)
    }
  }

  private join(base: number, rows: number, n: number) {
    for (let j = 1; j < rows; j++) {
      for (let k = 0; k < n; k++) {
        const a = base + (j - 1) * n
        const x = a + k, y = a + (k + 1) % n
        this.index.push(x, x + n, y + n, x, y + n, y)
      }
    }
    const top = base + n * (rows - 1)
    for (let k = 1; k < n - 1; k++) {
      this.index.push(base, base + k, base + k + 1, top, top + k + 1, top + k)
    }
  }

  // depth and width are radii. A power below one rounds a rectangular cross section.
  cut(rows: Ring[], tint: number, bind: Binding | ((height: number) => Binding), n = 10, power = 1) {
    const base = this.p.length / 3
    for (const [y, rx, rz, x = 0, z = 0, light = 1] of rows) {
      const b = typeof bind === 'function' ? bind(y) : bind
      for (let i = 0; i < n; i++) {
        const a = twoPi * i / n
        const u = Math.cos(a), v = Math.sin(a)
        const dx = power === 1 ? u : Math.sign(u) * Math.abs(u) ** power
        const dz = power === 1 ? v : Math.sign(v) * Math.abs(v) ** power
        this.vertex(x + rx * dx, y, z + rz * dz, tint, light, b)
      }
    }
    this.join(base, rows.length, n)
  }

  orb(at: Point, r: Point, color: number, bind: Binding, n = 8, steps = 5) {
    const rows: Ring[] = []
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps - 0.5) * 3.033
      rows.push([at[1] + r[1] * Math.sin(a), r[0] * Math.cos(a), r[2] * Math.cos(a),
        at[0], at[2], 0.96 + 0.09 * Math.sin(a)])
    }
    this.cut(rows, color, bind, n)
  }

  cord(a: Point, b: Point, r: number, color: number, bind: Binding, n = 6, endRadius = r) {
    const dir = new T.Vector3(...b).sub(new T.Vector3(...a)).normalize()
    const x = new T.Vector3(Math.abs(dir.z) > 0.94 ? 1 : 0, 0, Math.abs(dir.z) > 0.94 ? 0 : 1)
    x.cross(dir).normalize()
    const z = x.clone().cross(dir)
    const base = this.p.length / 3
    for (const p of [a, b]) {
      const radius = p === a ? r : endRadius
      for (let i = 0; i < n; i++) {
        const u = Math.cos(i * twoPi / n) * radius, v = Math.sin(i * twoPi / n) * radius
        this.vertex(p[0] + x.x * u + z.x * v, p[1] + x.y * u + z.y * v,
          p[2] + x.z * u + z.z * v, color, 1, bind)
      }
    }
    this.join(base, 2, n)
  }

  stitch(points: Point[], r: number, color: number, bind: Binding, n = 5) {
    for (let i = 1; i < points.length; i++) this.cord(points[i - 1], points[i], r, color, bind, n)
  }

  // Rotate a finished accessory as a rigid object about the wearer's vertical axis.
  accessory(make: () => void, ox: number, oz: number, x: number, z: number, yaw: number) {
    const start = this.p.length
    make()
    for (let i = start; i < this.p.length; i += 3) {
      const dx = this.p[i] - ox, dz = this.p[i + 2] - oz
      this.p[i] = x + dx * Math.cos(yaw) + dz * Math.sin(yaw)
      this.p[i + 2] = z - dx * Math.sin(yaw) + dz * Math.cos(yaw)
    }
  }

  // Bake a local pose before calculating normals. Static figures need no runtime rig.
  place(at: Point, yaw: number, pitch: number, roll: number, make: () => void) {
    const start = this.p.length
    make()
    const cy = Math.cos(yaw), sy = Math.sin(yaw)
    const cp = Math.cos(pitch), sp = Math.sin(pitch)
    const cr = Math.cos(roll), sr = Math.sin(roll)
    for (let i = start; i < this.p.length; i += 3) {
      const dx = this.p[i], dy = this.p[i + 1], dz = this.p[i + 2]
      const x = dx * cp - dy * sp, y = dy * cp + dx * sp
      const z = dz * cr + y * sr
      this.p[i] = at[0] + x * cy + z * sy
      this.p[i + 1] = at[1] + y * cr - dz * sr
      this.p[i + 2] = at[2] + z * cy - x * sy
    }
  }

  bake() {
    const geom = new T.BufferGeometry()
    geom.setAttribute('position', new T.Float32BufferAttribute(this.p, 3))
    geom.setAttribute('color', new T.Float32BufferAttribute(this.c, 3))
    if (!this.staticPose) {
      geom.setAttribute('skinIndex', new T.Uint16BufferAttribute(this.bone, 4))
      geom.setAttribute('skinWeight', new T.Float32BufferAttribute(this.weight, 4))
    }
    geom.setIndex(this.index)
    geom.computeVertexNormals()
    geom.computeBoundingSphere()
    return geom
  }
}

const skin = [0xc88863, 0xd9a27e, 0xf1bf9d, 0x92533c, 0x673d30, 0xe3ae87]
const coats = [0x88392d, 0x223342, 0xd3bc8e, 0x405749, 0xc06545, 0x455976, 0x796071, 0xdad0b4]
const trousers = [0x222a35, 0x425269, 0x635e56, 0x38424a, 0x263547]
const hairColor = [0x2b201f, 0x312421, 0x5e4130, 0x151922, 0x98725a, 0x855237]
const boot = 0x202934, cream = 0xeee9da, trim = 0x1e2630, vest = 0xe4ef53, amber = 0xee9822
type Look = ReturnType<typeof look>
function look(kind: PersonKind, seed: number) {
  const hero = kind === 'hero', crew = kind === 'crew'
  const index = Math.abs(Math.floor(seed))
  return {
    hero, crew, index, marshaller: crew && index === 0,
    longHair: hero || (!crew && index % 3 === 2),
    face: hero ? 0xe6ac86 : skin[index % skin.length],
    hair: hero ? 0x231a1c : hairColor[(index * 5) % hairColor.length],
    jacket: hero ? 0x008b93 : crew ? vest : coats[index % coats.length],
    jeans: hero ? 0x365577 : crew ? 0x25394d : trousers[(index * 3) % trousers.length],
    shoe: hero ? 0xf7f6ed : crew ? boot : index % 3 ? 0x322e2c : cream,
    size: hero ? 1 : 0.945 + ((index * 7 + 3) % 13) * 0.012,
  }
}

function face(p: Tailor, { hero, crew, face: tone, hair, longHair }: Look) {
  p.cut([[1.316, 0.061, 0.061], [1.418, 0.047, 0.046, 0.009, 0, 0.84],
    [1.508, 0.058, 0.055, 0.013, 0, 0.66]], tone, y => [TORSO, HEAD, ramp(y, 1.36, 1.484)], 8)
  const rows: Ring[] = hero ? [
    [1.449, 0.016, 0.021, 0.078, 0, 0.76], [1.456, 0.046, 0.041, 0.054, 0, 0.84],
    [1.48, 0.075, 0.059, 0.031], [1.501, 0.085, 0.071, 0.022],
    [1.53, 0.091, 0.08, 0.016], [1.548, 0.092, 0.08, 0.012, 0, 0.93],
    [1.571, 0.094, 0.078, 0.014], [1.608, 0.091, 0.077, 0.012],
    [1.641, 0.065, 0.062, 0.007], [1.656, 0.032, 0.033, 0.003],
  ] : [[1.453, 0.054, 0.049, 0.051], [1.491, 0.088, 0.073, 0.021],
    [1.574, 0.099, 0.084, 0.012], [1.644, 0.077, 0.069]]
  p.cut(rows, tone, HEAD, hero ? 24 : 12)
  p.cut([[1.498, 0.008, 0.012, 0.105, 0, 0.78], [1.506, 0.012, 0.012, 0.112],
    [1.552, 0.007, 0.006, 0.101]], tone, HEAD, hero ? 10 : 5)
  for (const s of [-1, 1]) {
    const z = 0.032 * s
    if (hero) {
      p.orb([0.017, 1.521, s * 0.078], [0.016, 0.025, 0.009], tone, HEAD)
      p.orb([0.023, 1.502, s * 0.084], [0.0045, 0.006, 0.004], 0xdca857, HEAD)
      // Small almond-shaped lids sit on the curved face, with a dark iris and catchlight.
      p.orb([0.0973, 1.539, z], [0.0047, 0.0049, 0.012], 0xe0d3bc, HEAD, 10)
      p.orb([0.1021, 1.539, z - 0.001 * s], [0.0031, 0.005, 0.0051], 0x302320, HEAD)
      p.orb([0.1052, 1.5403, z - 0.002 * s], [0.0011, 0.0013, 0.0013], 0xfff2d4, HEAD)
      p.stitch([[0.102, 1.539, 0.019 * s], [0.101, 1.543, 0.03 * s],
        [0.096, 1.5435, 0.041 * s], [0.091, 1.541, 0.047 * s]], 0.0014, 0x34211f, HEAD)
      p.stitch([[0.106, 1.558, 0.016 * s], [0.102, 1.56, 0.034 * s],
        [0.09, 1.555, 0.049 * s]], 0.0021, 0x513631, HEAD)
      p.stitch([[0.1078, 1.481, 0], [0.1074, 1.4826, s * 0.006], [0.1043, 1.485, s * 0.019]],
        0.0026, 0x9e4b41, HEAD)
      if (s > 0) p.orb([0.1063, 1.477, 0], [0.0028, 0.0031, 0.014], 0xc47665, HEAD, 9)
    } else {
      p.orb([0.101, 1.54, z], [0.005, 0.005, 0.014], 0xbdac95, HEAD, 6, 3)
      p.orb([0.105, 1.54, z], [0.004, 0.005, 0.005], 0x271e19, HEAD, 6, 3)
      p.cord([0.109, 1.555, s * 0.019], [0.096, 1.555, s * 0.045], 0.0031, 0x422e23, HEAD, 5)
    }
  }
  if (!hero) p.stitch([[0.106, 1.485, -0.019], [0.112, 1.483, 0], [0.106, 1.485, 0.019]],
    0.0028, 0x873f33, HEAD, 4)
  p.cut([[1.476, 0.047, 0.056, -0.041], [1.545, 0.077, 0.085, -0.024],
    [1.602, 0.104, 0.089, 0.004], [1.644, 0.083, 0.072, 0.001],
    [1.67, 0.049, 0.046, -0.005], [1.68, 0.014, 0.013, -0.008]], hair, HEAD, hero ? 20 : 9)
  if (longHair) {
    p.orb([-0.099, 1.526, 0.012], [0.051, 0.062, 0.055], hair, HEAD, hero ? 14 : 7)
    p.cord([-0.107, 1.504, 0.01], [-0.123, 1.489, 0.01], 0.043, hero ? 0x1d4148 : trim, HEAD)
    p.cut([[1.308, 0.013, 0.016, -0.158, 0.006], [1.349, 0.031, 0.033, -0.145, 0.012],
      [1.416, 0.044, 0.04, -0.142, 0.012], [1.493, 0.031, 0.04, -0.125, 0.011]], hair, PONYTAIL, hero ? 14 : 7)
    if (hero) {
      for (let i = -2; i <= 2; i++) {
        const z = i * 0.015 + 0.011
        p.stitch([[-0.141, 1.485, z], [-0.182 + 0.004 * Math.abs(i), 1.418, z],
          [-0.173, 1.351, z * 0.73], [-0.166, 1.315 - 0.004 * i, z * 0.43]],
        0.0048, i % 2 ? hair : 0x382729, PONYTAIL)
      }
    }
  }
  if (hero) {
    // Side part and swept locks break up the hard edge of the hairline.
    for (let i = 0; i < 4; i++) {
      const d = i * 0.007
      p.stitch([[0.081, 1.629 + d, 0.039], [0.101, 1.607 + d, 0.018],
        [0.106, 1.591 + d, -0.011], [0.094, 1.584 + d, -0.041],
        [0.066, 1.572 + d, -0.068], [0.036, 1.552 + d, -0.08]],
      0.0063, i % 2 ? 0x271d20 : 0x2e2021, HEAD)
    }
    for (const s of [-1, 1]) {
      p.cut([[1.505, 0.007, 0.006, 0.031, s * 0.078], [1.544, 0.019, 0.011, 0.036, s * 0.076],
        [1.604, 0.036, 0.02, 0.048, s * 0.063], [1.628, 0.027, 0.022, 0.047, s * 0.054]], hair, HEAD)
      for (let i = 0; i < 5; i++) {
        const offset = i * 0.007
        p.stitch([[0.087 - offset, 1.636 + offset, -0.012],
          [0.091 - offset, 1.616 + offset, s * 0.043],
          [0.061 - offset, 1.584 + offset, s * 0.073],
          [0.029 - offset, 1.571 + offset, s * 0.088],
          [-0.069, 1.567 + offset, s * 0.076],
          [-0.12, 1.536 + offset, s * 0.038]], 0.0053, i % 2 === 0 ? hair : 0x39252a, HEAD)
      }
    }
  }
  if (crew) {
    p.cut([[1.589, 0.114, 0.098], [1.621, 0.111, 0.098], [1.67, 0.074, 0.073],
      [1.686, 0.032, 0.029]], 0x12384b, HEAD, 10)
    p.orb([0.105, 1.588, 0], [0.068, 0.007, 0.084], trim, HEAD, 8, 3)
    for (const s of [-1, 1]) {
      p.stitch([[0.003, 1.533, s * 0.108], [0, 1.645, s * 0.096],
        [-0.019, 1.698, 0]], 0.009, trim, HEAD)
      p.orb([0.003, 1.531, s * 0.092], [0.045, 0.061, 0.023], trim, HEAD, 8, 4)
      p.orb([0.005, 1.531, s * 0.114], [0.04, 0.05, 0.021], amber, HEAD, 8, 4)
    }
  }
}

function torsoBinding(y: number): Binding {
  return [PELVIS, TORSO, smooth(ramp(y, 0.92, 1.1))]
}

function torso(p: Tailor, style: Look) {
  const { hero, jacket, jeans, crew } = style
  const n = hero ? 18 : crew ? 16 : 9
  p.cut([[0.803, 0.084, 0.118, -0.007], [0.86, 0.111, 0.168, -0.009],
    [0.957, 0.093, 0.141, -0.006]], jeans, PELVIS, n)
  const silhouette: Ring[] = [
    crew ? [0.829, 0.143, 0.191, -0.004, 0, 0.79] : [0.905, 0.119, 0.168, -0.004, 0, 0.79],
    [0.946, 0.127, 0.168, 0, 0, 0.93], [0.967, 0.123, 0.166],
    [1.075, hero ? 0.106 : 0.115, 0.146], [1.214, 0.124, 0.161, 0.012],
    [1.302, 0.112, 0.179, 0.007], [1.35, 0.091, 0.196],
    [1.378, 0.072, 0.142], [1.396, 0.055, 0.061],
  ]
  if (crew) silhouette.splice(1, 0, [0.871, 0.14, 0.188, -0.002])
  p.cut(silhouette, jacket, torsoBinding, n, crew ? 0.93 : 1)
  if (crew) {
    const tape = 0xe7efec
    for (const d of [-1, 1]) {
      for (const s of [-1, 1]) {
        p.cut([[1.146, 0.012, 0.023, d * 0.104 + 0.005, s * 0.088],
          [1.219, 0.012, 0.023, d * 0.106 + 0.01, s * 0.092],
          [1.303, 0.012, 0.023, d * 0.097 + 0.007, s * 0.099],
          [1.36, 0.012, 0.023, d * 0.07, s * 0.098],
          [1.39, 0.012, 0.022, d * 0.011, s * 0.095]], tape, TORSO, 8, 0.4)
      }
    }
    for (const h of [0.987, 1.113]) {
      p.cut([[h, 0.13, 0.171, 0.005], [h + 0.039, 0.131, 0.168, 0.006]], tape, torsoBinding, 12)
    }
    p.cut([[1.317, 0.094, 0.071, 0.017], [1.374, 0.085, 0.069, 0.006],
      [1.392, 0.073, 0.062, 0.008], [1.4, 0.058, 0.053, 0.008]], trim, TORSO, 12)
    // Radio pocket, zipper and front placket are proud of the reflective tape.
    p.cut([[0.831, 0.007, 0.008, 0.141], [0.985, 0.008, 0.008, 0.136],
      [1.145, 0.008, 0.008, 0.138], [1.211, 0.008, 0.014, 0.141],
      [1.309, 0.009, 0.039, 0.117], [1.372, 0.008, 0.057, 0.081]], trim, torsoBinding, 8, 0.4)
    p.cut([[1.184, 0.017, 0.029, 0.122, -0.084], [1.261, 0.017, 0.029, 0.121, -0.084]],
      0x344858, TORSO, 8, 0.35)
    p.cord([0.121, 1.25, -0.106], [0.108, 1.341, -0.104], 0.004, trim, TORSO)
    p.cord([0.142, 1.25, -0.092], [0.142, 1.25, -0.081], 0.0038, amber, TORSO)
    p.cut([[0.821, 0.145, 0.192, -0.004], [0.84, 0.146, 0.194, -0.004]],
      0x344858, PELVIS, 16, 0.88)
  } else if (hero) {
    const edge = 0x074b53
    p.cut([[0.893, 0.116, 0.157, -0.004], [0.921, 0.119, 0.167, -0.004],
      [0.936, 0.116, 0.168, -0.004]], edge, torsoBinding, 18)
    p.cut([[1.312, 0.115, 0.09, 0.01], [1.373, 0.087, 0.116, 0.012],
      [1.4, 0.057, 0.059, 0.01]], cream, TORSO, 12)
    p.cut([[1.354, 0.081, 0.144], [1.394, 0.089, 0.102], [1.423, 0.08, 0.095]], edge, TORSO, 16)
    p.cut([[0.917, 0.007, 0.005, 0.126], [0.967, 0.006, 0.005, 0.127],
      [1.075, 0.005, 0.005, 0.109], [1.213, 0.005, 0.005, 0.139],
      [1.303, 0.005, 0.005, 0.123]], 0x9db6b1, torsoBinding, 8, 0.42)
    p.cord([0.129, 1.304, 0], [0.137, 1.282, 0], 0.007, 0xdba448, TORSO)
    for (const s of [-1, 1]) {
      p.stitch([[0.123, 1.302, 0], [0.117, 1.328, s * 0.036],
        [0.093, 1.396, s * 0.058]], 0.011, edge, TORSO)
      p.cut([[0.953, 0.006, 0.009, 0.086, s * 0.121], [1.004, 0.005, 0.009, 0.095, s * 0.092],
        [1.066, 0.005, 0.009, 0.101, s * 0.059]], edge, torsoBinding, 8)
      p.cord([0.1, 1.065, s * 0.062], [0.107, 1.044, s * 0.061], 0.0046, 0xab8c58, TORSO)
      p.cord([0.098, 1.096, s * 0.065], [0.056, 1.121, s * 0.132], 0.005, 0x067981, TORSO, 6, 0.002)
    }
    // Folded hood, lower rib and curved yoke on the side seen when following the traveller.
    p.cut([[1.216, 0.013, 0.045, -0.126, 0, 0.76], [1.243, 0.024, 0.091, -0.117],
      [1.317, 0.042, 0.129, -0.095, 0, 1.05], [1.374, 0.046, 0.123, -0.075],
      [1.401, 0.031, 0.094, -0.063, 0, 0.84]], 0x087c83, TORSO, 15)
    for (const s of [-1, 1]) {
      p.stitch([[-0.134, 1.235, 0], [-0.135, 1.252, s * 0.071], [-0.121, 1.292, s * 0.105],
        [-0.09, 1.366, s * 0.124]], 0.0041, edge, TORSO)
      p.cord([-0.112, 1.184, 0], [-0.07, 1.242, s * 0.126], 0.0067, 0x14838b, TORSO, 6, 0.003)
    }
    // Amber leather satchel. The strap crosses the coat from the opposite shoulder.
    const strap = 0x9c581c
    p.stitch([[0.064, 1.368, -0.127], [0.125, 1.279, -0.071], [0.15, 1.214, -0.016],
      [0.132, 1.088, 0.035], [0.193, 0.987, 0.086]], 0.013, strap, TORSO, 7)
    p.stitch([[0.066, 1.368, -0.125], [0, 1.389, -0.124], [-0.105, 1.342, -0.114], [-0.137, 1.284, -0.066],
      [-0.146, 1.225, -0.051], [-0.107, 1.111, 0.031], [-0.066, 1.064, 0.127],
      [0.011, 1.015, 0.172], [0.058, 0.982, 0.22]], 0.013, strap, TORSO, 7)
    p.accessory(() => {
      p.cut([[0.799, 0.078, 0.031, 0.042, 0.153], [0.812, 0.109, 0.052, 0.042, 0.154],
        [0.965, 0.111, 0.05, 0.042, 0.154], [0.99, 0.092, 0.038, 0.042, 0.154]],
      amber, PELVIS, 16, 0.43)
      p.cut([[0.886, 0.094, 0.012, 0.041, 0.208], [0.896, 0.107, 0.014, 0.042, 0.207],
        [0.978, 0.108, 0.019, 0.042, 0.194], [0.997, 0.092, 0.035, 0.042, 0.156]],
      0xffb731, PELVIS, 12, 0.46)
      p.cord([0.035, 0.869, 0.211], [0.035, 0.923, 0.218], 0.012, strap, PELVIS)
      p.orb([0.035, 0.891, 0.229], [0.011, 0.012, 0.004], 0xefa554, PELVIS)
      for (const x of [-0.052, 0.132]) p.orb([x, 0.98, 0.163], [0.014, 0.018, 0.012], 0xb87929, PELVIS)
      p.stitch([[-0.056, 0.969, 0.21], [-0.057, 0.899, 0.219], [-0.046, 0.89, 0.222],
        [0.13, 0.89, 0.222], [0.141, 0.899, 0.219], [0.139, 0.969, 0.21]],
        0.0037, 0xb47525, PELVIS)
    }, 0.042, 0.154, 0.127, 0.146, 0.735)
  } else if (style.index % 2 === 0) {
    p.cut([[0.991, 0.048, 0.096, -0.146], [1.03, 0.074, 0.131, -0.153],
      [1.291, 0.072, 0.139, -0.153], [1.366, 0.051, 0.092, -0.145]], trim, TORSO, 7, 0.62)
    p.cut([[1.049, 0.013, 0.093, -0.224], [1.204, 0.022, 0.11, -0.224],
      [1.222, 0.016, 0.089, -0.223]], 0x43515c, TORSO, 9, 0.56)
    p.cord([-0.246, 1.194, -0.082], [-0.246, 1.194, 0.082], 0.0041, 0x18212d, TORSO, 5)
    p.cord([-0.246, 1.192, 0.079], [-0.246, 1.161, 0.082], 0.0048, 0xbba251, TORSO, 5)
    for (const s of [-1, 1]) {
      p.stitch([[-0.141, 1.32, s * 0.082], [0, 1.39, s * 0.114],
        [0.093, 1.298, s * 0.121], [0.038, 1.1, s * 0.15]], 0.015, trim, TORSO, 4)
    }
  }
  if (!crew && !hero) {
    p.cut([[1.36, 0.09, 0.119, 0.007], [1.383, 0.07, 0.091, 0.008],
      [1.4, 0.064, 0.069, 0.008]], style.index % 2 ? 0xcfc8b3 : trim, TORSO, 8)
    if (style.index % 3 === 1) {
      p.cut([[0.904, 0.123, 0.176], [0.931, 0.125, 0.176]], trim, torsoBinding, 10)
      p.cut([[0.91, 0.007, 0.005, 0.126], [1.075, 0.009, 0.005, 0.119],
        [1.217, 0.009, 0.005, 0.143], [1.298, 0.009, 0.025, 0.127],
        [1.365, 0.009, 0.038, 0.083]], 0xbfb699, torsoBinding, 7)
    } else if (style.index % 3 === 2) {
      p.cut([[1.283, 0.109, 0.123, 0.018], [1.357, 0.116, 0.135, 0.004],
        [1.426, 0.086, 0.093]], 0x8b6349, TORSO, 9)
      p.cord([0.11, 1.342, -0.064], [0.144, 1.163, -0.061], 0.034, 0x8b6349, TORSO, 5)
    }
  }
}

function legs(p: Tailor, style: Look) {
  for (const { s, hip, knee, foot } of limbs) {
    const { hero, crew, jeans, shoe } = style
    const z = s * leg
    const bind = (y: number): Binding => {
      if (y < 0.16) return [foot, knee, ramp(y, 0.065, 0.131)]
      if (y > 0.77) return [hip, PELVIS, crew ? ramp(y, 0.754, 0.841) : ramp(y, 0.79, 0.91)]
      return [knee, hip, smooth(ramp(y, K - 0.071, K + 0.079))]
    }
    const legRows: Ring[] = [
      [0.096, 0.049, 0.044, -0.004, z, 0.72], [0.174, 0.051, 0.046, -0.005, z],
      [0.333, 0.071, 0.058, -0.016, z], [0.416, 0.062, 0.056, 0, z, 0.81],
      [K, 0.068, 0.065, 0.005, z, 1.12], [0.533, 0.066, 0.061, 0, z],
      [0.703, 0.093, 0.079, 0.002, z], [0.823, crew ? 0.096 : 0.112, crew ? 0.078 : 0.086, -0.005, z],
      [0.903, 0.083, 0.073, -0.007, z],
    ]
    p.cut(legRows, jeans, bind, hero ? 14 : crew ? 10 : 7)
    if (hero) {
      p.cut([[0.106, 0.052, 0.047, -0.005, z], [0.137, 0.053, 0.047, -0.005, z]],
        0x597895, knee, 12)
      p.cord([0, 0.567, z + s * 0.062], [0, 0.773, z + s * 0.083], 0.003, 0x6e7d86, hip)
      p.cord([0, 0.151, z + s * 0.044], [0, 0.39, z + s * 0.054], 0.0026, 0x68819a, knee)
      p.cord([0.055, 0.556, z - s * 0.028], [0.064, 0.568, z + s * 0.022], 0.005, 0x2a455e, hip)
    } else if (crew) {
      p.cut([[0.221, 0.062, 0.061, -0.01, z], [0.257, 0.069, 0.062, -0.01, z]],
        0xb8cace, knee, 10)
    }
    const sole = hero ? 0xdfe2de : 0x1b252b
    p.cut([[0, 0.117, 0.047, 0.052, z, 0.57], [0.011, 0.126, 0.053, 0.052, z],
      [0.028, 0.127, 0.054, 0.052, z]], sole, foot, hero ? 13 : crew ? 10 : 7, 0.66)
    p.cut([[0.026, 0.124, 0.051, 0.05, z], [0.055, 0.116, 0.051, 0.047, z],
      [0.093, 0.057, 0.049, -0.004, z], [0.119, 0.046, 0.042, -0.007, z]], shoe, foot, hero ? 12 : crew ? 10 : 7, 0.65)
    if (hero) {
      for (let i = 0; i < 3; i++) {
        const x = 0.051 + i * 0.017
        p.cord([x, 0.091 - i * 0.006, z - 0.028], [x + 0.01, 0.088 - i * 0.006, z + 0.028],
          0.0033, 0xbab8ae, foot, 4)
      }
      p.cord([-0.04, 0.058, z + s * 0.047], [0.036, 0.053, z + s * 0.052],
        0.0056, 0x238386, foot)
    }
  }
}

function arms(p: Tailor, { hero, crew, marshaller, face: tone, jacket }: Look) {
  for (const { s, arm, elbow, hand } of limbs) {
    const z = s * shoulder
    const bind = (y: number): Binding => {
      if (y > 1.334) return [arm, TORSO, ramp(y, 1.333, 1.4) * 0.35]
      return [elbow, arm, smooth(ramp(y, 1.003, 1.126))]
    }
    const cloth = crew ? 0x203846 : jacket
    p.cut([[0.84, 0.037, 0.038, 0.008, z], [0.865, 0.041, 0.04, 0.008, z],
      [0.883, 0.047, 0.045, 0.012, z], [0.932, 0.046, 0.043, 0.01, z],
      [1.002, 0.054, 0.048, 0.012, z], [1.064, 0.049, 0.049, 0.004, z, 0.85],
      [1.121, 0.056, 0.049, 0.004, z], [1.289, 0.063, 0.057, 0.003, z],
      [1.343, 0.066, 0.057, 0.005, z - s * 0.006],
      [1.371, 0.047, 0.043, 0.004, z - s * 0.017], [1.38, 0.027, 0.031, 0.002, z - s * 0.029]],
    cloth, bind, hero ? 12 : crew ? 10 : 7)
    if (hero || crew) {
      p.cut([[0.823, 0.042, 0.042, 0.008, z], [0.865, 0.046, 0.044, 0.009, z]],
        hero ? 0x064b55 : 0xb2ccce, elbow, 9)
    }
    const glove = crew ? 0xf3efe1 : tone
    p.cut([[0.703, 0.014, 0.009, 0.014, z], [0.723, 0.033, 0.014, 0.01, z],
      [0.769, 0.039, 0.021, 0.008, z], [0.813, 0.03, 0.021, 0.008, z],
      [0.855, 0.027, 0.024, 0.008, z]], glove, hand, hero || crew ? 10 : 6)
    if (hero || crew) p.cord([0.025, 0.798, z - s * 0.008], [0.051, 0.755, z - s * 0.019],
      0.014, glove, hand, 6, 0.009)
    if (hero) {
      for (let i = 0; i < 3; i++) {
        const x = -0.004 + 0.015 * i
        p.cord([x, 0.743, z + s * 0.018], [x, 0.709, z + s * 0.011], 0.0011, 0x98533e, hand, 4)
      }
    }
    if (marshaller) {
      p.cord([0.014, 0.796, z], [0.014, 0.636, z], 0.018, trim, hand)
      p.cord([0.014, 0.646, z], [0.014, 0.428, z], 0.02, 0xf45020, hand)
    } else if (s > 0 && !crew && !hero) {
      p.cut([[0.624, 0.044, 0.004, 0.029, z + 0.008], [0.758, 0.044, 0.004, 0.029, z + 0.008]],
        0xeee7d3, TICKET, 8, 0.23)
      p.cut([[0.621, 0.045, 0.005, 0.029, z + 0.008], [0.653, 0.045, 0.005, 0.029, z + 0.008]],
        0x16475b, TICKET, 8, 0.23)
    } else if (s > 0 && hero) {
      // Pass held by one corner. Graphic bars only, no text or personal details.
      const at = z + 0.009
      p.cut([[0.593, 0.047, 0.004, 0.04, at], [0.766, 0.047, 0.004, 0.04, at]],
        0x0d5167, hand, 8, 0.23)
      p.cut([[0.62, 0.043, 0.005, 0.04, at], [0.759, 0.043, 0.005, 0.04, at]],
        0xfff1d5, hand, 8, 0.23)
      for (const d of [-1, 1]) {
        const side = at + d * 0.0056
        for (let i = 0; i < 12; i++) {
          const x = 0.013 + i * 0.005
          p.cord([x, 0.679, side], [x, 0.704, side], 0.0011 + i % 2 * 0.0006, trim, hand, 4)
        }
        p.cord([0.009, 0.639, side], [0.073, 0.639, side], 0.003, 0x28546a, hand, 4)
        p.cord([0.009, 0.655, side], [0.048, 0.655, side], 0.002, 0x7d827e, hand, 4)
      }
    }
  }
}

// Static passengers and gate staff are baked once per look. A single indexed
// geometry holds clothing, hands, face and all personal items, including luggage.
const extras = new Map<string, T.BufferGeometry>()
const navy = 0x1b3456, gold = 0xe7b858, pearl = 0xecf0e9, leather = 0x784d38
const passengers = [0x9a4f34, 0x234558, 0xe0c89a, 0x365345, 0x8a3847, 0x526779,
  0x4a4763, 0xe2d9cb, 0x704236, 0x405b75, 0x52665c, 0xae8050]
const variants = [-1, 1] as const
type StaticRole = 'standing' | 'seated' | 'agent'

// The facial planes are largest just behind the eyes. Lids, pupils and
// eyebrows sit proud of those planes even in grazing views down the aisle.
function portrait(p: Tailor, look: Look, staff: boolean) {
  const { index, face: tone } = look
  const long = staff ? index % 2 === 0 : index % 3 === 0 || index % 5 === 2
  const hair = index === 5 && !staff ? 0x76726d : staff ? 0x271e21 : look.hair
  const mouth = index % 6 === 4 ? 0x482725 : 0x93483c
  const n = staff ? 16 : 10
  p.cut([[0.012, 0.033, 0.036, 0.058, 0, 0.81], [0.039, 0.073, 0.062, 0.032],
    [0.079, 0.092, 0.082, 0.016], [0.111, 0.096, 0.082, 0.011, 0, 0.95],
    [0.161, 0.09, 0.076, 0.01], [0.2, 0.065, 0.058]], tone, HEAD, n)
  p.cut([[0.06, 0.012, 0.012, 0.105, 0, 0.79], [0.067, 0.012, 0.011, 0.114],
    [0.106, 0.007, 0.006, 0.102]], tone, HEAD, 5)
  p.stitch([[0.104, 0.045, -0.017], [0.109, 0.041, 0], [0.104, 0.045, 0.017]],
    0.0031, mouth, HEAD, 4)
  for (const s of variants) {
    const z = s * 0.033
    p.cord([0.105, 0.101, s * 0.021], [0.094, 0.103, s * 0.047], 0.0052, 0xe5ceae, HEAD, 5)
    p.cord([0.104, 0.097, z], [0.104, 0.107, z], 0.0054, 0x392720, HEAD, 5)
    p.cord([0.108, 0.12, s * 0.017], [0.093, 0.118, s * 0.048], 0.0036, hair, HEAD, 4, 0.0021)
    p.orb([0.017, 0.081, s * 0.08], [0.014, 0.024, 0.01], tone, HEAD, staff ? 6 : 4, staff ? 3 : 2)
    if (staff) {
      p.orb([0.1093, 0.104, z], [0.0013, 0.0016, 0.0014], pearl, HEAD, 5, 3)
      p.stitch([[0.109, 0.103, s * 0.019], [0.105, 0.108, z],
        [0.094, 0.106, s * 0.05]], 0.0018, 0x221818, HEAD)
      if (long) p.orb([0.021, 0.063, s * 0.087], [0.005, 0.005, 0.005], gold, HEAD, 6, 3)
    }
    if (!staff && (index === 1 || index === 5 || index === 8)) {
      p.stitch([[0.113, 0.103, 0], [0.114, 0.112, s * 0.02], [0.098, 0.112, s * 0.065],
        [0.101, 0.085, s * 0.057], [0.111, 0.085, s * 0.019], [0.114, 0.112, s * 0.015]],
      0.0028, trim, HEAD, 4)
      p.cord([0.098, 0.112, s * 0.065], [0.014, 0.101, s * 0.087], 0.003, trim, HEAD, 4)
    }
  }
  const bob = long && !staff && index % 2 === 0
  p.cut([[bob ? -0.074 : 0.039, bob ? 0.064 : 0.041, bob ? 0.1 : 0.064, -0.061],
    [0.119, 0.076, 0.093, -0.025], [0.159, 0.112, 0.094, 0.002],
    [0.211, 0.083, 0.079, 0, 0, 1.12], [0.244, 0.037, 0.043, -0.006]],
  hair, HEAD, n)
  if (long && !bob) p.orb([-0.105, 0.117, 0], [0.055, 0.056, 0.054], hair, HEAD, 7, 4)
  if (long || staff) {
    for (const s of variants) p.stitch([[0.079, 0.191, -0.019], [0.093, 0.158, s * 0.042],
      [0.047, 0.126, s * 0.076], [0.003, 0.115, s * 0.085]], 0.011, hair, HEAD, 5)
  } else if (index % 3 === 1) {
    p.cord([0.056, 0.194, -0.053], [0.101, 0.155, 0.026], 0.029, hair, HEAD, 6, 0.013)
  } else {
    p.cut([[0.163, 0.114, 0.097], [0.189, 0.109, 0.095], [0.244, 0.051, 0.056]],
      index === 5 ? 0x663d34 : 0x233d4d, HEAD, n)
    p.orb([0.103, 0.159, 0], [0.064, 0.007, 0.082], trim, HEAD, 6, 3)
  }
}

function shoeAt(p: Tailor, x: number, z: number, yaw: number, color: number, uniform: boolean) {
  const sole = uniform ? 0x182027 : color === cream ? 0xb4ad9d : 0xbdb8aa
  p.place([x, 0, z], yaw, 0, 0, () => {
    p.cut([[0, 0.12, 0.048, 0.05], [0.024, 0.125, 0.053, 0.05]], sole, PELVIS, 6, 0.57)
    p.cut([[0.022, 0.124, 0.052, 0.05], [0.055, 0.114, 0.052, 0.046],
      [0.105, 0.052, 0.045, -0.004]], color, PELVIS, 6, 0.63)
  })
}

function lowerBody(p: Tailor, style: Look, role: StaticRole, hip: Point, sign: number) {
  const seated = role === 'seated', uniform = role === 'agent'
  const pants = uniform ? navy : style.jeans
  const [x, y, z] = hip
  p.cut([[seated ? 0.48 : y - 0.073, 0.097, 0.13, x - 0.015, z],
    [y - 0.012, 0.114, 0.168, x - 0.011, z], [y + 0.057, 0.102, 0.149, x, z]], pants, PELVIS, 8)
  for (const s of variants) {
    const bent = sign === s
    const toeX = seated ? (bent ? 0.399 : 0.295) : bent ? 0.09 + style.index % 3 * 0.022 : -0.061
    const toeZ = (seated ? 0.098 : bent ? 0.139 : 0.103) * s
    const kneeX = seated ? 0.345 : bent ? 0.106 : -0.008
    const kneeZ = s * (seated ? 0.096 : 0.11)
    const rows: Ring[] = [
      [0.075, 0.054, 0.049, toeX, toeZ, 0.76], [0.134, 0.056, 0.05, toeX, toeZ],
      [0.34, 0.068, 0.06, lerp(toeX, kneeX, 0.54) - 0.016, kneeZ],
      [0.452, 0.062, 0.056, kneeX - 0.008, kneeZ, 0.82],
      [0.492, 0.069, 0.061, kneeX + 0.003, kneeZ, 1.12],
    ]
    if (seated) {
      rows.push([0.548, 0.059, 0.064, kneeX, kneeZ], [0.585, 0.038, 0.052, kneeX - 0.014, kneeZ])
      // The near-horizontal thigh is supported by the .48 m cushion.
      p.place([x, y, s * 0.089], 0, -Math.PI / 2, 0, () => {
        p.cut([[0, 0.094, 0.083], [0.144, 0.087, 0.082, 0.006],
          [0.304, 0.073, 0.069, 0.022], [kneeX - x, 0.068, 0.062, 0.046, s * 0.007]],
        pants, PELVIS, 7)
      })
    } else {
      rows.push([0.695, 0.084, 0.075, lerp(kneeX, x, 0.65), z + s * 0.086],
        [y - 0.046, 0.104, 0.079, x - 0.005, z + s * 0.085],
        [y + 0.025, 0.079, 0.061, x, z + s * 0.085])
    }
    p.cut(rows, pants, PELVIS, 6)
    shoeAt(p, toeX, toeZ, s * (bent ? -0.21 : -0.086), uniform ? boot : style.shoe, uniform)
  }
}

function gateUniform(p: Tailor) {
  // Open lapels, folded ivory shirt, knotted silk scarf and brass ID plate.
  p.cut([[0.308, 0.009, 0.014, 0.13], [0.406, 0.011, 0.059, 0.12],
    [0.484, 0.014, 0.078, 0.084], [0.509, 0.016, 0.063, 0.061]], pearl, TORSO, 8, 0.49)
  const facing = 0x2f5275
  for (const s of variants) {
    p.stitch([[0.127, 0.293, 0], [0.118, 0.383, 0.065 * s], [0.101, 0.425, 0.081 * s],
      [0.101, 0.433, 0.058 * s], [0.051, 0.493, 0.063 * s]], 0.012, facing, TORSO, 6)
    p.cord([0.066, 0.507, 0.064 * s], [0.099, 0.461, 0.016 * s], 0.017, pearl, TORSO, 5, 0.008)
    p.cord([0.109, 0.104, s * 0.053], [0.093, 0.123, s * 0.123], 0.009, facing, TORSO)
  }
  for (const h of [0.143, 0.202, 0.261]) p.orb([0.123, h, 0], [0.007, 0.008, 0.008], gold, TORSO, 6, 3)
  p.cut([[0.477, 0.083, 0.079, 0.009], [0.514, 0.069, 0.068, 0.006],
    [0.531, 0.055, 0.055, 0.008]], 0x08868d, TORSO, 12)
  p.cord([0.099, 0.485, 0.018], [0.135, 0.357, 0.052], 0.017, 0x11a6a9, TORSO, 7, 0.011)
  p.cord([0.091, 0.481, 0.015], [0.138, 0.391, -0.008], 0.018, gold, TORSO, 7, 0.012)
  p.orb([0.098, 0.481, 0.017], [0.018, 0.024, 0.022], 0x0d6974, TORSO)
  p.place([0.116, 0.36, -0.1], 0.39, 0, 0, () => {
    p.cut([[-0.014, 0.006, 0.044], [0.014, 0.006, 0.044]], gold, TORSO, 8, 0.34)
    p.cord([0.006, 0, -0.03], [0.006, 0, 0.017], 0.0022, trim, TORSO, 4)
    p.orb([0.007, 0, 0.031], [0.002, 0.006, 0.006], cream, TORSO, 5, 3)
  })
}

function luggageStraps(p: Tailor, pack: boolean, side: number, color: number) {
  if (pack) {
    p.cut([[0.047, 0.047, 0.115, -0.169], [0.081, 0.079, 0.144, -0.162],
      [0.362, 0.081, 0.141, -0.153], [0.432, 0.061, 0.099, -0.146]], color, TORSO, 8, 0.6)
    p.cut([[0.085, 0.018, 0.099, -0.24], [0.24, 0.022, 0.108, -0.236]], trim, TORSO, 7, 0.56)
    p.cord([-0.257, 0.218, -0.086], [-0.257, 0.218, 0.086], 0.004, 0x999383, TORSO, 4)
    for (const s of variants) {
      p.stitch([[-0.145, 0.391, s * 0.098], [0, 0.495, s * 0.112],
        [0.122, 0.37, s * 0.107], [0.091, 0.252, s * 0.135],
        [-0.144, 0.123, s * 0.121]], 0.015, trim, TORSO, 4)
    }
  } else {
    p.stitch([[-0.058, 0.052, 0.16 * side], [-0.135, 0.266, 0], [0, 0.493, -0.103 * side],
      [0.128, 0.351, -0.068 * side], [0.136, 0.222, 0.028 * side],
      [0.071, 0.093, 0.176 * side]], 0.012, leather, TORSO, 4)
    p.cut([[-0.089, 0.107, 0.036, 0.028, 0.18 * side],
      [0.076, 0.12, 0.051, 0.03, 0.18 * side], [0.112, 0.114, 0.039, 0.033, 0.178 * side]],
    color, TORSO, 8, 0.4)
    p.cord([-0.066, 0.042, 0.23 * side], [0.124, 0.042, 0.23 * side], 0.005, leather, TORSO, 4)
    p.orb([0.026, 0.038, 0.235 * side], [0.013, 0.011, 0.005], gold, TORSO, 5, 3)
  }
}

function roller(p: Tailor, index: number) {
  const color = index === 2 ? 0x40637b : index === 6 ? 0x964935 : 0x3d534e
  p.place([-0.014, 0, 0.361], 0, 0, 0, () => {
    p.cut([[0.042, 0.156, 0.087], [0.074, 0.178, 0.11], [0.535, 0.178, 0.11],
      [0.568, 0.153, 0.094]], color, TORSO, 8, 0.39)
    p.cut([[0.374, 0.181, 0.113], [0.399, 0.181, 0.113]], trim, TORSO, 8, 0.38)
    for (const s of variants) {
      p.cord([s * 0.059, 0.56, -0.045], [s * 0.059, 0.792, -0.055], 0.009, 0x979ea3, TORSO, 5)
      for (const z of [-0.071, 0.071]) {
        p.cord([s * 0.135, 0.025, z - 0.015], [s * 0.135, 0.025, z + 0.015], 0.025, trim, TORSO, 6)
      }
    }
    p.cord([-0.072, 0.787, -0.055], [0.072, 0.787, -0.055], 0.014, trim, TORSO)
    p.cut([[0.449, 0.035, 0.003, 0.062, 0.111], [0.483, 0.035, 0.003, 0.062, 0.111]],
      pearl, TORSO, 6, 0.27)
  })
}

function mobile(p: Tailor, hand: Point, paper: boolean) {
  const h = paper ? 0.176 : 0.14
  p.place(hand, 0, -0.43, 0, () => {
    p.cut([[-0.017, 0.008, 0.041], [h, 0.008, 0.041]], paper ? cream : trim, TORSO, 8, 0.29)
    p.cut([[0.002, 0.002, 0.036, -0.008], [h - 0.009, 0.002, 0.036, -0.008]],
      paper ? pearl : 0x83aebd, TORSO, 6, 0.2)
    if (paper) p.cut([[0.102, 0.01, 0.042], [0.133, 0.01, 0.042]], 0x1a586d, TORSO, 6, 0.25)
  })
}

function standbyArms(p: Tailor, style: Look, role: StaticRole, hip: Point, sign: number, lean: number) {
  const { index, face: tone, jacket } = style
  const seated = role === 'seated', uniform = role === 'agent'
  const reading = seated ? index % 3 === 0 : index === 0 || index === 8
  const folded = !seated && (index === 5 || index === 9)
  for (const s of variants) {
    const shoulder: Point = [hip[0] + lean * 0.457, hip[1] + 0.455, hip[2] + s * 0.176]
    let elbow: Point = [s === sign ? 0.013 : -0.043, 1.071, s * 0.217]
    let wrist: Point = [s === sign ? 0.083 : 0.024, 0.834, s * 0.233]
    let tip: Point = [wrist[0] + 0.016, 0.729, s * 0.239]
    if (uniform) {
      elbow = [0.135, 1.119, s * 0.223]
      wrist = [s < 0 ? 0.354 : 0.366, 1.138, s * 0.142]
      tip = [s < 0 ? 0.456 : 0.47, 1.119, s * 0.104]
    } else if (reading && (seated || s === sign)) {
      const h = seated ? 0.894 : 1.167
      elbow = [0.074, h - 0.105, s * 0.195]
      wrist = [0.249, h - 0.004, s * 0.099]
      tip = [0.303, h + 0.042, s * 0.029]
      if (s === sign) mobile(p, [0.293, h + 0.023, seated ? 0 : s * 0.037], index === 8 || index === 3)
    } else if (seated) {
      elbow = [0.046, 0.79, s * 0.185]
      const clasp = index % 3 === 1
      wrist = [0.219, clasp ? 0.727 : 0.69, s * (clasp ? 0.083 : 0.124)]
      tip = [0.28, clasp ? 0.698 + s * 0.018 : 0.643, s * (clasp ? 0.013 : 0.102)]
    } else if (index % 4 === 2 && s > 0) {
      elbow = [-0.061, 1.086, 0.239]
      wrist = [-0.023, 0.855, 0.285]
      tip = [-0.005, 0.772, 0.308]
    } else if (index === 4 && s === sign) {
      elbow = [0.197, 1.23, s * 0.225]
      wrist = [0.061, 1.436, s * 0.115]
      tip = [0.019, 1.527, s * 0.109]
      p.place([0.028, 1.505, s * 0.104], 0, -0.15, 0, () => {
        p.cut([[-0.072, 0.038, 0.007], [0.072, 0.038, 0.007]], trim, TORSO, 8, 0.3)
      })
    } else if (folded) {
      elbow = [0.111, 1.087, s * 0.18]
      wrist = [0.179, 1.161 + 0.037 * s, -s * 0.041]
      tip = [0.146, 1.195 + 0.038 * s, -s * 0.133]
    } else if ((index % 4 === 3 && s === sign) || (index === 1 && s < 0)) {
      elbow = [0.075, 1.089, s * 0.213]
      wrist = [0.16, 1.231, s * 0.081]
      tip = [0.124, 1.276, s * 0.054]
    }
    p.cord(elbow, shoulder, 0.049, jacket, TORSO, uniform ? 10 : 6, 0.065)
    p.cord(wrist, elbow, 0.037, jacket, TORSO, uniform ? 9 : 5, 0.05)
    p.orb(elbow, [0.051, 0.051, 0.051], jacket, TORSO, uniform ? 8 : 5, uniform ? 4 : 2)
    p.cord(wrist, tip, 0.031, tone, TORSO, uniform ? 8 : 5, uniform ? 0.016 : 0.021)
    if (uniform) {
      const cuff = (t: number): Point => [lerp(wrist[0], elbow[0], t), lerp(wrist[1], elbow[1], t),
        lerp(wrist[2], elbow[2], t)]
      p.cord(cuff(-0.038), cuff(0.047), 0.039, pearl, TORSO, 8)
      p.cord(cuff(0.116), cuff(0.149), 0.041, gold, TORSO, 8)
      for (let j = -1; j < 3; j++) {
        const z = tip[2] + j * 0.009
        p.cord([tip[0] - 0.026, 1.12, z], [tip[0] + 0.021 - Math.abs(j) * 0.004, 1.106, z - s * 0.01],
          0.0056, tone, TORSO, 5, 0.0045)
      }
      p.cord([tip[0] - 0.074, 1.13, tip[2]], [tip[0] - 0.025, 1.109, tip[2] - s * 0.03],
        0.011, tone, TORSO, 6, 0.007)
    }
  }
}

function castGeometry(role: StaticRole, seed: number) {
  const index = Math.abs(Math.floor(seed)) % (role === 'agent' ? 4 : 12)
  const key = role + index
  const cached = extras.get(key)
  if (cached) return cached
  const p = new Tailor(true)
  const seated = role === 'seated', uniform = role === 'agent'
  const style = look('pax', index)
  style.jacket = uniform ? navy : passengers[index]
  const sign = index % 2 ? 1 : -1
  const hip: Point = seated ? [-0.031, 0.576, 0] : [0, 0.884, uniform ? 0 : -sign * 0.021]
  const read = seated ? index % 3 === 0 : index === 0 || index === 8
  const lean = uniform ? 0.152 : read ? 0.131 : seated ? (index % 3 === 1 ? 0.104 : 0.012) : 0.028
  const roll = uniform ? 0 : sign * (seated ? 0.017 : 0.042)
  const turn = uniform ? 0 : read ? 0.08 * sign : [0.21, -0.29, 0.35, 0.5, 0.04, -0.13][index % 6]
  const gaze = uniform ? -0.056 : read ? -0.435 : index % 4 === 1 ? 0.135 : -0.035
  lowerBody(p, style, role, hip, sign)
  p.place(hip, 0, -lean, roll, () => {
    const wide = index % 3 === 1 && !uniform ? 1.07 : 1
    p.cut([[seated ? -0.014 : -0.043, 0.132, 0.18, -0.004, 0, 0.84], [0.058, 0.13, 0.176],
      [0.171, 0.115 * wide, 0.15 * wide], [0.328, 0.126, 0.167, 0.009],
      [0.432, 0.105, 0.186, 0.005], [0.467, 0.086, 0.189],
      [0.498, 0.055, 0.076]], style.jacket, TORSO, uniform ? 16 : 8)
    p.cut([[0.466, 0.053, 0.054], [0.591, 0.048, 0.047, 0.015]], style.face, HEAD, 7)
    if (uniform) {
      gateUniform(p)
    } else {
      const accent = index % 3 === 0 ? 0x263846 : index % 3 === 1 ? 0xc99a59 : 0xe9dfcc
      p.cut([[0.46, 0.1, 0.106, 0.006], [0.485, 0.085, 0.091, 0.01],
        [0.509, 0.066, 0.069, 0.007]], accent, TORSO, 8)
      if (index % 2 === 0) {
        p.stitch([[0.129, 0.008, 0], [0.125, 0.182, 0], [0.141, 0.332, 0],
          [0.104, 0.46, 0]], 0.0047, trim, TORSO, 4)
      } else if (index % 3 === 1) {
        p.cord([0.09, 0.462, 0.037], [0.149, 0.228, -0.073], 0.026, accent, TORSO, 6, 0.019)
      }
      if (!seated && index % 2 === 1) luggageStraps(p, index % 4 === 1, sign,
        [0x884c32, 0x485661, 0x344d51, 0x946442, 0x1c313e][index % 5])
    }
    p.place([0.012, 0.548, 0], turn, gaze, -roll * 0.75, () => portrait(p, style, uniform))
  })
  if (!seated && !uniform && index % 4 === 2) roller(p, index)
  standbyArms(p, style, role, hip, sign, lean)
  const shape = p.bake()
  if (role === 'standing') shape.scale(1, style.size, 1)
  shape.computeBoundingBox()
  extras.set(key, shape)
  return shape
}

/** Standing figures. Seed 2, 6 and 10 have cabin bags on their right. */
export function crowdGeometry(seed: number) {
  return castGeometry('standing', seed)
}

/** Floor origin under the middle of a .53 x .54 m seat, .48 m cushion; faces +X. */
export function seatedGeometry(seed: number) {
  return castGeometry('seated', seed)
}

/** Gate agent, facing +X. The palms rest on a 1.10 m high counter. */
export function agentGeometry(seed: number) {
  return castGeometry('agent', seed)
}

const figures = new Map<string, T.BufferGeometry>()
const fabric = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.83, metalness: 0 })

function makeSkin(style: Look, id: string) {
  if (!figures.has(id)) {
    const p = new Tailor(false)
    face(p, style)
    torso(p, style)
    legs(p, style)
    arms(p, style)
    figures.set(id, p.bake())
  }
  const mesh = new T.SkinnedMesh(figures.get(id)!, fabric)
  const bones: T.Bone[] = []
  for (const [parent, x, y, z] of joints) {
    const joint = new T.Bone()
    if (parent < 0) {
      joint.position.set(x, y, z)
      mesh.add(joint)
    } else {
      const [, x0, y0, z0] = joints[parent]
      joint.position.set(x - x0, y - y0, z - z0)
      bones[parent].add(joint)
    }
    bones.push(joint)
  }
  mesh.bind(new T.Skeleton(bones))
  // The bounds include a raised marshalling wand and a full stride at either side.
  mesh.boundingSphere = new T.Sphere(new T.Vector3(0, 0.994, 0), 1.233)
  mesh.castShadow = mesh.receiveShadow = true
  mesh.scale.set(style.size, style.size, style.size)
  return { mesh, bones }
}

const thigh = H - K, shin = K - A
const stance = 0.553, cycle = 1.011, pace = 1.4 * cycle
const ahead = 0.344, behind = ahead - pace * stance
const acos = (cosine: number) => Math.acos(clamp(cosine, -1, 1))

/** The planted foot moves backwards at ground speed. The swing is a cubic with
 * matching endpoint velocities. Roll around the heel/toe, keeping the sole clear. */
function sole(phase: number, walk: number) {
  const u = ramp(phase, stance, 1)
  const swing = Math.sin(Math.PI * u)
  const x = phase < stance ? ahead - pace * phase :
    lerp(behind, ahead, smooth(u)) - pace * (1 - stance) * u * (1 - u) * (1 - 2 * u)
  const pitch = walk * (0.145 * (1 - smooth(phase / 0.117))
    - 0.44 * smooth((phase - 0.394) / 0.19) + 0.585 * smooth((phase - 0.65) / 0.302))
  const y = A * Math.cos(pitch) + (pitch < 0 ? -0.179 : 0.074) * Math.sin(pitch)
    + walk * 0.095 * swing * swing
  const dx = x * walk
  return { dx, dz: 0, y, pitch, reach: y + Math.sqrt((thigh + shin - 0.001) ** 2 - dx * dx) }
}

const rampHeight = 0.051

// The same quarter turn and lift as the yellow case in apron.ts. Keep the
// worker on its near side with a short reach while its weight is off the dolly.
function carryPose(t: number) {
  const arc = Math.sin(Math.PI * t)
  const r = 1.08 - 0.15 * t - 0.248 * arc
  const yaw = -Math.PI * (0.5 + 0.5 * t)
  return {
    x: 10.64 - r * Math.cos(yaw),
    z: 10.8 - 2.13 * t + r * Math.sin(yaw),
    yaw, arc, r,
  }
}

/** Progress is (minute - plan.bags + 4) / 0.75. The negative approach
 * and return beyond 1 are intentional. Positions are in apron coordinates. */
export function baggageHandler(progress: number) {
  const pose = carryPose(smooth(progress))
  const atCase = envelope(progress, -0.71, -0.15, 1.14, 1.48)
  return {
    x: lerp(12.27, pose.x, atCase), y: rampHeight,
    z: lerp(8.16, pose.z, atCase),
    yaw: lerp(2.69 - twoPi, pose.yaw, atCase),
  }
}

function carry(progress: number) {
  const t = smooth(progress)
  const pose = carryPose(t)
  const grip = envelope(progress, -0.15, 0, 1, 1.14)
  const arrive = envelope(progress, -0.71, -0.15, 1.14, 1.48)
  const step = Math.sin(Math.PI * arrive) * (progress < 0 ? 1 : 0.65)
  return {
    ...pose, t, grip, step,
    lean: 1.02 - 0.21 * t - 0.73 * pose.arc,
    crouch: 0.191 - 0.046 * t - 0.119 * pose.arc,
    bottom: 0.715 + 0.025 * t + 0.472 * pose.arc,
    belt: Math.tan(Math.atan(0.15) * smooth(ramp(progress, 0.8, 1.16))),
  }
}

// Alternating foot plants along the turning path. Interpolate in world space,
// then solve each leg in the moving worker's local frame. Scrubbing is reversible.
function carryFoot(foot: ReturnType<typeof sole>, pose: ReturnType<typeof carry>, side: number, size: number) {
  const phase = pose.t * 8
  const start = side < 0 ? 0 : 1
  const i = start + 2 * Math.floor((phase - start) / 2)
  const a = carryPose(i <= 1 ? 0 : (i - 0.5) / 8)
  const b = carryPose(i >= 6 ? 1 : (i + 1.5) / 8)
  const swing = clamp(phase - i)
  const t = smooth(swing), spread = side * 0.15 * size
  const x = lerp(a.x + spread * Math.sin(a.yaw), b.x + spread * Math.sin(b.yaw), t) - pose.x
  const z = lerp(a.z + spread * Math.cos(a.yaw), b.z + spread * Math.cos(b.yaw), t) - pose.z
  const cos = Math.cos(pose.yaw), sin = Math.sin(pose.yaw)
  foot.dx = pose.grip * clamp((cos * x - sin * z) / size, -0.24, 0.24)
  foot.dz = pose.grip * side * (clamp(side * (sin * x + cos * z) / size, 0.062, 0.32) - leg)
  foot.y = A + 0.046 * Math.sin(Math.PI * swing) ** 2
  foot.reach = foot.y + Math.sqrt((thigh + shin - 0.001) ** 2 - foot.dx ** 2 - foot.dz ** 2)
}

function carryArms(bones: T.Bone[], pose: ReturnType<typeof carry>, size: number) {
  const { lean, grip, crouch } = pose
  const chest = bones[TORSO].rotation, head = bones[HEAD].rotation
  chest.set(chest.x * (1 - grip), chest.y * (1 - grip), lerp(chest.z, -lean, grip))
  head.set(head.x, head.y * (1 - grip), lerp(head.z, lean - 0.57, grip))
  const x = 0.008 * Math.cos(lean) + 0.342 * Math.sin(lean)
  const y = 1.002 - crouch + 0.342 * Math.cos(lean) - 0.008 * Math.sin(lean)
  const upper = 0.278, lower = 0.24
  for (const { s, arm, elbow, hand } of limbs) {
    // Half-width of the case, palm length, and the changing belt pitch.
    const dx = (pose.r - 0.244) / size - 0.113 - x
    const dy = y - (pose.bottom + 0.082 - rampHeight) / size - s * shoulder * pose.belt
    const d = Math.hypot(dx, dy)
    const raise = Math.atan2(dx, dy) - acos((d ** 2 + upper ** 2 - lower ** 2) / (2 * upper * d))
    const fold = acos((d ** 2 - upper ** 2 - lower ** 2) / (2 * upper * lower))
    const a = bones[arm].rotation, e = bones[elbow].rotation
    a.set(a.x * (1 - grip), 0, lerp(a.z, raise + lean, grip))
    e.set(0, 0, lerp(e.z, fold, grip))
    bones[hand].rotation.z = grip * (1.23 - raise - fold)
  }
}

// Two heel/toe pairs and a diffuse contact patch share one transparent draw.
// Contact follows the same IK solution as the shoe, including toe-off.
let contactPaint: T.MeshBasicMaterial | undefined
function footShadow(parent: T.Group, size: number) {
  if (!contactPaint) {
    contactPaint = new T.MeshBasicMaterial({
      map: shadowPaint().map, vertexColors: true, color: 0x12202d,
      transparent: true, depthWrite: false, polygonOffset: true,
      polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    })
  }
  const geometry = new T.BufferGeometry()
  const uv: number[] = [], index: number[] = []
  const positions = new T.BufferAttribute(new Float32Array(60), 3).setUsage(T.DynamicDrawUsage)
  const colors = new T.BufferAttribute(new Float32Array(80), 4).setUsage(T.DynamicDrawUsage)
  for (let i = 0; i < 5; i++) {
    uv.push(0, 0, 1, 0, 1, 1, 0, 1)
    const q = i * 4
    index.push(q, q + 1, q + 2, q, q + 2, q + 3)
  }
  geometry.setAttribute('position', positions)
  geometry.setAttribute('color', colors)
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geometry.setIndex(index)
  geometry.boundingSphere = new T.Sphere(new T.Vector3(), 1.14)
  const mesh = new T.Mesh(geometry, contactPaint)
  mesh.scale.setScalar(size)
  mesh.name = 'shoe contact'
  parent.add(mesh)
  function patch(i: number, x: number, z: number, rx: number, rz: number, opacity: number) {
    const v = i * 4
    positions.setXYZ(v, x - rx, 0.031, z + rz)
    positions.setXYZ(v + 1, x + rx, 0.031, z + rz)
    positions.setXYZ(v + 2, x + rx, 0.031, z - rz)
    positions.setXYZ(v + 3, x - rx, 0.031, z - rz)
    for (let k = v; k < v + 4; k++) colors.setXYZW(k, 1, 1, 1, opacity)
  }
  patch(0, 0, 0, 0.58, 0.424, 0.19)
  function plant(i: number, foot: ReturnType<typeof sole>, z: number) {
    const cos = Math.cos(foot.pitch), sin = Math.sin(foot.pitch)
    const centre = foot.dx + A * sin
    const heel = Math.max(0, foot.y - A * cos - 0.049 * sin)
    const toe = Math.max(0, foot.y - A * cos + 0.139 * sin)
    patch(i, centre - 0.012 * cos, z, 0.184 + heel, 0.122 + 0.28 * heel, 0.62 / (1 + heel * 55))
    patch(i + 1, centre + 0.114 * cos, z, 0.157 + toe, 0.114 + 0.28 * toe, 0.59 / (1 + toe * 55))
  }
  return (left: ReturnType<typeof sole>, right: ReturnType<typeof sole>, sway: number) => {
    plant(1, left, -leg + sway + left.dz)
    plant(3, right, leg + sway + right.dz)
    positions.needsUpdate = colors.needsUpdate = true
  }
}

/** One skinned draw and one contact shadow per person. Local +X points forward. */
export function createPerson(kind: PersonKind, seed = 0) {
  const index = kind === 'hero' ? 0 : kind === 'pax' ? Math.abs(Math.floor(seed)) % 12 :
    seed === 0 ? 0 : 1 + Math.abs(Math.floor(seed)) % 6
  const style = look(kind, index)
  const root = new T.Group()
  root.name = 'airport-' + kind
  const { mesh, bones } = makeSkin(style, kind + index)
  root.add(mesh)
  const contacts = footShadow(root, style.size)
  const offset = (seed * 0.61803398875) % 1

  function update(time: number, walking: number, gesture = 0, progress?: number) {
    const load = style.crew && !style.marshaller && progress !== undefined && progress > -0.71 && progress < 1.48
      ? carry(progress) : null
    const walk = load ? load.step : clamp(walking)
    const show = clamp(gesture)
    const signal = Math.sin(time * 4.58 + offset)
    const clock = load ? -Math.abs((progress ?? 0) - 0.5) * 3.63 : time
    const phase = ((clock / (cycle * style.size) + offset) % 1 + 1) % 1
    const beat = twoPi * phase
    const left = sole(phase, walk), right = sole((phase + 0.5) % 1, walk)
    if (load && load.grip > 0) {
      carryFoot(left, load, -1, style.size)
      carryFoot(right, load, 1, style.size)
    }
    const dip = load ? load.crouch * load.grip : 0
    const hipY = Math.min(left.reach, right.reach, H - dip - walk * (0.021 + 0.013 * Math.cos(beat * 2 - 0.44)))
    const breathe = Math.sin(time * 2.63 + offset * 5.17)
    bones[PELVIS].position.y = hipY
    bones[PELVIS].position.z = -0.019 * walk * Math.sin(beat + 0.055)
    contacts(left, right, bones[PELVIS].position.z)
    bones[TORSO].rotation.set(0.015 * walk * Math.sin(beat), walk * 0.088 * Math.cos(beat),
      -0.042 * walk - 0.005 * breathe, 'YXZ')
    const turn = -0.06 * walk * Math.cos(beat) + 0.053 * Math.sin(time * 0.822 + offset * 8)
    const tilt = -0.009 * Math.cos(beat * 2) * walk
    bones[HEAD].rotation.set(0.009 * breathe, turn - (style.crew ? 0 : show * 0.24),
      tilt - (style.crew ? -0.079 : 0.215) * show, 'YXZ')

    bones[PONYTAIL].rotation.set(-0.119 * walk * Math.sin(beat - 0.47), 0,
      -0.11 * walk + 0.07 * walk * Math.cos(2 * beat - 0.63) + show * 0.07)
    bones[TICKET].scale.setScalar(0.001 + 0.999 * smooth(ramp(show, 0.08, 0.23)))

    for (const { s, hip, knee, foot, arm, elbow, hand } of limbs) {
      const target = s < 0 ? left : right
      const roll = -Math.atan2(target.dz, hipY - target.y)
      const dy = Math.hypot(hipY - target.y, target.dz)
      const length = Math.hypot(target.dx, dy)
      const a = Math.atan2(target.dx, dy) + acos((length ** 2 + thigh ** 2 - shin ** 2) / (2 * thigh * length))
      const b = -acos((length ** 2 - thigh ** 2 - shin ** 2) / (2 * shin * thigh))
      bones[hip].rotation.set(roll, 0, a, 'XZY')
      bones[knee].rotation.z = b
      bones[foot].rotation.set(-roll, 0, target.pitch - a - b, 'ZXY')

      const swing = s * Math.cos(beat - 0.084) * walk
      const lift = style.crew || s > 0 ? show : 0
      const elbowRaise = style.crew ? 0.056 : 1.634 + 0.072 * signal
      const shoulderRaise = style.crew ? 0.038 : 0.55
      const open = style.crew ? 1.533 + 0.31 * signal : 0.209
      const space = style.hero && s > 0 ? 0.181 : 0.094
      bones[arm].rotation.set(-s * lerp(space, open, lift), 0,
        lerp(-0.143 + 0.389 * swing, shoulderRaise, lift), 'XZY')
      bones[elbow].rotation.set(-s * (style.crew ? (1.073 + 0.191 * signal) * lift : -0.046),
        0, lerp(0.289 + 0.112 * swing, elbowRaise, lift), 'XZY')
      bones[hand].rotation.set(0, style.crew ? 0 : -show * 0.197, style.crew ? 0 : lift * 0.216)
    }
    if (load && load.grip > 0) carryArms(bones, load, style.size)
  }
  update(0, 0)
  return { root, update }
}
