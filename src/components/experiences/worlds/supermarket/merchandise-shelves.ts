import * as THREE from 'three'
import type { Atlas } from './merchandise-atlas'
import { laneX } from './merchandise-milk'
import { Batch, named, plain, randomStream, white, type Point } from './merchandise-geometry'

const pine = '#145b50',
  enamel = '#f6f1e5',
  liner = '#76939b',
  dark = '#24464b',
  steel = '#adc3c6'
const pi = Math.PI

/** Spare packets sit slightly behind the facings. The front geometry keeps
 * its different silhouettes, even from the open top of the cutaway. */
function pack(b: Batch, a: Atlas, family: number, k: number, w: number, h: number, d: number, fine = false) {
  const { tint, uv } = a.label[family][k]
  const r = w / 2,
    f = d / 2
  switch (family) {
    case 0:
    case 4: {
      b.box(0, h / 2, 0, w, h, d, tint, plain, 0.7, 1, false)
      b.face(0, h / 2, f + 0.0005, w, h, uv, white, 0.88, 1)
      b.box(0, h + 0.0007, 0, w * 0.88, 0.0014, d * 0.14, enamel, plain, 0.77, 0.86, false)
      break
    }
    case 2:
    case 7: {
      // Crimped flexible packets with a bulging centre and inset gussets.
      const hi = h * 0.81,
        lo = h * 0.12
      const front = (s: number): [Point, Point, Point, Point] => [
        [-r * s, lo, f * s],
        [r * s, lo, f * s],
        [r * s, hi, f * s],
        [-r * s, hi, f * s],
      ]
      for (const s of [-1, 1]) {
        const [bl, br, tr, tl] = front(s)
        b.quad(bl, br, tr, tl, s === 1 ? white : tint, s === 1 ? uv : plain, 0.8, 1)
        b.quad([-r * s * 0.94, 0, f * 0.62 * s], [r * s * 0.94, 0, f * 0.62 * s], br, bl, tint, plain, 0.55, 0.9)
        b.quad(tl, tr, [r * s * 0.89, h, 0.004 * s], [-r * s * 0.89, h, 0.004 * s], tint, plain, 0.95, 1)
        b.quad(br, [r * s, lo, -f * s], [r * s, hi, -f * s], tr, tint, plain, 0.64, 0.81)
        b.tri(tr, [r * s, hi, -f * s], [r * s * 0.89, h, 0], tint, plain, 0.75)
      }
      b.box(0, h * 0.982, 0, w * 0.956, h * 0.035, 0.009, tint, plain, 0.51, 0.98, false)
      b.face(0, h * 0.973, 0.005, w * 0.948, 0.0021, plain, k % 2 ? '#e7c27c' : '#ddd2b0')
      break
    }
    case 3: {
      b.turned(
        10,
        [
          [0, r, r, 0, 0, 0.59],
          [h * 0.933, r, r],
          [h, r * 0.88, r * 0.88],
        ],
        tint,
        uv,
        0,
        false,
      )
      b.turned(
        10,
        [
          [h, r * 0.91, r * 0.91],
          [h + 0.004, r * 0.91, r * 0.91],
        ],
        steel,
        undefined,
        0,
        true,
        true,
        a.lid,
      )
      break
    }
    case 6: {
      b.box(0, h * 0.406, 0, w, 0.812 * h, d, '#eee9dd', plain, 0.7, 1, false)
      b.face(0, h * 0.42, f + 0.0005, w * 0.95, h * 0.72, uv, white, 0.82, 1)
      b.box(-r * 0.44, 0.906 * h, 0, w * 0.36, h * 0.186, d * 0.66, tint)
      b.box(r * 0.39, h * 0.857, 0, w * 0.31, h * 0.09, d * 0.45, '#deddd4')
      break
    }
    case 8: {
      b.turned(
        fine ? 10 : 8,
        [
          [0, r * 0.78, r * 0.78, 0, 0, 0.71],
          [h * 0.94, r * 0.958, r * 0.958],
        ],
        enamel,
        uv,
        0,
        false,
      )
      b.turned(
        fine ? 10 : 8,
        [
          [h * 0.94, r, r],
          [h, r, r],
        ],
        tint,
        undefined,
        0,
        true,
        true,
        a.cup,
      )
      break
    }
    default: {
      const n = fine ? 10 : 6,
        shoulder = family === 5 ? 0.46 : k % 2 ? 0.5 : 0.6
      const body = family === 9 ? '#fbf4e1' : tint
      b.turned(
        n,
        [
          [0, r * 0.94, r * 0.94, 0, 0, 0.69],
          [h * 0.68, r, r],
          [h * 0.815, r * shoulder, r * shoulder],
          [h * 0.88, r * shoulder, r * shoulder],
        ],
        body,
        uv,
        0,
        false,
      )
      const cap = r * (shoulder + 0.074)
      b.turned(
        n,
        [
          [h * 0.88, cap, cap],
          [h, cap, cap],
        ],
        family === 9 ? tint : k % 3 === 0 ? redCap : enamel,
      )
    }
  }
}
const redCap = '#d2371c'

