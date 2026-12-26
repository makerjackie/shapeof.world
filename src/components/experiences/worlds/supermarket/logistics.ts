import * as THREE from 'three'
import { half, signs, workshop, type Part, type Shop } from './logistics-kit'
import { cartonCase, dairyStore, dryStore, pallet } from './logistics-stock'
import { refrigeratedTruck } from './logistics-truck'
import { FRESH, GATE, OLD } from './model'

export { unloadMount } from './logistics-truck'

const chrome = 0xb4c7cc,
  grout = 0x81999e,
  blue = 0x24708c,
  teal = 0x105753
const gold = 0xf9b747,
  cream = 0xf8f5e9,
  rubber = 0x20353e
const from = -13.5,
  to = 13.5,
  ceiling = 3.4
const receiving = -4.9,
  cold = 3.6,
  lane = -9.55
const roomDoor = 2.35

function lighting(p: Part, x: number, z: number, width: number, y: number) {
  p.steel.box(0x637981, x, y + 0.044, z, width, 0.079, 0.154)
  p.lamp.box(0xf6fff5, x, y - 0.007, z, width - 0.09, 0.04, 0.127)
  for (const s of signs) p.steel.box(chrome, x + s * width * 0.37, y + 0.081, z - 0.122, 0.036, 0.11, 0.315)
}

/** Fixed rear wall. The four-metre sign strip is kept free of product
 * branding so the cold-room controls can be read from the sorting bench. */
function backWall(shop: Shop, parent: THREE.Group) {
  const p = shop.part()
  for (const [left, right, paint, trim, sign] of [
    [from, receiving, 0xe5e6dd, teal, 'receive'],
    [receiving, cold, 0xc4e0ee, 0x327da5, 'cold'],
    [cold, to, 0xe8e7da, teal, 'reserve'],
  ] as const) {
    const x = (left + right) / 2,
      width = right - left
    p.box(paint, x, 1.694, -12.129, width, 3.388, 0.142)
    p.box(trim, x, 2.731, -12.035, width, 0.074, 0.049)
    p.box(trim, x, 0.231, -12.027, width, 0.462, 0.061)
    p.steel.box(chrome, x, 0.052, -11.986, width, 0.104, 0.047)
    const panels = Math.ceil(width / 0.8)
    for (let i = 0; i < panels; i++) {
      const xx = left + (i * width) / panels
      p.box(sign === 'cold' ? 0x98b9ca : 0xb6c3c0, xx, 1.614, -12.054, 0.02, 2.238, 0.018)
      p.steel.box(0xdde8e7, xx + 0.009, 1.614, -12.049, 0.011, 2.238, 0.016)
    }
    const xx = sign === 'cold' ? -3.146 : x
    p.steel.box(chrome, xx, 3.057, -12.023, 2.063, 0.556, 0.089)
    p.tag(sign, xx, 3.059, -11.973, 2.005, 0.535)
    if (sign === 'cold') lighting(p, 2.817, -11.908, 0.951, 3.194)
    else for (const offset of signs) lighting(p, xx + offset * 2.25, -11.908, 1.459, 3.194)
  }
  p.steel.box(0x8faaaa, 0, 3.37, -12.119, 27, 0.06, 0.201)
  p.box(teal, 0, 3.29, -12.214, 27, 0.14, 0.015)
  p.mount(parent)
}

/** Fixed clear opening along z = −9.55. Staff can move loaded trolleys
 * straight from the dock into the cold room before making the turn to sales. */
