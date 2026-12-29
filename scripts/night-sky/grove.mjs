// node scripts/night-sky/grove.mjs
// The windward edge of a stand. Each scaffold has its own crown, deadwood,
// wind direction and branch habit. Only coverage is baked, in image space.
import { execFileSync } from 'node:child_process'

let seed = 236
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const range = (a, b) => a + (b - a) * random()
const n = 1024,
  ss = 3,
  size = n * ss,
  mask = new Uint8Array(size * size)
function stroke(x, y, u, v, a, b) {
  const steps = Math.max(1, Math.ceil((ss * Math.hypot(u - x, v - y)) / Math.max(0.88, b * ss)))
  for (let i = 0; i <= steps; i++) {
    const t = i / steps,
      cx = ss * (x + t * (u - x)),
      cy = ss * (y + t * (v - y)),
      r = ss * (a + t * (b - a))
    for (let j = Math.max(0, Math.ceil(cy - r)); j <= cy + r && j < size; j++) {
      const w = Math.sqrt(Math.max(0, r * r - (j - cy) ** 2))
      mask.fill(
        255,
        j * size + Math.max(0, Math.min(size, Math.ceil(cx - w))),
        j * size + Math.max(0, Math.min(size, Math.floor(cx + w) + 1)),
      )
    }
  }
}
function spray(x, y, reach, rise) {
  stroke(x, y, x + reach, y + rise, 1.3, 0.45)
  const t = Math.hypot(reach, rise)
  for (let i = 0; i < 14; ++i) {
    const q = random(),
      a = x + reach * q,
      b = y + rise * q
    const u = reach * range(-0.26, 0.64) + range(-5, 5),
      v = range(-0.44, 0.32) * t + rise * 0.32
    stroke(a, b, a + u, b + v, range(1, 2.1), 0.32)
    for (let j = 0; j < 4; j++) {
      const w = random(),
        c = a + u * w,
        d = b + v * w
      stroke(c, d, c + u * 0.55 + range(-3, 3), d + v * 0.65 + range(-3, 5), 0.68, 0.17)
    }
  }
}
function pine(x, y, h, bend, lean, clear, full, spread, sag) {
  const trunk = t => x + h * (t * lean + t * t * bend + 0.003 * Math.sin(t * 9) + 0.012 * t * Math.sin(t * 5.2))
  const r = t => 0.011 * h * (1 - t) ** 0.86 + 0.45
  for (let i = 0; i < 100; i++) {
    const a = i * 0.01,
      b = (i + 1) / 100
    stroke(trunk(a), y - a * h, trunk(b), y - b * h, r(a), r(b))
  }
  for (const side of [-1, 1]) {
    let t = range(0.04, 0.15)
    while (t < 0.995) {
      const bare = t < clear || random() > full
      const w = spread * h * (1 - t) ** 0.58 * range(0.23, 1.38) * (bare ? 0.41 : 1)
      let u = trunk(t),
        v = y - t * h
      const lift = range(-0.56, 0.12) + sag - 0.23 * t,
        swoop = range(0.14, 0.62)
      const forks = 6,
        wind = range(0.66, 1.1)
      for (let j = 0; j < forks; j++) {
        const a = j / forks,
          b = a + 1 / forks
        const nextU = u + ((side * w) / forks) * range(0.7, 1.21)
        const nextV = v + (w / forks) * (lift + swoop * (1 - 2 * a) + range(-0.22, 0.24))
        stroke(u, v, nextU, nextV, 0.4 + 3.2 * (1 - a) * (1 - t), 0.46 + 3.2 * (1 - b) * (1 - t))
        const count = bare ? 1 : Math.round(w * range(0.013, 0.08) + 0.6)
        for (let i = 0; i < count; i++) {
          const z = random(),
            px = u + z * (nextU - u),
            py = v + z * (nextV - v)
          const length = (0.055 * h + w * 0.044) * (1 - t * 0.72) * (1 - 0.49 * a) * range(0.36, 1.28) * wind
          const dx = length * side * range(-0.34, 1.07),
            dy = length * range(-1.04, 0.83)
          stroke(px, py, px + dx, py + dy, 1.03, 0.35)
          if (!bare) {
            const needles = Math.ceil(length * range(0.038, 0.225))
            for (let k = 0; k < needles; k++) {
              const f = range(0.15, 1.02),
                size = range(0.008, 0.026) * h * (1 - 0.52 * t)
              spray(px + dx * f, py + dy * f, size * side * range(-0.42, 1.05), size * range(-1, 0.62))
            }
          }
        }
        u = nextU
        v = nextV
      }
      t += range(0.005, 0.033) * (bare ? 1.34 : 0.85)
    }
  }
}
pine(210, 1040, 391, -0.08, -0.1, 0.49, 0.82, 0.21, 0.14)
pine(340, 1050, 514, 0.04, -0.19, 0.34, 0.69, 0.24, 0.43)
pine(550, 1040, 974, -0.22, 0.075, 0.35, 0.87, 0.235, 0.24)
pine(720, 1060, 690, 0.073, -0.09, 0.21, 0.87, 0.26, 0.48)
// The lens ends at u=.70. Keep a gutter for mip filtering. The 3×3
// coverage samples have only ten possible values, ideal for lossless WebP.
const pixels = Buffer.alloc(n * n * 3)
for (let i = 0; i < n * n; i++) {
  if (i % n > n * 0.75) continue
  let sum = 0
  const base = Math.floor(i / n) * size * ss + (i % n) * ss
  for (let j = 0; j < ss; j++) for (let k = 0; k < ss; k++) sum += mask[base + j * size + k]
  pixels.fill(Math.round(sum / (ss * ss)), i * 3, i * 3 + 3)
}
const head = Buffer.from('P6\n1024 1024\n255\n')
execFileSync(
  'cwebp',
  ['-quiet', '-z', '9', '-o', 'src/components/experiences/worlds/night-sky/art/grove-data.webp', '--', '-'],
  { input: Buffer.concat([head, pixels]) },
)
