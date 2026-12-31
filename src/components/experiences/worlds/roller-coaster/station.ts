import * as T from 'three'
import { Batch, brass, bulb, cream, enamel, finish, iron, ivory, nickel, oxblood, pine, seed, TAU, white, type Point } from './geometry'
import { Lamps } from './light'
import { STATION_Y } from './line'
import { pier } from './shore'
import { SEA } from './sunset'

const glaze = finish(0x205455, 0.26, 0.22, 6),
  awning = finish(0xad2822, 0.72, 0, 12)
const floor = finish(0xad7343, 0.63, 0, 1),
  board = finish(0xffdc9b, 0.53, 0.02, 1)
const clockFace = finish(0xffebbc, 0.32, 0.021, 5)
const TAU12 = TAU / 12

/** A platform clock with a rolled brass bezel and enamel minute marks. */
function clock(b: Batch) {
  const x = 254.31,
    y = 9.36
  b.lathe(
    [x, y, 0],
    [-1, 0, 0],
    [
      [-0.15, 0.828],
      [0, 0.974],
      [0.057, 0.991],
      [0.108, 0.932],
      [0.118, 0.87],
      [0.051, 0.829],
    ],
    brass,
    48,
  )
  b.rod([x, y, 0], [x - 0.058, y, 0], 0.855, clockFace, 48, true)
  for (let i = 0; i < 60; i++) {
    const a = (i * TAU) / 60
    const p = (r: number): Point => [x - 0.069, y + r * Math.cos(a), r * Math.sin(a)]
    b.beam(p(i % 5 ? 0.732 : 0.611), p(0.788), i % 5 ? 0.017 : 0.044, 0.027, glaze)
  }
  for (const [hour, r] of [
    [6.65, 0.477],
    [7.89, 0.722],
  ]) {
    b.rod([x - 0.092, y, 0], [x - 0.098, y + r * Math.cos(hour * TAU12), r * Math.sin(hour * TAU12)], 0.026, iron, 8)
  }
  b.rod([x - 0.121, y, 0], [x - 0.157, y, 0], 0.094, oxblood, 16, true)
}

