import { describe, expect, it } from 'vitest'

import { getWorldReleaseDate, listFreshWorldIds } from './world-freshness'
import { archivedWorldIds, getPublicWorld } from './worlds'
import { changelogReleases } from './changelog'
import firstSeen from './generated/world-first-seen.json'

describe('homepage freshness from first appearances and curated updates', () => {
  it('does not promote a work-in-progress changelog link into public discovery', () => {
    expect(changelogReleases.some((release) => release.previewWorldIds?.includes('cat-anatomy'))).toBe(true)
    expect(getWorldReleaseDate('cat-anatomy')).toBeUndefined()
    expect(listFreshWorldIds({ withinDays: 3650, limit: 1000, now: new Date('2026-09-12T12:00:00Z') })).not.toContain('cat-anatomy')
  })
  it('brings updated public worlds back without changing their first appearance', () => {
    const release = changelogReleases.find((item) => item.majorUpdateWorldIds?.includes('earth-spin-orbit'))!
    const recent = listFreshWorldIds({ withinDays: 2, limit: 100, now: new Date(`${release.date}T12:00:00Z`) })
    for (const id of release.majorUpdateWorldIds!.filter(id => getPublicWorld(id))) {
      expect(recent).toContain(id)
      expect(getWorldReleaseDate(id)).toBe(release.date)
    }
    expect(firstSeen.rainbow < release.date).toBe(true)
    expect(getWorldReleaseDate('not-a-public-world')).toBeUndefined()
  })
  it('keeps the original date of the Mandelbrot world when the rebuilt coast returns to discovery', () => {
    const id = 'mandelbrot-zoom'
    const release = changelogReleases.find(entry => entry.id === '2026-12-31-mandelbrot-coast')
    expect(release?.majorUpdateWorldIds).toContain(id)
    expect(firstSeen[id]).toBe('2026-07-20')
    expect(getWorldReleaseDate(id)).toBe('2026-12-31')
  })
  it('returns strange-attractors to discovery without moving its first public date', () => {
    const id = 'strange-attractors'
    const release = changelogReleases.find(entry => entry.id === '2026-12-31-strange-attractors')
    expect(release?.worldIds).toContain(id)
    expect(release?.majorUpdateWorldIds).toContain(id)
    expect(firstSeen[id]).toBe('2026-07-20')
    expect(getWorldReleaseDate(id)).toBe('2026-12-31')
    expect(listFreshWorldIds({ now: new Date('2026-12-31T12:00:00Z'), withinDays: 1, limit: 100 })).toContain(id)
  })
  it('does not refresh dates for poster updates, maintenance, or ordinary log mentions', () => {
    for (const id of ['double-slit', 'formula-bloom']) {
      expect(getWorldReleaseDate(id)).toBe((firstSeen as Record<string, string>)[id])
    }
  })
  it('lists only public worlds, newest first-seen first', () => {
    const fresh = listFreshWorldIds({
      withinDays: 3650,
      limit: 20,
      now: new Date('2026-08-13T12:00:00+08:00'),
    })
    expect(fresh.length).toBeGreaterThan(0)
    expect(fresh.length).toBeLessThanOrEqual(20)

    let previous = Number.POSITIVE_INFINITY
    for (const id of fresh) {
      expect(getPublicWorld(id), id).toBeDefined()
      expect(archivedWorldIds.has(id), id).toBe(false)
      const stamp = getWorldReleaseDate(id)
      expect(stamp, id).toMatch(/^\d{4}-\d{2}-\d{2}$/)
      const time = Date.parse(stamp!)
      expect(time).toBeLessThanOrEqual(previous)
      previous = time
    }
  })

  it('omits worlds whose posters are older than the window', () => {
    const recent = listFreshWorldIds({
      withinDays: 1,
      limit: 50,
      now: new Date('2026-08-13T12:00:00+08:00'),
    })
    for (const id of recent) {
      const stamp = getWorldReleaseDate(id)
      expect(Date.parse(stamp!)).toBeGreaterThanOrEqual(Date.parse('2026-08-12'))
    }
  })
})
