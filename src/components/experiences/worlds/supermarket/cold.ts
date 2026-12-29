import * as THREE from 'three'
import { Batch, plain, type Point } from './geometry'
import { BARE, randomStream } from './model'
import { Print } from './print'

/* The cold room behind the case: cool, pale, and full of the same milk. */

const FAR = -5.3
export const RACK = -4.4
const COLUMNS = 5
const PER_CRATE = 12
const CRATE: Point = [0.43, 0.17, 0.33]
const LEVELS = [-0.98, -0.42, 0.14, 0.7]

function crate(b: Batch, x: number, y: number, z: number) {
  const [w, h, d] = CRATE, blue = '#4f86cf', deep = '#3a6db4'
  b.box(x, y + 0.008, z, w, 0.016, d, deep)
  for (const side of [-1, 1]) {
    b.box(x + (side * w) / 2, y + h / 2, z, 0.012, h, d, blue, plain, 0.75, 1)
    b.box(x, y + h / 2, z + (side * d) / 2, w, h, 0.012, blue, plain, 0.75, 1)
  }
  // Rim, two ribs and the grip in the front face.
  b.box(x, y + h - 0.006, z + d / 2 + 0.008, w + 0.016, 0.016, 0.012, '#6b9ee0')
  for (const rib of [-0.3, 0.3]) b.box(x + rib * w, y + h / 2, z + d / 2 + 0.008, 0.014, h - 0.03, 0.008, '#6b9ee0')
  b.box(x, y + h * 0.66, z + d / 2 + 0.0075, 0.12, 0.034, 0.004, '#24508f')
}

