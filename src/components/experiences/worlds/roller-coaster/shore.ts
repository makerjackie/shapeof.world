import * as T from 'three'
import { Batch, brass, bulb, cream, enamel, finish, iron, ivory, mixColor, oxblood, pine, seed, TAU, white, type Point } from './geometry'
import { Lamps } from './light'
import { mix, smooth } from './model'
import { SEA } from './sunset'

const dune = finish(0x798638, 0.78, 0, 4),
  stone = finish(0xb59276, 0.91, 0, 8),
  rock = finish(0x776461, 0.84, 0, 8)
const grass = finish(0x9fa94e, 0.8, 0, 4),
  rush = finish(0xcbad62, 0.83, 0, 4),
  leaves = finish(0x445f33, 0.74, 0, 4)
const dark = finish(0x473736, 0.76, 0, 1),
  roofs = finish(0x9b412a, 0.49),
  sail = finish(0xffdb9b, 0.64)
const near = (x: number) => 12 + 3.35 * Math.sin(0.097 * x + 0.38) + 1.26 * Math.sin(0.337 * x + 0.125) + 6 * smooth((x - 129) / 11)
const far = (x: number) => -14 - 3.34 * Math.sin(0.072 * x + 0.57) - 2.05 * Math.cos(0.227 * x)

/** An eroded headland. Each face has its own fault lines and strip of pale surf. */
function headland() {
  const b = new Batch(),
    rand = seed(128)
  const count = 490,
    xAt = (i: number) => mix(-110, 269, i / count)
  const rim: Point[][] = [[], []]
  b.grid(
    count + 1,
    12,
    (i, j) => {
      const x = xAt(i),
        z = mix(far(x), near(x), j / 11)
      const y =
        Math.min(0.69, Math.max(0, Math.abs(z) - 4) * 0.155) * (0.6 * Math.sin(0.25 * x) + 0.66 * Math.cos(0.73 * z) + 0.35 * rand())
      const p: Point = [x, y - 0.046, z]
      if (!j || j === 11) rim[j ? 1 : 0].push(p)
      b.point(p, mixColor(dune, grass, rand()), Math.abs(z) < 3 ? 0.61 : 1)
    },
    false,
  )
  for (const side of [-1, 1]) {
    const edge = (x: number) => (side < 0 ? far(x) : near(x))
    const layers = [
      [0, 0],
      [0.22, -0.071],
      [0.53, -0.46],
      [1.36, -1.23],
      [1.55, -2.48],
      [1.48, -3.12],
      [2.02, -4.97],
      [2.16, -5.48],
      [2.23, -7.8],
      [2.14, -9.06],
      [3.55, -13.1],
      [4.76, -15.2],
      [5.4, -17.26],
      [8.23, -20.5],
    ]
    const cuts = Array.from({ length: count + 1 }, () => rand() ** 2)
    const fracture = seed(side === 1 ? 139 : 547)
    b.grid(
      count + 1,
      layers.length,
      (i, j) => {
        const [d, h] = layers[j],
          x = xAt(i),
          v = cuts[i]
        const top = rim[side === 1 ? 1 : 0][i]
        if (!j) {
          b.point(top, dune)
          return
        }
        const bank = 1.31 * Math.sin(0.62 * x - 0.081 * h) + 0.84 * Math.sin(1.86 * x + 0.16 * h)
        const z = edge(x) + side * (d + (0.23 + v * 1.22) * Math.min(1, d * 0.56) + bank * Math.min(1, d * 0.33))
        const y = h + top[1] * (1 - smooth(-h / 4)) + (0.52 * Math.sin(0.37 * x) + 0.71 * rand()) * Math.min(1, -h * 0.32)
        b.point(
          [x + 0.056 * d * Math.cos(x * 0.22), y, z],
          j < 2 ? dune : mixColor(rock, stone, v * 0.38 + 0.58 * rand()),
          0.66 + 0.34 * rand(),
        )
      },
      false,
    )
    // Tall, windblown seed heads and low masses of scrub along the rim.
    for (let i = 0; i < 2100; i++) {
      const x = mix(-61, 240, rand()),
        z = edge(x) - side * rand() * 2.6
      const h = 0.16 + rand() ** 2 * 0.53
      for (let k = 0; k < 3; k++) {
        const x0 = x + rand() * 0.17,
          z0 = z + rand() * 0.32,
          id = b.length
        const top = rand() > 0.58 ? rush : grass
        b.point([x0 - 0.05, 0.022, z0], dune, 0.46)
        b.point([x0 + 0.055, 0.016, z0], dune, 0.49)
        b.point([x0 + h * (rand() - 0.31), h * (0.49 + rand()), z0 + rand() * 0.16], top, 1.5)
        b.tri(id, id + 1, id + 2)
      }
    }
    for (let j = 0; j < 226; j++) {
      const x = mix(-66, 241, rand()),
        z = edge(x) - side * rand() * 2.76
      const r = 0.36 + rand() ** 2 * 1.08
      const scrub = mixColor(leaves, dune, rand() * 0.64)
      const crown = 0.11 + r * 0.63
      b.grid(4, 8, (a, k) => {
        const h = a / 3,
          t = (TAU * k) / 8,
          w = (1 - h * h) * (0.61 + 0.61 * rand()) * r
        b.point(
          [x + Math.sin(t) * w + 0.31 * h, crown * h - 0.11 + rand() * 0.23, z + Math.cos(t) * w * 0.76],
          mixColor(scrub, grass, rand() * 0.33),
          0.51 + 0.51 * h,
        )
      })
      if (j % 4 === 0) {
        const ledge = edge(x) + side * (6 + rand() * 8)
        // Fractured talus, with a sloping bedding plane shared by the shards in each fan.
        const pitch = fracture() * 0.54 - 0.29
        for (let slab = 0; slab < 4; slab++) {
          const w = r * (slab ? 0.31 + fracture() * 0.91 : 2.13)
          const u = x + (slab ? (fracture() - 0.5) * 6.1 : 0)
          const v = ledge + (slab ? (fracture() - 0.5) * 4 : 0)
          const h = w * (0.28 + 0.54 * fracture())
          const a = fracture() * TAU
          const low: Point[] = [],
            cap: Point[] = []
          for (let k = 0; k < 5; k++) {
            const t = a + ((k + fracture() * 0.47) * TAU) / 5
            const dx = Math.cos(t) * w,
              dz = Math.sin(t) * w * 0.74
            low.push([u + dx, SEA - 0.4, v + dz])
            cap.push([u + 0.72 * dx + w * 0.26, SEA + h + pitch * dx + 0.22 * dz, v + 0.64 * dz])
          }
          for (let k = 0; k < 5; k++) {
            const l = (k + 1) % 5,
              first = b.length
            const f = mixColor(rock, stone, fracture() * 0.63)
            for (const point of [low[k], low[l], cap[l], cap[k]]) b.point(point, f, point[1] > SEA ? 0.83 : 0.34)
            b.quad(first, first + 1, first + 2, first + 3)
          }
          const first = b.length
          for (const p of cap) b.point(p, stone, 0.67)
          for (let k = 1; k <= 3; k++) b.tri(first, first + k, first + k + 1)
        }
      }
    }
  }
  return b
}

