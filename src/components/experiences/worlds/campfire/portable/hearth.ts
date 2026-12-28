import type { Vec3 } from '../fields'
import { clamp, type Hearth, type Log, ramp, type Stone } from './grid'
import { BENCHES } from './layout'

export const FLOATS_PER_VERTEX = 12
const tau = Math.PI * 2
const normalize = (x: number, y: number, z: number): Vec3 => {
  const k = 1 / (Math.hypot(x, y, z) || 1)
  return [k * x, k * y, k * z]
}

export function randomFrom(seed: number) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

type Disc = { x: number; y: number; z: number; r: number }

/** Contact occlusion and soft penumbra from a diffuse source above the bed.
 * Baked on the irregular floor only. Live light colour, power and flicker
 * are evaluated in the surface shader. */
function groundShadow(x: number, z: number, blockers: Disc[]): [number, number] {
  const distance = x * x + z * z + .095
  let contact = 1, shadow = 1
  if (distance > 16) return [1, 1]
  for (const b of blockers) {
    const X = b.x - x, Z = b.z - z
    const r2 = b.r * b.r
    const d2 = X * X + Z * Z + b.y * b.y
    contact = Math.min(contact, ramp(.75, 3.1, d2 / r2))
    const k = clamp((.31 * b.y - X * x - Z * z) / distance)
    const sx = X + x * k, sy = b.y - .31 * k, sz = Z + z * k
    const dist = sx * sx + sy * sy + sz * sz
    const radius = b.r + .14 * k
    if (dist < radius * radius) {
      const q = clamp(b.r / (.12 * k + .0001))
      shadow = Math.min(shadow, 1 - q + q * ramp(.08, 1, dist / (radius * radius)))
    }
  }
  return [contact, shadow]
}

/** Collects one indexed mesh. The hearth and the camp around it share its
 * vertex format: position, normal, local coordinates, then a surface code
 * with a stable per-object fraction, occlusion and shadow. */
export function mesher() {
  const data: number[] = [], faces: number[] = []
  const vertex = (x: number, y: number, z: number, n: Vec3, u: number, v: number, w: number,
    kind: number, ao = 1, shadow = 1) => {
    data.push(x, y, z, ...n, u, v, w, kind, ao, shadow)
  }
  function surface(cols: number, rows: number, emit: (s: number, t: number) => void) {
    const start = data.length / FLOATS_PER_VERTEX
    for (let row = 0; row <= rows; row++) {
      for (let col = 0; col <= cols; col++) {
        emit(col / cols, row / rows)
        if (row && col) {
          const i = start + row * (cols + 1) + col
          faces.push(i - cols - 2, i - 1, i, i, i - cols - 1, i - cols - 2)
        }
      }
    }
  }
  /** `bark` is the surface code of the side. The sawn ends use the next one. */
  function timber({ a, b, r, burn }: Log, seed: number, bark = 1) {
    const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2]
    const n = normalize(x, y, z)
    const side = normalize(z, 0, -x)
    const up: Vec3 = [-n[1] * side[2], n[0] * side[2] - n[2] * side[0], n[1] * side[0]]
    const length = Math.hypot(x, y, z)
    function ring(s: number, t: number, cap = 0, reach = 1) {
      const angle = s * tau
      const c = Math.cos(angle), d = Math.sin(angle)
      // A split face on the thinner logs. The seeded growth rings extend
      // to the actual rim of the uneven cuts at both ends.
      const ridge = Math.sin(angle * 13 + seed + t * 2) * .028 + Math.sin(angle * 5 + t * 5 + seed) * .037
      const flat = r < .05 && bark === 1 ? Math.min(1, .48 / Math.max(.05, Math.cos(angle + seed * 13))) : 1
      const radius = r * (1.01 - t * .03 + ridge) * flat * reach
      const end = (Math.cos(angle * 4 + seed * 6 + t) + .8 * Math.sin(angle * 9 + t * 7)) * r * .06
      const pos = t + end * reach / length
      const wx = side[0] * c + up[0] * d, wy = up[1] * d, wz = side[2] * c + up[2] * d
      const normal: Vec3 = cap ? [n[0] * cap, n[1] * cap, n[2] * cap] : [wx, wy, wz]
      vertex(a[0] + x * pos + radius * wx, a[1] + y * pos + radius * wy, a[2] + z * pos + radius * wz,
        normal, cap ? c * radius : s, cap ? d * radius : t * length, burn,
        seed + bark + (cap ? 1 : 0), flat, cap ? 1 : r)
    }
    surface(52, 32, (s, t) => ring(s, t))
    surface(52, 1, (s, q) => ring(s, 0, -1, q))
    surface(52, 1, (s, q) => ring(s, 1, 1, q))
  }
  return { vertex, surface, timber,
    mesh: () => ({ vertices: new Float32Array(data), indices: new Uint32Array(faces) }) }
}

