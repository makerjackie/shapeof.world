/**
 * What the scripts here share: which worlds are in the app, what the website says about them, and the files they need.
 *
 * The list is the website's own: every world whose catalogue file says `publication: 'public'`, on the shelves of the
 * website's home page. worlds.json only holds what a person has to decide.
 */
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

export const app = path.resolve(import.meta.dirname, '../..')
export const site = path.resolve(app, '../..')
export const BRIDGE_VERSION = 3
const PUBLISHED = 'https://shapeof.world'

export const sha256 = (data) => createHash('sha256').update(data).digest('hex')
export const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'))
export const commit = () => execFileSync('git', ['rev-parse', 'HEAD'], { cwd: site, encoding: 'utf8' }).trim()
const source = (file) => import(pathToFileURL(path.join(site, 'src', file)).href)

/** Every public world of the website: { id, field, world }. The folder of its catalogue file is its subject. */
export async function publicWorlds() {
  const catalog = path.join(site, 'src/data/worlds/catalog'), found = []
  for (const name of readdirSync(catalog, { recursive: true }).sort()) {
    const [field, file] = name.split(path.sep)
    if (!file?.endsWith('.ts') || file.endsWith('.test.ts')) continue
    const world = (await source(path.join('data/worlds/catalog', name))).default
    if (world?.publication === 'public') found.push({ id: world.id, field, world })
  }
  return found
}

/** The shelves of the website's home page, each with all of its worlds instead of the first five. Realistic ones stand last. */
export function shelvesFor(worlds, { homeFields, curateHome }, order = []) {
  const everything = (() => true), ids = worlds.map(({ id }) => id)
  const graphic = new Set(worlds.filter(({ world }) => world.graphic).map(({ id }) => id))
  const { wall } = curateHome({ ids, subjects: [], firstSeen: {}, releases: [], hasThumb: everything, hasCard: everything })
  const fields = [...new Set([...order, ...Object.keys(homeFields), ...worlds.map(({ field }) => field)])]
  const shelves = fields.flatMap((id) => {
    const own = wall.filter((world) => worlds.some((one) => one.id === world && one.field === id))
    if (!own.length) return []
    const { title = { zh: id, en: id }, picks = [], related = [] } = homeFields[id] ?? {}
    const all = [...new Set([...picks.filter((world) => own.includes(world)), ...own, ...related.filter((world) => ids.includes(world))])]
    return [{ id, title, worlds: [...all.filter((world) => !graphic.has(world)), ...all.filter((world) => graphic.has(world))] }]
  })
  return { shelves, wall }
}

export async function readPack(file = path.join(app, 'worlds.json')) {
  const pack = readJson(file), { focus = {}, without = [], unused = [], shelves: order = [] } = pack
  const everything = await publicWorlds(), known = new Set(everything.map(({ id }) => id))
  const fields = new Set(everything.map(({ field }) => field)), problems = []
  if (!/^[a-z0-9]+(?:[.-][a-z0-9]+)+$/u.test(pack.id)) problems.push(`pack id ${pack.id}`)
  if (!/^\d+\.\d+\.\d+$/u.test(pack.version)) problems.push(`version ${pack.version}`)
  for (const id of [...Object.keys(focus), ...without]) if (!known.has(id)) problems.push(`${id} is not a public world`)
  for (const [id, at] of Object.entries(focus)) if (!(at >= 0 && at <= 1)) problems.push(`${id}: focus ${at}`)
  for (const id of order) if (!fields.has(id)) problems.push(`shelf ${id} has no world`)
  for (const address of unused) if (!address.startsWith('/assets/') || address.includes('..')) problems.push(`unused: ${address}`)
  if (problems.length) throw new Error(`worlds.json: ${problems.join('; ')}`)
  const worlds = everything.filter(({ id }) => !without.includes(id)).map((one) => ({ ...one, focus: focus[one.id] ?? 0.55 }))
  return { id: pack.id, version: pack.version, title: pack.title, unused, worlds, ...shelvesFor(worlds, await source('data/home-fields.ts'), order) }
}