function repeated(
  parent: THREE.Group,
  batch: Batch,
  mat: THREE.Material,
  matrices: THREE.Matrix4[],
  name: string,
  cast: boolean,
) {
  const inst = new THREE.InstancedMesh(batch.geometry(), mat, matrices.length)
  inst.name = name
  inst.castShadow = cast
  inst.receiveShadow = true
  matrices.forEach((matrix, i) => inst.setMatrixAt(i, matrix))
  inst.computeBoundingSphere()
  parent.add(inst)
}

function rail(b: Batch, x: number, y: number, z: number, length: number, tint: string, thick = 0.031) {
  b.box(x, y - thick / 2, z, length, thick, 0.026, tint)
  b.box(x, y - 0.003, z + 0.013, length, 0.005, 0.006, enamel)
  b.box(x, y - thick + 0.002, z + 0.013, length, 0.004, 0.006, steel)
}

function section(
  b: Batch,
  a: Atlas,
  family: number,
  rng: () => number,
  span: number,
  bay: number,
  y: number,
  depth: number,
  end: boolean,
) {
  const count = [4, 6, 5, 6, 5, 6, 4, 5][family] + Number(end)
  const stride = span / count
  const w = stride * (family === 2 ? 0.88 : 0.91)
  const h =
    [0.254, 0.249, 0.253, 0.239, 0.235, 0.248, 0.252, 0.233][family] *
    (0.93 + 0.08 * rng()) *
    (end && y > 1.1 ? 0.84 : 1)
  const d = Math.min(end ? 0.123 : 0.176, Math.max(w * 0.65, 0.115))
  const bare = rng() > 0.62 ? Math.floor(rng() * count) : -1
  const split = end || bay % 3 !== 1
  const lengths = count === 7 ? [2, 3, 2] : split ? [Math.ceil(count / 2), Math.floor(count / 2)] : [count]
  const flavors: number[] = []
  const heights: number[] = []
  let first = 0
  for (let group = 0; group < lengths.length; group++) {
    const length = lengths[group]
    const k = (bay + group * (1 + (family % 2))) % 6
    const tag = a.tags[family][(group + bay) % 3 === 0 ? 1 : 0]
    b.face((first + length / 2) * stride - span / 2, y - 0.017, depth + 0.001, 0.113, 0.025, tag)
    for (let n = 0; n < length; n++) {
      const i = first + n,
        x = (i + 0.5) * stride - span / 2
      const offset = i === bare ? 0.082 : rng() * 0.013
      const height = h * (0.9 + ((k * 5) % 6) * 0.026 + rng() * 0.018)
      const width = w * (family === 3 && k % 2 ? 0.903 : 1)
      flavors.push(k)
      heights.push(height)
      b.place(x, y, depth - 0.023 - w * 0.52 - offset, (rng() - 0.5) * 0.184, () => {
        pack(b, a, family, k, width, height, d)
      })
    }
    first += length
  }
  // Back stock is partly hidden from the floor, but visible from above.
  if (!end) {
    for (let i = 0; i < count; i++) {
      const x = (i + 0.5) * stride - span / 2
      const { tint, uv } = a.label[family][flavors[i]]
      const dy = heights[i] * (0.91 + 0.074 * rng())
      const shallow = family === 1 || family === 5 || family === 3
      const rear = depth * 0.288
      if (shallow) {
        const r = w * 0.5,
          neck = w * 0.24
        b.place(x, y, rear, 0, () => {
          if (family === 3) {
            b.turned(
              6,
              [
                [0, r, r],
                [dy, r, r],
              ],
              tint,
              uv,
              0,
              true,
              true,
              a.lid,
            )
          } else {
            b.turned(
              6,
              [
                [0, r, r],
                [dy * 0.73, r, r],
                [dy * 0.91, neck, neck],
              ],
              tint,
              uv,
              0,
              false,
              false,
            )
            b.turned(
              6,
              [
                [dy * 0.91, neck, neck],
                [dy, neck, neck],
              ],
              enamel,
              undefined,
              0,
              true,
              false,
            )
          }
        })
      } else {
        b.box(x, y + dy / 2, rear, w * 0.997, dy, depth * 0.389, tint, plain, 0.63, 0.92, false)
        b.face(x, y + dy / 2, rear + depth * 0.195, w * 0.997, dy, uv, white, 0.7, 0.95)
      }
    }
  }
}

