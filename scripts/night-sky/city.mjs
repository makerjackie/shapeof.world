// node scripts/night-sky/city.mjs
// A layered, fictional skyline, with storeys, rooftop machinery and occupied
// rooms modelled at different distances. RGB records emission, alpha is the
// building mask. The city stays when all the lights are out.
import { execFileSync } from 'node:child_process'

const w = 4096,
  h = 896,
  data = Buffer.alloc(w * h * 4)
let seed = 718219
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const range = (a, b) => a + (b - a) * rand()
const pick = values => values[Math.floor(rand() * values.length)]
const pal = [
  [255, 181, 106],
  [255, 218, 161],
  [220, 225, 226],
  [168, 201, 232],
  [250, 165, 103],
  [249, 203, 140],
]
function pixel(x, y, light, gain = 1) {
  if (x < 0 || x >= w || y < 0 || y >= h) return
  const i = (y * w + x) * 4
  for (let j = 0; j < 3; j++) data[i + j] = Math.min(255, light[j] * gain)
  data[i + 3] = 255
}
function box(x, y, a, b, colour, gain) {
  for (let j = Math.round(y); j < y + b; j++) for (let i = Math.round(x); i < x + a; i++) pixel(i, j, colour, gain)
}
function beacon(x, y) {
  box(x - 1, y - 1, 2, 2, [255, 69, 24])
}
function tower(x, y, width, storeys, pitch, haze, shape = 'slab') {
  const body = pick([
    [22, 21, 28],
    [12, 13, 20],
    [18, 20, 27],
    [24, 18, 22],
  ])
  const wash = body.map((b, k) => b + haze * [82, 51, 40][k])
  const roof = y - storeys * pitch
  const trim = pick(pal),
    occupancy = range(0.11, 0.5)
  const blue = rand() > 0.64,
    office = rand() > 0.47
  const unit = pitch * range(0.5, 1.06),
    opening = unit * range(0.49, 0.85),
    floor = pitch * range(0.37, 0.74)
  const corner = range(0.13, 0.81),
    side = range(0.45, 0.78)
  const highlight = pick([0, 0, 0, 0.06, 0.14])
  const setbacks =
    shape === 'spire'
      ? [
          [0.66, 0.07],
          [0.83, 0.077],
          [0.91, 0.093],
          [0.97, 0.11],
        ]
      : []
  const outline = t => {
    let a = x - width * 0.5,
      b = x + width * 0.5,
      j = corner
    for (const [start, k] of setbacks)
      if (t > start) {
        a += k * width
        b -= k * width
      }
    if (shape === 'crown') {
      a += width * 0.45 * Math.max(0, t * 5 - 4) ** 1.9
      b -= width * 0.34 * Math.max(0, t * 4 - 3) ** 1.4
    }
    if (shape === 'terrace') {
      a += width * 0.17 * Math.floor(Math.max(0, t - 0.61) * 9)
      if (t > 0.95) b -= width * 0.26
    }
    if (shape === 'twist') {
      a += width * (0.26 * t ** 1.6 + 0.04 * Math.sin(5 * t))
      b -= width * (0.18 * t + 0.043 * Math.cos(6 * t))
      j = 0.12 + 0.64 * t
    }
    if (shape === 'wedge') {
      a += width * 0.25 * t
      b -= width * 0.15 * t
    }
    return [Math.round(a), Math.round(b), Math.round(a + (b - a) * j)]
  }
  const [left, right, seam] = outline(1)
  const spire = shape === 'spire'
  const crown = spire ? pitch * 6.6 : range(1, pitch * 1.5)
  box(left, roof - 1, right - left, 2, trim, rand() < 0.18 ? 0.59 : 0.14)
  if (shape !== 'twist' && shape !== 'crown') {
    for (let i = 0; i < range(1, 6); i++)
      box(range(left, seam), roof - range(2, pitch * 1.4), (right - seam) * rand() * 0.68, pitch * 1.7, wash, 0.85)
    box(x - (right - left) * 0.16, roof - crown, 0.32 * (right - left), crown + 3, wash)
    if (spire || rand() > 0.78) {
      const l = pitch * (spire ? 14 : range(1, 5))
      box(x - 1, roof - crown - l, 1.5, l + 1, wash, 0.97)
      if (spire || rand() > 0.44) beacon(x, roof - crown - l)
    }
  }
  const panes = Array.from({ length: Math.ceil(width / unit) + 5 }, () => range(0.54, 1.13))
  const strips = pick([0, 0, 0, 0, 4, 6, 9])
  for (let f = 0; f < storeys; f++) {
    const bottom = Math.round(y - f * pitch),
      top = Math.round(y - (f + 1) * pitch)
    const t = (f + 0.5) / storeys,
      [a, b, c] = outline(t)
    const white = office && rand() < 0.3 ? range(0.38, 0.9) : 0
    const temp = blue ? pick([2, 3, 3, 4]) : pick([0, 1, 2, 4, 5])
    const lobby = t > 0.95 && ['twist', 'wedge'].includes(shape)
    const band = office && f % 13 === 0
    for (let v = top; v < bottom; v++) {
      const [x0, x1, corner] = outline((y - v) / (pitch * storeys))
      for (let u = x0; u < x1; u++) {
        if (shape === 'wedge' && t > 0.866 && t < 0.964 && Math.abs(u - x) < (t - 0.76) * width * 0.83) continue
        pixel(u, v, wash, (u > corner ? side : 1) * (0.99 + 0.1 * Math.sin(u * 0.94)) * (band ? 0.77 : 1))
      }
      if (shape === 'twist' || strips) {
        pixel(c, v, trim, highlight + (lobby ? 0.48 : 0.04))
        pixel(b - 1, v, trim, highlight)
        if (shape === 'twist' && f % 15 === 0 && v === top) for (let u = a; u < b; u++) pixel(u, v, trim, 0.46)
      }
    }
    let lit = false
    for (let u = a + 1, i = 0; u < b - 1; u += unit, ++i) {
      if (shape === 'wedge' && t > 0.85 && t < 0.97) continue
      const on = (rand() < occupancy + (lit && office ? 0.27 : 0) || white || lobby) && (!band || lobby)
      const colour = on ? pal[rand() < 0.2 ? Math.floor(rand() * pal.length) : temp] : wash
      const room = (white || range(0.14, 1.38)) * (1 - haze * 0.71)
      const gain = on ? (0.1 + room * (panes[i] ?? 1)) * (u < c ? 1 : side + 0.25) : range(0.85, 1.56)
      const mullion = strips && i % strips === 0
      if (!mullion) box(u, top + pitch * 0.21, Math.min(opening, b - u), floor, colour, gain)
      lit = on
    }
  }
  if (storeys >= 42 && !spire) beacon(left + 1, roof)
}
box(0, 643, w, 253, [22, 18, 23])
for (const [ground, pitch, n, haze] of [
  [649, 1.55, 46, 0.93],
  [667, 2.25, 53, 0.71],
  [692, 3.15, 47, 0.52],
]) {
  for (let x = -40; x < w;) {
    const width = pitch * range(4, 18)
    tower(x, ground, width, Math.floor(range(8, n)), pitch, haze)
    x += width * range(0.44, 0.92)
  }
}
for (const [x, width, stories, pitch, shape] of [
  [323, 83, 61, 4.3, 'terrace'],
  [645, 95, 51, 4.9, 'slab'],
  [818, 136, 45, 5.7, 'slab'],
  [1106, 98, 58, 4.22, 'crown'],
  [1296, 79, 78, 4.7, 'spire'],
  [1514, 92, 56, 5.2, 'slab'],
  [1627, 63, 41, 6.3, 'slab'],
  [1778, 79, 61, 4.55, 'terrace'],
  [1864, 92, 38, 5.7, 'slab'],
  [2053, 114, 92, 5.05, 'wedge'],
  [2183, 140, 117, 4.94, 'twist'],
  [2327, 104, 62, 5.45, 'spire'],
  [2435, 75, 51, 6.4, 'slab'],
  [2504, 109, 55, 5.55, 'slab'],
  [2661, 96, 42, 6.4, 'terrace'],
  [3160, 90, 66, 5.23, 'slab'],
  [3291, 116, 64, 6.7, 'crown'],
  [3480, 87, 51, 4.5, 'slab'],
  [3620, 142, 41, 6.2, 'slab'],
  [3798, 78, 74, 5.2, 'slab'],
  [3920, 86, 55, 5.2, 'slab'],
])
  tower(x, 704, width, stories, pitch, 0.17, shape)
