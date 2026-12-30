/**
 * Writes what the native screens need to know about each world: src/generated/worlds.ts and the small covers in
 * assets/worlds/. Everything comes from the website's catalogue, notes and covers; nothing here is written by hand.
 */
import { existsSync } from 'node:fs'
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'
import { creditsOf } from './lib/credits.mjs'
import { app, BRIDGE_VERSION, commit, readJson, readNames, readPack, sha256, site } from './lib/pack.mjs'
import { pieces } from './lib/words.mjs'

const covers = path.join(app, 'assets/worlds'), generated = path.join(app, 'src/generated')

/** A crop with the subject a little above the middle, because the words stand at the bottom. */
async function cut(source, target, width, height, focus) {
  const image = sharp(source), { width: w, height: h } = await image.metadata()
  const tall = Math.min(h, Math.round((w * height) / width)), wide = Math.min(w, Math.round((tall * width) / height))
  const top = Math.round(Math.min(h - tall, Math.max(0, h * focus - tall * 0.46)))
  await image.extract({ left: Math.round((w - wide) / 2), top, width: wide, height: tall })
    .resize(width, height).webp({ quality: 80, smartSubsample: true, effort: 6 }).toFile(target)
}

/** Cutting 176 pictures takes a while, so only the ones whose cover or focus changed are cut again. */
async function cutCovers(worlds) {
  await mkdir(covers, { recursive: true })
  const noteFile = path.join(covers, '.made.json'), before = existsSync(noteFile) ? readJson(noteFile) : {}, now = {}
  const recipe = sha256(await readFile(import.meta.filename))
  for (const { id, focus, world } of worlds) {
    const tall = path.join(site, 'public', world.posterMobile), wide = path.join(site, 'public', world.poster)
    now[id] = sha256(`${recipe} ${focus} ${sha256(await readFile(tall))} ${sha256(await readFile(wide))}`)
    if (before[id] === now[id]) continue
    await cut(tall, path.join(covers, `${id}-tall.webp`), 600, 800, focus)
    await sharp(wide).resize(1040, 650).webp({ quality: 80, smartSubsample: true, effort: 6 }).toFile(path.join(covers, `${id}-wide.webp`))
  }
  for (const name of await readdir(covers)) if (name.endsWith('.webp') && !now[name.replace(/-(?:tall|wide)\.webp$/u, '')]) await rm(path.join(covers, name))
  await writeFile(noteFile, JSON.stringify(now))
}

/**
 * The notes are written for whoever builds a world. credits.json says the same in one short line for whoever reads the
 * app, or null where a note names nothing that came from outside. A note that is new or has changed is shown as it
 * stands until somebody shortens it, so nobody's name can go missing.
 */
function shortened(credits, words, missing) {
  const said = new Map()
  for (const { text, license, url } of credits) {
    const key = sha256(text).slice(0, 10), own = words[key]
    if (own === null) continue
    if (!own && /\p{Script=Han}/u.test(text)) missing.set(key, text)
    const zh = own?.zh ?? text
    said.set(zh, { zh, en: own?.en ?? text, license: own?.license ?? license.replace('公有领域', 'Public domain').replace(/^[Pp]ublic domain$/u, 'Public domain').replace(/版权限制|可自由使用|^NASA .*/u, 'Public domain').replace(/^CC-?BY/u, 'CC BY'), url })
  }
  return [...said.values()]
}