/** A timber station overlooking the water, open on the camera side. */
export function pavilion(material: T.Material, glow: T.ShaderMaterial) {
  const b = new Batch(),
    lights = new Lamps(),
    group = new T.Group()
  const level = STATION_Y + 0.28
  for (const dir of [-1, 1]) {
    for (let x = 232; x <= 258; x += 4) {
      for (const z of [1.4, 4.95]) b.beam([x, 0, z * dir], [x, level - 0.1, z * dir], 0.346, 0.31, white, 0.016)
      b.beam([x, level - 0.265, 1.1 * dir], [x, level - 0.265, 5.2 * dir], 0.238, 0.288, glaze)
    }
    for (let i = 0; i < 111; i++) {
      const x = 231.24 + i * 0.237
      b.beam([x, level - 0.079, dir * 1.128], [x, level - 0.079, dir * 5.34], 0.233, 0.146, i % 4 ? floor : pine, 0.004)
    }
    b.box([244.27, level - 0.061, dir * 1.126], [26.33, 0.153, 0.044], brass, 0.007)
    for (let x = 232; x <= 256; x += 4) {
      const z = dir * 4.97
      const h = level + 3.276
      const clear = dir > 0 && x >= 236 && x <= 256
      if (!clear) {
        // Slender turned posts, Y braces with brass collars and a row of warm globes.
        b.lathe(
          [x, level, z],
          [0, 1, 0],
          [
            [0, 0.203],
            [0.103, 0.233],
            [0.263, 0.204],
            [0.343, 0.139],
            [0.68, 0.11],
            [2.96, 0.087],
            [3.06, 0.178],
            [3.34, 0.185],
          ],
          glaze,
          10,
        )
        for (const dy of [0.32, 2.94]) b.rod([x, level + dy, z], [x, level + dy + 0.091, z], 0.142, brass, 12)
        for (const sign of [-1, 1]) {
          b.beam([x, level + 2.246, z], [x + sign * 1.095, h, z], 0.118, 0.135, board, 0.011)
          b.rod([x + sign * 0.413, h - 0.49, z], [x + sign * 0.413, h, z], 0.038, brass, 7)
        }
      }
      b.beam([x, h, z], [x, h + 1.566, 0], 0.21, 0.153, cream, 0.009)
      b.rod([x, h - 0.06, z - dir * 0.55], [x, h - 0.67, z - dir * 0.55], 0.028, iron)
      b.ball([x, h - 0.82, z - dir * 0.55], [0.119, 0.16, 0.119], bulb, 12, 7)
      lights.add([x, h - 0.8, z - dir * 0.55], 2.87)
      if (dir === -1) {
        b.beam([x, level + 1.06, z], [x + 4, level + 1.06, z], 0.095, 0.155, brass)
        for (let k = 1; k < 11; k++) b.rod([x + k * 0.364, level, z], [x + k * 0.364, level + 1.033, z], 0.03, glaze, 7)
      }
    }
    for (let i = 0; i < 63; i++) {
      const x = 230.46 + i * 0.45
      b.beam([x, level + 4.92, 0], [x, level + 3.21, dir * 5.77], 0.091, 0.454, i % 2 ? awning : ivory)
      b.box([x, level + 3.134, dir * 5.68], [0.446, 0.21, 0.062], i % 2 ? awning : ivory)
      b.ball([x, level + 3.052, dir * 5.68], [0.221, 0.147, 0.035], i % 2 ? awning : ivory, 8, 4)
      if (i % 2 === 0) lights.add([x, level + 3.035, dir * 5.739], 1.46)
    }
    // The rail-side canopy is supported from the landward side, leaving the
    // last few metres on the sea side and the view across the train clear.
    b.box([244.39, level + 3.214, dir * 4.982], [27.83, 0.204, 0.17], glaze, 0.012)
    for (const z of [1.43, 3.22]) b.box([244.4, level + 4.815 - z * 0.296, dir * z], [27.84, 0.114, 0.114], floor, 0.01)
  }
  // An unobstructed iron truss carries the seaward eave across the platform.
  b.box([246.1, level + 2.92, 4.994], [22.77, 0.096, 0.141], glaze, 0.013)
  for (let j = 0; j < 30; j++) {
    const x = 234.831 + j * 0.75
    const [a, c] = j % 2 ? [2.94, 3.22] : [3.22, 2.94]
    b.beam([x, level + a, 4.99], [x + 0.75, level + c, 4.99], 0.071, 0.074, brass)
  }
  // A shallow closed end, stop blocks and the deck beyond the rails. Leave
  // the water visible through the gaps in the balustrade.
  b.box([260.55, level - 0.434, 0], [6.47, 0.219, 10.61], floor, 0.023)
  for (let j = -12; j <= 12; j++) {
    const z = j * 0.43
    b.rod([262.68, level, z], [262.68, level + 1.12, z], j % 4 === 0 ? 0.075 : 0.04, glaze, 8)
    if (j % 4 === 0) {
      b.ball([262.68, level + 1.153, z], [0.107, 0.122, 0.107], bulb, 8, 5)
      lights.add([262.68, level + 1.153, z], 1.425)
    }
  }
  b.beam([262.68, level + 1.027, -5.26], [262.68, level + 1.027, 5.26], 0.104, 0.142, brass, 0.017)
  for (const dir of [-1, 1]) {
    const z = dir * 0.696
    b.beam([259, level - 0.35, z], [259, level + 0.578, z], 0.18, 0.233, glaze, 0.009)
    b.beam([261.421, level - 0.13, z], [259, level + 0.38, z], 0.208, 0.182, iron, 0.007)
    b.rod([258.62, level + 0.167, z], [259.153, level + 0.167, z], 0.176, iron, 18, true)
    b.rod([258.573, level + 0.167, z], [258.622, level + 0.167, z], 0.247, oxblood, 20, true)
    b.rod([258.536, level + 0.167, z], [258.573, level + 0.167, z], 0.162, nickel, 20, true)
  }
  b.beam([259, level + 0.423, -1.091], [259, level + 0.423, 1.091], 0.196, 0.184, enamel, 0.022)
  b.box([244.4, level + 4.905, 0], [28.14, 0.119, 0.19], brass, 0.033)
  b.beam([254.5, level + 4.87, 0], [254.5, level + 3.91, 0], 0.152, 0.146, glaze)
  clock(b)
  for (let i = 0; i < 12; i++) {
    const x = 206 + i * 2.28
    for (const side of [-1, 1]) {
      b.box([x, STATION_Y - 0.23, side * 0.256], [1.62, 0.351, 0.166], iron, 0.019)
      b.box([x, STATION_Y - 0.044, side * 0.256], [1.63, 0.036, 0.126], nickel, 0.009)
    }
  }
  const body = new T.Mesh(b.build(), material)
  body.layers.set(1)
  group.add(body, lights.build(glow))
  return group
}

