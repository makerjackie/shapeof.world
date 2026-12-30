import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { app, BRIDGE_VERSION, filesOf, lockFile, readJson, readPack, readWorld, runtimeFiles, site } from './lib/pack.mjs'

const written = (change) => {
  const pack = structuredClone(readJson(path.join(app, 'worlds.json')))
  change(pack)
  const file = path.join(mkdtempSync(path.join(tmpdir(), 'pack-')), 'worlds.json')
  writeFileSync(file, JSON.stringify(pack))
  return file
}

test('the starter pack is sound', async () => {
  const pack = readPack(), lock = readJson(lockFile)
  assert.equal(pack.worlds.length, 10)
  for (const { id } of pack.worlds) {
    const world = await readWorld(id)
    assert.ok(world.translations.en.title && world.question, `${id} speaks both languages`)
    for (const picture of [world.poster, world.posterMobile]) assert.ok(existsSync(path.join(site, 'public', picture)), picture)
  }
  for (const world of pack.worlds) for (const address of filesOf(world, lock)) assert.match(lock[address].sha256, /^[0-9a-f]{64}$/u)
  const shelved = new Set(pack.shelves.flatMap((shelf) => shelf.worlds))
  assert.deepEqual(pack.worlds.map(({ id }) => id).filter((id) => !shelved.has(id)), [], 'every world is on a shelf')
})

test('a pack that would break the app is refused', () => {
  assert.throws(() => readPack(written((pack) => pack.worlds.push(pack.worlds[0]))), /listed twice/u)
  assert.throws(() => readPack(written((pack) => { pack.worlds[1].files = ['/assets/lock/../secret/'] })), /rocket-landing/u)
  assert.throws(() => readPack(written((pack) => { pack.worlds[0].id = '../lock' })), /world id/u)
  assert.throws(() => readPack(written((pack) => { pack.shelves[0].worlds.push('moon') })), /moon is not in the pack/u)
})

test('the page, the app and its native half speak the same version', () => {
  const read = (file) => readFileSync(path.join(site, file), 'utf8')
  assert.match(read('src/lib/app-bridge.ts'), new RegExp(`APP_BRIDGE_VERSION = ${BRIDGE_VERSION}\\b`, 'u'))
  const native = path.join('apps/mobile/modules/world-stage')
  for (const file of ['ios/WorldStageView.swift', 'android/src/main/java/world/shapeof/stage/WorldStageView.kt']) assert.match(read(path.join(native, file)), new RegExp(`"version":${BRIDGE_VERSION}\\b`, 'u'), file)
})

test('nobody loses the app they already have', () => {
  const config = readFileSync(path.join(app, 'app.config.ts'), 'utf8')
  assert.match(config, /package: 'world\.shapeof\.shape_of_world'/u)
  assert.match(config, /bundleIdentifier: 'world\.shapeof\.shapeOfWorld'/u)
  assert.match(config, /minSdkVersion: 24\b/u)
  assert.ok(Number(config.match(/const build = (\d+)/u)[1]) > 2026091403, 'the version code grows')
})

test('offline sound follows the chosen worlds even outside their model folders', () => {
  const sounds = readJson(path.join(site, 'scripts/sound/prompts.json'))
  const lock = readJson(lockFile)
  const files = new Map(readPack().worlds.flatMap((world) => [...runtimeFiles(world, lock, sounds)]))
  for (const [id, bed] of Object.entries({
    'black-hole-flyby': 'cabin', 'rocket-landing': 'plume', 'deep-dive': 'cabin', dougong: 'room', snowflake: 'air',
    'typhoon-eye': 'wall',
  })) {
    const entry = files.get(`/assets/${id}/v1/audio/${bed}.m4a`)
    assert.ok(entry?.bytes >= 300000, id)
    assert.match(entry.sha256, /^[0-9a-f]{64}$/u)
  }
  assert.ok(![...files.keys()].some((name) => name.startsWith('/assets/typhoon-eye/v1/sound/')))
  assert.deepEqual([...runtimeFiles({ id: 'lock' }, lock, sounds)], [], 'small files are already imported')
})