function partitions(shop: Shop, parent: THREE.Group) {
  const p = shop.part()
  for (const [x, gap, h] of [
    [-13.424, 2.872, 3.255],
    [receiving, 2.06, 2.431],
    [cold, 1.982, 2.37],
    [13.424, 0, 0],
  ]) {
    const tint = x === receiving || x === cold ? 0xcfe3ea : 0xf2f1e8
    for (const [z0, z1] of [
      [-12.192, lane - gap / 2],
      [lane + gap / 2, -7.068],
    ]) {
      const z = (z0 + z1) / 2,
        d = z1 - z0
      p.box(tint, x, ceiling / 2, z, 0.144, ceiling, d)
      p.steel.box(chrome, x, 0.213, z, 0.17, 0.426, d)
      p.box(teal, x, 2.881, z, 0.154, 0.096, d)
    }
    if (gap === 0) continue
    p.box(tint, x, (h + ceiling) / 2, lane, 0.144, ceiling - h, gap)
    p.steel.box(grout, x, h, lane, 0.217, 0.076, gap + 0.19)
    for (const s of signs) {
      p.steel.box(chrome, x, h / 2, lane + s * (gap / 2 + 0.04), 0.221, h, 0.087)
      p.box(rubber, x, 0.482, lane + s * (gap / 2 + 0.061), 0.258, 0.964, 0.12)
      p.box(gold, x, 0.949, lane + s * (gap / 2 + 0.061), 0.265, 0.168, 0.125)
    }
  }
  // Compression seals at the dock, clear of the lift's vertical travel.
  for (const s of signs) {
    p.box(0x344b4f, -13.591, 1.57, lane + s * 1.409, 0.218, 3.128, 0.197)
    p.steel.box(0x75888b, -13.664, 1.608, lane + s * 1.526, 0.149, 3.21, 0.048)
    for (let k = 0; k < 6; k++) p.box(gold, -13.606, 0.171 + k * 0.367, lane + s * 1.402, 0.238, 0.133, 0.217)
  }
  p.lamp.box(0xe0f4fe, -13.296, 3.202, lane, 0.044, 0.061, 2.323)
  // Insulated partition facing the selling floor.
  for (const [a, b] of [
    [from, GATE - roomDoor / 2],
    [GATE + roomDoor / 2, to],
  ]) {
    const x = (a + b) / 2,
      width = b - a
    p.box(cream, x, 1.7, -7.072, width, 3.4, 0.144)
    p.box(teal, x, 2.622, -7, width, 0.071, 0.022)
    p.steel.box(chrome, x, 0.153, -7.072, width, 0.306, 0.172)
    const n = Math.ceil(width / 0.911)
    for (let i = 1; i < n; i++) p.box(0xb3c6c5, a + (width * i) / n, 1.465, -6.997, 0.014, 2.19, 0.009)
    p.box(0x225c60, x, 3.285, -7.071, width, 0.156, 0.162)
  }
  const top = 2.444
  p.box(cream, GATE, (ceiling + top) / 2, -7.072, roomDoor, ceiling - top, 0.144)
  p.steel.box(0x769093, GATE + 1.16, 2.525, -7.249, 4.983, 0.139, 0.228)
  p.box(teal, GATE, 2.82, -7.002, 2.345, 0.555, 0.092)
  p.tag('passage', GATE, 2.823, -6.953, 1.524, 0.542)
  for (const s of signs) p.steel.box(0x718d91, GATE + s * 1.216, 1.213, -7.08, 0.083, 2.426, 0.274)
  p.lamp.box(0xd2f4ff, GATE, 2.436, -6.948, 1.975, 0.059, 0.097)
  // A second staff route near the receiving desk.
  p.box(teal, -6.037, 1.153, -6.986, 1.217, 2.306, 0.071)
  p.box(0x518e84, -6.037, 1.142, -6.939, 1.11, 2.224, 0.033)
  p.steel.box(chrome, -6.037, 0.283, -6.914, 1.084, 0.508, 0.026)
  p.box(0x214551, -6.037, 1.558, -6.913, 0.639, 0.571, 0.029)
  p.steel.box(0x779499, -6.037, 1.558, -6.892, 0.551, 0.48, 0.013)
  p.tag('passage', -6.062, 1.044, -6.917, 0.655, 0.254)
  p.steel.rod(chrome, [-6.427, 0.954, -6.83], [-6.427, 1.237, -6.83], 0.032)
  p.mount(parent)
}

