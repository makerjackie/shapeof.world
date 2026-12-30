// Split each equirectangular image into quadrants. These reassemble into
// one repeating texture, so sampling across a quadrant edge costs nothing.
// node scripts/equation-wormhole/pack.mjs pass garden
import { execFileSync } from 'node:child_process'
import { readFileSync, statSync } from 'node:fs'
import { resolve } from 'node:path'

const root = resolve(import.meta.dirname, '../..')
const target = resolve(root, 'src/components/experiences/worlds/equation-wormhole/art')
for (const side of process.argv.slice(2)) {
  const input = resolve(root, 'out/work', side + '.png')
  const data = readFileSync(input)
  const width = data.readUInt32BE(16), height = data.readUInt32BE(20)
  const n = 4
  if (width % n) throw Error('Panorama width must be divisible by four')
  for (let i = 0; i < n; i++) {
    const name = side + i + '.webp'
    const output = resolve(target, name)
    const q = +(process.env.QUALITY || (side === 'pass' ? 87 : 86))
    const tw = +(process.env.TILE || 1536)
    execFileSync('cwebp', ['-quiet', '-m', '6', '-sharp_yuv', '-q', String(q),
      '-crop', String(i * width / n), '0', String(width / n), String(height),
      '-resize', String(tw), '0', input, '-o', output])
    console.log(name, statSync(output).size)
  }
}
