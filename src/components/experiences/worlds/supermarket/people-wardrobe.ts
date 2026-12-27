import * as T from 'three'
import { Parts, profile } from './people-geometry'

const white = 0xffffff,
  ivory = 0xffefd4,
  ink = 0x221e24
const pine = 0x146959,
  deep = 0x0e4d42,
  honey = 0xf6b64b

export function headShape() {
  const g = new Parts()
  g.part(
    profile(
      [
        [-0.147, 0.037, 0.047, 0.043],
        [-0.121, 0.087, 0.084, 0.027],
        [-0.056, 0.127, 0.121, 0.011],
        [0.029, 0.138, 0.137, 0.002],
        [0.105, 0.122, 0.115, -0.002],
        [0.149, 0.063, 0.066, -0.009],
      ],
      18,
    ),
  )
  for (const s of [-1, 1]) g.oval(white, 0.134 * s, -0.025, 0, 0.044, 0.067, 0.044)
  g.oval(0xf8e3db, 0, -0.036, 0.134, 0.034, 0.042, 0.032, -0.17)
  return g.finish()
}

export function expression() {
  const g = new Parts()
  for (const s of [-1, 1]) {
    g.oval(ink, s * 0.052, -0.008, 0.127, 0.021, 0.029, 0.013, 0, s * 0.39)
    g.oval(ivory, s * 0.051 - 0.003, -0.003, 0.133, 0.006, 0.006, 0.004)
    g.oval(0x493433, s * 0.054, 0.028, 0.129, 0.044, 0.008, 0.01, 0, s * 0.41, -s * 0.13)
    g.bar(0x82463d, 0.005, 0, -0.081, 0.126, s * 0.015, -0.079, 0.126)
    g.bar(0x82463d, 0.005, s * 0.015, -0.079, 0.126, s * 0.026, -0.072, 0.125)
  }
  return g.finish()
}

export function glasses() {
  const g = new Parts()
  const rim = new T.TorusGeometry(0.039, 0.004, 4, 14)
  for (const s of [-1, 1]) {
    g.part(rim, ink, 0.052 * s, -0.008, 0.144, 1.12, 0.96, 1, 0, s * 0.217)
    g.bar(ink, 0.007, s * 0.094, -0.003, 0.136, s * 0.145, -0.004, -0.016)
  }
  g.bar(ink, 0.007, -0.011, -0.004, 0.146, 0.011, -0.004, 0.146)
  return g.finish()
}

/** Vary the hairline around the skull: clear the forehead and cover the nape. */
export function hair(sides = 18) {
  const g = profile(
    [
      [-0.095, 0.134, 0.138, -0.018],
      [-0.062, 0.148, 0.153, -0.014],
      [0.062, 0.149, 0.156, -0.012],
      [0.121, 0.121, 0.126, -0.015],
      [0.16, 0.074, 0.083, -0.02],
      [0.174, 0.028, 0.033, -0.019],
    ],
    sides,
  )
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const f = Math.max(0, 1 - (p.getY(i) + 0.095) / 0.238)
    const front = T.MathUtils.clamp(0.48 + p.getZ(i) * 4.4, 0, 1)
    p.setY(i, p.getY(i) + f * front * (0.159 + p.getX(i) * 0.108))
  }
  g.computeVertexNormals()
  return g
}

/** Curl over the temple, following the head instead of crossing the brow. */
export function forelock() {
  const g = profile(
    [
      [-0.132, 0.014, 0.019, 0.041],
      [-0.096, 0.038, 0.031, 0.09],
      [-0.052, 0.052, 0.033, 0.119],
      [0.019, 0.053, 0.031, 0.124],
      [0.078, 0.033, 0.026, 0.109],
      [0.121, 0.011, 0.017, 0.072],
    ],
    8,
  ).rotateZ(-Math.PI / 2)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i)
    p.setY(i, p.getY(i) + 0.111 - 0.182 * x - x * x * 2.14)
  }
  g.computeVertexNormals()
  return g
}

export function cap() {
  const g = new Parts()
  g.part(
    profile(
      [
        [0.059, 0.157, 0.169],
        [0.092, 0.157, 0.169],
        [0.158, 0.12, 0.128],
        [0.19, 0.066, 0.069],
        [0.196, 0.019, 0.02],
      ],
      12,
    ),
  )
  g.oval(0xe0e7db, 0, 0.067, 0.146, 0.291, 0.023, 0.193, 0.061)
  g.oval(0xd3e2d5, 0, 0.199, 0, 0.041, 0.018, 0.041)
  return g.finish()
}

export function shirt() {
  return profile(
    [
      [-0.004, 0.162, 0.115],
      [0.029, 0.173, 0.121],
      [0.128, 0.159, 0.112],
      [0.303, 0.184, 0.13, 0.005],
      [0.416, 0.219, 0.118],
      [0.465, 0.2, 0.105],
      [0.494, 0.148, 0.092],
      [0.509, 0.082, 0.077],
    ],
    12,
    Math.PI,
    0.78,
  )
}