function slidingDoor(shop: Shop, parent: THREE.Group) {
  const p = shop.part()
  p.box(0x85a5b8, GATE, 1.212, -7.222, 2.403, 2.424, 0.134)
  p.box(0xadc7d3, GATE, 1.205, -7.152, 2.287, 2.317, 0.028)
  p.box(blue, GATE, 1.571, -7.131, 0.832, 0.609, 0.043)
  p.steel.box(0x86b2c0, GATE, 1.571, -7.1, 0.729, 0.51, 0.027)
  p.steel.box(chrome, GATE, 0.234, -7.131, 2.311, 0.423, 0.042)
  for (const s of signs) {
    p.steel.box(chrome, GATE - 0.903, 1.201 + s * 0.29, -7.059, 0.07, 0.054, 0.145)
    p.steel.round(0x7e98a0, GATE + s * 0.883, 2.461, -7.235, 0.114, 0.083, half)
  }
  p.steel.round(0x334f57, GATE - 0.903, 1.202, -7.008, 0.055, 0.635)
  p.tag('caution', GATE, 0.596, -7.129, 2.117, 0.146)
  p.mount(parent)
}

function dockEquipment(shop: Shop, parent: THREE.Group) {
  const p = shop.part()
  // Inspection bench and individual sample position at (−9.10, .945, −10.875).
  const x = -9.1,
    z = -11.174
  p.steel.box(0x718789, x, 0.804, z, 2.668, 0.111, 1.019)
  p.steel.box(0xd3dede, x, 0.87, z, 2.718, 0.053, 1.083)
  p.steel.box(0xbcd2d3, x, 0.947, z - 0.505, 2.715, 0.192, 0.074)
  for (const s of signs) {
    for (const side of signs) {
      p.steel.box(0x86969b, x + s * 1.233, 0.419, z + side * 0.398, 0.079, 0.836, 0.079)
      p.round(rubber, x + s * 1.233, 0.034, z + side * 0.398, 0.099, 0.067)
    }
    p.steel.box(chrome, x + s * 1.23, 0.31, z, 0.056, 0.072, 0.836)
  }
  p.steel.box(chrome, x, 0.264, z, 2.474, 0.064, 0.77)
  cartonCase(p, -8.373, 0.298, z, 0xd9a366)
  cartonCase(p, -9.91, 0.298, z, 0xc68e54)
  p.box(0x183b43, x, 0.917, -10.875, 0.41, 0.039, 0.377)
  p.steel.box(chrome, x, 0.94, -10.875, 0.382, 0.01, 0.349)

  // Digital thermometer and trip log. The two readings are intentionally
  // distinct, one at the sample and one across the drive.
  p.steel.rod(0x718f95, [x, 0.898, -11.443], [x, 1.435, -11.443], 0.064)
  p.box(0x172f37, x, 1.453, -11.41, 1.015, 0.582, 0.103)
  p.box(0x39606b, x, 1.453, -11.348, 0.958, 0.526, 0.021)
  p.tag('trip', x, 1.453, -11.335, 0.891, 0.481, 0, 0, true)
  p.lamp.round(0xb0f275, x + 0.451, 1.187, -11.345, 0.018, 0.026, half)
  p.steel.box(0x384e59, -8.203, 0.933, -11.141, 0.552, 0.056, 0.372)
  p.steel.box(chrome, -8.203, 1.032, -11.274, 0.073, 0.157, 0.104)
  p.box(rubber, -8.203, 1.184, -11.267, 0.609, 0.472, 0.061, -0.23)
  p.tag('board', -8.203, 1.194, -11.233, 0.555, 0.415, 0, -0.23, true)
  p.box(0x2f4850, -8.188, 0.912, -10.819, 0.516, 0.031, 0.194)
  for (let j = 0; j < 3; j++)
    for (let i = 0; i < 9; i++) {
      p.box(i === 8 ? gold : 0x9aafae, -8.397 + i * 0.053, 0.931, -10.88 + j * 0.057, 0.044, 0.013, 0.045)
    }

  // Pistol-grip scanner, cable, stainless temperature probe and sample pad.
  p.box(0x2a4950, -9.616, 0.926, -10.896, 0.175, 0.059, 0.249)
  p.rod(0x213d47, [-9.616, 0.939, -10.896], [-9.51, 1.211, -10.879], 0.072)
  p.box(0x234957, -9.49, 1.234, -10.884, 0.231, 0.118, 0.144, 0, 0, -0.302)
  p.lamp.box(0xff6650, -9.374, 1.199, -10.883, 0.014, 0.051, 0.099, 0, 0, -0.302)
  p.steel.rod(0xddeae6, [-9.401, 0.934, -11.235], [-9.168, 0.934, -11.235], 0.012)
  p.rod(0xfbc847, [-9.536, 0.934, -11.235], [-9.401, 0.934, -11.235], 0.044)
  p.rod(rubber, [-9.645, 0.91, -10.934], [-9.772, 0.909, -11.36], 0.019)
  p.box(blue, -10.101, 0.919, -11.1, 0.411, 0.04, 0.578)
  p.tag('board', -10.101, 0.943, -11.099, 0.376, 0.478, 0, -half)
  p.steel.box(chrome, -10.1, 0.951, -11.325, 0.195, 0.024, 0.052)

  // Marked inspection and sorting bays. The travel lane itself stays level.
  for (const s of signs) {
    for (const [a, b] of [
      [-13.228, -5.184],
      [-4.634, -1.833],
    ]) {
      p.box(gold, (a + b) / 2, 0.009, lane + s * 0.996, b - a, 0.009, 0.052)
      for (const x of [a + 0.053, b - 0.053]) p.box(gold, x, 0.009, lane + s * 1.213, 0.052, 0.009, 0.42)
    }
  }
  for (const x of [-12.765, -5.443, -4.56, -2.533]) {
    for (const s of signs) {
      p.steel.round(0x768584, x, 0.036, lane + s * 1.156, 0.212, 0.058)
      p.round(gold, x, 0.402, lane + s * 1.156, 0.145, 0.74)
      p.round(rubber, x, 0.605, lane + s * 1.156, 0.148, 0.128)
      p.round(cream, x, 0.77, lane + s * 1.156, 0.151, 0.044)
    }
  }

  for (const [xx, zz, layers] of [
    [-11.59, -11.394, 2],
    [-6.557, -11.353, 3],
    [-11.795, -7.867, 2],
    [-10.483, -7.867, 1],
  ]) {
    pallet(p, xx, 0.006, zz)
    for (let i = 0; i < layers; i++)
      for (const a of signs)
        for (const b of signs) {
          cartonCase(p, xx + a * 0.259, 0.149 + i * 0.351, zz + b * 0.216, i % 2 ? 0xd39459 : 0xe6b980)
        }
    for (const a of signs) {
      p.box(0x257977, xx + a * 0.251, 0.151 + layers * 0.351, zz, 0.033, 0.011, 0.863)
      p.box(0x257977, xx + a * 0.251, 0.151 + layers * 0.351 * 0.5, zz + 0.431, 0.033, layers * 0.351, 0.006)
    }
  }

  // Empty pallet jack folded beside the inbound consignments.
  for (const s of signs) {
    p.box(0xf39b31, -8.59, 0.118, -7.947 + s * 0.241, 1.416, 0.113, 0.151)
    p.round(rubber, -9.147, 0.078, -7.947 + s * 0.241, 0.146, 0.152, half)
  }
  p.box(0xe38331, -7.895, 0.298, -7.947, 0.364, 0.477, 0.68)
  p.round(rubber, -7.725, 0.122, -7.947, 0.239, 0.26, half)
  p.steel.rod(0x617378, [-7.765, 0.384, -7.947], [-7.483, 1.109, -7.947], 0.07)
  for (const s of signs) p.rod(0x203841, [-7.483, 1.109, -7.947], [-7.397, 1.268, -7.947 + s * 0.187], 0.046)
  p.rod(0x203841, [-7.397, 1.268, -8.134], [-7.397, 1.268, -7.76], 0.048)
  p.mount(parent)
}

