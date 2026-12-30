import { existsSync, readFileSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { availableHeroIds, heroPicks } from './home-curation'
import { arrivalStrip, curateHome, homeFields, newArrivals } from './home-fields'
import { buildHomeRelease, releaseSelection } from './home-release'
import { decemberReleaseFixture, futureReleaseFixture } from './home-release.fixture'
import type { HomeShelfArtifact } from './world-artifacts'
import { worldSummaries } from './world-summaries'
import { homeRandomIds } from '../lib/home-featured'
import { heroPoster, shelfPoster } from '../lib/home-hero'

const asset = (path: string) => resolve(import.meta.dirname, '../../public' + path)
const publicIds = new Set(worldSummaries.map((world) => world.id))
const shelf: HomeShelfArtifact = JSON.parse(readFileSync(asset('/generated/world-artifacts/home-shelf.json'), 'utf8'))
const opening = ['turbofan-engine', 'rocket-landing', 'bianzhong', 'deep-dive', 'webb-telescope', 'night-sky']

describe('home curation', () => {
  it('has five distinct covers, six arrivals and a unique lead and four neighbours per subject', () => {
    const covers = heroPicks.map(({ id }) => id)
    expect(new Set(covers).size).toBe(5)
    expect(covers).toEqual(['moon-voyage', 'black-hole-flyby', 'typhoon-eye', 'bianzhong', 'watch-movement'])
    expect(shelf.newIds).toHaveLength(6)
    expect(shelf.subjects.length).toBeGreaterThanOrEqual(10)
    for (const { id, worldIds, hasLead } of shelf.subjects) {
      expect(worldIds, id).toHaveLength(5)
      expect(['heartbeat', 'eye']).not.toContain(worldIds[0])
      expect(hasLead, id).toBe(true)
      if (homeFields[id]) expect(worldIds[0]).toBe(homeFields[id].picks[0])
    }
    const ids = [...shelf.newIds, ...shelf.subjects.flatMap(({ worldIds }) => worldIds)]
    expect(new Set(ids).size).toBe(ids.length)
    const shown = [...ids, ...covers, ...shelf.worlds.map(({ id }) => id)]
    expect(new Set(shown)).toEqual(publicIds)
    const making: Array<{ id: string }> = JSON.parse(readFileSync(asset('/generated/world-artifacts/making.json'), 'utf8'))
    for (const id of ['elevator-dispatch', 'beaker-lab', 'deepseek-v41-flash']) expect(making.map((world) => world.id)).toContain(id)
    expect(making.filter(({ id }) => shown.includes(id))).toEqual([])
  })

  it('has a line and name in both languages for every cover and bilingual headings', () => {
    for (const { id, name, line } of heroPicks) {
      for (const copy of [name, line]) {
        expect(copy.zh, id).toMatch(/[\u4e00-\u9fff]/u)
        expect(copy.en, id).toMatch(/[a-z]/i)
        expect(copy.en, id).not.toMatch(/[\u4e00-\u9fff]/u)
        expect(copy.zh + copy.en, id).not.toMatch(/[—–]/u)
      }
    }
    for (const { title } of shelf.subjects) {
      expect(title.zh).toMatch(/[\u4e00-\u9fff]/u)
      expect(title.en).toMatch(/[a-z]/i)
    }
    for (const world of shelf.worlds) {
      expect(world.posterTitle.trim(), world.id).toBeTruthy()
      expect(world.translations.en.posterTitle.trim(), world.id).toBeTruthy()
    }
  })

  it('has every picture at the intended size and opens lighter than the storm street did', () => {
    for (const { id } of heroPicks) {
      for (const tall of [false, true]) expect(existsSync(asset(heroPoster(id, tall)!)), id).toBe(true)
    }
    for (const id of publicIds) {
      for (const size of ['thumb', 'orb']) expect(existsSync(asset(`/assets/posters/${size}/${id}.webp`)), id).toBe(true)
    }
    for (const { worldIds: [id] } of shelf.subjects) {
      expect(statSync(asset(shelfPoster(id))).size, id).toBeLessThan(80_000)
    }
    if (shelf.newStrip) {
      expect(shelf.newStrip).toBe(arrivalStrip(shelf.newIds))
      expect(statSync(asset(shelf.newStrip)).size).toBeLessThan(80_000)
    }
    const weight = (tall: boolean) => statSync(asset(heroPoster(heroPicks[0].id, tall)!)).size
    expect(weight(false)).toBeLessThan(statSync(asset(heroPoster('city-cutaway')!)).size)
    expect(weight(true)).toBeLessThan(statSync(asset(heroPoster('city-cutaway', true)!)).size)
  })

  it('moves later launches ahead of the opening selection without promoting previews or re-edits', () => {
    const ids = [...opening, 'old', 'preview', 'newly-public', 'next']
    const entries = [
      { date: '2027-01-03', worldIds: ['old', 'next'], majorUpdateWorldIds: ['old'], previewWorldIds: ['next'] },
      { date: '2027-01-02', worldIds: ['old', 'newly-public', 'preview'], previewWorldIds: ['preview'] },
      { date: '2026-11-10', worldIds: ['old'] },
    ]
    expect(newArrivals([...opening].reverse(), {}, [])).toEqual(opening)
    expect(newArrivals(ids, { 'newly-public': '2026-10-21', next: '2027-01-01' }, entries))
      .toEqual(['newly-public', 'next', ...opening.slice(0, 4)])
    const later = Array.from({ length: 7 }, (_, i) => 'launch-' + i)
    const dates = Object.fromEntries(later.map((id, i) => [id, '2027-02-0' + (i + 1)]))
    expect(newArrivals([...ids, ...later], dates, entries)).toEqual(later.reverse().slice(0, 6))
    expect(newArrivals([], dates, entries)).toEqual([])
  })

  it('excludes missing works and images from the selection, keeps the wall complete and supports a new category', () => {
    const gone = new Set([heroPicks[0].id, 'aurora'])
    const available = (id: string) => !gone.has(id)
    expect(availableHeroIds(available)).toEqual(heroPicks.slice(1).map(({ id }) => id))
    expect(availableHeroIds(() => false)).toEqual([])
    const cosmos = [...homeFields.cosmos.picks, 'another']
    const base = {
      ids: [...opening, ...cosmos, 'new-subject'],
      subjects: [
        { id: 'cosmos', title: homeFields.cosmos.title, members: cosmos },
        { id: 'future', title: { zh: '未来', en: 'Future' }, members: ['new-subject'] },
      ],
      firstSeen: {}, releases: [], hasThumb: available, hasCard: () => false,
    }
    const curated = curateHome(base)
    expect(curated.newIds).toEqual(opening)
    expect(curated.fields.map(({ worldIds }) => worldIds)).toEqual([cosmos.filter(available), ['new-subject']])
    expect(curated.fields.every(({ hasLead }) => !hasLead)).toBe(true)
    expect(new Set(curated.wall)).toEqual(new Set(base.ids))
    expect(curateHome({ ...base, ids: [], subjects: [] })).toEqual({ fields: [], newIds: [], wall: [] })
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
