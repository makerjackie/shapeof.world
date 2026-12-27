import * as THREE from 'three'
import { REGISTERS, TILL_Z } from './model'
import { Batch, named, plain, randomStream, white, type Point } from './merchandise-geometry'
import { Print } from './merchandise-print'

const pine = '#125c50',
  dark = '#103c38',
  cream = '#fff4d4',
  orange = '#e9512e',
  gold = '#ffc553',
  metal = '#bccbc8'
const flavours = [
  ['#e34338', '#478dc8', '#f9a320', '#a34378'],
  ['#693b26', '#954452', '#283b75', '#99632b'],
  ['#118e83', '#234c93', '#79a92c', '#db4a66'],
  ['#189d93', '#3981c5', '#e5583d', '#94b93a'],
]
const products = [
  ['软糖', 'GUMMY'],
  ['巧克力', 'COCOA'],
  ['口香糖', 'GUM'],
  ['薄荷糖', 'MINT'],
]

/** One small atlas includes all the sweet wrappers, tin lids, specials and end panels. */
function printRack(en: boolean) {
  const p = new Print(512)
  const packs = flavours.map((row, kind) =>
    row.map((tint, k) => {
      const uv = p.tile(128 * k, 92 * kind, 128, 92, () => {
        const name = products[kind][en ? 1 : 0]
        p.rect(0, 0, 128, 92, tint)
        p.path('M0 0 L128 50 V87 L0 37Z', '#ffffff24')
        if (kind === 0) {
          p.oval(64, 27, 55, 21, cream, -0.067)
          p.type(name, 64, 27, 24, tint, 94, 900)
          const colors = ['#ffc547', '#ffa2c3', '#74c644', '#ffe1d9']
          for (let i = 0; i < 4; i++) {
            const x = 29 + i * 23,
              y = 62 + 4 * Math.sin(i * 2)
            p.oval(x, y + 3, 13, 12, '#4a002943')
            p.oval(x, y, 12, 11, colors[(k + i) % 4])
            p.oval(x - 3, y - 4, 5, 2, cream, -0.5)
          }
        } else if (kind === 1) {
          p.rect(0, 4, 128, 5, gold)
          p.rect(0, 82, 128, 4, gold)
          p.type(name, 64, 31, 28, cream, 112, 900)
          for (let i = 0; i < 3; i++) {
            p.rect(27 + 25 * i, 50, 23, 21, '#dca268')
            p.rect(30 + 25 * i, 53, 18, 16, '#51271d')
          }
        } else if (kind === 2) {
          p.path('M0 34 Q36 61 128 12 V58 Q46 89 0 65Z', cream)
          p.type(name, 64, 47, 29, dark, 100, 900)
          p.oval(32, 19, 12, 5, '#c5ec83', 0.5)
          p.oval(50, 17, 10, 4, '#9debd7', -0.68)
        } else {
          p.oval(64, 46, 61, 44, metal)
          p.oval(64, 46, 56, 40, tint)
          p.oval(64, 46, 46, 29, cream)
          p.type(name, 64, 45, 25, pine, 82, 900)
          p.oval(57, 20, 10, 4, '#4a9d4c', 0.64)
          p.oval(71, 20, 11, 4, '#87bd3e', -0.65)
        }
        p.rect(0, 0, 128, 92, p.gradient(['#07312b34', '#ffffff13', '#36241219'], 128, 0))
      })
      return { tint, uv }
    }),
  )
  const tags = products.map((_, i) =>
    p.tile(i * 128, 368, 128, 41, () => {
      const special = i === 0 || i === 2
      p.rect(0, 0, 128, 41, special ? '#ffdb5b' : '#fffbed')
      p.rect(0, 0, 54, 41, special ? orange : pine)
      p.type(special ? (en ? 'DEAL' : '特价') : en ? 'EA.' : '每件', 28, 21, 16, white, 43)
      p.type('¥' + [3.9, 5.9, 2.9, 4.9][i].toFixed(1), 90, 21, 27, special ? '#b92619' : dark, 62, 900)
    }),
  )
  const fascia = p.tile(0, 409, 412, 60, () => {
    p.rect(0, 0, 412, 60, dark)
    p.rect(0, 55, 412, 5, gold)
    p.oval(51, 30, 21, 21, gold)
    p.oval(44, 30, 5, 10, pine, -0.6)
    p.oval(57, 27, 5, 11, pine, 0.67)
    p.type(en ? 'QUICK BITES' : '精 选 小 食', 221, 29, 35, cream, 274, 850)
  })
  const side = p.tile(412, 409, 70, 102, () => {
    p.rect(0, 0, 70, 102, orange)
    p.oval(29, 38, 36, 36, gold)
    p.oval(32, 37, 28, 28, '#fff3ca')
    p.oval(32, 37, 24, 24, '#ff9318')
    for (let i = 0; i < 7; i++) {
      const a = (i * Math.PI * 2) / 7
      p.line('M32 37 L' + (32 + 24 * Math.sin(a)) + ' ' + (37 + 24 * Math.cos(a)), cream, 2)
    }
    p.oval(18, 14, 17, 6, pine, 0.45)
    p.path('M0 69 Q27 53 70 71 V106 H0Z', pine)
    p.type(en ? 'GROVE' : '青禾', 35, 84, 17, cream, 59, 900)
  })
  return { packs, tags, fascia, side, map: p.texture() }
}