function coldUnit(shop: Shop, parent: THREE.Group) {
  const p = shop.part()
  p.box(0x7f9cab, 0.203, 2.858, -11.707, 3.805, 0.93, 0.696)
  p.box(0xe4f2f4, 0.203, 2.865, -11.633, 3.739, 0.839, 0.645)
  p.steel.box(0xb7ced0, 0.203, 2.452, -11.596, 3.915, 0.089, 0.823)
  p.lamp.box(0x8dddf9, 0.203, 2.398, -11.378, 3.746, 0.026, 0.177)
  const spinning: THREE.Group[] = []
  for (const x of [-1.017, 0.203, 1.423]) {
    p.steel.round(0x94b3bf, x, 2.867, -11.278, 0.745, 0.083, half)
    p.round(0x264a5e, x, 2.867, -11.228, 0.667, 0.038, half)
    const rotor = new THREE.Group(),
      blades = shop.part()
    rotor.position.set(x, 2.867, -11.199)
    for (let k = 0; k < 7; k++) {
      const a = (k * Math.PI * 2) / 7
      blades.box(0x83a9b8, Math.cos(a) * 0.183, Math.sin(a) * 0.183, 0, 0.263, 0.076, 0.022, 0, 0, a + 0.396)
    }
    blades.mount(rotor, false)
    parent.add(rotor)
    spinning.push(rotor)
    p.steel.round(chrome, x, 2.867, -11.146, 0.148, 0.063, half)
    p.round(blue, x, 2.867, -11.109, 0.111, 0.021, half)
    for (let i = 0; i < 9; i++) {
      const a = (i * Math.PI) / 9,
        dx = 0.34 * Math.cos(a),
        dy = 0.34 * Math.sin(a)
      p.rod(0x425e70, [x + dx, 2.867 + dy, -11.154], [x - dx, 2.867 - dy, -11.154], 0.011)
    }
    for (let i = 0; i < 24; i++) {
      const a = (i * Math.PI) / 12,
        b = a + Math.PI / 12
      p.rod(
        0x90abba,
        [x + 0.244 * Math.cos(a), 2.867 + 0.244 * Math.sin(a), -11.142],
        [x + 0.244 * Math.cos(b), 2.867 + 0.244 * Math.sin(b), -11.142],
        0.013,
      )
    }
  }
  // The aspirated controller reads the room, separate from the sample at receiving.
  p.box(0x3d768c, -2.928, 1.803, -11.953, 1.137, 0.734, 0.22)
  p.box(0xd7eff3, -2.928, 1.808, -11.831, 1.058, 0.689, 0.036)
  p.tag('temp', -2.928, 1.861, -11.809, 0.936, 0.506, 0, 0, true)
  for (let k = 0; k < 4; k++) {
    p.round(k === 0 ? 0x3ec199 : 0x487681, -3.273 + k * 0.118, 1.531, -11.797, 0.066, 0.033, half)
  }
  p.steel.rod(chrome, [-2.933, 2.167, -11.983], [-2.933, 2.549, -11.983], 0.043)
  p.steel.rod(chrome, [-2.933, 2.549, -11.983], [-1.603, 2.549, -11.983], 0.043)
  // Insulated suction line and a smaller copper return pipe to the valve cabinet.
  for (const [dx, dy, d, tint] of [
    [0, 0, 0.108, 0x345461],
    [0.214, -0.184, 0.052, 0xbf7048],
  ]) {
    p.steel.rod(tint, [1.978, 3.08 + dy, -11.601], [2.747 + dx, 3.08 + dy, -11.601], d)
    p.steel.rod(tint, [2.747 + dx, 3.08 + dy, -11.601], [2.747 + dx, 1.92, -11.601], d)
  }
  p.steel.box(0x94afba, 2.935, 1.024, -11.542, 0.91, 2.048, 0.627)
  p.box(0xd4e1e4, 2.935, 1.016, -11.202, 0.835, 1.931, 0.056)
  for (let k = 0; k < 11; k++) p.box(0x6d9199, 2.938, 0.203 + k * 0.044, -11.169, 0.697, 0.02, 0.036)
  p.box(0x476172, 2.94, 1.729, -11.162, 0.377, 0.126, 0.021)
  for (let k = 0; k < 3; k++)
    p.lamp.round(k === 1 ? 0xffcb6e : 0x73ffe3, 2.839 + k * 0.102, 1.73, -11.138, 0.044, 0.03, half)
  p.steel.round(0x677882, 3.233, 1.124, -11.121, 0.037, 0.339)
  p.mount(parent)
  return (seconds: number) => {
    // The slow fan rotation is for legibility, not an RPM measurement.
    spinning.forEach((rotor, i) => {
      rotor.rotation.z = -(2.6 + i * 0.13) * seconds
    })
  }
}

