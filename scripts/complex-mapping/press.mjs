// Pack the straight drawing, empty desk and loose tools. There is no spiral,
// magnification or frame of the unrolling animation in any of these assets.
import { createRequire } from 'node:module'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const require = createRequire(import.meta.url)
const sharp = require(require.resolve('sharp', {
  paths: [process.cwd(), join(process.cwd(), 'node_modules/.pnpm/sharp@0.34.5/node_modules')],
}))
const art = 'src/components/experiences/worlds/complex-mapping/art'
await mkdir(art, { recursive: true })

async function pack(name, source, start, min, maxWidth) {
  let width = maxWidth
  for (;;) {
    const { data, info } = await source.clone().resize(width).raw().toBuffer({ resolveWithObject: true })
    let quality = start
    for (; quality >= min; quality -= 3) {
      const bytes = await sharp(data, { raw: info }).webp({ quality, effort: 5, smartSubsample: true }).toBuffer()
      if (bytes.length < 299000) {
        await writeFile(join(art, name + '.webp'), bytes)
        console.log(name, info.width, info.height, quality, bytes.length)
        return
      }
    }
    width = Math.round(width * .935)
  }
}

async function drawing() {
  const { data, info } = await sharp('out/render/canal.png').removeAlpha().raw().toBuffer({ resolveWithObject: true })
  const width = info.width
  // Ink the high-contrast edges. The registration follows the wood grain, so a
  // uniform line does not look like an extruded computer outline at high zoom.
  const plate = Buffer.from(data)
  const sample = i => (data[i] + 2 * data[i + 1] + data[i + 2]) * .25
  for (let y = 2; y < width - 2; y++) {
    for (let x = 2; x < width - 2; x++) {
      const r = Math.hypot(x + .5 - width / 2, y + .5 - width / 2) / width * 2
      const i = (x + y * width) * 3
      if (r > 1.006 || r < .161) {
        plate[i] = 249
        plate[i + 1] = 239
        plate[i + 2] = 207
        continue
      }
      const lit = sample(i)
      const low = Math.min(sample(i - 3), sample(i + 3), sample(i - width * 3), sample(i + width * 3))
      const delta = Math.max(0, lit - low - 17)
      const mark = Math.min(.49, delta / 312)
      for (let c = 0; c < 3; c++) {
        const base = data[i + c]
        plate[i + c] = Math.max(0, Math.min(255, base + .043 * (base - 109) + ([15, 26, 39][c] - base) * mark))
      }
    }
  }
  const block = sharp(plate, { raw: info })
  const central = Math.floor(width * .4 / 2) * 2
  const edge = (width - central) / 2
  // The smallest aperture can cover the entire screen. A second impression of
  // the central 40% avoids upsampling at the curled end of a turn.
  await pack('street', block, 83, 74, Math.min(width, 2048))
  await pack('alcove', block.extract({ left: edge, top: edge, width: central, height: central }), 88, 79, Math.min(central, 1740))
}

for (const part of process.argv.slice(2)) {
  if (part === 'street') await drawing()
  else if (part === 'tools') {
    await pack(part, sharp('out/render/tools.png'), 92, 82, 1312)
  } else if (part === 'table' || part === 'portrait') {
    const board = sharp('out/render/' + part + '.png')
    await pack(part, board, 89, 78, Math.min((await board.metadata()).width, part === 'table' ? 2360 : 1560))
  } else throw new Error(part)
}