export function pier(x: number, z: number, mat: T.Material, glow: T.ShaderMaterial) {
  const b = new Batch(),
    lamps = new Lamps(),
    rand = seed(774),
    group = new T.Group()
  const level = SEA + 6
  b.box([0, level, 0], [138, 1.75, 25], dark)
  for (let row = 0; row < 2; row++)
    for (let i = 0; i <= 42; i++) {
      const a = 3.19 * (i - 21),
        z0 = row ? 10 : -10
      b.rod([a, SEA - 1, z0], [a, level, z0], 0.38, dark, 6)
      if (i < 42) b.beam([a, SEA + 0.04, z0], [a + 3.19, level, z0], 0.206, 0.224, dark)
      if (!row) continue
      b.rod([a, level, 12], [a, level + 2.2, 12], 0.068, ivory, 5)
      lamps.add([a, level + 2.26, 12], 5.7)
    }
  b.beam([-68, level + 1.91, 12], [68, level + 1.91, 12], 0.13, 0.12, ivory)
  for (let i = 0; i < 17; i++) {
    const a = (i - 8) * 7.9,
      h = level + 2.88 + rand() * 3.14
    if (i === 6 || i === 9 || i === 13 || i === 1) continue
    if (i === 2 || i === 12) {
      const n = 16
      for (let k = 0; k < n; k++) {
        const tip = b.length,
          angle = (k * TAU) / n
        const edge = (t: number): Point => [a + 6 * Math.sin(t), h - 0.36, 4 + 6 * Math.cos(t)]
        const paint = k % 2 ? ivory : roofs
        b.point([a, h + 6.2, 4], paint)
        b.point(edge(angle), paint)
        b.point(edge(angle + TAU / n), paint)
        b.tri(tip, tip + 1, tip + 2)
        const e = edge(angle)
        lamps.add(e, 3.32)
        if (k % 2 === 0) b.rod([e[0], level, e[2]], e, 0.156, ivory, 6)
      }
      b.rod([a, level, 4], [a, h + 7.2, 4], 0.33, brass, 7)
      continue
    }
    b.box([a, (h + level) / 2, 4], [7.5, h - level, 7.3], i % 3 === 0 ? oxblood : cream)
    for (const side of [-1, 1]) b.beam([a + side * 4.1, h, 4], [a, h + 2.38, 4], 0.493, 8.55, i % 2 === 0 ? roofs : dark)
    for (let k = 0; k < 5; k++) {
      b.box([a - 2.85 + k * 1.44, level + 2.42, 7.7], [0.752, 1.39, 0.08], bulb)
      if (k % 2) lamps.add([a - 2.85 + k * 1.44, level + 2.88, 7.91], 4.5)
    }
    if (i % 3 === 0) {
      b.rod([a, h, 4], [a, h + 5.55, 4], 0.081, iron, 5)
      const k = b.length
      b.point([a, h + 5.55, 4], enamel)
      b.point([a, h + 4.2, 4], enamel)
      b.point([a + 3.4, h + 5.2, 4], enamel)
      b.tri(k, k + 1, k + 2)
    }
  }
  const wheel = new Batch(),
    wheelLights = new Lamps(),
    r = 19.4,
    center = level + 24.85
  for (const dir of [-1, 1]) {
    for (const sign of [-1, 1]) {
      b.rod([sign * 8.7, level, dir * 4.31], [0, center, dir * 1.83], 0.36, ivory, 9)
    }
    for (const radius of [r - 1.3, r]) {
      wheel.tube(
        Array.from({ length: 96 }, (_, i) => [radius * Math.cos((TAU * i) / 96), radius * Math.sin((TAU * i) / 96), dir * 1.05] as Point),
        0.145,
        ivory,
        6,
        true,
      )
    }
    wheel.rod([0, 0, 0], [0, 0, dir * 2.1], 1.77, oxblood, 18, true)
  }
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * TAU,
      xv = r * Math.cos(a),
      yv = r * Math.sin(a)
    wheel.rod([0, 0, 0.97], [xv, yv, 0.97], 0.071, white, 5)
    wheel.rod([0, 0, -0.97], [xv, yv, -0.97], 0.086, white, 5)
    wheel.rod([xv, yv, -1.21], [xv, yv, 1.21], 0.128, iron, 5)
    wheel.ball([xv, yv, 0], [1.24, 1.06, 1.23], i % 3 ? enamel : brass, 8, 4)
    wheelLights.add([xv, yv, 1.36], 7.63)
    for (let j = 2; j <= 6; j++) wheelLights.add([(xv * j) / 7, (yv * j) / 7, 1.09], 2.37)
    for (let j = 1; j < 4; j++) wheelLights.add([r * Math.cos(a + (j * TAU) / 96), r * Math.sin(a + (j * TAU) / 96), 1.15], 4.1)
  }
  const disc = new T.Mesh(wheel.build(), mat)
  disc.add(wheelLights.build(glow))
  disc.position.y = center
  group.add(new T.Mesh(b.build(), mat), lamps.build(glow), disc)
  group.position.set(x, 0, z)
  group.rotation.y = 0.33
  group.traverse((o) => o.layers.set(1))
  return { group, disc }
}

