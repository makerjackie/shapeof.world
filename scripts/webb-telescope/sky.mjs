/**
 * node scripts/webb-telescope/sky.mjs <hiptyc_2020_4k.exr> <land_ocean_ice_cloud_2048.jpg>
 * Sources, downloads and credits in the world's SOURCES.md. Uses cwebp (libwebp).
 * Keep a small HDR point list instead of shipping a 20 MB star map.
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'
import { FloatType } from 'three'
import { EXRLoader } from 'three/addons/loaders/EXRLoader.js'

const art = resolve(import.meta.dirname, '../../src/components/experiences/worlds/webb-telescope/art')
mkdirSync(art, { recursive: true })
const exr = readFileSync(process.argv[2])
const { data, width, height } = new EXRLoader().setDataType(FloatType).parse(exr.buffer.slice(exr.byteOffset, exr.byteOffset + exr.byteLength))
if (width !== 4096 || height !== 2048) throw new Error('Use the 4k celestial (not galactic) map')
const stars = []
const bright = i => data[i * 4 + 1] * .66 + data[i * 4] * .24 + data[i * 4 + 2] * .10
// EXRLoader returns the south pole first. Integrate a 3x3 footprint,
// accounting for the distortion near the poles. Ignore the diffuse sky.
for (let i = width; i < width * (height - 1); i++) {
  const y = Math.floor(i / width), x = i % width
  const peak = bright(i)
  if (peak < .028 || !x || x === width - 1) continue
  let flux = 0, warmth = 0, strongest = true
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const j = i + dx + dy * width, f = bright(j)
    if (f > peak || (f === peak && j < i)) strongest = false
    flux += f
    warmth += data[4 * j] - data[4 * j + 2]
  }
  if (strongest) stars.push({ x, y, power: flux * Math.sin(Math.PI * (y + .5) / height), colour: warmth / flux })
}
stars.sort((a, b) => b.power - a.power)
const list = stars.slice(0, 28000), buffer = Buffer.alloc(list.length * 4)
for (const [i, point] of list.entries()) {
  const level = Math.max(1, Math.min(63, Math.round(9 * Math.log2(point.power / list.at(-1).power) + 1)))
  const tint = Math.max(0, Math.min(7, Math.round(point.colour * 5 + 3)))
  buffer.writeUInt32LE((point.x | (point.y << 12) | (level << 23) | (tint << 29)) >>> 0, 4 * i)
}
writeFileSync(resolve(art, 'sky.bin'), buffer)
execFileSync('cwebp', ['-quiet', '-m', '6', '-resize', '512', '256', '-q', '75', process.argv[3], '-o', resolve(art, 'earth.webp')])
