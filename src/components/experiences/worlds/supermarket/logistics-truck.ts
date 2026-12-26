import * as THREE from 'three'
import { half, signs, type Part, type Point, type Shop } from './logistics-kit'
import { carton, crate } from './logistics-stock'

const tyre = 0x202c33,
  rubber = 0x162734,
  enamel = 0xeff4ec
const cobalt = 0x135ab4,
  navy = 0x073572,
  glass = 0x315568
const steel = 0xb5c2c3,
  amber = 0xf99b24
const lane = -9.55

function chassis(p: Part) {
  for (const side of signs) {
    p.steel.box(0x3b4951, -17.38, 0.728, side * 0.572, 7.056, 0.27, 0.177)
    p.steel.box(0x7e8f98, -17.03, 0.77, side * 1.001, 2.002, 0.14, 0.214)
    p.steel.box(0x929fa5, -17.13, 0.517, side * 1.091, 1.672, 0.094, 0.101)
    p.steel.box(0x6a7a83, -17.13, 0.323, side * 1.091, 1.672, 0.072, 0.101)
    for (const x of [-17.854, -16.408]) p.steel.box(0x435965, x, 0.603, side * 1.02, 0.083, 0.549, 0.081)
    // Aluminium diesel tank and retaining bands behind the steps.
    p.steel.round(0x96a9ab, -18.433, 0.523, side * 0.821, 0.49, 0.78, 0, 0, half)
    for (const x of [-18.712, -18.149]) p.steel.round(0x556572, x, 0.523, side * 0.821, 0.501, 0.064, 0, 0, half)
  }

  for (const axle of [-19.989, -15.405]) {
    p.steel.round(0x2e3f48, axle, 0.436, 0, 0.186, 2.02, half)
    for (const side of signs) {
      p.box(rubber, axle, 0.917, side * 0.96, 1.243, 0.095, 0.431)
      p.box(tyre, axle + 0.56, 0.551, side * 0.951, 0.054, 0.689, 0.405)
      p.round(tyre, axle, 0.436, side * 0.96, 0.867, 0.38, half)
      p.round(0x293740, axle, 0.436, side * 1.147, 0.766, 0.038, half)
      p.round(rubber, axle, 0.436, side * 1.166, 0.614, 0.011, half)
      p.steel.round(0xa5b4b7, axle, 0.436, side * 1.177, 0.544, 0.034, half)
      p.steel.round(0x627682, axle, 0.436, side * 1.197, 0.476, 0.012, half)
      for (let i = 0; i < 8; i++) {
        const dx = Math.cos((i * Math.PI) / 4),
          dy = Math.sin((i * Math.PI) / 4)
        p.round(0x2b3b45, axle + dx * 0.193, 0.436 + dy * 0.193, side * 1.205, 0.058, 0.014, half)
        p.steel.box(
          0xcad3d3,
          axle + dx * 0.119,
          0.436 + dy * 0.119,
          side * 1.226,
          0.041,
          0.041,
          0.046,
          0,
          0,
          (i * Math.PI) / 4,
        )
      }
      p.steel.round(0xa9bcbe, axle, 0.436, side * 1.207, 0.177, 0.115, half)
      p.steel.round(0xe2e8e6, axle, 0.436, side * 1.266, 0.113, 0.017, half)
    }
  }
}