function boats(b: Batch) {
  for (const [x, z, w] of [
    [-109, -115, 2.01],
    [-101, -112, 3.08],
    [-73, -311, 5.16],
    [-9, -189, 2.99],
    [106, -229, 3.38],
    [273, -286, 4.11],
    [352, -180, 4.82],
  ]) {
    const h = SEA + 0.38
    b.ball([x, h, z], [w, 0.56, w * 0.3], dark, 10, 4)
    b.rod([x, h, z], [x, h + 2.45 * w, z], 0.053, iron, 5)
    for (const sign of [-1, 1]) {
      const k = b.length
      b.point([x + 0.077 * sign, h + (sign > 0 ? 2.28 : 1.93) * w, z], ivory)
      b.point([x + w * sign * 0.12, h + 1.6, z], cream)
      b.point([x + w * sign * (sign > 0 ? 0.86 : 0.58), h + 1.45, z + 0.5], sail)
      b.tri(k, k + 1, k + 2)
    }
  }
}

function gullGeometry() {
  const b = new Batch()
  const feather = finish(0x51454a, 0.65),
    tip = finish(0x332a2c, 0.59)
  b.ball([0, 0, 0], [0.29, 0.067, 0.071], feather, 8, 4)
  for (const s of [-1, 1]) {
    const pieces = [
      [0, 0.0, 0.082, -0.139],
      [0.205, 0.132, 0.146, -0.098],
      [0.33, 0.159, 0.16, -0.041],
      [0.563, 0.082, 0.024, -0.129],
      [0.785, -0.063, -0.209, -0.224],
    ]
    b.grid(
      pieces.length,
      3,
      (i, j) => {
        const [u, h, x0, x1] = pieces[i]
        b.point([mix(x0, x1, j / 2), h + (j === 1 ? 0.029 : 0), s * u], i === pieces.length - 1 ? tip : feather)
      },
      false,
    )
  }
  return b.build()
}