export async function writeCatalog(pack, needs) {
  const { shortNames, worldKeywords } = await readNames(), shorter = readJson(path.join(app, 'credits.json')), missing = new Map()
  const ids = new Set(pack.worlds.map(({ id }) => id))
  await mkdir(generated, { recursive: true })
  await cutCovers(pack.worlds)
  const list = pack.worlds.map(({ id, field, world }) => {
    const en = world.translations.en, short = (title, poster) => (poster && poster.length < title.length ? poster : title)
    const [x] = (world.posterPosition ?? '50% 50%').split(' ').map(Number.parseFloat)
    const files = (needs[id] ?? []).filter((name) => /^assets\/[^/]+\//u.test(name) && !name.startsWith('assets/posters/')).map((name) => `/${name}`)
    const name = shortNames[id] ?? { zh: short(world.title, world.posterTitle), en: short(en.title, en.posterTitle) }
    return `  {
    id: ${JSON.stringify(id)}, field: ${JSON.stringify(field)}, graphic: ${world.graphic === true},
    name: ${JSON.stringify(name)}, pieces: ${JSON.stringify({ name: pieces(name.zh), question: pieces(world.question) })},
    question: ${JSON.stringify({ zh: world.question, en: en.question })},
    search: ${JSON.stringify([world.title, world.posterTitle, world.topicLabel, en.title, en.posterTitle, en.topicLabel, worldKeywords[id] ?? ''].join(' ').toLowerCase())},
    focusX: ${(x || 50) / 100},
    poster: ${JSON.stringify({ tall: world.posterMobile, wide: world.poster })},
    cover: { tall: require('../../assets/worlds/${id}-tall.webp'), wide: require('../../assets/worlds/${id}-wide.webp') },
    made: ${JSON.stringify({ zh: world.posterSource, en: en.posterSource })},
    credits: ${JSON.stringify(shortened(creditsOf(id, files, ids), shorter, missing))},
    sources: ${JSON.stringify(world.sources.map(({ label, labelEn, url }) => ({ zh: label, en: labelEn, url })))},
  }`
  })
  // The large picture changes every day and every subject takes its turn: first the best of each shelf, then the next.
  const calm = new Set(pack.worlds.filter(({ world }) => !world.graphic).map(({ id }) => id))
  const turns = pack.shelves.map((shelf) => shelf.worlds.slice(0, 5).filter((id) => calm.has(id)))
  const leads = [...new Set([0, 1, 2, 3, 4].flatMap((turn) => turns.flatMap((shelf) => shelf[turn] ?? [])))]
  await writeFile(path.join(generated, 'worlds.ts'), `// Written by scripts/catalog.mjs. Do not edit.
import type { Shelf, World } from '../data/types'

export const pack = ${JSON.stringify({ id: pack.id, version: pack.version, bridgeVersion: BRIDGE_VERSION, commit: commit() })}

export const worlds: World[] = [
${list.join(',\n')},
]

export const shelves: Shelf[] = ${JSON.stringify(pack.shelves, null, 2)}

/** All of them, in the order of the website's wall. */
export const wall: string[] = ${JSON.stringify(pack.wall)}

/** Worlds that take turns as the large picture on the home page. */
export const leads: string[] = ${JSON.stringify(leads)}
`)
  // NOTICES.txt holds the texts of the licences and what the native half is made of; the packages inside the page are counted by the build.
  const notices = await readFile(path.join(app, 'NOTICES.txt'), 'utf8'), packages = readJson(path.join(app, 'runtime-dist/packages.json'))
  const inside = Object.entries(Object.groupBy(packages, ({ license }) => license)).map(([license, list]) => `${license}\n${list.map(({ name, version, copyright }) => `  ${name} ${version}${copyright ? ` · ${copyright.replace(/ \(https?:[^)]*\)/u, '')}` : ''}`).join('\n')}`)
  const unknown = Object.keys(Object.groupBy(packages, ({ license }) => license)).filter((license) => !/^(?:MIT|CC0-1\.0|Zlib|Apache-2\.0|OFL-1\.1)$/u.test(license))
  if (unknown.length) throw new Error(`NOTICES.txt has no text for ${unknown.join(', ')}`)
  await writeFile(path.join(generated, 'notices.ts'), `// Written by scripts/catalog.mjs from NOTICES.txt.\nexport const notices = ${JSON.stringify(`${notices.trim()}\n\nPackages inside the worlds\n\n${inside.join('\n\n')}`)}\n`)
  if (missing.size) console.log(`${missing.size} notes have no short line in credits.json yet and are shown as they stand:\n  ${[...missing].map((one) => one.join('  ')).join('\n  ')}`)
}

if (import.meta.main) {
  const pack = await readPack(), needs = path.join(app, 'runtime-dist/needs.json')
  if (!existsSync(needs)) throw new Error('Run pnpm runtime first: it finds out which files each world uses.')
  await writeCatalog(pack, readJson(needs))
  console.log(`Catalogue written for ${pack.worlds.length} worlds.`)
}
