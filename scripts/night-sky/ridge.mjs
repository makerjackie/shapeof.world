// node scripts/night-sky/ridge.mjs
// A cylindrical strip subtending +22.5° to −5.625°. Coverage and a relative
// light value are stored separately so the sky can illuminate the ridge.
import { execFileSync } from 'node:child_process'

const width = 8192,
  height = 640,
  scale = 3,
  W = width * scale,
  H = height * scale
const deg = W / 360,
  horizon = 22.5 * deg,
  paper = new Uint8Array(W * H).fill(255)
let seed = 83940
const rand = () => (seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296
const between = (a, b) => a + rand() * (b - a)
const wrap = x => (x + W) % W
const clamp = t => Math.max(0, Math.min(1, t))
const ring = (n, rough) => {
  const p = Float32Array.from({ length: n }, () => between(-1, 1))
  return x => {
    const u = (wrap(x) / W) * n,
      i = Math.floor(u),
      k = u - i
    const t = k + (k * k * (3 - 2 * k) - k) * (1 - rough)
    return p[i] + (p[(i + 1) % n] - p[i]) * t
  }
}
function relief(n, octaves, fall, rough = 0.6) {
  const fn = Array.from({ length: octaves }, (_, j) => ring(n * 2 ** j, rough))
  return x => fn.reduce((a, f, j) => a + f(x) * fall ** j, 0)
}

// Broken ranges recede into a continuous layer of valley haze. Sample the
// folds in a fixed two-dimensional field, never along a column's local slope.
for (let layer = 0; layer < 4; layer++) {
  const contour = relief(12 + 3 * layer, 11, 0.64, 0.96)
  const main = relief(8 + layer, 5, 0.54, 0.16)
  const grit = relief(74, 9, 0.72)
  const folds = relief(64, 7, 0.53, 0.1),
    wind = relief(140, 5, 0.57, 0.1)
  const peaks = [
    [-44, 6.6, 14],
    [25, 4.8, 13],
    [58, 6.1, 15],
    [96, 4.1, 14],
    [145, 5.1, 9],
    [207, 6, 15],
    [237, 4.7, 10],
    [290, 5.2, 13],
  ]
  const top = new Int32Array(W)
  for (let x = 0; x < W; x++) {
    let summit = 0
    for (const [az, h, half] of peaks) {
      const r = Math.abs(((x / deg - az + 540 + 8 * layer) % 360) - 180) / half
      summit = Math.max(summit, h * clamp(1 - r ** 0.85))
    }
    const high = [3.3, 2.5, 1.5, 0.85][layer] + main(x) * 1.12 + contour(x) * [1.1, 1.23, 0.61, 0.4][layer]
    top[x] = Math.round(horizon - (high + summit * [0.65, 0.51, 0.47, 0.14][layer]) * deg)
  }
  const ridges = Float32Array.from(top, (_, i) => folds(i) + 0.12 * grit(i))
  const mist = Float32Array.from(top, (_, i) => wind(i))
  for (let x = 0; x < W; x++) {
    const ledge = top[x],
      base = [106, 68, 36, 17][layer]
    for (let y = ledge; y < H; y++) {
      const v = y - ledge
      const u = wrap(Math.floor(x + 0.59 * y + 17 * mist[wrap(x - y)]))
      const facet = ridges[u] + 0.42 * ridges[wrap(x - y)] + 0.26 * mist[wrap(u + y)]
      const haze = clamp(v / (3.5 * deg))
      paper[y * W + x] = base + 3.3 * facet + haze * (layer < 2 ? 24 : 9) + rand() * 2
    }
  }
  if (layer === 0) continue
  const grove = relief(24 + 8 * layer, 6, 0.73, 0.15)
  for (let x = 0; x < W; ++x) {
    const density = clamp(0.38 + grove(x) * 0.52)
    if (rand() > density * 0.5) continue
    const h = deg * (0.13 + (layer * 0.17 + 0.21) * density) * between(0.33, 1.41)
    pine(x, top[x] + h * 0.16, h, [0, 63, 34, 14][layer], between(0.1, 0.26))
  }
}

function limb(x, y, dx, dy, r, end, shade) {
  // Tapered, overlapping discs are cheaper than antialiasing hundreds of
  // thousands of individual needles. Integrate coverage once at the end.
  const n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / Math.max(1, end)))
  for (let i = 0; i <= n; i++) {
    const t = i / n,
      w = r + (end - r) * t
    const cx = x + t * dx,
      cy = y + t * dy
    for (let j = Math.ceil(cy - w); j <= cy + w; j++) {
      if (j < 0 || j >= H) continue
      const half = Math.sqrt(Math.max(0, w * w - (j - cy) ** 2))
      for (let k = Math.ceil(cx - half); k <= cx + half; k++) paper[j * W + wrap(k)] = shade
    }
  }
}

function pine(x, y, h, shade, spread) {
  const lean = between(-0.12, 0.12)
  limb(x, y, lean * h, -h, 0.94, 0.53, shade)
  for (let i = 0; i < 9; i++) {
    const t = i * 0.09 + 0.1
    for (const side of [-1, 1]) {
      const len = side * h * spread * Math.sqrt(1 - t) * between(0.34, 1.47)
      limb(x + lean * t * h, y - t * h, len, between(-0.05, 0.1) * h, Math.max(1, h * 0.072), 0.55, shade)
    }
  }
}

const bytes = Buffer.alloc(4 * width * height)
for (let i = 0; i < width * height; i++) {
  let value = 0,
    n = 0
  const origin = Math.floor(i / width) * scale * W + (i % width) * scale
  for (let y = 0; y < scale; y++)
    for (let x = 0; x < scale; x++) {
      const a = paper[origin + y * W + x]
      if (a < 255) {
        value += a
        n++
      }
    }
  bytes[i * 4] = bytes[i * 4 + 1] = bytes[i * 4 + 2] = n ? Math.round(value / n) : 0
  bytes[i * 4 + 3] = Math.round((255 * n) / (scale * scale))
}
const header = 'P7\nWIDTH 8192\nHEIGHT 640\nDEPTH 4\nMAXVAL 255\nTUPLTYPE RGB_ALPHA\nENDHDR\n'
execFileSync(
  'cwebp',
  ['-quiet', '-m', '6', '-q', '85', '-o', 'src/components/experiences/worlds/night-sky/art/ridge-data.webp', '--', '-'],
  { input: Buffer.concat([Buffer.from(header), bytes]) },
)
