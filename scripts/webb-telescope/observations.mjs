/**
 * node scripts/webb-telescope/observations.mjs <download directory>
 * Published images, pixel scales, authors and licences in SOURCES.md.
 * No resampling or compositing between telescopes. Both receive the same
 * rigid registration, crop and reduction, including at the edge of the field.
 */
import { createRequire } from 'node:module'
import { readdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { diffraction } from './pupil.mjs'

const store = resolve(import.meta.dirname, '../../node_modules/.pnpm')
const sharp = createRequire(import.meta.url)(
  resolve(
    store,
    readdirSync(store).find((d) => /^sharp@/.test(d)),
    'node_modules/sharp',
  ),
)
const art = resolve(import.meta.dirname, '../../src/components/experiences/worlds/webb-telescope/art')
const file = (name) => resolve(art, name + '.webp')
const reference = async (name, w, h) => {
  const source = sharp(resolve(process.argv[2], name))
  const { width, height } = await source.metadata()
  if (w !== width || h !== height) throw new Error('Unexpected raster size for ' + name)
  return source.toColourspace('srgb')
}

// Stay within the common footprint of WFC3 and NIRCam. The corners in
// ESA's north-up presentation include blank pixels from the other field.
for (const [name, id] of [
  ['hubble', 'weic2216f'],
  ['webb', 'weic2216e'],
]) {
  const picture = await reference(id + '.jpg', 3835, 4000)
  const { data, info } = await picture
    .rotate(-52)
    .extract({ left: 1200, top: 1550, width: 3040, height: 2320 })
    .resize(1520)
    .raw()
    .toBuffer({ resolveWithObject: true })
  // Split the very detailed NIRCam frame into two local strips.
  const tiles = name === 'webb' ? ['webb-top', 'webb-bottom'] : [name]
  for (const [i, part] of tiles.entries()) {
    const height = info.height / tiles.length
    await sharp(data, { raw: info })
      .extract({ left: 0, top: i * height, width: info.width, height })
      .webp({ quality: 85, effort: 6, smartSubsample: true })
      .toFile(file(part))
  }
}

const deep = await reference('weic2209a.jpg', 3920, 4000)
await deep
  .extract({ left: 64, top: 1040, width: 2440, height: 2080 })
  .resize(1830)
  .webp({ quality: 89, effort: 6, smartSubsample: true })
  .toFile(file('smacs'))

// Initial NIRCam segment identification mosaic, 2487 x 1685. Use the labelled
// release only for identification. Find the light centroid on the clean data.
const mosaic = await reference('alignment_mosaic_compressed.png', 2487, 1685)
const pixels = await mosaic.greyscale().raw().toBuffer()
const seeds = [
  [333, 380],
  [434, 383],
  [519, 151],
  [380, 66],
  [267, 319],
  [221, 371],
  [325, 383],
  [568, 302],
  [664, 405],
  [250, 240],
  [67, 325],
  [200, 458],
  [403, 256],
  [338, 176],
  [230, 310],
  [264, 219],
  [161, 407],
  [285, 218],
]
const centres = seeds.map(([u, v]) => {
  const x = Math.round((u * 2487) / 760),
    y = Math.round((v * 1685) / 515)
  let total = 0,
    sx = 0,
    sy = 0
  for (let i = -11; i <= 11; i++)
    for (let j = -11; j <= 11; j++) {
      const intensity = Math.max(0, pixels[(y + j) * 2487 + x + i] - 60)
      total += intensity
      sx += intensity * i
      sy += intensity * j
    }
  if (total < 500) throw new Error('Missed star')
  return [Math.round(x + sx / total), Math.round(y + sy / total)]
})
const tile = 80
const atlas = Buffer.alloc(centres.length * tile * tile)
for (const [n, [x, y]] of centres.entries()) {
  const others = centres.filter((_, i) => i !== n)
  for (let i = -tile / 2; i < tile / 2; i++)
    for (let j = -tile / 2; j < tile / 2; j++) {
      const r = Math.hypot(i, j),
        next = Math.min(...others.map(([a, b]) => Math.hypot(x + i - a, y + j - b)))
      const fade = Math.max(0, Math.min(1, (next - r) / 6, (tile / 2 - r) / 10))
      const k = (((n / 6) | 0) * tile + tile / 2 + j) * 6 * tile + (n % 6) * tile + tile / 2 + i
      atlas[k] = Math.round(fade * Math.max(0, pixels[(y + j) * 2487 + x + i] - 5))
    }
}
writeFileSync(resolve(art, 'centres.json'), JSON.stringify(centres) + '\n')
await sharp(atlas, { raw: { width: 6 * tile, height: 3 * tile, channels: 1 } })
  .webp({ lossless: true, effort: 6 })
  .toFile(file('images'))
const star = diffraction()
await sharp(star.data, { raw: { width: star.size, height: star.size, channels: 3 } })
  .webp({ quality: 93, effort: 6 })
  .toFile(file('diffraction'))