function cab(p: Part) {
  // The wheel arch, door, glazing and rake of the windscreen share a profile.
  p.profile(
    enamel,
    0,
    2.074,
    [
      [-20.981, 0.642],
      [-20.979, 1.366],
      [-20.608, 2.348],
      [-20.44, 2.436],
      [-19.184, 2.436],
      [-19.105, 2.356],
      [-19.105, 0.63],
      [-19.357, 0.63],
      [-19.545, 0.94],
      [-20.393, 0.94],
      [-20.623, 0.642],
    ],
    0.064,
  )
  p.profile(
    cobalt,
    0,
    2.134,
    [
      [-21.026, 0.564],
      [-21.026, 1.372],
      [-19.09, 1.372],
      [-19.09, 0.576],
      [-19.349, 0.576],
      [-19.57, 0.952],
      [-20.382, 0.952],
      [-20.649, 0.564],
    ],
    0.047,
  )
  p.profile(
    enamel,
    0,
    2.089,
    [
      [-20.375, 2.434],
      [-20.15, 2.647],
      [-19.563, 2.953],
      [-19.274, 2.953],
      [-19.213, 2.431],
    ],
    0.04,
  )
  // Tinted glass, frame, reflected sky and windscreen wipers.
  p.box(rubber, -20.864, 1.875, 0, 0.107, 1.021, 2.084, 0, 0, -0.36)
  p.steel.box(glass, -20.901, 1.876, 0, 0.067, 0.912, 1.997, 0, 0, -0.36)
  p.steel.box(0x6595a6, -20.767, 2.216, 0, 0.082, 0.123, 1.99, 0, 0, -0.36)
  p.steel.box(0x47788b, -20.824, 2.077, 0, 0.08, 0.085, 1.998, 0, 0, -0.36)
  p.box(navy, -20.716, 2.408, 0, 0.167, 0.089, 2.155)
  for (const side of signs) {
    p.rod(rubber, [-21.107, 1.452, side * 0.108], [-21.032, 1.673, side * 0.578], 0.034)
    p.rod(rubber, [-21.066, 1.573, side * 0.151], [-21.01, 1.721, side * 0.936], 0.034)
    p.profile(rubber, side * 1.109, 0.025, [
      [-20.888, 1.445],
      [-20.528, 2.32],
      [-19.46, 2.32],
      [-19.46, 1.437],
    ])
    p.steel.profile(glass, side * 1.126, 0.018, [
      [-20.783, 1.5],
      [-20.476, 2.261],
      [-19.53, 2.261],
      [-19.53, 1.5],
    ])
    p.steel.profile(0x567f90, side * 1.138, 0.008, [
      [-20.537, 2.096],
      [-20.476, 2.255],
      [-19.53, 2.255],
      [-19.53, 1.89],
    ])
    p.steel.profile(0x6e97a0, side * 1.144, 0.008, [
      [-20.295, 2.248],
      [-20.225, 2.248],
      [-19.687, 1.517],
      [-19.763, 1.517],
    ])
    p.box(rubber, -20.453, 1.879, side * 1.153, 0.039, 0.771, 0.027)
    p.box(navy, -19.394, 1.447, side * 1.112, 0.014, 1.136, 0.012)
    p.box(0x293b43, -19.586, 1.296, side * 1.116, 0.222, 0.065, 0.044)
    p.steel.box(steel, -19.586, 1.309, side * 1.14, 0.151, 0.025, 0.024)
    p.steel.box(0x496577, -19.231, 0.681, side * 1.126, 0.309, 0.107, 0.203)
    p.steel.box(steel, -19.231, 0.42, side * 1.14, 0.312, 0.069, 0.236)
    p.rod(rubber, [-20.804, 2.277, side * 1.047], [-20.86, 2.245, side * 1.382], 0.051)
    p.rod(rubber, [-20.823, 1.485, side * 1.067], [-20.86, 1.599, side * 1.382], 0.044)
    p.rod(rubber, [-20.86, 1.599, side * 1.382], [-20.86, 2.245, side * 1.382], 0.043)
    p.box(rubber, -20.843, 1.929, side * 1.371, 0.144, 0.486, 0.221)
    p.steel.box(0x8cbdcb, -20.763, 1.94, side * 1.371, 0.017, 0.404, 0.18)
    p.lamp.box(amber, -20.921, 1.847, side * 1.371, 0.022, 0.065, 0.203)
    p.lamp.box(amber, -20.827, 1.168, side * 1.122, 0.152, 0.084, 0.038)
    p.tag('van', -20.011, 1.186, side * 1.117, 0.639, 0.274, side === 1 ? 0 : Math.PI)
  }

  p.steel.box(0x516575, -21.041, 0.543, 0, 0.27, 0.287, 2.283)
  p.box(0x213747, -21.082, 0.965, 0, 0.123, 0.608, 1.355)
  for (let i = 0; i < 5; i++) p.steel.box(steel, -21.151, 0.76 + i * 0.104, 0, 0.031, 0.035, 1.295)
  for (const s of signs) {
    p.box(0x203f56, -21.088, 0.832, s * 0.903, 0.153, 0.31, 0.413)
    p.lamp.box(0xfff9e5, -21.168, 0.844, s * 0.864, 0.032, 0.149, 0.259)
    p.lamp.box(amber, -21.166, 0.844, s * 1.047, 0.033, 0.145, 0.092)
    p.lamp.round(0xffe8b0, -21.182, 0.537, s * 0.893, 0.108, 0.048, 0, 0, half)
    for (const z of [0.37, 0.72, 0.923]) p.lamp.box(amber, -20.678, 2.461, s * z, 0.075, 0.043, 0.108)
  }
  p.steel.box(0xe2ebe8, -21.182, 0.526, 0, 0.023, 0.17, 0.57)
  p.tag('barcode', -21.195, 0.526, 0, 0.542, 0.144, -half)
}