/** The fair continues around the bay, visible from the train and through the station. */
export function fairground(material: T.Material, glow: T.ShaderMaterial) {
  const group = new T.Group()
  const second = pier(305, -64, material, glow)
  second.group.rotation.y = -1.19
  second.group.scale.setScalar(1.18)
  second.group.position.y = SEA * (1 - 1.18)
  const b = new Batch(),
    random = seed(4254),
    lights = new Lamps()
  for (const dir of [-1, 1]) {
    const z = dir < 0 ? -7.177 : 4.954
    for (let i = 0; i < 31; i++) {
      const x = -14 + i * 8.132
      const high = 3.22 + random() * 0.67
      b.rod([x, 0, z], [x, high, z], 0.061, glaze, 8)
      b.rod([x, 0, z], [x, 0.672, z], 0.112, iron, 8, true)
      b.rod([x, high - 0.128, z], [x, high + 0.036, z], 0.114, brass, 10)
      b.ball([x, high + 0.206, z], [0.167, 0.229, 0.166], bulb, 9, 5)
      lights.add([x, high + 0.201, z], 3.279)
    }
  }
  for (const [x, y] of [
    [37, 17.6],
    [119, 17.4],
    [200, 12.96],
    [222, 11.51],
  ]) {
    const start = x === 222 ? -5.71 : -6.32,
      last = 6.31
    for (const z of [start, last]) {
      b.rod([x, 0, z], [x, y + 1.621, z], 0.121, ivory, 8)
      b.rod([x, y + 1.667, z], [x, y + 1.898, z], 0.17, brass, 10, true)
      const n = b.length
      b.point([x, y + 1.617, z], enamel)
      b.point([x, y + 0.47, z], oxblood)
      b.point([x - 1.639, y + 1.135, z + 0.7], enamel)
      b.tri(n, n + 1, n + 2)
    }
    const p = (i: number): Point => [x, y - 1.462 * Math.sin((Math.PI * i) / 20), start + ((last - start) * i) / 20]
    const strand = Array.from({ length: 21 }, (_, i) => p(i))
    b.tube(strand, 0.021, iron, 6)
    for (let i = 1; i < 20; i++) {
      const [u, h, z] = p(i)
      b.rod([u, h, z], [u, h - 0.111, z], 0.039, iron, 6)
      b.ball([u, h - 0.173, z], [0.082, 0.103, 0.082], bulb, 8, 5)
      lights.add([u, h - 0.177, z], 2.62)
    }
  }
  const decor = new T.Mesh(b.build(), material)
  decor.layers.set(1)
  group.add(second.group, decor, lights.build(glow))
  return { group, disc: second.disc }
}