/** Short names for covers and the words people search for, from the website. */
export async function readNames() {
  const [{ shortNames }, { worldKeywords }] = await Promise.all([source('data/short-names.ts'), source('data/search-keywords.ts')])
  return { shortNames, worldKeywords }
}

/**
 * Pictures, models and sounds that worlds fetch by address. Some are too large for Git and live on the website, so
 * `files.lock.json` names each one with its size and SHA-256: the same app comes out of every checkout.
 */
export const lockFile = path.join(app, 'files.lock.json')
const kept = path.join(site, '.local/world-files')
/** More folders laid out like /assets/ may be named in SOW_WORLD_FILES, with colons between them. */
const roots = (address) => [path.join(site, 'public', address), ...(address.startsWith('/assets/') ? [kept, ...(process.env.SOW_WORLD_FILES?.split(':') ?? [])].map((root) => path.join(root, address.slice(8))) : [])]
const isFile = (file) => existsSync(file) && statSync(file).isFile()

export const localFile = (address) => roots(address).find(isFile)

/** Notes and licences stand next to the files; they are read by scripts/lib/credits.mjs, not by a world. */
const isNote = (name) => /(?:^|\/)(?:\.|LICENSE|BODY-|SHA256SUMS)|\.(?:md|txt)$|sources\.json$/u.test(name)

/** Every file this computer knows whose address begins like this. */
export function listLocal(prefix) {
  const folder = prefix.slice(0, prefix.lastIndexOf('/') + 1), found = new Set()
  for (const root of roots(folder)) {
    if (!existsSync(root)) continue
    for (const name of readdirSync(root, { recursive: true })) {
      const address = folder + name.split(path.sep).join('/')
      if (address.startsWith(prefix) && !isNote(name) && statSync(path.join(root, name)).isFile()) found.add(address)
    }
  }
  return [...found].sort()
}

export async function readPublished(address, expected) {
  const local = localFile(address)
  if (local) {
    const data = await readFile(local)
    if (!expected || (data.length === expected.bytes && sha256(data) === expected.sha256)) return data
  }
  console.log(`Fetching ${address}`)
  const response = await fetch(PUBLISHED + address, { signal: AbortSignal.timeout(120_000) })
  if (!response.ok) throw new Error(`${address}: HTTP ${response.status}`)
  const data = Buffer.from(await response.arrayBuffer())
  if (expected && (data.length !== expected.bytes || sha256(data) !== expected.sha256)) throw new Error(`${address} differs from the expected size or SHA-256`)
  const saved = path.join(kept, address.slice(8))
  await mkdir(path.dirname(saved), { recursive: true })
  await writeFile(saved, data)
  return data
}

/** The compiler brings imported clips. Large recordings keep their site
 * addresses, even on a first export with no corresponding files.lock entry. */
export function runtimeSounds(id, sounds, lock = {}) {
  const files = new Map()
  for (const { file, bytes, sha256: sum } of Object.values(sounds.worlds[id] ?? {})) {
    if (!file.startsWith('public/')) continue
    const address = file.slice('public'.length)
    if (!address.startsWith(`/assets/${id}/`) ||
        !/^\/assets\/[a-z0-9-]+\/v[1-9]\d*\/(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.m4a$/u.test(address) ||
        !Number.isInteger(bytes) || bytes <= 0 || !/^[0-9a-f]{64}$/u.test(sum)) throw new Error(`Invalid sound: ${file}`)
    // --lock can discover new addresses but cannot replace published audio.
    for (const previous of [lock[address], files.get(address)]) {
      if (previous && (previous.bytes !== bytes || previous.sha256 !== sum)) {
        throw new Error(`${address} changed: use a new versioned path`)
      }
    }
    files.set(address, { bytes, sha256: sum })
  }
  return files
}