function insulatedBody(p: Part) {
  p.steel.box(0x778f9a, -16.247, 0.986, 0, 5.208, 0.251, 2.368)
  p.box(0x9bbbc4, -16.245, 1.102, 0, 5.184, 0.029, 2.219)
  p.box(0xe6f2f0, -18.8, 2.145, 0, 0.114, 2.139, 2.381)
  p.box(enamel, -16.249, 3.162, 0, 5.217, 0.126, 2.396)
  for (let i = 0; i < 17; i++) p.box(0xd3e4e1, -18.705 + i * 0.308, 3.233, 0, 0.053, 0.019, 2.323)
  for (const s of signs) {
    p.box(enamel, -16.251, 2.101, s * 1.144, 5.207, 2.161, 0.098)
    p.tag('truck', -16.25, 2.134, s * 1.195, 5.06, 1.954, s === 1 ? 0 : Math.PI)
    p.steel.box(steel, -16.246, 3.174, s * 1.204, 5.257, 0.096, 0.069)
    p.steel.box(steel, -16.249, 1.055, s * 1.205, 5.256, 0.119, 0.071)
    p.box(0xf6f4eb, -16.249, 0.951, s * 1.201, 5.186, 0.076, 0.026)
    for (let k = 0; k < 12; k++) p.box(0xec5539, -18.726 + k * 0.43, 0.951, s * 1.218, 0.219, 0.072, 0.015)
    for (const x of [-18.812, -13.672]) p.steel.box(steel, x, 2.129, s * 1.189, 0.096, 2.207, 0.084)
    for (const x of [-18.698, -17.06, -15.429, -13.798]) p.lamp.box(amber, x, 0.851, s * 1.21, 0.12, 0.059, 0.038)
    for (const x of [-18.698, -13.798]) p.lamp.box(amber, x, 3.163, s * 1.24, 0.133, 0.058, 0.021)
    // Interior kick strip, edge seals and folded door hardware.
    p.steel.box(0x9bafb3, -16.307, 1.387, s * 1.081, 4.919, 0.349, 0.028)
    p.lamp.box(0xd9faff, -16.262, 3.082, s * 0.822, 4.868, 0.042, 0.053)
    p.box(rubber, -13.637, 2.115, s * 1.121, 0.059, 2.171, 0.12)
    for (const y of [1.35, 2.05, 2.88]) {
      p.steel.round(steel, -13.645, y, s * 1.217, 0.067, 0.213)
      p.steel.box(0xe1e8e3, -13.762, y, s * 1.235, 0.214, 0.075, 0.041)
    }
    p.lamp.box(0xee5234, -13.632, 0.973, s * 1.154, 0.029, 0.11, 0.135)
  }
  // Refrigeration head above the cab. Slots and three distinct fan rings.
  p.box(0xe2eeea, -19.148, 2.915, 0, 0.615, 0.637, 1.968)
  p.box(0x27414c, -19.463, 2.918, 0, 0.03, 0.512, 1.785)
  for (let k = 0; k < 7; k++) p.steel.box(0x819da6, -19.481, 2.706 + 0.071 * k, 0, 0.046, 0.027, 1.741)
  for (const s of signs)
    for (let i = 0; i < 6; i++) p.steel.box(0x53717d, -19.355 + i * 0.084, 2.919, s * 0.989, 0.042, 0.361, 0.017)
  for (const z of [-0.58, 0, 0.58]) {
    p.steel.round(0xb7c9c9, -19.131, 3.241, z, 0.537, 0.029)
    p.round(0x293f4b, -19.131, 3.261, z, 0.474, 0.023)
    for (let i = 0; i < 7; i++) p.steel.box(0x9ab0b3, -19.131, 3.278, z, 0.435, 0.012, 0.011, 0, (i * Math.PI) / 7)
    p.steel.round(steel, -19.131, 3.29, z, 0.111, 0.031)
  }

  // Keep the roll-up door clear of the lift.
  p.box(0x354c5a, -13.756, 3.008, 0, 0.19, 0.18, 2.196)
  for (let n = 0; n < 4; n++) p.steel.box(0x97acb2, -13.651, 2.952 + n * 0.042, 0, 0.034, 0.022, 2.153)
}

