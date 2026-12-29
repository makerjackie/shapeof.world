// node scripts/night-sky/ridge.mjs
// A cylindrical strip subtending +22.5° to −5.625°. Coverage and a relative
// light value are stored separately so the sky can illuminate the ridge.
import { execFileSync } from 'node:child_process'

const width = 8192, height = 640, scale = 3, W = width * scale, H = height * scale
const deg = W / 360, horizon = 22.5 * deg, paper = new Uint8Array(W * H).fill(255)
let seed = 83940
const rand = () => ((seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296)
const between = (a, b) => a + rand() * (b - a)
const wrap = x => (x + W) % W
const clamp = t => Math.max(0, Math.min(1, t))
const ring = (n, rough) => {
  const p = Float32Array.from({ length: n }, () => between(-1, 1))
  return x => {
    const u = wrap(x) / W * n, i = Math.floor(u), k = u - i
    const t = k + (k * k * (3 - 2 * k) - k) * (1 - rough)
    return p[i] + (p[(i + 1) % n] - p[i]) * t
  }
}
function relief(n, octaves, fall, rough = .6) {
  const fn = Array.from({ length: octaves }, (_, j) => ring(n * 2 ** j, rough))
  return x => fn.reduce((a, f, j) => a + f(x) * fall ** j, 0)
}

// Several broken ranges with steep faces where two spurs meet. A crag casts
// the same shadow down a slope, widening and meandering towards the valley.
for (let layer = 0; layer < 4; layer++) {
  const contour = relief(12 + 3 * layer, 11, .64, .96)
  const main = relief(8 + layer, 5, .54, .16)
  const grit = relief(74, 9, .72)
  const shadow = relief(84, 7, .73, .9), wind = relief(117, 6, .75, .9)
  const peaks = [[-44, 6.6, 14], [25, 4.8, 13], [58, 6.1, 15], [96, 4.1, 14], [145, 5.1, 9], [207, 6, 15], [237, 4.7, 10], [290, 5.2, 13]]
  const top = new Int32Array(W)
  for (let x = 0; x < W; x++) {
    let summit = 0
    for (const [az, h, half] of peaks) {
      const r = Math.abs(((x / deg - az + 540 + 8 * layer) % 360) - 180) / half
      summit = Math.max(summit, h * clamp(1 - r ** .85))
    }
    const high = [3.3, 2.5, 1.5, .85][layer] + main(x) * 1.12 + contour(x) * [1.1, 1.23, .61, .4][layer]
    top[x] = Math.round(horizon - (high + summit * [.65, .51, .47, .14][layer]) * deg)
  }
  const crags = Float32Array.from(top, (_, i) => shadow(i) + .27 * grit(i))
  const kinks = Float32Array.from(top, (_, i) => wind(i))
  for (let x = 0; x < W; x++) {
    const ledge = top[x], lean = .75 * (top[wrap(x+110)] - top[wrap(x-110)]) / 220 + .43*kinks[x]
    const crag = 1 - clamp((ledge / deg - 14.5) / 5)
    const base = [110, 69, 37, 15][layer]
    for (let y = ledge; y < H; y++) {
      const v = y - ledge, u = wrap(Math.round(x - lean * v + (7 + .14*v) * kinks[wrap(x+y)] + 3.5 * kinks[wrap(x-3*y)]))
      const facet = crags[u] * .49 + .3 * crags[wrap(u+Math.floor(v * .1))] + .28 * kinks[wrap(u+y)] + rand() * .37
      const snow = clamp((facet + crag - .77) * 4) * clamp(1 - v / (deg * 2.8))
      const haze = clamp(v / (3.5 * deg))
      paper[y * W + x] = base + (layer < 2 ? 5 * facet + 33 * snow + 22 * haze : facet * 4 + haze * 9)
    }
  }
}

function limb(x, y, dx, dy, r, end, shade) {
  // Tapered, overlapping discs are cheaper than antialiasing hundreds of
  // thousands of individual needles. Integrate coverage once at the end.
  const n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / Math.max(1, end)))
  for (let i = 0; i <= n; i++) {
    const t = i / n, w = r + (end - r) * t
    const cx = x + t * dx, cy = y + t * dy
    for (let j = Math.ceil(cy-w); j <= cy+w; j++) {
      if (j < 0 || j >= H) continue
      const half = Math.sqrt(Math.max(0, w*w - (j-cy)**2))
      for (let k = Math.ceil(cx-half); k <= cx+half; k++) paper[j*W+wrap(k)] = shade
    }
  }
}

