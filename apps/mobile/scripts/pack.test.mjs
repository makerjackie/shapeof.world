import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { find } from '../src/data/search.ts'
import { creditsOf } from './lib/credits.mjs'
import { pieces } from './lib/words.mjs'
import { app, BRIDGE_VERSION, lockFile, publicWorlds, readJson, readNames, readPack, sha256, site } from './lib/pack.mjs'

const written = (change) => {
  const pack = structuredClone(readJson(path.join(app, 'worlds.json')))
  change(pack)
  const file = path.join(mkdtempSync(path.join(tmpdir(), 'pack-')), 'worlds.json')
  writeFileSync(file, JSON.stringify(pack))
  return file
}

test('every public world of the website is in the app and on a shelf', async () => {
  const pack = await readPack(), ids = pack.worlds.map(({ id }) => id), { without } = readJson(path.join(app, 'worlds.json'))
  assert.ok(ids.length >= 88)
  assert.deepEqual([...ids, ...without].sort(), (await publicWorlds()).map(({ id }) => id).sort())
  assert.deepEqual([...pack.wall].sort(), [...ids].sort(), 'the wall holds each of them once')
  const shelved = new Set(pack.shelves.flatMap((shelf) => shelf.worlds))
  assert.deepEqual(ids.filter((id) => !shelved.has(id)), [])
  for (const { id, world } of pack.worlds) {
    assert.ok(world.translations.en.title && world.question, `${id} speaks both languages`)
    for (const picture of [world.poster, world.posterMobile]) assert.ok(existsSync(path.join(site, 'public', picture)), picture)
  }
})

test('a realistic picture never comes unasked', async () => {
  const { worlds, shelves } = await readPack(), graphic = new Set(worlds.filter(({ world }) => world.graphic).map(({ id }) => id))
  assert.ok(graphic.has('heartbeat') && graphic.has('human-atlas'))
  assert.ok(!shelves.slice(0, 2).some((shelf) => shelf.worlds.some((id) => graphic.has(id))), 'the first shelves are calm')
  for (const shelf of shelves) {
    const first = shelf.worlds.findIndex((id) => graphic.has(id))
    assert.ok(first < 0 || shelf.worlds.slice(first).every((id) => graphic.has(id)), `${shelf.id}: realistic worlds stand last`)
  }
})

test('a pack that would break the app is refused', async () => {
  await assert.rejects(readPack(written((pack) => { pack.focus.moon = 0.5 })), /moon is not a public world/u)
  await assert.rejects(readPack(written((pack) => { pack.focus.eye = 4 })), /eye: focus/u)
  await assert.rejects(readPack(written((pack) => { pack.unused = ['/assets/lock/../secret/'] })), /unused/u)
  await assert.rejects(readPack(written((pack) => { pack.shelves.push('cooking') })), /shelf cooking/u)
})

test('every file is known by its size and its sum', () => {
  for (const [address, { bytes, sha256: sum }] of Object.entries(readJson(lockFile))) {
    assert.match(address, /^\/[\w./-]+$/u)
    assert.ok(bytes > 0, address)
    assert.match(sum, /^[0-9a-f]{64}$/u)
  }
})

test('nobody who gave something is forgotten', async () => {
  const short = readJson(path.join(app, 'credits.json')), ids = new Set((await publicWorlds()).map(({ id }) => id))
  const who = (id, files) => creditsOf(id, files, ids).flatMap(({ text }) => { const own = short[sha256(text).slice(0, 10)]; return own === null ? [] : [own?.zh ?? text] }).join(' ')
  assert.match(who('black-hole-flyby', ['/assets/black-hole-flyby/v1/sky.webp']), /S\. Brunier.*S\. Guisard/u)
  assert.match(who('car-teardown', []), /Eric Chadwick.*Innerscene/u)
  assert.match(who('ear', []), /HUTUBS.*OpenEar/u)
  for (const one of Object.values(short)) if (one) assert.ok(one.zh && one.en && !/—|\p{Script=Han}/u.test(one.en.replace('Chemical Elements — A', '')), one.en)
})

test('a world is found by its name, its subject and by words that are nearly right', async () => {
  const { worldKeywords } = await readNames()
  const worlds = (await readPack()).worlds.map(({ id, world }) => ({ id, search: [world.title, world.translations.en.title, worldKeywords[id] ?? ''].join(' ').toLowerCase() }))
  const ids = (typed) => find(worlds, typed).map(({ id }) => id)
  assert.equal(ids('').length, worlds.length)
  assert.ok(ids('黑洞').includes('black-hole-flyby'))
  assert.ok(ids('Black Hole').includes('black-hole-flyby'))
  assert.deepEqual(ids('qqqq'), [])
})

test('a name turns between words', async () => {
  assert.deepEqual(pieces('一团火，里面有什么？'), ['一团', '火，', '里面', '有', '什么？'])
  assert.deepEqual(pieces('走进《星月夜》').at(-1), '《星月夜》')
  const { worlds } = await readPack()
  for (const { world } of worlds) for (const words of [world.title, world.question]) assert.equal(pieces(words).join(''), words)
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