/** Static, indexed geometry. The camera, gas emitters, probes, logs and
 * particles all use the same metre coordinates. Materials are surface codes
 * plus a stable per-object fraction for variation. */
export function buildHearth({ logs, stones }: Hearth) {
  const { vertex, surface, timber, mesh } = mesher()
  const random = randomFrom(710)

  const blockers: Disc[] = stones.map(({ c, s }) => ({ x: c[0], y: c[1], z: c[2], r: (s[0] + s[1] + s[2]) * .195 }))
  for (const log of [...logs, ...BENCHES]) {
    const { a, b, r } = log
    for (let j = .5; j < 7; j++) {
      const t = j / 7
      blockers.push({ x: a[0] + t * (b[0] - a[0]), y: a[1] + t * (b[1] - a[1]), z: a[2] + t * (b[2] - a[2]), r })
    }
  }
  const spread = (s: number) => {
    const a = s * 2 - 1
    return a * 1.3 + 9 * a ** 13
  }
  surface(122, 122, (s, t) => {
    const x = spread(s), z = spread(t), [ao, shadow] = groundShadow(x, z, blockers)
    const y = -.005 + .002 * Math.sin(x * 23 + z * 8) + (random() - .5) * .006
    vertex(x, y, z, [0, 1, 0], x, 0, z, 0, ao, shadow)
  })

  for (const log of logs) timber(log, .02 + random() * .94)

  function rock({ c, s, rot, kind }: Stone, detail: number, category: number) {
    const seed = kind % 1
    const cos = Math.cos(rot), sin = Math.sin(rot)
    const planes: Vec3[] = []
    for (let i = 0; i < (detail > 8 ? 17 : 4); i++) planes.push(normalize(random() - .5, random() - .35, random() - .5))
    const [ao, shadow] = category === 5 ? groundShadow(c[0], c[2], blockers) : [1, 1]
    surface(detail, Math.ceil(detail * .44), (u, v) => {
      const x = Math.cos(tau * u) * Math.sin(Math.PI * v)
      const y = Math.cos(Math.PI * v), z = Math.sin(tau * u) * Math.sin(Math.PI * v)
      let f = .85
      for (const q of planes) f = Math.max(f, q[0] * x + q[1] * y + q[2] * z)
      const k = (.62 + .025 * Math.sin(x * 17 + z * 7 + y * 12 + rot)) / f
      const a = x * k * s[0], b = y * k * s[1], h = z * k * s[2]
      const n = normalize(cos * x / s[0] + sin * z / s[2], y / s[1], cos * z / s[2] - sin * x / s[0])
      vertex(c[0] + cos * a + sin * h, c[1] + b, c[2] + cos * h - sin * a, n,
        a, b, Math.floor(kind), category + seed, ao, shadow)
    })
  }
  for (const stone of stones) rock(stone, 24, 3)
  for (let j = 0; j < 760; j++) {
    const ash = j < 340, a = random() * tau, r = ash ? Math.sqrt(random()) * .38 : .29 + 1.78 * random() ** 1.65
    const size = ash ? .013 + random() * .035 : .005 + random() ** 3 * .033
    rock({
      c: [Math.sin(a) * r, ash ? .006 + .011 * random() : -.001, Math.cos(a) * r],
      s: [size, (.32 + random() * .6) * size, size * (.47 + random() * .56)],
      kind: random() * 3.99, rot: a + random() * 5,
    }, ash ? 7 : 5, ash ? 4 : 5)
  }
  return mesh()
}
