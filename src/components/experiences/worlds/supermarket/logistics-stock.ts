import * as THREE from 'three'
import { FRESH, OLD } from './model'
import { signs, type Part, type Point, type Shop } from './logistics-kit'

/** A 4 × 3 reusable crate. Top and bottom rails catch light separately,
 * and the openings let the colour of the cartons show through. */
export function crate(p: Part, x: number, y: number, z: number, early: boolean) {
  const navy = 0x144167
  const edge = 0x3587bf
  p.box(navy, x, y + 0.012, z, 0.467, 0.024, 0.363)
  for (const s of signs) {
    const fx = x + s * 0.224,
      fz = z + s * 0.172
    p.box(0x1b639e, fx, y + 0.108, z, 0.018, 0.176, 0.344)
    p.box(edge, fx, y + 0.205, z, 0.03, 0.025, 0.377)
    p.box(navy, fx + s * 0.0096, y + 0.151, z, 0.004, 0.05, 0.147)
    p.box(0x1b639e, x, y + 0.055, fz, 0.467, 0.068, 0.019)
    p.box(0x216ba4, x, y + 0.163, fz, 0.467, 0.069, 0.019)
    p.box(edge, x, y + 0.205, fz, 0.476, 0.025, 0.03)
    for (let k = -3; k <= 3; k++) p.box(0x387eb4, x + k * 0.07, y + 0.114, fz, 0.018, 0.177, 0.024)
  }
  p.tag(early ? 'early' : 'late', x, y + 0.13, z + 0.187, 0.245, 0.086)
}

export function carton(p: Part, x: number, y: number, z: number) {
  p.box(0xfffdf4, x, y + 0.094, z, 0.098, 0.188, 0.098)
  p.tag('milk', x, y + 0.094, z + 0.0495, 0.097, 0.187)
  for (const s of signs) p.box(0x135ab4, x, y + 0.209, z + s * 0.025, 0.099, 0.006, 0.065, s * 0.7)
  p.box(0x073572, x, y + 0.238, z, 0.097, 0.018, 0.005)
  p.round(0xfffef4, x, y + 0.215, z + 0.03, 0.029, 0.012, 0.7)
}

const blue = 0x286c92

/** Two fixed lanes, one per batch. Draw ranges change only on whole-unit
 * transitions. Neither the render loop nor a stock change rebuilds geometry. */
export function dairyStore(shop: Shop, parent: THREE.Group) {
  const r = shop.part()
  const near: Point[] = [],
    later: Point[] = []
  for (const x of [-1.972, 0.112, 2.196]) {
    for (const z of [-11.795, -10.892]) {
      r.box(blue, x, 1.164, z, 0.061, 2.328, 0.061)
      r.box(0xf3bc5c, x, 0.153, z, 0.092, 0.305, 0.092)
      for (let i = 0; i < 22; i++) r.box(0x193956, x, 0.39 + 0.083 * i, z + 0.031, 0.018, 0.032, 0.003)
    }
    r.rod(0x8baec1, [x, 0.24, -11.78], [x, 1.92, -10.93], 0.038)
    r.rod(0x8baec1, [x, 0.24, -10.93], [x, 1.92, -11.78], 0.038)
  }

  for (let row = 0; row < 5; row++) {
    const y = 0.206 + row * 0.499
    r.steel.box(0xc9d7dc, 0.112, y - 0.046, -11.34, 4.18, 0.08, 0.899)
    r.box(0x5797b3, 0.112, y - 0.047, -10.88, 4.18, 0.074, 0.037)
    r.box(0xc9edfa, 0.112, y - 0.017, -10.858, 4.18, 0.012, 0.01)
    if (row === 4) break
    r.lamp.box(0xd0f9ff, 0.112, y + 0.403, -10.932, 4.07, 0.008, 0.049)
    for (let column = 0; column < 8; column++) {
      const x = -1.711 + column * 0.521
      // One unoccupied bay next to the dispatch shelf.
      if (row === 1 && column === 1) continue
      const first = near.length < OLD / 12
      const positions = first ? near : later
      positions.push([x, y, -11.078])
      r.tag(first ? 'early' : 'late', x, y - 0.044, -10.856, 0.142, 0.049)
    }
  }

  // Pull-out stainless picking shelf. An individual carton can be tracked here.
  r.steel.box(0xd3e1e5, -0.9, 1.024, -10.779, 1.01, 0.052, 0.604)
  for (const x of [-1.32, -0.48]) {
    r.steel.box(0x778c9a, x, 0.953, -10.769, 0.039, 0.043, 0.536)
    r.steel.rod(0x72838d, [x, 0.685, -10.93], [x, 0.976, -10.564], 0.036)
  }
  r.box(0x80b7d5, -0.9, 0.981, -10.485, 1.006, 0.035, 0.014)
  r.tag('early', -0.9, 1.017, -10.472, 0.192, 0.06)
  r.mount(parent)

  function lot(early: boolean, sites: Point[]) {
    const bins = shop.part(),
      milk = shop.part()
    crate(bins, 0, 0, 0, early)
    carton(milk, 0, 0, 0)
    const boxes: Point[] = []
    for (const [x, y, z] of sites) {
      for (let j = -1; j <= 1; j++)
        for (let i = 0; i < 4; i++) {
          boxes.push([x + (i - 1.5) * 0.105, y + 0.025, z + j * 0.104])
        }
    }
    const showBins = bins.repeat(parent, sites)
    const showBoxes = milk.repeat(parent, boxes)
    return (n: number) => {
      showBins(Math.ceil(n / 12))
      showBoxes(n)
    }
  }
  const updateEarly = lot(true, near)
  const updateLate = lot(false, later)
  let lastCount = -1,
    lastFirst = -1
  return (fraction: number, earlyFraction: number) => {
    const capacity = OLD + FRESH
    const count = Math.min(capacity, Math.max(0, Math.round(capacity * fraction)))
    const first = Math.min(count, OLD, Math.max(0, count - FRESH, Math.round(capacity * earlyFraction)))
    if (count === lastCount && first === lastFirst) return
    lastCount = count
    lastFirst = first
    updateEarly(first)
    updateLate(count - first)
  }
}