export function apron() {
  const g = new Parts()
  g.part(
    profile(
      [
        [-0.134, 0.207, 0.177, 0.006],
        [0.012, 0.181, 0.143],
        [0.135, 0.167, 0.128],
        [0.354, 0.182, 0.146],
        [0.393, 0.137, 0.138],
      ],
      10,
      1.06,
      0.78,
    ),
    pine,
  )
  g.part(
    profile(
      [
        [0.113, 0.177, 0.145],
        [0.146, 0.177, 0.145],
      ],
      16,
      Math.PI,
      0.78,
    ),
    deep,
  )
  for (const s of [-1, 1]) {
    g.bar(pine, 0.03, 0.091 * s, 0.37, 0.122, 0.116 * s, 0.488, 0.078, true)
    g.bar(pine, 0.03, 0.116 * s, 0.485, 0.076, 0.116 * s, 0.497, 0.005, true)
    g.bar(pine, 0.03, 0.116 * s, 0.497, 0.005, 0.116 * s, 0.486, -0.074, true)
    g.bar(pine, 0.028, 0.116 * s, 0.492, -0.071, 0.092 * s, 0.431, -0.114, true)
    g.bar(pine, 0.028, 0.093 * s, 0.436, -0.112, 0.014 * s, 0.301, -0.132, true)
    g.bar(pine, 0.028, 0.016 * s, 0.305, -0.132, -0.083 * s, 0.138, -0.112, true)
    g.oval(honey, 0.093 * s, 0.375, 0.143, 0.018, 0.018, 0.01)
  }
  g.box(deep, 0, 0.049, 0.149, 0.201, 0.116, 0.014, 0.146)
  g.box(0x72ac84, 0, 0.099, 0.157, 0.203, 0.009, 0.004)
  for (const s of [-1, 1]) g.oval(honey, s * 0.016, 0.049, 0.16, 0.021, 0.047, 0.009, 0.145, 0, s * -0.72)
  g.box(ivory, 0.054, 0.318, 0.151, 0.091, 0.047, 0.012)
  g.box(honey, 0.028, 0.318, 0.158, 0.023, 0.03, 0.004)
  g.box(pine, 0.068, 0.32, 0.158, 0.037, 0.009, 0.004)
  return g.finish()
}

export function daypack() {
  const g = new Parts()
  g.part(
    profile(
      [
        [0.094, 0.104, 0.052, -0.173],
        [0.129, 0.159, 0.083, -0.179],
        [0.374, 0.151, 0.079, -0.177],
        [0.434, 0.114, 0.068, -0.161],
        [0.466, 0.063, 0.039, -0.157],
      ],
      10,
      Math.PI,
      0.68,
    ),
  )
  for (const s of [-1, 1]) {
    g.bar(0x535461, 0.034, s * 0.137, 0.402, -0.161, s * 0.132, 0.485, -0.079, true)
    g.bar(0x535461, 0.034, s * 0.132, 0.485, -0.082, s * 0.134, 0.496, 0, true)
    g.bar(0x535461, 0.034, s * 0.134, 0.496, 0, s * 0.136, 0.483, 0.072, true)
    g.bar(0x535461, 0.035, s * 0.136, 0.49, 0.063, s * 0.15, 0.285, 0.1, true)
    g.bar(0x535461, 0.031, s * 0.15, 0.285, 0.1, s * 0.171, 0.151, -0.141, true)
  }
  g.box(0xc3c1b1, 0, 0.214, -0.259, 0.223, 0.124, 0.039)
  g.box(0x57546a, 0, 0.257, -0.279, 0.215, 0.014, 0.009)
  g.box(white, 0, 0.35, -0.256, 0.059, 0.044, 0.017)
  return g.finish()
}

/** Rounded sleeve cap follows the upper arm, with a stitched edge at the elbow. */
export function sleeve() {
  const g = profile(
    [
      [-0.5, 0.412, 0.415],
      [-0.486, 0.445, 0.448],
      [-0.429, 0.448, 0.45],
      [-0.421, 0.424, 0.424],
      [0.158, 0.521, 0.519],
      [0.309, 0.506, 0.505],
      [0.412, 0.42, 0.429],
      [0.479, 0.255, 0.254],
      [0.5, 0.091, 0.091],
    ],
    10,
  )
  const colors = []
  for (let i = 0; i < g.attributes.position.count; i++) {
    const v = g.attributes.position.getY(i) < -0.425 ? 0.76 : 1
    colors.push(v, v, v)
  }
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  return g
}

/** The handle axis passes beneath the palm and through the curled fingers. */
export function hand() {
  const g = new Parts()
  g.oval(white, 0, 0.013, -0.021, 0.099, 0.077, 0.081)
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * 0.021,
      z = i === 0 || i === 3 ? 0.029 : 0.034
    g.oval(white, x, 0.03, 0.004, 0.023, 0.041, 0.069, 0.15)
    g.oval(0xfff8f4, x, 0.008, z, 0.022, 0.057, 0.026, -0.214)
  }
  return g.finish()
}

export function shoe() {
  return profile(
    [
      [0.023, 0.068, 0.131, 0.041],
      [0.052, 0.07, 0.13, 0.039],
      [0.08, 0.066, 0.112, 0.032],
      [0.113, 0.059, 0.074, -0.002],
      [0.134, 0.055, 0.061, -0.006],
    ],
    8,
    Math.PI,
    0.81,
  )
}