export function liftMotion(unload: number) {
  const smooth = (v: number) => {
    const t = Math.max(0, Math.min(1, v))
    return t * t * (3 - 2 * t)
  }
  return { y: 1.11 - 1.05 * smooth(unload / 0.72), x: -12.88 + 1.03 * smooth((unload - 0.72) / 0.28) }
}

/** Centre of the missing carton on the transfer dolly, in store coordinates. */
export function unloadMount(unload: number): Point {
  const { x, y } = liftMotion(unload)
  return [x, y + 0.445, lane + 0.21]
}

function transfer(shop: Shop, truck: THREE.Group) {
  const platform = new THREE.Group(),
    linkage = new THREE.Group(),
    dolly = new THREE.Group()
  const deck = shop.part()
  deck.steel.box(0x829ba2, -12.873, -0.026, 0, 1.552, 0.052, 2.058)
  for (let i = 0; i < 23; i++) deck.steel.box(0xb5cbcc, -13.582 + i * 0.064, -0.004, 0, 0.022, 0.012, 2.019)
  for (const s of signs) deck.box(amber, -12.863, -0.027, s * 1.004, 1.501, 0.056, 0.052)
  deck.steel.box(0xc8d2d0, -12.007, -0.029, 0, 0.194, 0.019, 2.051, 0, 0, -0.247)
  deck.tag('caution', -12.18, 0.003, 0, 0.113, 1.93, 0, -half)
  deck.mount(platform, false)
  const arms = shop.part()
  for (const s of signs) {
    arms.steel.box(0x4e6671, 0.5, 0, s * 0.798, 1, 0.072, 0.086)
    arms.steel.box(0xa4b6b7, 0.289, 0, s * 0.804, 0.54, 0.09, 0.092)
    for (const x of [0, 1]) arms.steel.round(0x536873, x, 0, s * 0.798, 0.114, 0.142, half)
  }
  arms.mount(linkage, false)
  linkage.position.set(-13.616, 0.531, 0)

  const cart = shop.part()
  cart.steel.box(0x718997, 0, 0.106, 0, 0.579, 0.038, 0.844)
  for (const s of signs)
    for (const k of signs) {
      cart.round(rubber, s * 0.217, 0.049, k * 0.326, 0.097, 0.049, half)
      cart.steel.round(steel, s * 0.217, 0.049, k * 0.326, 0.044, 0.053, half)
    }
  for (const z of [-0.186, 0.206]) {
    for (let i = 0; i < 2; i++) {
      const y = 0.125 + i * 0.295
      crate(cart, 0, y, z, false)
      // Top front row has a place for the individually animated carton.
      for (let j = -1; j <= 1; j++)
        for (const x of [-0.156, -0.052, 0.052, 0.156]) {
          if (z > 0 && i === 1 && Math.abs(x) < 0.1) continue
          carton(cart, x, y + 0.025, z + j * 0.104)
        }
    }
  }
  for (const z of [-0.32, 0.32]) cart.steel.rod(steel, [-0.253, 0.113, z], [-0.253, 0.901, z], 0.029)
  cart.steel.rod(navy, [-0.253, 0.901, -0.32], [-0.253, 0.901, 0.32], 0.043)
  cart.mount(dolly, false)
  truck.add(platform, linkage, dolly)
  return (unload: number, dockLoad: number) => {
    const { x, y } = liftMotion(unload)
    platform.position.y = y
    dolly.position.set(x, y, 0)
    dolly.visible = dockLoad > 0
    const change = y - 0.029 - linkage.position.y
    linkage.scale.x = Math.hypot(0.815, change)
    linkage.rotation.z = Math.atan2(change, 0.815)
  }
}