type Art = ReturnType<typeof printRack>

function stand(b: Batch, a: Art) {
  b.box(0, 0.05, 0, 1.301, 0.1, 0.462, '#183632')
  b.box(0, 0.189, 0, 1.367, 0.181, 0.498, pine)
  b.box(0, 0.121, 0, 1.378, 0.013, 0.503, gold)
  b.box(0, 0.686, -0.23, 1.329, 0.88, 0.054, dark)
  for (const yaw of [0, Math.PI]) {
    b.place(0, 0, 0, yaw, () => {
      b.face(0, 0.197, 0.252, 0.745, 0.107, a.fascia)
      for (const s of [-1, 1]) b.box(0.514 * s, 0.197, 0.25, 0.182, 0.006, 0.005, gold)
    })
  }
  for (const sign of [-1, 1]) {
    b.place(0.683 * sign, 0.51, 0, (sign * Math.PI) / 2, () => {
      b.box(0, 0, 0, 0.499, 0.758, 0.025, pine)
      b.face(0, 0, 0.014, 0.44, 0.686, a.side)
      b.box(0, 0.385, 0, 0.508, 0.017, 0.028, gold)
    })
    b.box(0.677 * sign, 0.999, -0.213, 0.038, 0.247, 0.083, pine)
  }
  b.box(0, 1.123, -0.221, 1.392, 0.034, 0.08, gold)
  b.face(0, 1.06, -0.201, 0.66, 0.092, a.fascia)
  // Back facing the aisle is finished too. Its top edge stays below eye level.
  b.place(0, 0.686, -0.258, Math.PI, () => {
    b.face(0, 0, 0.001, 0.836, 0.122, a.fascia)
    for (const s of [-1, 1]) {
      b.box(0, 0.188 * s, 0.001, 1.315, 0.009, 0.005, metal)
      b.box(0, 0.38 * s, 0.001, 1.315, 0.034, 0.009, pine)
    }
  })
}

function packet(b: Batch, a: Art, kind: number, k: number, w: number, h: number) {
  const { tint, uv } = a.packs[kind][k]
  const r = w / 2
  if (kind === 0) {
    // Pinched foil pillow pack.
    const lo = 0.017,
      hi = h - 0.027,
      f = 0.039
    for (const s of [-1, 1]) {
      const x = r * s,
        z = f * s
      const p: Point = [-x, lo, z],
        q: Point = [x, lo, z],
        u: Point = [x, hi, z],
        v: Point = [-x, hi, z]
      b.quad(p, q, u, v, s === 1 ? white : tint, s === 1 ? uv : plain, 0.74, 1)
      b.quad([-x, 0, 0.021 * s], [x, 0, 0.021 * s], q, p, tint, plain, 0.56, 0.87)
      b.quad(v, u, [x * 0.91, h, 0.003 * s], [-x * 0.91, h, 0.003 * s], tint, plain, 0.91, 1)
      b.quad(q, [x, lo, -z], [x, hi, -z], u, tint, plain, 0.53, 0.85)
      b.tri(u, [x, hi, -z], [x * 0.91, h, 0], tint, plain, 0.88)
    }
    b.box(0, h, 0, w * 0.99, 0.01, 0.009, tint, plain, 0.52, 1, false)
  } else if (kind === 3) {
    b.turned(
      10,
      [
        [0, r * 0.94, r * 0.94, 0, 0, 0.66],
        [h * 0.84, r * 0.94, r * 0.94],
      ],
      tint,
      undefined,
      0,
      false,
    )
    b.turned(
      10,
      [
        [h * 0.84, r, r],
        [h, r, r],
      ],
      metal,
      undefined,
      0,
      true,
      true,
      uv,
    )
  } else {
    const d = kind === 1 ? 0.039 : 0.056
    b.box(0, h / 2, 0, w, h, d, tint, plain, 0.68, 1, false)
    b.face(0, h / 2, d / 2 + 0.001, w, h, uv, white, 0.81, 1)
    if (kind === 1) b.box(0, h - 0.001, 0, w * 0.965, 0.007, d + 0.003, k % 2 ? metal : gold, plain, 0.78, 1, false)
  }
}

