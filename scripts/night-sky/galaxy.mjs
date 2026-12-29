// node scripts/night-sky/galaxy.mjs out/data/milkyway_2020_4k.exr
// NASA SVS 4851. Linear RGB in ICRF/J2000, with Hipparcos and Tycho already removed.
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { EXRLoader } from 'three/addons/loaders/EXRLoader.js'
import { FloatType } from 'three'

const { width: w, height: h, data } = new EXRLoader().setDataType(FloatType).parse(readFileSync(process.argv[2]).buffer)
if (w !== 4096 || h !== 2048) throw Error('Use the celestial 4K layer')
const n = w * h, sizes = [1, 5, 24]
const pixels = Buffer.alloc(n * 3)

// Separable box filters, periodic only in right ascension.
function blur(source, r) {
  const tmp = new Float32Array(n), out = new Float32Array(n), scale = 1 / (2 * r + 1)
  for (let y = 0; y < h; ++y) {
    // A pixel covers cos(dec) times as much sky east-west as it does
    // north-south. Filter the high-latitude caps in angular units so a
    // dense patch at the pole does not turn into radial streaks.
    const cos = Math.sin(Math.PI * (y + .5) / h)
    const t = Math.min(1, Math.max(0, (.68 - cos) / .28))
    const span = Math.min(w/2 - 1, Math.round((r + .5) * (1 + t*t*(3-2*t)*(1/cos-1)) - .5))
    let sum = 0
    const at = x => source[y * w + ((x + w) % w)]
    for (let x = -span; x <= span; ++x) sum += at(x)
    for (let x = 0; x < w; ++x) {
      tmp[y * w + x] = sum / (2 * span + 1)
      sum += at(x + span + 1) - at(x - span)
    }
  }
  for (let x = 0; x < w; ++x) {
    let sum = 0
    const at = y => tmp[Math.max(0, Math.min(h - 1, y)) * w + x]
    for (let y = -r; y <= r; ++y) sum += at(y)
    for (let y = 0; y < h; ++y) {
      out[y * w + x] = sum * scale
      sum += at(y + r + 1) - at(y - r)
    }
  }
  return out
}

for (let c = 0; c < 3; c++) {
  const raw = new Float32Array(n)
  for (let i = 0; i < n; ++i) raw[i] = data[4 * i + c]
  // In the sparse fields a few Gaia sources would otherwise produce
  // large, soft disks after downsampling. Limit spikes before filtering.
  const neighbourhood = blur(raw, 3)
  for (let i = 0; i < n; ++i) raw[i] = Math.min(raw[i], 2.1 * neighbourhood[i] + .004)
  const [fine, local, broad] = sizes.map(r => blur(raw, r))
  for (let i = 0; i < n; ++i) {
    // Clip isolated spikes. Keep fine grain in the plane, dark lanes and broad halos.
    const a = Math.min(1, Math.max(0, (local[i] - .011) * 10))
    const light = raw[i]
    const value = (.51 - .17 * a) * fine[i] + (.41 - .39 * a) * local[i] + (.08 + .56 * a) * light
    const detail = Math.pow((value + .008) / (broad[i] + .008), .38)
    const density = Math.max(0, value - .009) * detail
    const row = h - 1 - Math.floor(i / w) // EXRLoader returns the south pole first.
    pixels[3 * (row * w + i % w) + c] = Math.min(255, Math.round(255 * Math.asinh(17 * density) / 3.58))
  }
}
execFileSync('cwebp', ['-quiet', '-m', '6', '-q', '77', '-o',
  'src/components/experiences/worlds/night-sky/art/milky-way-data.webp', '--', '-'], {
  input: Buffer.concat([Buffer.from('P6\n4096 2048\n255\n'), pixels]),
})