function pine(x, y, h, shade, spread = .18, lean = between(-.065,.065)) {
  const bend = between(-.058,.058), base = between(.06,.44), tall = h > 120
  const trunk = t => x + h * (lean * t + bend * Math.sin(5 * t) * t + .0013 * Math.sin(23 * t))
  const levels = tall ? Math.round(between(51,85)) : 18
  for (let i = 0; i < levels; i++) {
    const t = i / levels, ox = trunk(t), oy = y - h * t
    limb(ox, oy, trunk(t + 1/levels) - ox, -h/levels, .009 * h * (1 - t) + .72, .008 * h * (1 - t) + .6, shade)
    if (t < base && (rand() < .85 || !tall)) continue
    const broken = t < base || rand() < .139
    const shape = (.95 + .23 * Math.sin(29 * t)) * (1 - t) ** (.55 + lean * 3)
    for (const side of [-1,1]) {
      if (rand() < .14) continue
      const length = h * spread * side * shape * between(.22, 1.46)
      const droop = between(.13, .59) - t * .54
      const dx = length * (broken ? .45 : 1), dy = Math.abs(dx) * droop - .014 * h
      const r = Math.max(.78, h * .0038)
      limb(ox, oy, dx * .65, dy * .8, r, r * .6, shade)
      limb(ox + dx*.65, oy + dy*.8, dx * .35, dy * .2 - .01 * h, r*.6, .65, shade)
      if (broken) continue
      const tips = tall ? 19 : 5
      for (let j = 0; j < tips; j++) {
        const f = between(.08,1), px = ox + dx * f, py = oy + dy * Math.sin(f * 1.42) - f*f*.01*h
        const len = h * between(.012,.077) * (1 - t * .69) * (1.2 - f * .46)
        const u = side * len * between(.05,.99), v = -len * between(-.62,1.26)
        limb(px, py, u, v, Math.max(1.1, .16 * len), .9, shade)
        if (tall) for (let s = 0; s < 6; s++) {
          const a = rand()
          limb(px+u*a, py+v*a, between(-.35,.5)*len, -between(-.32,.56)*len, .15 * len + .42, .7, shade)
        }
      }
    }
  }
}

// The lower treeline is discontinuous. Keep open views between the groups.
for (const layer of [0,1,2]) {
  const line = relief(7 + layer * 4, 8, .53, .3), canopy = relief(32, 5, .64)
  const ground = x => horizon - deg * ([1.35, .47, -.35][layer] + line(x) * [.81, 1.18, 1.42][layer])
  const shade = [15,7,1][layer]
  for (let x = 0; x < W; x++) {
    const y0 = ground(x)
    for (let y = Math.floor(y0); y < H; y++) paper[y*W+x] = shade + rand() * (layer === 2 ? 2 : 4)
    if (layer !== 2 && rand() < .12) {
      const h = deg * (layer ? 2.3 : 1.1) * (.12 + clamp(canopy(x)) * rand())
      pine(x,y0+4,h,shade)
    }
    if (layer === 2) {
      if (rand() < .65) limb(x,y0+2,between(-5,6),-between(3,14)*(.37+clamp(canopy(x))),1,.62,shade)
    }
  }
  if (layer === 2) for (const [az,h,spread,tilt] of [
    [21,10,.23,.04], [26,14.1,.27,-.08], [31.6,6.7,.2,.025], [33,4.4,.22,-.05], [37,7,.13,.01],
    [67,9,.21,.09], [81,4.3], [77,12.2,.18,-.08], [74,7], [70,9.2],
    [100,5.5], [104,4.1], [117,6.5], [118.6,3.8], [151,4.7], [154,11.6,.245,-.078], [158,6.5],
    [185,13.1,.25,-.056], [184,7.3], [189,4.4], [193,10], [195,6], [222,11.5,.16,-.06],
    [257,6.9], [260,8.3], [277,4.5], [293,8.8,.23,-.06], [293,4.2],
    [317,13.4,.22,-.06], [320,8.9], [323,6], [342,4.3], [343,5.4], [345,8.7,.28,.036], [341,7.1,.28,-.058],
  ]) {
    const x = az * deg
    pine(x, ground(x)+12, deg*h, 0, spread, tilt)
  }
}

const bytes = Buffer.alloc(4 * width * height)
for (let i = 0; i < width * height; i++) {
  let value = 0, n = 0
  const origin = Math.floor(i/width)*scale*W + i%width*scale
  for (let y = 0; y < scale; y++) for (let x = 0; x < scale; x++) {
    const a = paper[origin+y*W+x]
    if (a < 255) { value += a; n++ }
  }
  bytes[i*4] = bytes[i*4+1] = bytes[i*4+2] = n ? Math.round(value / n) : 0
  bytes[i*4+3] = Math.round(255 * n / (scale * scale))
}
const header = 'P7\nWIDTH 8192\nHEIGHT 640\nDEPTH 4\nMAXVAL 255\nTUPLTYPE RGB_ALPHA\nENDHDR\n'
execFileSync('cwebp', ['-quiet', '-m', '6', '-q', '85', '-o',
  'src/components/experiences/worlds/night-sky/art/ridge-data.webp', '--', '-'],
{ input: Buffer.concat([Buffer.from(header), bytes]) })