function display(a: Art, variant: number) {
  const b = new Batch()
  stand(b, a)
  const rng = randomStream(711 + variant)
  const order = variant ? [0, 2, 1, 3] : [0, 1, 2, 3]
  const levels = [0.301, 0.523, 0.719, 0.911]
  order.forEach((kind, level) => {
    const y = levels[level],
      edge = 0.245 - level * 0.023
    const count = [10, 12, 12, 11][kind]
    const stride = 1.295 / count
    const rows = kind === 3 ? 3 : 2
    b.box(0, y - 0.013, (edge - 0.2) / 2, 1.345, 0.026, edge + 0.2, cream)
    b.box(0, y - 0.009, edge, 1.347, 0.046, 0.026, pine)
    b.box(0, y + 0.015, edge + 0.008, 1.347, 0.006, 0.012, metal)
    // The low wire keeps packs in their tray. Tilt the small price clips
    // toward a standing shopper without protruding into the queue.
    b.box(0, y + 0.038, edge - 0.012, 1.319, 0.007, 0.008, metal)
    for (const x of [-0.656, -0.216, 0.216, 0.656]) {
      b.box(x, y + 0.022, edge - 0.012, 0.007, 0.038, 0.009, metal)
    }
    for (let j = 0; j < 3; j++) {
      b.place(
        (j - 1) * 0.429,
        y - 0.009,
        edge + 0.022,
        0,
        () => {
          b.box(0, 0, 0, 0.142, 0.045, 0.009, dark)
          b.face(0, 0, 0.005, 0.136, 0.039, a.tags[kind])
        },
        -0.36,
      )
    }
    for (let j = 0; j < rows; j++) {
      const dz = edge - 0.083 - j * (kind === 3 ? 0.111 : 0.129)
      const step = kind === 3 ? 0.041 : 0.018
      if (j) b.box(0, y + (j * step) / 2, dz, 1.312, j * step, 0.114, '#d5be95')
      for (let i = 0; i < count; i++) {
        const k = (Math.floor(i / 3) + variant + level + j) % 4
        const h = [0.16, 0.132, 0.118, 0.066][kind] * (0.957 + 0.067 * rng())
        const x = (i + 0.5 - count / 2) * stride
        b.place(
          x,
          y + j * step + [0.0025, 0.0022, 0.0031, 0][kind],
          dz + 0.006 * (rng() - 0.5),
          0.097 * (rng() - 0.5),
          () => {
            packet(b, a, kind, k, stride * 0.903, h)
          },
          kind === 3 ? 0 : -0.11,
        )
      }
    }
    if (kind === 3) {
      for (const sign of [-1, 1]) {
        b.box(sign * 0.662, y + 0.062, -0.009, 0.015, 0.139, 0.366, pine)
        b.box(sign * 0.662, y + 0.134, -0.009, 0.019, 0.009, 0.366, gold)
      }
    }
  })
  return b.geometry()
}

/** Short, stepped confectionery racks face the queue on −X. Each occupies
 * x = register + 0.94 ± 0.28, z = TILL_Z − 2.36 ± 0.70 and y = 0…1.14 m. */
export function createImpulse(en: boolean): THREE.Group {
  const root = named('Checkout confectionery')
  const art = printRack(en)
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: art.map,
    roughness: 0.5,
    metalness: 0.045,
  })
  const matrix = new THREE.Matrix4().makeRotationY(-Math.PI / 2)
  for (const variant of [0, 1]) {
    const lanes = REGISTERS.filter((_, i) => i % 2 === variant)
    const rack = new THREE.InstancedMesh(display(art, variant), material, lanes.length)
    rack.castShadow = rack.receiveShadow = true
    lanes.forEach((x, i) => rack.setMatrixAt(i, matrix.setPosition(x + 0.94, 0, TILL_Z - 2.36)))
    rack.computeBoundingSphere()
    root.add(rack)
  }
  return root
}
