import * as T from 'three'
import { add, mul, Batch, SURFACE, tint, type V } from './mesh'
import { random } from './model'

/** A small transparent spray with ragged edges. Only the cut-out is shared,
 * not the colour, the normal or the shadow of each branch. */
export function leaves() {
  const rand = random(9918)
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')!
  for (let i = 0; i < 29; i++) {
    const angle = (i / 29) * Math.PI * 2
    const r = 28 + rand() * 65,
      x = 128 + Math.cos(angle) * r,
      y = 128 + Math.sin(angle) * r
    ctx.strokeStyle = '#635e57'
    ctx.lineWidth = 1.75
    ctx.beginPath()
    ctx.moveTo(128, 128)
    ctx.lineTo(x, y)
    ctx.stroke()
    for (let j = 0; j < 47; j++) {
      const f = rand() ** 0.46,
        b = (24 + rand() * 24) * rand() ** 0.6,
        a = rand() * 6.28
      const u = 128 + (x - 128) * f + Math.cos(a) * b,
        v = 128 + (y - 128) * f + Math.sin(a) * b
      const c = 80 + Math.floor(175 * rand())
      ctx.fillStyle = `rgb(${c},${c},${c})`
      ctx.beginPath()
      ctx.ellipse(u, v, 3 + rand() * 9, 1.8 + rand() * 3.2, angle + rand() * 2 - 1, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  const texture = new T.CanvasTexture(canvas)
  texture.anisotropy = 2
  return texture
}

type Rand = () => number
const bark = tint(0x493936)

function tuft(b: Batch, p: V, size: number, c: V, r: Rand, tall = 1) {
  const angle = r() * 6.28,
    [x, y, z] = p
  const u: V = [Math.cos(angle) * size, Math.sin(angle) * size * 0.27, (r() - 0.5) * size]
  const v: V = [-Math.sin(angle) * size, Math.cos(angle) * size * tall, (r() - 0.5) * size]
  const n = new T.Vector3(r() - 0.5, r() - 0.13, r() - 0.5).normalize().toArray()
  const corner = (a: number, d: number): V => [x + a * u[0] + d * v[0], y + a * u[1] + d * v[1], z + a * u[2] + d * v[2]]
  b.plane(corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1), c, SURFACE.leaf, n)
}

export function oldTree() {
  const b = new Batch(),
    r = random(62)
  // Old, forked trunk, partly visible through the foliage. The highest
  // branch is at the electrical tip (0,15,0) before scaling.
  let from: V = [0, 0, 0]
  for (let j = 0; j < 7; j++) {
    const to: V = [Math.sin(j * 0.72) * 0.27, j * 0.8 + 0.5, -j * 0.07]
    b.pole(from, to, j === 0 ? 0.87 : 0.58 - 0.045 * j, 0.54 - 0.045 * j, bark, SURFACE.wood, 9)
    from = to
    const a = (j * 6.28) / 7
    b.pole([0, 1.2, 0], [2.15 * Math.cos(a), -0.16, 2.15 * Math.sin(a)], 0.315, 0.084, bark)
  }
  function twig(p: V, head: V, len: number, rad: number, depth: number) {
    const d = new T.Vector3(...head).normalize().toArray()
    const q = add(p, mul(d, len))
    b.pole(p, q, rad, rad * 0.58, bark, SURFACE.wood, depth > 2 ? 6 : 3)
    if (depth <= 1) {
      const colour = tint(r() < 0.4 ? 0x6c743d : 0x51613c, 0.66 + r() * 0.44)
      for (let j = 0; j < 3; j++) {
        const u = 0.96 * (r() - 0.5),
          v = (r() - 0.5) * 0.8
        const top = Math.min(q[1] + v, 14.05 - Math.abs(q[0]) * 0.25)
        tuft(b, [q[0] + u, top, q[2] + (r() - 0.5) * 1.4], 0.34 + r() * 0.62, colour, r, 1.13)
      }
    }
    if (!depth) return
    const count = r() < 0.22 ? 3 : 2
    for (let k = 0; k < count; k++) {
      const a = r() * Math.PI * 2,
        shift = k ? 0.76 : 0.37
      const t = add(d, [Math.cos(a) * shift, 0.15 + (r() - 0.52) * 1.1, Math.sin(a) * shift])
      twig(q, t, len * (0.55 + r() * 0.31), rad * (0.43 + r() * 0.29), depth - 1)
    }
  }
  for (let j = 0; j < 15; j++) {
    const a = j * 2.4,
      y = 2.54 + j * 0.204,
      l = 2.03 + r() * 0.81
    twig([Math.sin((y - 0.5) * 0.9) * 0.27, y, -0.3], [Math.cos(a), 0.22 + r() * 0.61 + j * 0.045, Math.sin(a)], l, 0.25, 5)
  }
  b.pole(from, [-0.9, 10.9, 0], 0.235, 0.121, bark)
  b.pole([-0.9, 10.9, 0], [0, 15, 0], 0.12, 0.029, bark)
  for (let i = 0; i < 108; i++) {
    const u = (r() - 0.5) * 4.2
    tuft(b, [u, 13.98 - 0.47 * u * u - r() * 2.6, r() * 3 - 1.5], 0.43 + r() * 0.78, tint(0x667042), r)
  }
  return b.geometry()
}

export function poplar(b: Batch, x: number, z: number, h: number, r: Rand) {
  const bend = (r() - 0.4) * h * 0.09
  b.pole([x, 0, z], [x + bend, h, z], h * 0.015, 0.021, tint(0x908a76), SURFACE.wood, 7)
  const spread = 0.78 + r() * 0.54
  for (let j = 0; j < 72; j++) {
    const a = j * 2.4,
      f = j / 72,
      t = 0.15 + 0.82 * f
    const d = (1 - t ** 2.6) * h * (0.024 + r() * 0.087) * spread
    const p: V = [x + bend * t, t * h, z],
      q: V = [p[0] + d * Math.cos(a), p[1] + d * 1.47, z + d * Math.sin(a)]
    b.pole(p, q, 0.034, 0.011, bark, SURFACE.wood, 3)
    const width = h * (0.025 + r() * 0.047) * (1.28 - 0.48 * f) * spread
    const c = tint(0x445431, 0.74 + r() * 0.6)
    tuft(b, q, width, c, r, 1.26)
    tuft(b, add(q, [0.3 * r() - 0.15, 0.45, -0.1]), width * 0.82, c, r, 1.5)
    tuft(b, add(q, [0.3 * r() - 0.15, -0.78, -0.1]), width * 0.54, c, r, 1.9)
  }
}

export function borders() {
  const b = new Batch(),
    r = random(829)
  // Poplars recede into the distance along the boundary of the farms.
  for (let i = 0; i < 16; i++) poplar(b, -74 + i * 1.72 + r() * 0.72, 49 - 6.3 * i, 12 + r() * 6, r)
  for (let i = 0; i < 9; i++) poplar(b, 56 + i * 5.08, -17 + r() * 17, 9 + r() * 10, r)
  for (let i = 0; i < 5; i++) poplar(b, -72 - i * 2.7, -23 + r() * 4, 5 + r() * 5, r)
  for (let i = 0; i < 690; i++) {
    const x = (r() - 0.53) * 860,
      z = -100 - r() * 290
    const h = 1 + r() * 7
    for (let j = 0; j < 4; j++) {
      tuft(b, [x + r() * 9 - 4, h * (0.16 + j * 0.19), z], 2 + r() * 4, tint(0x394033, r() * 0.43 + 0.69), r, 1.48)
    }
  }
  for (let i = 0; i < 130; i++) {
    const x = (r() - 0.6) * 200,
      z = r() * 58 - 50
    if (Math.abs(x) < 33 && z > -26) continue
    const h = 0.86 + r() * 3.67
    for (let j = 0; j < 7; j++) tuft(b, [x + r() * 5, h * r(), z + r() * 5], 0.63 + r() * 1.96, tint(0x4b5637), r, 1.3)
  }
  return b.geometry()
}

export function roadX(z: number) {
  return 2.5 + 2.6 * Math.sin(0.095 * z - 1.2) + 2.2 * Math.sin(0.044 * z)
}

export function field() {
  const b = new Batch(),
    r = random(5174)
  for (let i = 0; i < 9150; i++) {
    const z = r() * 99
    const side = r() < 0.5 ? 1 : -1
    const x = roadX(z) + side * (2.77 + r() ** 2 * (i < 6200 ? 36 : 110))
    const h = (0.18 + r() * 0.63) * Math.min(1, Math.abs(x - roadX(z)) * 0.13)
    const a = r() * Math.PI * 2
    const corn = Math.abs(x - roadX(z)) > 6.5 && z > 26
    const ht = h * (corn ? 1.82 : 1)
    const c = tint(corn ? 0x606535 : 0x797a41, 0.64 + r() * 0.66)
    const p: V = [x, -0.045, z]
    if (corn) b.pole(p, [x + 0.055, ht + 0.16, z], 0.032, 0.014, c, SURFACE.grass, 3)
    for (let j = 0; j < 4; j++) {
      const angle = a + 2.39 * j,
        dx = Math.cos(angle),
        dz = Math.sin(angle)
      const root: V = corn ? [x, ht * (j * 0.17 + 0.24), z] : p
      const l = ht * (corn ? 0.38 : 0.75),
        w = corn ? 0.07 : 0.038
      const n: V = [dz, 0.55, -dx]
      const i = b.vertex(add(root, [-w * dz, 0, w * dx]), n, c, SURFACE.grass)
      b.vertex(add(root, [w * dz, 0, -w * dx]), n, c, SURFACE.grass)
      b.vertex(add(root, [dx * l * 0.56 - w * dz, l * 0.87, dz * l * 0.56 + w * dx]), n, c, SURFACE.grass, 0, 0.6)
      b.vertex(add(root, [dx * l * 0.56 + w * dz, l * 0.87, dz * l * 0.56 - w * dx]), n, c, SURFACE.grass, 0, 0.6)
      b.vertex(add(root, [dx * l * 1.16, l * (corn ? 0.64 : 1.09), dz * l * 1.16]), n, c, SURFACE.grass, 0, 1)
      b.quad(i, i + 1, i + 3, i + 2)
      b.tri(i + 2, i + 3, i + 4)
    }
  }
  return b.geometry()
}
