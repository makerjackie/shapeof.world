import {existsSync, mkdirSync, statSync} from 'node:fs'
import {basename, dirname, resolve} from 'node:path'
import {spawnSync} from 'node:child_process'

import {changelogReleases} from '../src/data/changelog.ts'
import firstSeen from '../src/data/generated/world-first-seen.json' with {type: 'json'}
import {arrivalStrip, homeFields, newArrivals} from '../src/data/home-fields.ts'
import {isPublicWorldSource, readArchivedWorldIds, readWorldCatalogFiles} from './lib/world-catalog-source.mjs'

/**
 * 生成目录卡 384×256 缩略图，以及首页图墙用的 128×86 小图。
 * 源图与桌面海报一致（world catalogue 的 poster 字段），按 posterPosition 裁剪。
 * 每排货架的第一张图另有一张 1080×675 的 card。
 * 桌面上首屏同时露出的六张新作共用一张 strip，手机仍单独请求可见的图。
 * ONEWORLD_POSTER_KIND=thumb|orb|card|strip 只生成其中一种。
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
  {
    name: 'card',
    directory: resolve(root, 'public/assets/posters/card'),
    width: 1080,
    height: 675,
    quality: '70',
    warnBytes: 80_000,
    only: new Set(Object.values(homeFields).map((field) => field.picks[0])),
  },
].filter((variant) => !kind || kind === basename(variant.directory))

const cropOverrides = {
  // The opening uses the full kitchen. Centre the small card on the fly and keep all six feet.
  flybody: '1920x1280+597+147',
  // The trajectory comparison occupies the upper half of the globe; a closer
  // crop keeps all three paths legible in the catalogue card.
  // 对准偏左下的黑洞口取景：大字更清楚，文件也压进 25KB 预算。
  'equation-wormhole': '1100x734+560+700',
  // 留住球里的雪山和左边的竹椅。
  wormhole: '1920x1280+610+55',
  // Keep the spiral core in the small catalogue crop; the landscape master
  // leaves empty stage on the left for overlays.
  // 峡谷四球竞速的中段轨迹集中在画面中上：收紧裁剪让四条彩色轨迹在缩略图里可辨。
}

const posterPattern = /\{\n\s+id: '([^']+)'[\s\S]*?\n\s+poster: '([^']+)'[\s\S]*?\n\s+posterPosition: '([^']+)'/g
const archivedIds = readArchivedWorldIds(root)
const requestedPosterIds = new Set((process.env.ONEWORLD_POSTER_IDS ?? '').split(',').map((id) => id.trim()).filter(Boolean))
const catalogue = catalogFiles.flatMap(({source}) => [...source.matchAll(posterPattern)]).map((match) => ({
  id: match[1],
  poster: match[2],
  position: match[3],
}))
const isPublic = (poster) => isPublicWorldSource(catalogSourceById.get(poster.id) ?? '') && !archivedIds.has(poster.id)
const posters = catalogue.filter((poster) => requestedPosterIds.size > 0
  ? requestedPosterIds.has(poster.id)
  : isPublic(poster))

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

if (!variants.length && kind !== 'strip') throw new Error(`Unknown ONEWORLD_POSTER_KIND=${kind}`)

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
    const crop = cropOverrides[poster.id]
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
          source,
          '-filter', 'Lanczos',
          '-resize', `${variant.width}x${variant.height}^`,
          '-gravity', imageGravity(poster.position),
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

if (!kind || kind === 'strip') {
  const ids = newArrivals(catalogue.filter(isPublic).map(({id}) => id), firstSeen, changelogReleases)
  if (ids.length === 6 && (!requestedPosterIds.size || ids.some((id) => requestedPosterIds.has(id)))) {
    const frames = ids.flatMap((id) => {
      const {poster, position} = catalogue.find((item) => item.id === id)
      return ['(', resolve(root, 'public', poster.slice(1)), '-filter', 'Lanczos', '-resize', '384x240^',
        '-gravity', imageGravity(position), '-extent', '384x240', '+repage', ')']
    })
    const output = resolve(root, 'public', arrivalStrip(ids).slice(1))
    mkdirSync(dirname(output), {recursive: true})
    runMagick([...frames, '+append', '-strip', '-define', 'webp:method=6', '-quality', '72', output], 'new arrivals')
    totalBytes += statSync(output).size
    generated += 1
  }
}

console.log(`Generated ${generated} images, ${Math.round(totalBytes / 1024)} KB total.`)
