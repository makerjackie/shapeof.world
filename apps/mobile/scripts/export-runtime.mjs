/**
 * Builds the page that runs inside the app, for use without a network: runtime-dist/www/.
 *
 *   pnpm runtime            page, every file the worlds ask for, catalogue for the native screens
 *   pnpm runtime --lock     the same, and take the files on this computer as the right ones
 *
 * Which worlds: the website's public ones (scripts/lib/pack.mjs). They come from the website's own source
 * (src/app-runtime + src/components/experiences/worlds); nothing is copied by hand and nothing is patched afterwards.
 * Which files: whatever the built code names (scripts/lib/addresses.mjs).
 */
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { copyFile, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import subsetFont from 'subset-font'
import { writeCatalog } from './catalog.mjs'
import { addressesIn, readBuild } from './lib/addresses.mjs'
import { app, BRIDGE_VERSION, commit, listLocal, lockFile, readJson, readPack, readPublished, runtimeSounds, sha256, site } from './lib/pack.mjs'

const target = path.join(app, 'runtime-dist'), staging = path.join(app, '.runtime-staging')
const pack = await readPack(), ids = pack.worlds.map(({ id }) => id)
const worlds = pack.worlds.map(({ id, world }) => ({ id, accent: world.accent, poster: world.poster, posterMobile: world.posterMobile, title: world.title, posterTitle: world.posterTitle, titleEn: world.translations.en.posterTitle ?? world.translations.en.title }))

await rm(staging, { recursive: true, force: true })
await mkdir(staging, { recursive: true })
const catalog = path.join(staging, 'catalog.json'), built = path.join(staging, 'page')
await writeFile(catalog, JSON.stringify({ worlds, commit: commit() }))
const run = (...args) => execFileSync(process.execPath, args, { cwd: site, stdio: 'inherit', env: { ...process.env, APP_RUNTIME_CATALOG: catalog, APP_RUNTIME_OUT: built } })
if (!existsSync(path.join(site, 'src/paraglide/runtime.js'))) throw new Error('Run pnpm install in the website folder first.')
run(path.join(site, 'node_modules/vite/bin/vite.js'), 'build', '--config', 'src/app-runtime/vite.config.mjs', '--logLevel', 'warn')
await rm(catalog)

const add = async (address, data) => {
  const file = path.join(built, address)
  await mkdir(path.dirname(file), { recursive: true })
  await writeFile(file, data)
}
// Every WebView that can run these worlds reads woff2; the older copies would never be asked for.
for (const name of readdirSync(path.join(built, 'assets'))) if (name.endsWith('.woff')) await rm(path.join(built, 'assets', name))

// Which built files belong to which world, and which addresses they name.
const manifest = readJson(path.join(built, '.vite/manifest.json')), entries = new Map()
/** A script and the styles that come with it. Only the page's main script names those, so they are looked up here. */
const withStyles = (key, seen = new Set()) => {
  if (seen.has(key)) return []
  seen.add(key)
  const { file, css = [], imports = [] } = manifest[key]
  return [...(seen.size === 1 ? [file] : []), ...css, ...imports.filter((other) => !manifest[other].isEntry).flatMap((other) => withStyles(other, seen))]
}
for (const id of ids) {
  const parts = Object.keys(manifest).filter((key) => key.endsWith(`/worlds/${id}/index.tsx`) || key.endsWith(`/experience-en/${id}.json`)).flatMap((key) => withStyles(key))
  if (!parts.length) throw new Error(`${id} is not in the build`)
  entries.set(id, parts)
}
await rm(path.join(built, '.vite'), { recursive: true })
await rename(path.join(built, 'packages.json'), path.join(staging, 'packages.json'))
const build = readBuild(built, ids, entries), own = new Set(build.names.map((name) => `/${name}`))
const lock = readJson(lockFile), renew = process.argv.includes('--lock'), next = {}, holes = [], fetched = new Map()
const sounds = readJson(path.join(site, 'scripts/sound/prompts.json'))
const recordings = new Map(ids.map((id) => [id, runtimeSounds(id, sounds, lock)]))
const soundFiles = new Map([...recordings.values()].flatMap((files) => [...files]))
const known = readJson(path.join(app, 'scripts/unused-addresses.json'))
/** Every world brings its own posters below. Code that carries the whole catalogue also names everybody else's. */
const isOthersPoster = (address, id) => address.startsWith('/assets/posters/') && path.posix.basename(address, '.webp') !== id
const askedBy = (id, names) => {
  const files = new Set(recordings.get(id)?.keys()), beginnings = new Set()
  for (const name of names) if (build.code.has(name)) {
    const found = addressesIn(build.code.get(name))
    for (const file of found.files) files.add(file)
    for (const beginning of found.beginnings) beginnings.add(beginning)
  }
  for (const beginning of beginnings) {
    const matching = [...new Set([...listLocal(beginning), ...Object.keys(lock).filter((address) => address.startsWith(beginning))])]
    if (!matching.length && !known.includes(beginning)) holes.push(`${beginning}… (nothing on this computer or in files.lock.json begins like this)`)
    for (const address of matching) files.add(address)
  }
  return [...files].filter((address) => !own.has(address) && !isOthersPoster(address, id) && !known.includes(address) && !pack.unused.includes(address) && !address.endsWith('.woff')).sort()
}
for (const [id, names] of [['', build.main], ...build.needs]) {
  const asked = askedBy(id, names)
  fetched.set(id, asked)
  for (const address of asked) {
    if (next[address]) continue
    try {
      const sound = soundFiles.get(address)
      const data = await readPublished(address, sound ?? (renew ? undefined : lock[address]))
      next[address] = { bytes: data.length, sha256: sha256(data) }
      await add(address, data)
    } catch (error) { holes.push(`${id}: ${error.message}`) }
  }
}
if (holes.length) throw new Error(`Addresses without a file:\n  ${holes.join('\n  ')}`)
const fresh = Object.keys(next).filter((address) => !lock[address])
if (fresh.length) console.log(`New in files.lock.json: ${fresh.length} files`)
await writeFile(lockFile, `${JSON.stringify(Object.fromEntries(Object.entries(next).sort(([a], [b]) => (a < b ? -1 : 1))), null, 2)}\n`)

for (const world of worlds) {
  const thumb = `/assets/posters/thumb/${world.id}.webp`
  for (const address of [world.poster, world.posterMobile, thumb]) if (!next[address]) { await mkdir(path.dirname(path.join(built, address)), { recursive: true }); await copyFile(path.join(site, 'public', address), path.join(built, address)) }
}

// Phones have no Song type to rely on, so the page brings its own: just the characters it can show.
const shownText = [...build.code.values()].join('') + JSON.stringify(worlds)
const letters = [...new Set(shownText)].filter((letter) => letter >= '\u2000' && letter < '\uff70').join('')
await add('fonts/serif-zh.woff2', await subsetFont(await readFile(path.join(app, 'node_modules/@fontsource/noto-serif-sc/files/noto-serif-sc-chinese-simplified-600-normal.woff2')), letters, { targetFormat: 'woff2' }))

const names = readdirSync(built, { recursive: true }).map((name) => name.split(path.sep).join('/')).filter((name) => statSync(path.join(built, name)).isFile()).sort()
const files = names.map((name) => { const data = readFileSync(path.join(built, name)); return { path: name, bytes: data.length, sha256: sha256(data) } })
const bytes = files.reduce((sum, file) => sum + file.bytes, 0)
await add('manifest.json', `${JSON.stringify({ schemaVersion: 3, id: pack.id, version: pack.version, bridgeVersion: BRIDGE_VERSION, commit: commit(), entry: 'index.html', worlds: ids, bytes, files }, null, 1)}\n`)

// What one world would weigh on its own: docs/PACKS.md and scripts/sizes.mjs.
const needs = Object.fromEntries(worlds.map(({ id, poster, posterMobile }) => [id, [...new Set([...build.needs.get(id), ...fetched.get(id).map((address) => address.slice(1)), poster.slice(1), posterMobile.slice(1), `assets/posters/thumb/${id}.webp`])].sort()]))

await rm(target, { recursive: true, force: true })
await mkdir(target)
await rename(built, path.join(target, 'www'))
await writeFile(path.join(target, 'needs.json'), JSON.stringify(needs, null, 1))
await rename(path.join(staging, 'packages.json'), path.join(target, 'packages.json'))
await rm(staging, { recursive: true, force: true })
await writeCatalog(pack, needs)
const same = Object.values(Object.groupBy(files, (file) => file.sha256)).filter((group) => group.length > 1)
if (same.length) console.log(`The same file twice: ${same.map((group) => group.map((file) => file.path).join(' = ')).join('; ')}`)
console.log(`runtime-dist: ${worlds.length} worlds, ${files.length} files, ${(bytes / 1048576).toFixed(1)} MB`)