/** Banners on masts at the crest, animated by bending the cloth between its seams. */
export function pennant(mat: T.Material, size = 1) {
  const cloth = new Batch(),
    b = new Batch(),
    n = 22
  b.rod([0, 0, 0], [0, 3.9, 0], 0.04, cream, 8)
  b.lathe(
    [0, 3.88, 0],
    [0, 1, 0],
    [
      [0, 0.067],
      [0.061, 0.116],
      [0.15, 0.061],
      [0.317, 0],
    ],
    brass,
    9,
  )
  cloth.grid(
    n + 1,
    3,
    (i, j) => {
      const u = i / n
      cloth.point([u * 2.51, 3.43 + (j - 1) * 0.459 * (1 - u), 0], i === 0 || i === 1 ? cream : enamel)
    },
    false,
  )
  const mast = new T.Mesh(b.build(), mat),
    flag = new T.Mesh(cloth.build(), mat)
  flag.layers.set(1)
  mast.scale.setScalar(size)
  mast.add(flag)
  const pos = flag.geometry.getAttribute('position')
  return {
    mast,
    wave(t: number) {
      for (let i = 0; i <= n; i++)
        for (let j = 0; j < 3; j++) {
          const u = i / n,
            phase = u * 8.4 - 5.67 * t
          pos.setZ(i * 3 + j, 0.337 * u * (Math.sin(phase) + 0.32 * Math.sin(phase * 2.14)))
          pos.setY(i * 3 + j, 3.43 + (j - 1) * 0.459 * (1 - u) + 0.16 * Math.sin(phase * 0.68) * u)
        }
      pos.needsUpdate = true
      flag.geometry.computeVertexNormals()
    },
  }
}

export function shoreline(mat: T.Material, glow: T.ShaderMaterial) {
  const group = new T.Group(),
    b = new Batch(),
    dock = pier(-197, -140, mat, glow)
  dock.group.scale.setScalar(0.53)
  dock.group.rotation.y = 0.726
  dock.group.position.y = SEA * (1 - 0.53)
  boats(b)
  const birds = new T.InstancedMesh(gullGeometry(), mat, 6),
    m = new T.Matrix4()
  birds.frustumCulled = false
  birds.layers.set(1)
  // The boats extend hundreds of metres offshore. Keep them out of the
  // headland's bounds so a close view can omit the entire cliff mesh.
  const land = new T.Mesh(headland().build(), mat)
  const sails = new T.Mesh(b.build(), mat)
  sails.layers.set(1)
  land.layers.set(1)
  group.add(land, sails, dock.group, birds)
  return {
    group,
    land,
    move(t: number) {
      dock.disc.rotation.z = -0.029 * t
      for (let i = 0; i < 6; i++) {
        const a = t * 0.103 + i * 0.174
        const x = 18 * Math.sin(a) - 69 + i * 0.856,
          y = 34.7 + Math.sin(1.51 * i) * 1.69 + 2.12 * Math.cos(a - 0.121 * i),
          z = -38 - 9 * Math.cos(a)
        m.makeRotationFromEuler(new T.Euler(0.32 + 0.46 * Math.cos(a + i), -0.49 * a - 0.63, 0.056 * Math.cos(a + i))).setPosition(x, y, z)
        birds.setMatrixAt(i, m)
      }
      birds.instanceMatrix.needsUpdate = true
    },
  }
}
