/** What the scripts here share: the chosen worlds, what the website says about them, and the files they fetch. */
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

export function readPack(file = path.join(app, 'worlds.json')) {
  const pack = readJson(file), ids = pack.worlds.map((world) => world.id)
  const problems = []
  if (!/^[a-z0-9]+(?:[.-][a-z0-9]+)+$/u.test(pack.id)) problems.push(`pack id ${pack.id}`)
  if (!/^\d+\.\d+\.\d+$/u.test(pack.version)) problems.push(`version ${pack.version}`)
  if (new Set(ids).size !== ids.length) problems.push('a world is listed twice')
  for (const { id, focus, files = [] } of pack.worlds) {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/u.test(id)) problems.push(`world id ${id}`)
    if (!(focus >= 0 && focus <= 1)) problems.push(`${id}: focus ${focus}`)
    for (const folder of files) if (!folder.startsWith(`/assets/${id}/`) || !folder.endsWith('/') || folder.includes('..')) problems.push(`${id}: ${folder}`)
  }
  for (const shelf of pack.shelves) for (const id of shelf.worlds) if (!ids.includes(id)) problems.push(`shelf ${shelf.id}: ${id} is not in the pack`)
  if (problems.length) throw new Error(`worlds.json: ${problems.join('; ')}`)
  return pack
}

/** The website's own page about a world, straight from its catalogue file. */
export async function readWorld(id) {
  const catalog = path.join(site, 'src/data/worlds/catalog')
  const file = readdirSync(catalog, { recursive: true }).map((name) => path.join(catalog, name)).find((name) => path.basename(name) === `${id}.ts`)
  if (!file) throw new Error(`${id} is not in the website's catalogue`)
  const world = (await import(pathToFileURL(file).href)).default
  if (world.publication !== 'public') throw new Error(`${id} is not public on the website`)
  return world
}

/**
 * Pictures, models and sounds that worlds fetch by address. Some are too large for Git and live on the website, so
 * `files.lock.json` names each one with its size and SHA-256: the same app comes out of every checkout.
 */
export const lockFile = path.join(app, 'files.lock.json')
const cache = process.env.SOW_WORLD_FILES ?? path.join(site, '.local/world-files')

export function localFile(address) {
  const inside = address.replace(/^\/assets\//u, '')
  return [path.join(site, 'public/assets', inside), path.join(cache, inside)].find((file) => existsSync(file) && statSync(file).isFile())
}

export function listLocal(folder) {
  const inside = folder.replace(/^\/assets\//u, ''), found = new Set()
  for (const root of [path.join(site, 'public/assets', inside), path.join(cache, inside)]) {
    if (!existsSync(root)) continue
    for (const name of readdirSync(root, { recursive: true })) {
      if (statSync(path.join(root, name)).isFile() && !/(?:^|\/)\.|\.md$/u.test(name)) found.add(folder + name.split(path.sep).join('/'))
    }
  }
  return [...found].sort()
}

export async function readPublished(address, expected) {
  const local = localFile(address)
  if (local) {
    const data = await readFile(local)
    if (sha256(data) === expected.sha256) return data
  }
  const response = await fetch(PUBLISHED + address)
  if (!response.ok) throw new Error(`${address}: HTTP ${response.status}`)
  const data = Buffer.from(await response.arrayBuffer())
  if (data.length !== expected.bytes || sha256(data) !== expected.sha256) throw new Error(`${address} differs from its expected size or SHA-256`)
  const saved = path.join(cache, address.replace(/^\/assets\//u, ''))
  await mkdir(path.dirname(saved), { recursive: true })
  await writeFile(saved, data)
  return data
}

export function filesOf(world, lock) {
  return (world.files ?? []).flatMap((folder) => {
    const own = Object.keys(lock).filter((address) => address.startsWith(folder))
    if (!own.length) throw new Error(`files.lock.json has nothing in ${folder}; run: pnpm runtime --lock`)
    return own
  })
}

/** Only URL-addressed sounds need copying. Vite includes every imported clip.
 * A scene can have a sound bed even when it has no texture/model folders. */
export function runtimeFiles(world, lock, sounds) {
  const files = new Map(filesOf(world, lock).map((address) => [address, lock[address]]))
  for (const { file, bytes, sha256 } of Object.values(sounds.worlds[world.id] ?? {})) {
    if (!file.startsWith('public/')) continue
    const address = file.slice('public'.length)
    if (!address.startsWith(`/assets/${world.id}/`) || address.includes('..') || !address.endsWith('.m4a') ||
        !Number.isInteger(bytes) || !/^[0-9a-f]{64}$/u.test(sha256)) throw new Error(`Invalid sound: ${file}`)
    files.set(address, { bytes, sha256 })
  }
  for (const address of world.skip ?? []) files.delete(address)
  return files
}