export function createCold(carton: THREE.BufferGeometry, print: THREE.Material) {
  const group = new THREE.Group()
  const p = new Print(256)
  const screen = p.tile(0, 0, 200, 110, () => {
    p.rect(0, 0, 200, 110, '#15304a')
    p.type('4 °C', 100, 58, 66, '#bfe9ff', 176, 760)
  })
  const material = new THREE.MeshStandardMaterial({ map: p.texture(), vertexColors: true, roughness: 0.6 })
  const lamp = new THREE.MeshBasicMaterial({ color: '#f2fbff', toneMapped: false })
  const b = new Batch(), lamps = new Batch()
  const wall = '#dfeaf1', half = 3.1, low = -1.06, top = 1.72, near = -0.56
  b.quad([-half, low, FAR], [half, low, FAR], [half, top, FAR], [-half, top, FAR], wall, plain, 0.78, 1)
  b.quad([-half, low, near], [-half, low, FAR], [-half, top, FAR], [-half, top, near], wall, plain, 0.66, 0.9)
  b.quad([half, low, FAR], [half, low, near], [half, top, near], [half, top, FAR], wall, plain, 0.66, 0.9)
  b.quad([-half, low, near], [half, low, near], [half, low, FAR], [-half, low, FAR], '#b9c6cc', plain, 0.95, 0.7)
  b.quad([-half, top, FAR], [half, top, FAR], [half, top, near], [-half, top, near], wall, plain, 0.92, 0.92)
  for (let x = -half + 0.6; x < half; x += 0.62) b.box(x, (low + top) / 2, FAR + 0.004, 0.012, top - low, 0.008, '#b9cbd6', plain, 0.8, 1)
  b.box(0, low + 0.07, FAR + 0.02, half * 2, 0.14, 0.03, '#9fb6c6')

  // The rack.
  const wide = COLUMNS * 0.5
  for (let i = 0; i <= 2; i++) for (const z of [RACK - 0.2, RACK + 0.2]) b.box((i - 1) * (wide / 2), -0.02, z, 0.036, 2.08, 0.036, '#7f95a6', plain, 0.75, 1)
  for (const y of LEVELS) for (const z of [RACK - 0.19, RACK + 0.19]) b.box(0, y - 0.018, z, wide, 0.03, 0.03, '#94a9b8')

  const stock = BARE.cold
  const spots: Point[] = []
  for (const y of LEVELS) for (let i = 0; i < COLUMNS; i++) spots.push([(i - (COLUMNS - 1) / 2) * 0.5, y, RACK])
  // One loaded cart, with nobody to push it.
  const cart: Point = [1.28, low + 0.17, -3.2]
  spots.push(cart, [cart[0], cart[1] + 0.27, cart[2]], [-1.72, low, RACK + 0.3], [-1.72, low + 0.27, RACK + 0.3])
  const crates = Math.min(spots.length, Math.ceil(stock / PER_CRATE))
  // The loose ones are filled first, so the rack is what runs down.
  const used = [...spots.slice(LEVELS.length * COLUMNS), ...spots.slice(0, LEVELS.length * COLUMNS)].slice(0, crates)
  used.forEach(([x, y, z]) => crate(b, x, y, z))
  b.box(cart[0], cart[1] - 0.02, cart[2], 0.5, 0.03, 0.4, '#c9d3da')
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.place(cart[0] + sx * 0.2, low + 0.055, cart[2] + sz * 0.15, 0, () => b.turned(14, [[-0.015, 0.055, 0.055], [0.015, 0.055, 0.055]], '#4b5a66'), 0, Math.PI / 2)
  for (const sz of [-1, 1]) b.box(cart[0] + 0.27, cart[1] + 0.36, cart[2] + sz * 0.17, 0.022, 0.76, 0.022, '#c9d3da')
  b.box(cart[0] + 0.27, cart[1] + 0.74, cart[2], 0.026, 0.026, 0.36, '#2456a6')

  // Cooling unit under the ceiling, and the thermometer.
  b.box(0, 1.42, FAR + 0.3, 1.9, 0.42, 0.5, '#e9f0f4', plain, 0.84, 1)
  for (const x of [-0.6, 0, 0.6]) b.place(x, 1.42, FAR + 0.555, 0, () => {
    b.turned(28, [[0, 0.175, 0.175], [0.018, 0.175, 0.175]], '#9db0bd')
    b.turned(28, [[0.018, 0.155, 0.155], [0.02, 0.155, 0.155]], '#51697b')
    for (let i = 0; i < 5; i++) b.place(0, 0.024, 0, (i * Math.PI * 2) / 5, () => b.box(0.075, 0, 0, 0.12, 0.004, 0.05, '#a8bcc9'), 0, 0.3)
    b.turned(16, [[0.02, 0.034, 0.034], [0.04, 0.03, 0.03]], '#c9d6de')
  }, Math.PI / 2)
  b.box(1.82, 0.72, FAR + 0.02, 0.46, 0.27, 0.04, '#f4f8fa')
  b.face(1.82, 0.72, FAR + 0.0415, 0.4, 0.22, screen)
  for (const x of [-1.7, 1.7]) lamps.box(x, top - 0.03, -2.9, 0.12, 0.03, 3.6, '#ffffff')
  b.add(group, material, false, true)
  lamps.add(group, lamp, false, false)

  const milk = new THREE.InstancedMesh(carton, print, stock)
  const matrix = new THREE.Matrix4(), random = randomStream(17), tone = new THREE.Color()
  let n = 0
  for (const [x, y, z] of used)
    for (let i = 0; i < PER_CRATE && n < stock; i++) {
      milk.setMatrixAt(n, matrix.makeRotationY((random() - 0.5) * 0.05).setPosition(x + ((i % 4) - 1.5) * 0.1015, y + 0.017, z + (1 - Math.floor(i / 4)) * 0.101))
      milk.setColorAt(n++, tone.setScalar(1 - Math.floor(i / 4) * 0.13))
    }
  milk.count = n
  milk.frustumCulled = false
  group.add(milk)

  return {
    group,
    /** Seen from the shop it is a dim room behind a bright shelf. */
    dim(light: number) {
      material.color.set('#dcecf8').multiplyScalar(light)
      lamp.color.set('#f2fbff').multiplyScalar(Math.max(0.55, light))
    },
  }
}