/** Soft wheel contact remains on the asphalt as the cab moves. */
function underbody() {
  const points: number[] = [],
    colors: number[] = [],
    indices: number[] = []
  function patch(x: number, z: number, w: number, d: number, alpha: number) {
    const offset = points.length / 3
    for (const [k, a] of [
      [0.37, alpha],
      [0.74, alpha * 0.76],
      [1, 0],
    ]) {
      for (const [i, j] of [
        [-1, -1],
        [-1, 1],
        [1, 1],
        [1, -1],
      ]) {
        points.push(x + k * w * i * 0.5, 0.002, z + k * d * j * 0.5)
        colors.push(0.01, 0.023, 0.026, a)
      }
    }
    indices.push(offset, offset + 1, offset + 2, offset, offset + 2, offset + 3)
    for (let n = 0; n < 2; n++)
      for (let i = 0; i < 4; i++) {
        const a = offset + n * 4 + i,
          b = offset + n * 4 + ((i + 1) % 4)
        indices.push(a, a + 4, b + 4, b + 4, b, a)
      }
  }
  patch(-17.366, 0, 8.72, 3.48, 0.49)
  for (const x of [-19.989, -15.405]) for (const s of signs) patch(x, s * 0.96, 0.932, 0.809, 0.78)
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4))
  geo.setIndex(indices)
  return new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }))
}

export function refrigeratedTruck(shop: Shop) {
  const truck = new THREE.Group()
  truck.name = 'Refrigerated delivery'
  truck.position.z = lane
  truck.add(underbody())
  const fixed = shop.part()
  chassis(fixed)
  cab(fixed)
  insulatedBody(fixed)
  fixed.mount(truck)
  const inside = shop.part(),
    load = new THREE.Group()
  for (let i = 0; i < 2; i++)
    for (let j = 0; j < 4; j++)
      for (let k = 0; k < 3; k++) {
        crate(inside, -16.27 + i * 0.51, 1.118 + k * 0.297, -0.636 + j * 0.423, false)
      }
  inside.mount(load, false)
  truck.add(load)
  const move = transfer(shop, truck)
  return {
    truck,
    move: (unload: number, dockLoad: number) => {
      load.visible = dockLoad > 0
      move(unload, dockLoad)
    },
  }
}