function roof(shop: Shop, parent: THREE.Group) {
  const p = shop.part()
  p.box(0xd2d9d0, 0, 3.476, -9.601, 27.12, 0.151, 5.254)
  p.steel.box(0x99aeaa, 0, 3.537, -7.028, 27.165, 0.121, 0.122)
  p.steel.box(0x99aeaa, 0, 3.537, -12.194, 27.165, 0.121, 0.122)
  for (let i = 0; i <= 54; i++) p.box(0xb9ccc8, -13.5 + i * 0.5, 3.568, -9.605, 0.04, 0.034, 5.078)
  for (const x of [-9.329, 7.911, 10.89]) {
    p.steel.box(grout, x, 3.621, -9.725, 2.471, 0.144, 1.969)
    p.box(0x88abb6, x, 3.708, -9.725, 2.297, 0.053, 1.802)
    for (let i = -2; i <= 2; i++) p.steel.box(chrome, x + i * 0.391, 3.738, -9.725, 0.039, 0.062, 1.842)
    p.steel.box(chrome, x, 3.74, -9.725, 2.377, 0.056, 0.047)
  }
  for (const x of [-1.641, 0.441]) {
    for (const s of signs) p.steel.box(0x788f91, x + s * 0.681, 3.647, -9.947, 0.109, 0.192, 1.558)
    p.box(0xeff3ed, x, 4.006, -9.947, 1.712, 0.596, 1.376)
    p.box(0x384c51, x, 3.981, -9.243, 1.451, 0.383, 0.034)
    for (let i = 0; i < 5; i++) p.steel.box(0xa1baba, x, 3.84 + i * 0.069, -9.208, 1.469, 0.036, 0.067)
    p.steel.round(chrome, x, 4.323, -9.947, 1.15, 0.049)
    p.round(0x2e4448, x, 4.355, -9.947, 1.051, 0.031)
    for (let j = 0; j < 12; j++) p.box(0x89a4a9, x, 4.386, -9.947, 0.998, 0.016, 0.009, 0, (Math.PI * j) / 12)
    p.steel.round(chrome, x, 4.392, -9.947, 0.179, 0.03)
    p.steel.rod(0x577285, [x, 3.98, -10.6], [x, 3.98, -11.362], 0.148)
    p.steel.rod(0x577285, [x, 3.98, -11.362], [x, 3.529, -11.362], 0.148)
  }
  p.mount(parent)
}

