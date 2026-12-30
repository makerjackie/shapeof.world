/**
 * Builds the page that runs inside the app, for use without a network: runtime-dist/www/.
 *
 *   pnpm runtime            catalogue, page, and every file the chosen worlds fetch
 *   pnpm runtime --lock     first write files.lock.json again from the files on this computer
 *
 * The worlds come from the website's own source (src/app-runtime + src/components/experiences/worlds). Nothing is
 * copied into this folder by hand and nothing is patched afterwards.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import subsetFont from 'subset-font'
import { writeCatalog } from './catalog.mjs'
import { app, BRIDGE_VERSION, commit, runtimeFiles, listLocal, localFile, lockFile, readJson, readPublished, readWorld, sha256, site } from './lib/pack.mjs'

const target = path.join(app, 'runtime-dist'), staging = path.join(app, '.runtime-staging')
const pack = await writeCatalog()

if (process.argv.includes('--lock')) {
  const lock = {}
  for (const world of pack.worlds) for (const folder of world.files ?? []) for (const address of listLocal(folder)) {
    if (world.skip?.includes(address)) continue
    const data = readFileSync(localFile(address))
    lock[address] = { bytes: data.length, sha256: sha256(data) }
  }
  await writeFile(lockFile, `${JSON.stringify(lock, null, 2)}\n`)
  console.log(`Locked ${Object.keys(lock).length} files.`)
}
const lock = readJson(lockFile)

const worlds = []
for (const { id } of pack.worlds) {
  const world = await readWorld(id)
  worlds.push({ id, accent: world.accent, poster: world.poster, posterMobile: world.posterMobile, title: world.title, posterTitle: world.posterTitle, titleEn: world.translations.en.posterTitle ?? world.translations.en.title })
}

await rm(staging, { recursive: true, force: true })
await mkdir(staging, { recursive: true })
const catalog = path.join(staging, 'catalog.json'), built = path.join(staging, 'page')
await writeFile(catalog, JSON.stringify({ worlds, commit: commit() }))
const run = (...args) => execFileSync(process.execPath, args, { cwd: site, stdio: 'inherit', env: { ...process.env, APP_RUNTIME_CATALOG: catalog, APP_RUNTIME_OUT: built } })
if (!existsSync(path.join(site, 'src/paraglide/runtime.js'))) throw new Error('Run pnpm install in the website folder first.')
run(path.join(site, 'node_modules/vite/bin/vite.js'), 'build', '--config', 'src/app-runtime/vite.config.mjs')
await rm(catalog)

const add = async (address, data) => {
  const file = path.join(built, address)
  await mkdir(path.dirname(file), { recursive: true })
  await writeFile(file, data)
}
for (const world of worlds) {
  const thumb = `/assets/posters/thumb/${world.id}.webp`
  for (const address of [world.poster, world.posterMobile, thumb]) await add(address, await readFile(path.join(site, 'public', address)))
}
const sounds = readJson(path.join(site, 'scripts/sound/prompts.json'))
for (const world of pack.worlds) {
  for (const [address, expected] of runtimeFiles(world, lock, sounds)) await add(address, await readPublished(address, expected))
}

const list = () => readdirSync(built, { recursive: true }).map((name) => name.split(path.sep).join('/')).filter((name) => statSync(path.join(built, name)).isFile()).sort()
// Every WebView that can run these worlds reads woff2; the older copies would never be asked for.
for (const name of list()) if (name.endsWith('.woff')) await rm(path.join(built, name))

// An address written in the code that has no file behind it would be a hole in the offline app.
const names = list(), here = new Set(names.map((name) => `/${name}`)), holes = new Set()
for (const name of names) {
  if (!/\.(?:js|css|html)$/u.test(name)) continue
  const text = readFileSync(path.join(built, name), 'utf8')
  for (const [, address] of text.matchAll(/["'`(](\/(?:assets|vendor|draco|generated)\/[\w./-]+\.\w{2,5})["'`)]/gu)) {
    if (!here.has(address) && !address.endsWith('.woff')) holes.add(`${address} (in ${name})`)
  }
}
const known = readJson(path.join(app, 'scripts/unused-addresses.json'))
const missing = [...holes].filter((hole) => !known.some((prefix) => hole.startsWith(prefix)))
if (missing.length) throw new Error(`Addresses without a file:\n  ${missing.join('\n  ')}`)

// Phones have no Song type to rely on, so the page brings its own: just the characters it can show.
const shownText = names.filter((name) => name.endsWith('.js')).map((name) => readFileSync(path.join(built, name), 'utf8')).join('') + JSON.stringify(worlds)
const letters = [...new Set(shownText)].filter((letter) => letter >= '\u2000' && letter < '\uff70').join('')
await add('fonts/serif-zh.woff2', await subsetFont(await readFile(path.join(app, 'node_modules/@fontsource/noto-serif-sc/files/noto-serif-sc-chinese-simplified-600-normal.woff2')), letters, { targetFormat: 'woff2' }))
names.push('fonts/serif-zh.woff2')

const files = names.sort().map((name) => { const data = readFileSync(path.join(built, name)); return { path: name, bytes: data.length, sha256: sha256(data) } })
const bytes = files.reduce((sum, file) => sum + file.bytes, 0)
await add('manifest.json', `${JSON.stringify({
  schemaVersion: 3, id: pack.id, version: pack.version, bridgeVersion: BRIDGE_VERSION, commit: commit(),
  entry: 'index.html', worlds: pack.worlds.map(({ id }) => id), bytes, files,
}, null, 1)}\n`)

await rm(target, { recursive: true, force: true })
await mkdir(target)
await rename(built, path.join(target, 'www'))
await rm(staging, { recursive: true, force: true })
console.log(`runtime-dist: ${worlds.length} worlds, ${files.length} files, ${(bytes / 1048576).toFixed(1)} MB`)