for (const [ground, pitch, n] of [
  [726, 4.3, 44],
  [750, 5.5, 31],
  [788, 7.2, 19],
  [834, 11.7, 11],
]) {
  for (let x = -50; x < w;) {
    const width = pitch * range(5, 16)
    tower(x, ground, width, Math.round(range(5, n)), pitch, range(0.01, 0.17))
    x += width * range(0.5, 1.08)
  }
}
// Isolated street lamps, two irregular rows along the waterfront.
for (let v = 0; v < 2; v++) {
  const y = 738 + 42 * v
  box(0, y, w, 4, [13, 12, 16])
  for (let x = 0; x < w; x += range(5, 23))
    box(x, y - range(2, 5), range(1, 6), range(1, 3), [255, 146, 58], range(0.6, 1.5))
}
box(0, 834, w, 62, [7, 8, 11])
const header = Buffer.from('P7\nWIDTH 4096\nHEIGHT 896\nDEPTH 4\nMAXVAL 255\nTUPLTYPE RGB_ALPHA\nENDHDR\n')
execFileSync(
  'cwebp',
  ['-quiet', '-m', '6', '-q', '71', '-o', 'src/components/experiences/worlds/night-sky/art/city-data.webp', '--', '-'],
  { input: Buffer.concat([header, data]) },
)