export function makeDry(a: Atlas, material: THREE.Material, family: number) {
  const root = named('Gondola · ' + (family + 1))
  const base = new Batch(),
    side = new Batch()
  const rng = randomStream(2436 + family * 17)
  const levels = [0.186, 0.511, 0.836, 1.161]
  base.box(0, 0.073, 0, 3.644, 0.146, 0.934, dark)
  base.box(0, 0.149, 0, 3.77, 0.042, 1.038, enamel)
  base.box(0, 0.836, 0, 3.154, 1.36, 0.058, liner)
  for (const x of [-1.55, 0, 1.55]) base.box(x, 0.841, 0, 0.063, 1.39, 0.09, steel)
  base.box(0, 1.524, 0, 3.148, 0.046, 0.09, pine)
  base.box(0, 1.471, 0, 3.146, 0.061, 0.072, enamel, a.wood)
  for (let level = 0; level < 4; level++) {
    const y = levels[level]
    side.box(0, y - 0.014, 0.252, 3.104, 0.028, 0.493, enamel)
    rail(side, 0, y, 0.51, 3.106, pine)
    for (let bay = 0; bay < 4; bay++) {
      const colorway = (family + bay * 2 + level * 3 + Math.floor(rng() * 1.5)) % 6
      side.place((bay - 1.5) * 0.77, 0, 0, 0, () => {
        section(side, a, family, rng, 0.767, colorway, y, 0.527, false)
      })
    }
  }
  // A short endcap is turned through 90°, stocked to the aisle edge.
  side.place(1.55, 0, 0, pi / 2, () => {
    side.box(0, 0.839, 0, 1.035, 1.384, 0.039, pine)
    side.box(0, 1.465, 0.164, 1.052, 0.165, 0.05, pine)
    side.face(0, 1.465, 0.19, 1.049, 0.161, a.header[family])
    for (const x of [-0.503, 0.503]) {
      side.box(x, 0.834, 0.095, 0.035, 1.355, 0.19, enamel, a.wood)
      side.box(x, 0.834, 0.191, 0.035, 1.355, 0.009, pine)
    }
    for (let k = 0; k < 4; k++) {
      const y = levels[k]
      side.box(0, y - 0.014, 0.166, 1.039, 0.028, 0.318, enamel)
      rail(side, 0, y, 0.332, 1.044, pine)
      section(side, a, family, rng, 0.934, (family * 3 + 5 * k) % 6, y, 0.349, true)
    }
  })
  base.add(root, material)
  repeated(
    root,
    side,
    material,
    [new THREE.Matrix4(), new THREE.Matrix4().makeRotationY(pi)],
    'Aisle facings and endcaps',
    true,
  )
  return root
}

function chillerCase(a: Atlas, root: THREE.Group, material: THREE.Material) {
  const body = new Batch(),
    trim = new Batch(),
    glow = new Batch()
  body.box(0, 0.079, -0.015, 4.71, 0.158, 0.963, '#183840')
  body.box(0, 0.196, -0.005, 4.79, 0.194, 1.021, steel)
  body.box(0, 1.197, -0.459, 4.788, 1.94, 0.131, liner)
  body.box(0, 2.077, -0.002, 4.792, 0.222, 1.041, pine)
  body.box(0, 2.174, -0.001, 4.8, 0.051, 1.045, steel)
  // Ventilation and cold air return grille, drawn with a shared fascia.
  trim.box(0, 0.162, 0.505, 4.78, 0.122, 0.021, dark)
  for (let i = 0; i < 5; i++) trim.box(0, 0.11 + i * 0.025, 0.519, 4.78, 0.008, 0.01, steel)
  for (let i = -11; i <= 11; i++) trim.box(i * 0.21, 0.164, 0.519, 0.014, 0.12, 0.012, steel)
  trim.box(0, 0.255, 0.508, 4.795, 0.058, 0.027, pine)
  for (const s of [-1, 1]) {
    const x = 2.342 * s
    body.box(x, 1.14, -0.004, 0.115, 1.98, 1.042, enamel)
    trim.box(x, 1.107, 0.505, 0.107, 1.813, 0.03, pine)
    trim.box(x - s * 0.042, 1.104, 0.513, 0.016, 1.794, 0.021, steel)
    glow.box(x - s * 0.061, 1.105, 0.451, 0.012, 1.623, 0.016, '#c6f7ff')
  }
  trim.box(0, 2.068, 0.499, 4.787, 0.184, 0.041, '#13496a')
  trim.face(0, 2.068, 0.521, 2.083, 0.18, a.fridge)
  trim.box(1.961, 2.068, 0.518, 0.4, 0.124, 0.012, steel)
  trim.face(1.961, 2.068, 0.525, 0.387, 0.111, a.gauge)
  trim.box(0, 1.969, 0.489, 4.62, 0.012, 0.047, enamel)
  glow.box(0, 1.961, 0.465, 4.58, 0.006, 0.045, '#eafeff')
  body.add(root, material)
  trim.add(root, material, false, false)
  return glow
}

