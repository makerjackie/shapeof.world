/**
 * Writes what the native screens need to know about each world: src/generated/worlds.ts and the small covers in
 * assets/worlds/. Everything comes from the website's catalogue and covers; nothing here is written by hand.
 */
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'
import { app, BRIDGE_VERSION, commit, readJson, readPack, readWorld, site } from './lib/pack.mjs'

const covers = path.join(app, 'assets/worlds'), generated = path.join(app, 'src/generated')

/** A crop with the subject a little above the middle, because the words stand at the bottom. */
async function cut(source, target, width, height, focus) {
  const image = sharp(source), { width: w, height: h } = await image.metadata()
  const tall = Math.min(h, Math.round((w * height) / width)), wide = Math.min(w, Math.round((tall * width) / height))
  const top = Math.round(Math.min(h - tall, Math.max(0, h * focus - tall * 0.46)))
  await image.extract({ left: Math.round((w - wide) / 2), top, width: wide, height: tall })
    .resize(width, height).webp({ quality: 80, smartSubsample: true, effort: 6 }).toFile(target)
}

export async function writeCatalog() {
  const pack = readPack(), credits = readJson(path.join(app, 'credits.json'))
  await rm(covers, { recursive: true, force: true })
  await mkdir(covers, { recursive: true })
  await mkdir(generated, { recursive: true })
  const list = []
  for (const { id, focus } of pack.worlds) {
    const world = await readWorld(id), en = world.translations.en
    await cut(path.join(site, 'public', world.posterMobile), path.join(covers, `${id}-tall.webp`), 600, 800, focus)
    // The wide covers keep their subject right of the middle, clear of the words on the website.
    const [x] = (world.posterPosition ?? '50% 50%').split(' ').map(Number.parseFloat)
    await sharp(path.join(site, 'public', world.poster)).resize(1040, 650).webp({ quality: 80, smartSubsample: true, effort: 6 }).toFile(path.join(covers, `${id}-wide.webp`))
    list.push(`  {
    id: ${JSON.stringify(id)},
    accent: ${JSON.stringify(world.accent)},
    title: ${JSON.stringify({ zh: world.title, en: en.title })},
    question: ${JSON.stringify({ zh: world.question, en: en.question })},
    hook: ${JSON.stringify({ zh: world.posterHook, en: en.posterHook })},
    topic: ${JSON.stringify({ zh: world.topicLabel, en: en.topicLabel })},
    seconds: ${world.duration},
    focusX: ${(x || 50) / 100},
    poster: ${JSON.stringify({ tall: world.posterMobile, wide: world.poster })},
    cover: { tall: require('../../assets/worlds/${id}-tall.webp'), wide: require('../../assets/worlds/${id}-wide.webp') },
    made: ${JSON.stringify({ zh: world.posterSource, en: en.posterSource })},
    credits: ${JSON.stringify(credits[id] ?? [])},
    sources: ${JSON.stringify(world.sources.map(({ label, labelEn, url }) => ({ zh: label, en: labelEn, url })))},
  }`)
  }
  const { worlds: _, $comment: __, ...about } = pack
  await writeFile(path.join(generated, 'worlds.ts'), `// Written by scripts/catalog.mjs. Do not edit.
import type { Shelf, World } from '../data/types'

export const pack = ${JSON.stringify({ id: about.id, version: about.version, title: about.title, bridgeVersion: BRIDGE_VERSION, commit: commit() })}

export const worlds: World[] = [
${list.join(',\n')},
]

export const shelves: Shelf[] = ${JSON.stringify(about.shelves, null, 2)}
`)
  const notices = await readFile(path.join(app, 'NOTICES.txt'), 'utf8')
  await writeFile(path.join(generated, 'notices.ts'), `// Written by scripts/catalog.mjs from NOTICES.txt.\nexport const notices = ${JSON.stringify(notices.trim())}\n`)
  return pack
}

if (import.meta.main) {
  const pack = await writeCatalog()
  console.log(`Catalogue written for ${pack.worlds.length} worlds.`)
}
