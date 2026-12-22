/**
 * Packs the black hole's tables without losing a bit: the difference to the
 * previous texel, split into byte planes, gzipped. About a third smaller.
 *
 *   node scripts/pack-black-hole.mjs <folder with .dat files>            writes public/assets/black-hole/
 *   node scripts/pack-black-hole.mjs --unpack <folder>                   restores the .dat files there
 *
 * Read by loadPacked() in public/vendor/black-hole/demo.html.
 */
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { gunzipSync, gzipSync } from 'node:zlib'

const packed = resolve(import.meta.dirname, '../public/assets/black-hole')

function pack(raw, stride) {
  const words = new Uint32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length)), n = words.length
  const bytes = Buffer.alloc(1 + n * 4)
  bytes[0] = stride
  for (let i = 0; i < n; i += 1) {
    const step = (words[i] - (i >= stride ? words[i - stride] : 0)) >>> 0
    for (let plane = 0; plane < 4; plane += 1) bytes[1 + plane * n + i] = step >>> (8 * plane)
  }
  return gzipSync(bytes, { level: 9 })
}

export function unpack(file) {
  const bytes = gunzipSync(file), stride = bytes[0], n = (bytes.length - 1) / 4, words = new Uint32Array(n)
  for (let i = 0; i < n; i += 1) {
    const step = bytes[1 + i] | bytes[1 + n + i] << 8 | bytes[1 + 2 * n + i] << 16 | bytes[1 + 3 * n + i] << 24
    words[i] = step + (i >= stride ? words[i - stride] : 0)
  }
  return Buffer.from(words.buffer)
}

const names = (folder, end) => readdirSync(folder, { recursive: true }).filter(name => name.endsWith(end))
if (process.argv[2] === '--unpack') {
  for (const name of names(packed, '.gz')) {
    const out = join(process.argv[3], name.replace(/\.gz$/u, '.dat'))
    mkdirSync(dirname(out), { recursive: true }); writeFileSync(out, unpack(readFileSync(join(packed, name))))
  }
} else if (process.argv[2]) {
  for (const name of names(process.argv[2], '.dat')) {
    const raw = readFileSync(join(process.argv[2], name)), out = join(packed, name.replace(/\.dat$/u, '.gz'))
    const best = [1, 2, 3].map(stride => pack(raw, stride)).sort((a, b) => a.length - b.length)[0]
    if (!unpack(best).equals(raw)) throw new Error(`${name} does not come back the same`)
    mkdirSync(dirname(out), { recursive: true }); writeFileSync(out, best)
    console.log(`${name}  ${raw.length} → ${best.length}`)
  }
}