function coolerLabels(b: Batch, a: Atlas, from: number, to: number, y: number, family: number, n: number) {
  for (let j = 0; j < n; j++) {
    const x = from + ((j + 0.5) * (to - from)) / n
    b.face(x, y - 0.023, 0.502, 0.142, 0.041, a.tags[family][j % 2])
  }
}

function coldLine(
  b: Batch,
  a: Atlas,
  y: number,
  left: number,
  right: number,
  count: number,
  family: number,
  k: number,
  h: number,
) {
  const step = (right - left) / count
  for (let i = 0; i < count; i++) {
    const flavor = (Math.floor(i / 3.25) + k) % 6
    const z = 0.376 + Math.sin(i * 2.93) * 0.006
    const height = h * (0.958 + 0.014 * Math.sin(i * 0.7) + 0.022 * (flavor % 4))
    const x = left + step * (i + 0.5)
    b.place(x, y, z, 0.12 * Math.sin(i * 1.73), () => {
      pack(b, a, family, flavor, step * 0.91, height, step * 0.86, true)
    })
    if (family === 8) {
      b.place(x, y + height, z, 0.14 * Math.cos(i * 0.62), () => {
        pack(b, a, family, flavor, step * 0.895, height, step * 0.85, true)
      })
    }
  }
}

export function makeDairy(a: Atlas, material: THREE.Material, stock: THREE.InstancedMesh) {
  const root = named('Chiller · fresh dairy')
  const glow = chillerCase(a, root, material)
  const shelves = new Batch(),
    goods = new Batch()
  const heights = [0.306, 0.679, 1.05, 1.417, 1.753]
  const families = [9, 8, 9, 8, 9]
  for (let j = 0; j < heights.length; j++) {
    const y = heights[j],
      top = j < 4 ? heights[j + 1] - 0.05 : 1.96
    const family = families[j]
    shelves.box(0, y - 0.02, 0.043, 4.594, 0.04, 0.885, '#c4d6de')
    for (let i = -2; i <= 2; i++) {
      shelves.face(i * 0.912, (top + y) / 2, -0.39, 0.91, top - y, a.rear)
    }
    rail(shelves, 0, y, 0.485, 4.594, '#254953', 0.048)
    if (j > 0) glow.box(0, y - 0.051, 0.441, 4.55, 0.005, 0.03, '#c2f5ff')
    if (j === 2) {
      // Eight spring lanes for the simulated SKU, three cartons deep.
      const edge = laneX(4.5),
        left = laneX(-3.5)
      shelves.box((edge + left) / 2, y + 0.053, 0.059, edge - left, 0.106, 0.018, '#7da3be')
      for (let lane = -3; lane <= 5; lane++) {
        shelves.box(laneX(lane - 0.5), y + 0.008, 0.264, 0.003, 0.016, 0.407, '#9ab9c4')
      }
      for (let lane = -3; lane <= 4; lane++) {
        shelves.box(laneX(lane), y + 0.0003, 0.264, 0.018, 0.0006, 0.406, '#b8cbd4')
      }
      coldLine(goods, a, y, -2.27, -0.396, 15, 9, 1, 0.235)
      coldLine(goods, a, y, edge + 0.013, 2.27, 15, 9, 2, 0.236)
      coolerLabels(shelves, a, -2.27, -0.396, y, 9, 4)
      coolerLabels(shelves, a, edge + 0.013, 2.27, y, 9, 4)
      shelves.box(0, y - 0.024, 0.501, 0.201, 0.048, 0.008, '#f38c34')
      shelves.face(0, y - 0.024, 0.506, 0.192, 0.044, a.milk)
    } else {
      const quantity = family === 8 ? 43 : 38
      const h = family === 8 ? 0.118 : j === 4 ? 0.168 : 0.234
      coldLine(goods, a, y, -2.267, 2.267, quantity, family, (j + 2) % 6, h)
      coolerLabels(shelves, a, -2.267, 2.267, y, family, 8)
    }
  }
  shelves.add(root, material, false, false)
  glow.add(root, new THREE.MeshBasicMaterial({ vertexColors: true }), false, false)
  repeated(
    root,
    goods,
    material,
    [new THREE.Matrix4(), new THREE.Matrix4().makeTranslation(0, 0, -0.137)],
    'Yogurts and chilled drinks',
    false,
  )
  root.add(stock)
  return root
}
