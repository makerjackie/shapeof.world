/**
 * node scripts/webb-telescope/sky.mjs <stars.bin> <milky-way.webp> [land_ocean_ice_cloud_2048.jpg]
 * The shared site catalogue and NASA Blue Marble are documented in SOURCES.md.
 * Make a local, tightly packed sky in the telescope's display coordinates.
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'
import { Vector3 } from 'three'
import { skyRotation } from '../../src/components/experiences/worlds/webb-telescope/sky.ts'

const art = resolve(import.meta.dirname, '../../src/components/experiences/worlds/webb-telescope/art')
mkdirSync(art, { recursive: true })
const records = readFileSync(process.argv[2])
if (records.length !== 45906 * 6) throw new Error('Expected the BSC5 and SAO catalogue through V = 8')
const buffer = Buffer.alloc((records.length / 6) * 4)
const direction = new Vector3()
// Place a star-rich part of the sky behind Webb. One rigid rotation applies
// to the entire sphere, including the reflection in each of the 18 segments.
const orientation = skyRotation()
const clamp = (x, max) => Math.max(0, Math.min(max, Math.round(x)))
for (let i = 0; i < records.length; i += 6) {
  const ra = records.readUInt16BE(i) * ((2 * Math.PI) / 65535)
  const dec = (records.readUInt16BE(i + 2) / 65535 - 0.5) * Math.PI
  const magnitude = (records[i + 4] * 10.5) / 255 - 1.5
  const temperature = 2000 * 25 ** (records[i + 5] / 255)
  direction.set(Math.cos(dec) * Math.sin(ra), Math.sin(dec), Math.cos(dec) * Math.cos(ra)).applyQuaternion(orientation)
  const x = clamp(4096 * (0.5 + Math.atan2(direction.x, direction.z) / (2 * Math.PI)) - 0.5, 4095)
  const y = clamp(2048 * (0.5 + Math.asin(direction.y) / Math.PI) - 0.5, 2047)
  const level = clamp((8.25 - magnitude) * 8, 63)
  const tint = clamp(3 + 5.5 * Math.log(6400 / temperature), 7)
  buffer.writeUInt32LE((x | (y << 12) | (level << 23) | (tint << 29)) >>> 0, (i / 6) * 4)
}
writeFileSync(resolve(art, 'sky.bin'), buffer)
execFileSync('cwebp', [
  '-quiet',
  '-m',
  '6',
  '-resize',
  '1536',
  '768',
  '-q',
  '58',
  process.argv[3],
  '-o',
  resolve(art, 'band.webp'),
])
if (process.argv[4]) {
  execFileSync('cwebp', [
    '-quiet',
    '-m',
    '6',
    '-resize',
    '512',
    '256',
    '-q',
    '75',
    process.argv[4],
    '-o',
    resolve(art, 'earth.webp'),
  ])
}
