import { describe, expect, it } from 'vitest'
import { curateHome } from './home-curation'
import { buildHomeRelease, releaseSelection } from './home-release'
import { decemberReleaseFixture, futureMissingPosterId, futureReleaseFixture } from './home-release.fixture'
import { homeRandomIds } from '../lib/home-featured'

function select(input: typeof decemberReleaseFixture | typeof futureReleaseFixture, missing: string[] = []) {
  const { release } = buildHomeRelease(input)
  const hasArt = (id: string) => !missing.includes(id)
  const picked = curateHome({
    release, publicIds: new Set(input.publicIds), hasThumb: hasArt, hasHero: hasArt, hasCard: hasArt,
    belongsTo: (_, category) => category === 'life-body',
  })
  return { ...picked, release }
}

describe('edition and editorial picks', () => {
  it('gives the December edition two launches, one major and two classics', () => {
    const { hero, release } = select(decemberReleaseFixture)
    expect(hero[0]).toBe('city-cutaway')
    expect(hero.filter((id) => release.newIds.includes(id))).toHaveLength(2)
    expect(hero.filter((id) => release.updatedIds.includes(id))).toEqual(['black-hole-flyby'])
    expect(hero.filter((id) => !release.ids.includes(id))).toHaveLength(2)
    expect(homeRandomIds(decemberReleaseFixture.publicIds, release.ids)).toEqual(expect.arrayContaining([...release.ids]))
  })

  it('uses the same selector for unknown ids, preserving missing-cover links in the shared directory', () => {
    const { hero, fields, release } = select(futureReleaseFixture, [futureMissingPosterId])
    expect(hero).toEqual(['wind', 'sail', 'orbit', 'dawn', 'lamp'])
    const picks = [...hero, ...fields.flatMap((field) => field.worldIds)]
    expect(picks).not.toContain(futureMissingPosterId)
    expect(picks).not.toContain('draft')
    expect(picks).toContain('ace')
    expect(new Set(picks).size).toBe(picks.length)
    expect(releaseSelection('release', release)?.ids).toHaveLength(6)
    expect(releaseSelection('release-new', release)?.ids).toEqual(['zinc', 'wind', 'sail', 'ace'])
    expect(releaseSelection('release-updated', release)?.ids).toEqual(['orbit', 'bridge'])
    expect(releaseSelection('life-body', release)).toBeUndefined()
  })

  it('opens the current issue if a shared filter has no results in a later release', () => {
    const { release } = select(futureReleaseFixture)
    const updatesOnly = { ...release, newIds: [], ids: release.updatedIds }
    const launchesOnly = { ...release, updatedIds: [], ids: release.newIds }
    expect(releaseSelection('release-new', updatesOnly)).toEqual(releaseSelection('release', updatesOnly))
    expect(releaseSelection('release-updated', launchesOnly)).toEqual(releaseSelection('release', launchesOnly))
    expect(releaseSelection('unknown', launchesOnly)).toBeUndefined()
  })

  it('shrinks gracefully for empty, short and entirely unpictured editions', () => {
    const fixture = { ...decemberReleaseFixture, manifest: { ...decemberReleaseFixture.manifest, changelogIds: [] } }
    const { release, hero } = select(fixture)
    expect(releaseSelection('release', release)).toBeUndefined()
    expect(hero[0]).toBe('black-hole-flyby')
    expect(select({ ...fixture, publicIds: [] }).hero).toEqual([])
    expect(select({ ...fixture, publicIds: ['a', 'a', 'b'] }).hero).toEqual(['a', 'b'])
    expect(select({ ...fixture, publicIds: ['a', 'b'] }, ['a', 'b'])).toMatchObject({ hero: ['a'], heroFallback: 'text' })
    expect(curateHome({
      release, publicIds: new Set(['a', 'b']), hasThumb: (id) => id === 'b',
      hasHero: () => false, hasCard: () => false, belongsTo: () => false,
    })).toMatchObject({ hero: ['b'], heroFallback: 'thumbnail' })
    expect(select(decemberReleaseFixture, ['city-cutaway']).hero).not.toContain('city-cutaway')
  })
})
