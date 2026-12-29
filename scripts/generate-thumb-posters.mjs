import {existsSync, mkdirSync, statSync} from 'node:fs'
import {basename, resolve} from 'node:path'
import {spawnSync} from 'node:child_process'

import {homePicks} from '../src/data/home-curation.ts'
import {isPublicWorldSource, readArchivedWorldIds, readWorldCatalogFiles} from './lib/world-catalog-source.mjs'

/**
 * 生成目录卡 384×256 缩略图，以及首页知识星球用的 128×86 小图。
 * 源图与桌面海报一致（world catalogue 的 poster 字段），按 posterPosition 裁剪。
 * 首页代表作（home-curation.ts 的 homePicks）按版面另有一张 card：横图 1080×675，方图 900×900，竖图 720×1080。
 * ONEWORLD_POSTER_KIND=thumb|orb|card 只生成其中一种。
 */
const root = resolve(import.meta.dirname, '..')
const catalogFiles = readWorldCatalogFiles(root)
const catalogSourceById = new Map(catalogFiles.map(({source}) => [source.match(/^\s*id:\s*'([^']+)'/mu)?.[1], source]))
const kind = process.env.ONEWORLD_POSTER_KIND
const variants = [
  {
    name: 'thumb',
    directory: resolve(root, 'public/assets/posters/thumb'),
    width: 384,
    height: 256,
    quality: '72',
    warnBytes: 25_000,
  },
  {
    name: 'orb',
    directory: resolve(root, 'public/assets/posters/orb'),
    width: 128,
    height: 86,
    quality: '58',
    warnBytes: 6_000,
  },
  // The home page's picks, one file each in the shape its place on the page asks for.
  ...[
    { name: 'wide', width: 1080, height: 675 },
    { name: 'square', width: 900, height: 900 },
    // Cut from the phone poster, which already frames its subject upright.
    { name: 'tall', width: 720, height: 1080, from: (poster) => poster.replace('/posters/', '/posters/mobile/') },
  ].map((variant) => ({
    ...variant,
    directory: resolve(root, 'public/assets/posters/card'),
    quality: '70',
    warnBytes: 80_000,
    only: new Set(homePicks.filter((pick) => pick.shape === variant.name).map((pick) => pick.id)),
  })),
].filter((variant) => !kind || kind === basename(variant.directory))

const cropOverrides = {
  // The trajectory comparison occupies the upper half of the globe; a closer
  // crop keeps all three paths legible in the catalogue card.
  // 对准偏左下的黑洞口取景：大字更清楚，文件也压进 25KB 预算。
  'equation-wormhole': '1100x734+560+700',
  // Keep the spiral core in the small catalogue crop; the landscape master
  // leaves empty stage on the left for overlays.
  // 峡谷四球竞速的中段轨迹集中在画面中上：收紧裁剪让四条彩色轨迹在缩略图里可辨。
}

// The phone poster of the periodic table opens with a specimen card; keep the cells below it.
const tallGravity = {'periodic-table': 'South'}

const posterPattern = /\{\n\s+id: '([^']+)'[\s\S]*?\n\s+poster: '([^']+)'[\s\S]*?\n\s+posterPosition: '([^']+)'/g
const archivedIds = readArchivedWorldIds(root)
const requestedPosterIds = new Set((process.env.ONEWORLD_POSTER_IDS ?? '').split(',').map((id) => id.trim()).filter(Boolean))
const posters = catalogFiles.flatMap(({source}) => [...source.matchAll(posterPattern)]).map((match) => ({
  id: match[1],
  poster: match[2],
  position: match[3],
})).filter((poster) => requestedPosterIds.size > 0
  ? requestedPosterIds.has(poster.id)
  : isPublicWorldSource(catalogSourceById.get(poster.id) ?? '') && !archivedIds.has(poster.id))

if (posters.length === 0) throw new Error('No world posters found in the world catalogues')

function imageGravity(position) {
  const [x = 50, y = 50] = position.split(/\s+/).map((value) => Number.parseFloat(value))
  const horizontal = x < 44 ? 'West' : x > 56 ? 'East' : ''
  const vertical = y < 44 ? 'North' : y > 56 ? 'South' : ''
  return `${vertical}${horizontal}` || 'Center'
}

function runMagick(args, label) {
  const result = spawnSync('magick', args, {cwd: root, stdio: 'inherit'})
  if (result.error?.code === 'ENOENT') {
    throw new Error('ImageMagick is required. Install it with `brew install imagemagick`.')
  }
  if (result.status !== 0) throw new Error(`Failed to generate ${label}`)
}

if (variants.length === 0) throw new Error(`Unknown ONEWORLD_POSTER_KIND=${kind}`)

for (const variant of variants) {
  mkdirSync(variant.directory, {recursive: true})
}

let totalBytes = 0
let generated = 0
for (const poster of posters) {
  const source = resolve(root, 'public', poster.poster.replace(/^\/+/, ''))
  if (!existsSync(source)) {
    console.warn(`${poster.id}: missing source ${source}, skipped`)
    continue
  }

  for (const variant of variants) {
    if (variant.only && !variant.only.has(poster.id)) continue
    const crop = variant.from ? undefined : cropOverrides[poster.id]
    const picture = variant.from ? resolve(root, 'public', variant.from(poster.poster).replace(/^\/+/, '')) : source
    const output = resolve(variant.directory, `${poster.id}.webp`)
    const draw = (quality) => runMagick(crop
      ? [
          source,
          '-crop', crop,
          '+repage',
          '-filter', 'Lanczos',
          '-resize', `${variant.width}x${variant.height}!`,
          '-strip',
          '-define', 'webp:method=6',
          '-quality', quality,
          output,
        ]
      : [
          picture,
          '-filter', 'Lanczos',
          '-resize', `${variant.width}x${variant.height}^`,
          '-gravity', variant.from ? tallGravity[poster.id] ?? 'Center' : imageGravity(poster.position),
          '-extent', `${variant.width}x${variant.height}`,
          '-strip',
          '-define', 'webp:method=6',
          '-quality', quality,
          output,
        ], `${poster.id} ${variant.name}`)

    // Sand and foliage keep more detail than the home page can afford; give up quality a step at a time.
    let quality = Number(variant.quality)
    draw(String(quality))
    while (variant.only && statSync(output).size >= variant.warnBytes && quality > 45) draw(String(quality -= 5))

    const bytes = statSync(output).size
    totalBytes += bytes
    generated += 1
    if (bytes > variant.warnBytes) {
      console.warn(`${poster.id}: ${variant.name} larger than ${Math.round(variant.warnBytes / 1024)} KB (${Math.round(bytes / 1024)} KB)`)
    }
    console.log(`${poster.id.padEnd(30)} ${variant.name}/${basename(output)} ${Math.round(bytes / 1024)} KB`)
  }
}

console.log(`Generated ${generated} images, ${Math.round(totalBytes / 1024)} KB total.`)
