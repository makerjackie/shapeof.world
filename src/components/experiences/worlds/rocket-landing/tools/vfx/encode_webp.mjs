// Encode packed flipbook atlases (PNG from pack_flipbook.py) as WebP and report the error per
// channel after a round trip. The channels are data (light from one side, coverage, flame light),
// not colour, so lossy chroma subsampling can bleed between them: check before shipping.
//
// Usage (repo root, M1 mini):
//   node src/components/experiences/worlds/rocket-landing/tools/vfx/encode_webp.mjs <in.png> <out.webp> \
//     [--quality 90] [--alpha-quality 100] [--near-lossless 60] [--lossless] [--half] [--opaque]
import { readdirSync, statSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '../../../../../../..')
// sharp is not a dependency of the site; use the copy pnpm keeps for the poster scripts.
const pnpm = resolve(root, 'node_modules/.pnpm')
const sharpDir = readdirSync(pnpm).find((name) => name.startsWith('sharp@'))
if (!sharpDir) throw new Error('sharp not found under node_modules/.pnpm')
const require = createRequire(resolve(pnpm, sharpDir, 'node_modules/sharp/package.json'))
const sharp = require('sharp')

const args = process.argv.slice(2)
const [input, output] = args
const option = (name, fallback) => {
  const i = args.indexOf(`--${name}`)
  return i >= 0 ? Number(args[i + 1]) : fallback
}
const lossless = args.includes('--lossless')
const quality = option('quality', 90)
const alphaQuality = option('alpha-quality', 100)
const nearLossless = option('near-lossless', 0)
const half = args.includes('--half')
const opaque = args.includes('--opaque')

let pipeline = sharp(input)
if (half) {
  const { width, height } = await sharp(input).metadata()
  pipeline = pipeline.resize(Math.round(width / 2), Math.round(height / 2), { kernel: 'lanczos3', fit: 'fill' })
}
if (opaque) pipeline = pipeline.removeAlpha()
const source = await pipeline.clone().ensureAlpha().raw().toBuffer({ resolveWithObject: true })
const webpOptions = lossless
  ? { lossless: true, effort: 6 }
  : nearLossless
    ? { nearLossless: true, quality: nearLossless, effort: 6 }
    : { quality, alphaQuality, smartSubsample: true, effort: 6 }
await pipeline.webp(webpOptions).toFile(output)
const back = await sharp(output).ensureAlpha().raw().toBuffer()
const a = source.data
const n = a.length / 4
const err = [0, 0, 0, 0]
const max = [0, 0, 0, 0]
for (let i = 0; i < a.length; i++) {
  const d = Math.abs(a[i] - back[i])
  err[i % 4] += d * d
  if (d > max[i % 4]) max[i % 4] = d
}
const rms = err.map((e) => Math.sqrt(e / n).toFixed(2))
console.log(
  `${output}: ${statSync(output).size} bytes (${(statSync(output).size / 1024).toFixed(0)} KiB), ${source.info.width}x${source.info.height}, rms error R ${rms[0]} G ${rms[1]} B ${rms[2]} A ${rms[3]} (of 255), max ${max.join('/')}`,
)
