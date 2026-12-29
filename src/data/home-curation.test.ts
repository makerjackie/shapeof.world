import { existsSync, readFileSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { curateHome, heroPicks, homePicks, homeSpreads } from './home-curation'
import { buildHomeRelease, releaseSelection } from './home-release'
import { decemberReleaseFixture, futureReleaseFixture } from './home-release.fixture'
import { worldSummaries } from './world-summaries'
import { homeRandomIds } from '../lib/home-featured'
import { heroPoster, pickPoster } from '../lib/home-hero'

const asset = (path: string) => resolve(import.meta.dirname, '../../public' + path)
const publicIds = new Set(worldSummaries.map((world) => world.id))
const editorial = [...heroPicks, ...homePicks]

describe('editorial picks', () => {
  it('shows each public work once, and nothing that is still in the making', () => {
    const ids = editorial.map(({ id }) => id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(ids.filter((id) => !publicIds.has(id))).toEqual([])
    expect(heroPicks).toHaveLength(5)
    expect(homePicks).toHaveLength(15)
    const making: Array<{ id: string }> = JSON.parse(readFileSync(asset('/generated/world-artifacts/making.json'), 'utf8'))
    for (const id of ['elevator-dispatch', 'beaker-lab', 'deepseek-v41-flash']) expect(making.map((world) => world.id)).toContain(id)
    expect(making.filter(({ id }) => ids.includes(id))).toEqual([])
  })

  it('has a line in both languages for every cover and every rewritten introduction', () => {
    for (const { id, line } of editorial) {
      if (!line) continue
      expect(line.zh, id).toMatch(/[\u4e00-\u9fff]/u)
      expect(line.en, id).not.toMatch(/[\u4e00-\u9fff]/u)
      expect(line.zh + line.en, id).not.toMatch(/[—–]/u)
    }
    expect(heroPicks.every((pick) => pick.line)).toBe(true)
  })

  it('has a picture of the right shape for every place, and opens lighter than the storm street did', () => {
    for (const { id, shape } of homePicks) {
      const files = shape === 'full' ? [heroPoster(id)!, heroPoster(id, true)!] : [pickPoster(id)]
      for (const file of files) expect(existsSync(asset(file)), file).toBe(true)
      if (shape !== 'full') expect(statSync(asset(files[0])).size, id).toBeLessThan(80_000)
    }
    for (const spread of homeSpreads) {
      for (const { shape } of spread.picks) expect(shape === 'full').toBe(spread.kind === 'full')
    }
    const weight = (tall: boolean) => statSync(asset(heroPoster(heroPicks[0].id, tall)!)).size
    expect(weight(false)).toBeLessThan(statSync(asset(heroPoster('city-cutaway')!)).size)
    expect(weight(true)).toBeLessThan(statSync(asset(heroPoster('city-cutaway', true)!)).size)
  })

  it('leaves out a work that is no longer public or has lost its posters, keeping the order of the rest', () => {
    const gone = new Set([heroPicks[0].id, homePicks[3].id])
    const { hero, picks } = curateHome((id) => !gone.has(id))
    expect(hero).toEqual(heroPicks.slice(1).map(({ id }) => id))
    expect(picks).toEqual(homePicks.filter((_, index) => index !== 3).map(({ id }) => id))
    expect(curateHome(() => false)).toEqual({ hero: [], picks: [] })
  })
})

describe('the current edition', () => {
  it('stays reachable through the directory and the random draw, whatever the editor picks', () => {
    const { release } = buildHomeRelease(futureReleaseFixture)
    expect(releaseSelection('release', release)?.ids).toHaveLength(6)
    expect(releaseSelection('release-new', release)?.ids).toEqual(['zinc', 'wind', 'sail', 'ace'])
    expect(releaseSelection('release-updated', release)?.ids).toEqual(['orbit', 'bridge'])
    expect(releaseSelection('life-body', release)).toBeUndefined()
    const december = buildHomeRelease(decemberReleaseFixture).release
    expect(homeRandomIds(decemberReleaseFixture.publicIds, december.ids)).toEqual(expect.arrayContaining([...december.ids]))
  })

  it('opens the current issue if a shared filter has no results in a later release', () => {
    const { release } = buildHomeRelease(futureReleaseFixture)
    const updatesOnly = { ...release, newIds: [], ids: release.updatedIds }
    const launchesOnly = { ...release, updatedIds: [], ids: release.newIds }
    expect(releaseSelection('release-new', updatesOnly)).toEqual(releaseSelection('release', updatesOnly))
    expect(releaseSelection('release-updated', launchesOnly)).toEqual(releaseSelection('release', launchesOnly))
    expect(releaseSelection('unknown', launchesOnly)).toBeUndefined()
    const { release: empty } = buildHomeRelease({
      ...decemberReleaseFixture, manifest: { ...decemberReleaseFixture.manifest, changelogIds: [] },
    })
    expect(releaseSelection('release', empty)).toBeUndefined()
  })
})