/** Build one shared rear-of-store scene. The gate slides on a separate track
 * so a loaded cart can pass even with the roof on. All fractions use [0,1]. */
export function createLogistics(en: boolean) {
  const shop = workshop(en)
  const group = new THREE.Group(),
    walls = new THREE.Group(),
    cover = new THREE.Group()
  const doorPanel = new THREE.Group()
  group.name = 'Receiving, chilled and dry storage'
  group.add(walls, cover, doorPanel)
  backWall(shop, group)
  partitions(shop, walls)
  slidingDoor(shop, doorPanel)
  dockEquipment(shop, group)
  const fan = coldUnit(shop, group)
  const stockRoom = dairyStore(shop, group)
  dryStore(shop, group)
  roof(shop, cover)
  const { truck, move } = refrigeratedTruck(shop)
  group.add(truck)

  function set(
    cut: number,
    door: number,
    stock: number,
    unload: number,
    timeSeconds = 0,
    earlyFraction = stock,
    dockLoad = 1,
  ) {
    const opening = THREE.MathUtils.clamp(cut, 0, 1)
    // Retract the roof behind the storeroom before lowering the walls.
    const retract = THREE.MathUtils.smoothstep(opening, 0, 0.54)
    cover.visible = retract < 0.998
    cover.scale.z = Math.max(0.001, 1 - retract)
    cover.position.z = -12.225 * retract
    const reveal = THREE.MathUtils.smoothstep(opening, 0.16, 1)
    walls.scale.y = 1 - 0.957 * reveal
    doorPanel.scale.y = walls.scale.y
    doorPanel.position.x = THREE.MathUtils.clamp(door, 0, 1) * 2.402
    stockRoom(stock, earlyFraction)
    fan(timeSeconds)
    move(unload, dockLoad)
  }
  set(0, 0, OLD / (OLD + FRESH), 0)
  return { group, truck, set }
}
