#!/usr/bin/env node
/**
 * Packs the star list of the Milky Way view. usage: node pack-stars.mjs <stars.bin> <stars.gz> [how many]
 *
 * In:  8 bytes per star, brightest first: octahedral direction (2 × int16), colour (3 × uint8), brightness (uint8).
 * Out: count, then byte blocks: the gap to the previous star on a 14-bit grid (3 blocks), red, green, blue, brightness; gzip.
 * Stars standing next to each other in the file are neighbours in the sky, so the gaps are small and pack well.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'

const [source, target, keep] = process.argv.slice(2)
const raw = readFileSync(source), n = Math.min(raw.length / 8, Number(keep ?? 1e9))
const grid = v => Math.min(16383, Math.max(0, Math.floor((v + 32767) / 32767 * 8192)))
const coarse = (v, bits) => { const kept = v >> (8 - bits); return Math.round(kept * 255 / (2 ** bits - 1)) }
const stars = Array.from({ length: n }, (_, i) => ({ key: grid(raw.readInt16LE(8 * i + 2)) * 16384 + grid(raw.readInt16LE(8 * i)), i })).sort((a, b) => a.key - b.key)
const out = Buffer.alloc(4 + 7 * n)
out.writeUInt32LE(n)
let last = 0
stars.forEach(({ key, i }, j) => {
  let gap = key - last
  if (gap > 0xffffff) throw new Error('gap too wide for three bytes')
  last = key
  for (let k = 0; k < 3; k++) { out[4 + k * n + j] = gap & 255; gap >>= 8 }
  for (let k = 0; k < 3; k++) out[4 + (3 + k) * n + j] = coarse(raw[8 * i + 4 + k], 5)
  out[4 + 6 * n + j] = coarse(raw[8 * i + 7], 7)
})
const packed = gzipSync(out, { level: 9 })
writeFileSync(target, packed)
console.log(`${n} stars, ${raw.length} -> ${packed.length} bytes`)