/** Wooden EURO-style pallet. Freight examples are scenery, not tracked dairy. */
export function pallet(p: Part, x: number, y: number, z: number) {
  for (let i = -1; i <= 1; i++) {
    p.box(0x9b683c, x + i * 0.486, y + 0.013, z, 0.156, 0.026, 0.9)
    for (let j = -1; j <= 1; j++) p.box(0xb58656, x + i * 0.486, y + 0.064, z + j * 0.363, 0.142, 0.076, 0.15)
    p.box(0xd8aa70, x, y + 0.108, z + i * 0.381, 1.13, 0.019, 0.135)
  }
  for (let i = 0; i < 7; i++) p.box(i % 2 ? 0xdba469 : 0xeabc83, x + (i - 3) * 0.164, y + 0.129, z, 0.142, 0.023, 0.9)
}

export function cartonCase(p: Part, x: number, y: number, z: number, tint: number, narrow = false) {
  const w = narrow ? 0.407 : 0.505,
    d = narrow ? 0.489 : 0.412
  p.box(tint, x, y + 0.174, z, w, 0.348, d)
  p.box(0xc09059, x, y + 0.348, z, 0.059, 0.002, d)
  p.box(0xad7b47, x, y + 0.305, z + d / 2, 0.059, 0.082, 0.003)
  p.box(0xad7a4e, x, y + 0.346, z, 0.003, 0.007, d)
  p.tag(narrow ? 'barcode' : 'carton', x - 0.047, y + 0.166, z + d / 2 + 0.002, 0.207, 0.094)
  for (const s of signs) p.box(0x9b633c, x + s * (w * 0.5 - 0.021), y + 0.04, z + d / 2 + 0.002, 0.013, 0.038, 0.004)
}

export function dryStore(shop: Shop, parent: THREE.Group) {
  const racks = shop.part()
  const red = 0xe67c45,
    post = 0x305d72
  for (const x of [3.94, 6.37, 8.8, 11.23]) {
    for (const z of [-11.968, -10.81]) {
      racks.steel.box(post, x, 1.36, z, 0.094, 2.72, 0.094)
      racks.box(0xffb03f, x, 0.196, z, 0.124, 0.392, 0.123)
      racks.steel.box(0x80a9b4, x, 0.04, z, 0.17, 0.08, 0.178)
    }
    for (let i = 0; i < 3; i++) {
      racks.rod(post, [x, 0.2 + i * 0.81, -11.94], [x, 0.98 + i * 0.81, -10.824], 0.054)
      racks.rod(post, [x, 0.98 + i * 0.81, -11.94], [x, 0.2 + i * 0.81, -10.824], 0.054)
    }
  }
  const loads: Point[] = []
  for (let row = 0; row < 3; row++) {
    const y = 0.148 + row * 0.872
    racks.steel.box(0x85929a, 7.585, y - 0.048, -11.385, 7.3, 0.096, 1.16)
    racks.box(red, 7.585, y - 0.06, -10.793, 7.3, 0.12, 0.058)
    racks.box(0xffbe8d, 7.585, y - 0.01, -10.759, 7.3, 0.015, 0.013)
    for (let i = 0; i < 6; i++) {
      const x = 4.5475 + i * 1.215
      racks.tag('barcode', x, y - 0.054, -10.761, 0.235, 0.075)
      if ((i === 0 && row === 2) || (i === 4 && row === 1)) continue
      loads.push([x, y, -11.338])
    }
  }
  // Leave a continuous aisle in front of the rack.
  for (const x of [4.46, 5.71, 7.01, 10.87, 12.16]) loads.push([x, 0.007, -7.78])
  racks.mount(parent)
  const wooden = shop.part()
  pallet(wooden, 0, 0, 0)
  wooden.repeat(parent, loads)
  const containers = [0xd8a56c, 0xe8bd83, 0xc58c56].map((tint) => {
    const c = shop.part()
    cartonCase(c, 0, 0, 0, tint)
    return c
  })
  for (let i = 0; i < containers.length; i++) {
    const positions: Point[] = []
    loads.forEach(([x, y, z], k) => {
      for (let row = 0; row < 2; row++)
        for (const a of signs)
          for (const b of signs) {
            if ((k + row + (a === 1 ? 0 : 1)) % 3 !== i || (k % 4 === 3 && row === 1 && b === 1)) continue
            positions.push([x + a * 0.257, y + 0.142 + row * 0.351, z + b * 0.213])
          }
    })
    containers[i].repeat(parent, positions, true)
  }
  const loose = shop.part()
  pallet(loose, 12.32, 0, -11.457)
  for (const x of [12.06, 12.58]) {
    for (let n = 0; n < 4; n++)
      for (const z of [-11.68, -11.254]) {
        cartonCase(loose, x, 0.142 + n * 0.351, z, 0xc58f55)
      }
  }
  loose.mount(parent)
}
