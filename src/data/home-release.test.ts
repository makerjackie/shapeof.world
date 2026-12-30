import { describe, expect, it } from 'vitest'

import { buildHomeRelease } from './home-release'
import { decemberReleaseFixture, futureMissingPosterId, futureReleaseFixture } from './home-release.fixture'

describe('release discovery', () => {
  it('links an update-only announcement without counting it as a launch', () => {
    const date = '2026-12-31'
    const { release, releaseDates, newestIds } = buildHomeRelease({
      manifest: { version: 'test', date, changelogIds: ['globe'] },
      releases: [{ id: 'globe', date, majorUpdateWorldIds: ['typhoon-eye'] }],
      firstSeen: { 'typhoon-eye': '2026-08-01', other: '2026-12-27' },
      publicIds: ['other', 'typhoon-eye'],
    })
    expect(release).toMatchObject({ ids: ['typhoon-eye'], newIds: [], updatedIds: ['typhoon-eye'] })
    expect(releaseDates['typhoon-eye']).toBe(date)
    expect(newestIds).toEqual(['typhoon-eye', 'other'])
  })

  it('keeps all 9 launches and 12 major updates from web-v2026.12.27.1 in editorial order', () => {
    const { release, newestIds, releaseDates } = buildHomeRelease(decemberReleaseFixture)
    expect(release.newIds).toEqual([
      'inside-a-neighborhood', 'city-cutaway', 'supermarket', 'airport', 'car-teardown',
      'electric-car', 'teeth', 'digestion', 'hospital',
    ])
    expect(release.updatedIds).toEqual([
      'moon-voyage', 'typhoon-eye', 'heartbeat', 'watch-movement', 'phone-elements', 'ev-battery',
      'global-flight-network', 'campfire', 'rainbow', 'solar-system', 'black-hole-flyby', 'tidal-disruption',
    ])
    expect(release.ids).toEqual([...release.newIds, ...release.updatedIds])
    expect(new Set(release.ids).size).toBe(21)
    expect(newestIds.slice(0, 21)).toEqual(release.ids)
    expect(new Set(newestIds).size).toBe(78)
    expect(release.ids.every((id) => releaseDates[id] === '2026-12-27')).toBe(true)
  })

  it('follows a different edition even with duplicate links, drafts, and a missing cover', () => {
    const { release, newestIds, releaseDates } = buildHomeRelease(futureReleaseFixture)
    expect(release).toEqual({
      version: '2027.1.1.2', date: '2027-01-01',
      ids: [futureMissingPosterId, 'orbit', 'wind', 'sail', 'ace', 'bridge'],
      newIds: [futureMissingPosterId, 'wind', 'sail', 'ace'],
      updatedIds: ['orbit', 'bridge'],
    })
    // A different edition on the same day comes next. Historical releases use the order
    // of their public links. Ordinary mentions and undeclared major links keep their dates.
    expect(newestIds).toEqual([...release.ids, 'dawn', 'history', 'lamp', 'trail', 'fern', 'undated'])
    expect(releaseDates.fern).toBe('2026-05-01')
    expect(releaseDates.trail).toBe('2026-05-01')
    expect(releaseDates.history).toBe('2026-12-31')
    expect(releaseDates).not.toHaveProperty('draft')
    expect(releaseDates).not.toHaveProperty('sketch')
    expect(releaseDates).not.toHaveProperty('undated')
  })

  it('uses manifest order even when the log is shuffled and the public list has duplicates', () => {
    const { releases, publicIds } = futureReleaseFixture
    const result = buildHomeRelease({
      ...futureReleaseFixture,
      releases: [...releases].reverse(),
      publicIds: [...publicIds, ...publicIds],
    })
    expect(result).toEqual(buildHomeRelease(futureReleaseFixture))
  })

  it('does not relaunch a morning release in the afternoon even on the same date', () => {
    const earlier = futureReleaseFixture.releases[0]
    const later = futureReleaseFixture.releases[2]
    for (const major of [false, true]) {
      const { release, newestIds } = buildHomeRelease({
        ...futureReleaseFixture,
        releases: [earlier, {
          ...later, worldIds: ['dawn', ...later.worldIds],
          majorUpdateWorldIds: [...later.majorUpdateWorldIds, ...(major ? ['dawn'] : [])],
        }],
      })
      expect(release.newIds).not.toContain('dawn')
      expect(release.ids.includes('dawn')).toBe(major)
      expect(release.updatedIds.includes('dawn')).toBe(major)
      expect(newestIds.filter((id) => id === 'dawn')).toHaveLength(1)
    }
  })

  it('does not infer an edition from the calendar or from stale changelog pointers', () => {
    const { manifest } = futureReleaseFixture
    for (const changelogIds of [[], ['missing', 'yesterday']]) {
      const { release, newestIds } = buildHomeRelease({
        ...futureReleaseFixture, manifest: { ...manifest, changelogIds },
      })
      expect(release).toMatchObject({ ids: [], newIds: [], updatedIds: [] })
      expect(new Set(newestIds)).toEqual(new Set(futureReleaseFixture.publicIds))
    }
  })

  it('keeps public worlds with incomplete dates available and excludes invalid launches and previews', () => {
    const { manifest } = futureReleaseFixture
    const { release, releaseDates, newestIds } = buildHomeRelease({
      manifest: { ...manifest, changelogIds: ['first'] },
      releases: [
        {
          id: 'first', date: manifest.date, worldIds: ['added', 'preview', 'missing', 'invalid'],
          majorUpdateWorldIds: ['added', 'missing', 'preview'], previewWorldIds: ['preview'],
        },
        { id: 'old', date: '2026-02-30', worldIds: ['invalid'], majorUpdateWorldIds: ['invalid'] },
      ],
      firstSeen: { added: manifest.date, preview: '2026-10-12', invalid: '2026-02-30' },
      publicIds: ['invalid', 'preview', 'added', 'missing'],
    })
    expect(release.newIds).toEqual(['added'])
    expect(release.updatedIds).toEqual(['missing'])
    expect(releaseDates).toEqual({ added: manifest.date, missing: manifest.date, preview: '2026-10-12' })
    expect(newestIds).toEqual(['added', 'missing', 'preview', 'invalid'])
  })
})
