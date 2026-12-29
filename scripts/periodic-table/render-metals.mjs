// From the repository root: node scripts/periodic-table/render-metals.mjs
// Only a C++17 compiler and the existing workspace install are needed.
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'

const root = resolve(import.meta.dirname, '../..')
const require = createRequire(import.meta.url)
const sharp = require(require.resolve('sharp', { paths: [join(root, 'node_modules/.pnpm')] }))
const dest = join(root, 'public/assets/worlds/periodic-table/metals.webp')
const out = join(root, 'out')
mkdirSync(out, { recursive: true })
const tmp = mkdtempSync(join(out, 'render-metals-'))
const renderer = join(tmp, 'render')
const width = 216, height = 184, columns = 4, frames = 22
try {
  execFileSync(process.env.CXX || 'c++', ['-O3', '-std=c++17', '-pthread', join(import.meta.dirname, 'metals.cpp'), '-o', renderer], { stdio: 'inherit' })
  execFileSync(renderer, [tmp, '4', ...Array.from({ length: frames }, (_, i) => String(i))], { stdio: 'inherit' })
  const tiles = []
  for (let y = 0; y < frames; y++) for (let x = 0; x < columns; x++) {
    const input = readFileSync(join(tmp, `${x}-${String(y).padStart(2, '0')}.rgba`))
    tiles.push({ input, raw: { width, height, channels: 4 }, left: x * width, top: y * height })
  }
  const create = { width: columns * width, height: frames * height, channels: 4, background: '#00000000' }
  const info = await sharp({ create }).composite(tiles).webp({ quality: 85, alphaQuality: 80, effort: 6 }).toFile(dest)
  console.log('Rendered', dest, info.size, 'bytes')
} finally {
  rmSync(tmp, { recursive: true, force: true })
}
