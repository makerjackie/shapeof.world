import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

import {
  worldArtifactBucketPath,
  worldArtifactManifest,
  worldCatalogPagePath,
  worldSearchIndexPath,
  type HomeBootstrapArtifact,
  type HomeShelfArtifact,
} from './world-artifacts'
import { worldSummaries } from './world-summaries'
import { archivedWorldIds, rightsBlockedWorldIds } from './world-state'
import { failedWorlds } from './failed-worlds'
import { getWorldReleaseDate } from './world-freshness'
import releaseManifest from './web-release.json'
import firstSeen from './generated/world-first-seen.json'
import { changelogReleases } from './changelog'
import { buildHomeRelease } from './home-release'
import { decemberReleaseFixture } from './home-release.fixture'
import { homeFields } from './home-fields'
import { rootCategories } from './content-graph'
import { heroPoster, HERO_WORLD_IDS } from '../lib/home-hero'
import { recommendedWorldIds } from './home-recommended'

describe('World artifact contract', () => {
  const directory = resolve(import.meta.dirname, '../../public/generated/world-artifacts')
  const publicIds = worldSummaries.map((world) => world.id)
  const { release, newestIds } = buildHomeRelease({
    manifest: releaseManifest, releases: changelogReleases, publicIds, firstSeen,
  })
  it('exposes every released card on a direct directory load without downloading the search index', () => {
    const home: HomeBootstrapArtifact = JSON.parse(readFileSync(resolve(directory, 'home-bootstrap.json'), 'utf8'))
    expect(home.freshWorldIds).toEqual(newestIds)
    expect(home.release).toEqual(release)
    expect(new Set(newestIds)).toEqual(new Set(publicIds))
    const included = new Set(home.worlds.map((world) => world.id))
    expect(recommendedWorldIds.every((id) => included.has(id))).toBe(true)
    // Match the route, which intentionally strips every summary beyond the first page.
    const first = home.worlds.filter((world) => home.initialPageIds.includes(world.id))
    const ids = [...first, ...(home.releaseExtras ?? [])].map((world) => world.id)
    expect(ids.length).toBe(new Set(ids).size)
    expect(release.ids.every((id) => ids.includes(id))).toBe(true)
    for (const id of publicIds) expect(home.releaseDates?.[id]).toBe(getWorldReleaseDate(id))
  })

  it('keeps the preloaded hero, rendered home selection and actual posters in sync', () => {
    const shelf: HomeShelfArtifact = JSON.parse(readFileSync(resolve(directory, 'home-shelf.json'), 'utf8'))
    const onPage = shelf.worlds.map(({ id }) => id)
    expect(shelf.release).toEqual(release)
    expect(new Set(onPage)).toEqual(new Set(publicIds))
    expect(onPage).toEqual(expect.arrayContaining([...HERO_WORLD_IDS, ...shelf.newIds, ...shelf.subjects.flatMap(({ worldIds }) => worldIds)]))
    expect(new Set(onPage).size).toBe(onPage.length)
    expect(onPage.every((id) => publicIds.includes(id))).toBe(true)
    expect(worldArtifactManifest.heroWorldIds).toEqual(HERO_WORLD_IDS)
    for (const id of HERO_WORLD_IDS) {
      for (const tall of [true, false]) {
        const poster = heroPoster(id, tall)
        expect(poster && existsSync(resolve(directory, '../..' + poster)), id).toBe(true)
      }
    }
    expect(heroPoster(undefined)).toBeUndefined()
    // Every nonempty root has a shelf, in the editorial order followed by any new roots.
    const roots = rootCategories.map(({ id }) => id).filter((id) => worldArtifactManifest.categories.some((c) => c.id === id && c.count))
    const order = [...new Set([...Object.keys(homeFields), ...roots])].filter((id) => roots.includes(id))
    expect(shelf.subjects.map(({ id }) => id)).toEqual(order)
    const reachable = new Set(shelf.subjects.flatMap(({ id, count, worldIds, relatedIds }) => {
      const { pageCount } = worldArtifactManifest.categories.find((item) => item.id === id)!
      const ids = Array.from({ length: pageCount }, (_, index) => {
        const page: Array<{ id: string }> = JSON.parse(readFileSync(resolve(directory, '../..' + worldCatalogPagePath(index + 1, id)), 'utf8'))
        return page.map((world) => world.id)
      }).flat()
      expect(ids).toHaveLength(count)
      expect(ids, id).toContain(worldIds[0])
      expect(worldIds.filter((worldId) => !ids.includes(worldId)), id).toEqual(relatedIds)
      return ids
    }))
    expect(reachable).toEqual(new Set(publicIds))
    if (releaseManifest.version === decemberReleaseFixture.manifest.version) {
      expect(releaseManifest).toMatchObject(decemberReleaseFixture.manifest)
      expect(release).toEqual(buildHomeRelease(decemberReleaseFixture).release)
      expect(HERO_WORLD_IDS[0]).toBe('moon-voyage')
      expect(onPage).toHaveLength(decemberReleaseFixture.publicIds.length)
    }
  })

  it('keeps the recommended order when filtering the search index by category or viewed status', () => {
    const expected = Array.from({ length: worldArtifactManifest.pageCount }, (_, index) => {
      const page: Array<{ id: string }> = JSON.parse(readFileSync(resolve(import.meta.dirname, '../../public' + worldCatalogPagePath(index + 1, undefined, 'recommended')), 'utf8'))
      return page.map((world) => world.id)
    }).flat()
    for (const locale of ['zh', 'en'] as const) {
      const docs: Array<{ world: { id: string } }> = JSON.parse(readFileSync(resolve(import.meta.dirname, '../../public' + worldSearchIndexPath(locale)), 'utf8'))
      expect(docs.map(({ world }) => world.id)).toEqual(expected)
    }
  })

  it('uses the same freshness order across every directory page and category', () => {
    const expected = newestIds
    const categories = [undefined, ...worldArtifactManifest.categories.map((category) => category.id)]
    for (const category of categories) {
      const count = category ? worldArtifactManifest.categories.find((item) => item.id === category)!.pageCount : worldArtifactManifest.pageCount
      const ids = Array.from({ length: count }, (_, index) => {
        const page: Array<{ id: string }> = JSON.parse(readFileSync(resolve(import.meta.dirname, '../../public' + worldCatalogPagePath(index + 1, category, 'newest')), 'utf8'))
        return page.map((world) => world.id)
      }).flat()
      const included = new Set(ids)
      expect(ids).toEqual(expected.filter((id) => included.has(id)))
      if (!category) expect(ids).toEqual(expected)
    }
  })

  it('generates the complete public exploration index without non-public worlds', () => {
    const directory = resolve(import.meta.dirname, '../../public/generated/world-artifacts')
    const ids: string[] = JSON.parse(readFileSync(resolve(directory, 'exploration.json'), 'utf8'))
    const making: Array<{ id: string }> = JSON.parse(readFileSync(resolve(directory, 'making.json'), 'utf8'))
    expect(ids).toEqual(worldSummaries.map((world) => world.id))
    expect(new Set(ids).size).toBe(ids.length)
    const titles = JSON.parse(readFileSync(resolve(directory, 'exploration-titles.json'), 'utf8'))
    expect(Object.keys(titles).sort()).toEqual([...ids].sort())
    for (const summary of worldSummaries) {
      expect(titles[summary.id]).toEqual({ zh: summary.posterTitle, en: summary.translations.en.posterTitle })
      expect(titles[summary.id].zh && titles[summary.id].en).toBeTruthy()
    }
    const excluded = [
      ...archivedWorldIds, ...rightsBlockedWorldIds,
      ...failedWorlds.map((world) => world.worldId), ...making.map((world) => world.id),
    ]
    expect(ids.filter((id) => excluded.includes(id))).toEqual([])
  })

  it('retains English detail copy for every public world', () => {
    const buckets = new Map<string, Record<string, { world: { translations: { en: Record<string, string> } } }>>()
    for (const summary of worldSummaries) {
      const path = worldArtifactBucketPath(summary.id)
      if (!buckets.has(path)) {
        buckets.set(path, JSON.parse(readFileSync(resolve(import.meta.dirname, '../../public' + path), 'utf8')))
      }
      const english = buckets.get(path)?.[summary.id]?.world.translations.en
      for (const field of ['hook', 'payoff', 'posterSource']) {
        expect(english?.[field], `${summary.id} is missing English ${field}`).toBeTruthy()
      }
    }
  })

  it('keeps the committed manifest aligned with public summaries', () => {
    expect(worldArtifactManifest.total).toBe(worldSummaries.length)
    const { pageSize, tailAbsorb } = worldArtifactManifest
    const fullPages = Math.floor(worldSummaries.length / pageSize)
    const remainder = worldSummaries.length % pageSize
    const expectedPages = remainder === 0 ? fullPages : remainder <= tailAbsorb && fullPages > 0 ? fullPages : fullPages + 1
    expect(worldArtifactManifest.pageCount).toBe(expectedPages)
    expect(worldArtifactManifest.fallbackWorlds).toHaveLength(2)
  })

  it('builds stable bounded asset paths', () => {
    expect(worldArtifactBucketPath('seasons')).toMatch(/^\/generated\/world-artifacts\/details\/[0-9a-f]{2}\.json$/)
    expect(worldCatalogPagePath(2)).toBe('/generated/world-artifacts/pages/catalogue/0002.json')
    expect(worldCatalogPagePath(1, 'physics', 'newest')).toBe('/generated/world-artifacts/pages/categories/physics/newest/0001.json')
    expect(worldSearchIndexPath('zh')).toBe('/generated/world-artifacts/search/zh.json')
  })

  it('merges failed and making worlds without exposing other archives', () => {
    const making: Array<{ id: string }> = JSON.parse(readFileSync(resolve(import.meta.dirname, '../../public/generated/world-artifacts/making.json'), 'utf8'))
    const ids = making.map((world) => world.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const record of failedWorlds) expect(ids).toContain(record.worldId)
    for (const id of rightsBlockedWorldIds) expect(ids).not.toContain(id)
    const failedIds = new Set(failedWorlds.map((world) => world.worldId))
    for (const id of archivedWorldIds) if (!failedIds.has(id)) expect(ids).not.toContain(id)
  })

  it('lists making worlds newest first by first-seen date', () => {
    const making: Array<{ id: string; firstSeen: string; lastModified: string }> = JSON.parse(
      readFileSync(resolve(import.meta.dirname, '../../public/generated/world-artifacts/making.json'), 'utf8'),
    )
    expect(making.every((world) => /^\d{4}-\d{2}-\d{2}$/.test(world.firstSeen))).toBe(true)
    expect(making.every((world) => /^\d{4}-\d{2}-\d{2}$/.test(world.lastModified))).toBe(true)
    expect(making.every((world) => world.lastModified >= world.firstSeen)).toBe(true)
    const sorted = [...making].sort((left, right) => {
      const dateDelta = right.firstSeen.localeCompare(left.firstSeen)
      return dateDelta !== 0 ? dateDelta : left.id.localeCompare(right.id)
    })
    expect(making.map((world) => world.id)).toEqual(sorted.map((world) => world.id))
  })

  it('excludes rights-blocked records and references from public artifacts', () => {
    const generator = readFileSync(resolve(import.meta.dirname, '../../scripts/generate-world-artifacts.mjs'), 'utf8')
    expect(generator).toContain("from './lib/world-lifecycle.mjs'")
    expect(generator).toContain('resolveWorldState')
    expect(generator).toContain("if (state === 'rights-blocked') continue")
    expect(generator).toContain("resolveWorldState({id}) !== 'rights-blocked'")
  })
})
