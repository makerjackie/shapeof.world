import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { BODIES, PLANET_IDS } from './bodies'
import { elementsAt, longSpan } from './elements'
import { APOGEE, CADENCE, CENTRES, dayAt, daysSince2000, EARTH_MOON_KM, gap, moonDistance, PERIGEE, placeOf, ranking, ROW, rowLength, rowPlaces, rowWidth, samplesFor, spareRoom, spanFor, watch, type Centre } from './model'
import { AU_KM } from './scale-model'
import { sampleTrack, validateEphemeris } from './voyager/ephemeris'

const start = daysSince2000(Date.UTC(2026, 11, 26))

describe('approximate positions and independent JPL/NAIF archive samples', () => {
  const archive = validateEphemeris(JSON.parse(readFileSync(resolve(import.meta.dirname, '../../../../../public/assets/solar-system/voyager/voyager-2.json'), 'utf8')), 2)
  it('keeps all eight planets close to the archived vectors from 1978 through 2026', () => {
    for (const id of PLANET_IDS) {
      let worst = 0, farWorst = 0
      // The files are geometric heliocentric ECLIPJ2000 km in Unix seconds. Here +Y is north.
      for (let year = 1978; year <= 2026; year += 2) {
        const t = Date.UTC(year, 4, 1), [x, y, z] = sampleTrack(archive.planets[id], t / 1000)
        const expected = [x / AU_KM, z / AU_KM, -y / AU_KM] as const
        const distance = Math.hypot(...expected), day = daysSince2000(t)
        worst = Math.max(worst, gap(placeOf(id, day, false), expected) / distance)
        farWorst = Math.max(farWorst, gap(placeOf(id, day, true), expected) / distance)
      }
      expect(worst, id).toBeLessThan(.003)
      expect(farWorst, id).toBeLessThan(.007)
    }
  })
  it('uses the long fit and periodic corrections throughout a run extending past 2050', () => {
    expect(longSpan(start, spanFor('earth'))).toBe(false)
    expect(longSpan(start, spanFor('neptune'))).toBe(true)
    expect(elementsAt('saturn', 0, true).L).toBeCloseTo(50.07571329 - .13434469, 7)
    expect(elementsAt('earth', 0, false).L).toBeCloseTo(100.46457166, 7)
  })
})

describe('the near neighbour experiment', () => {
  it('reports different winners for smallest separation and smallest mean', () => {
    const w = watch('earth', start)
    expect(samplesFor('earth')).toBe(2922)
    expect(w.samples).toBe(2923)
    expect(ranking(w, 1, 'closest')[0].id).toBe('venus')
    expect(ranking(w, 1, 'mean')[0].id).toBe('mercury')
    expect(ranking(w, 1, 'share')[0].id).toBe('mercury')
  })
  it('can return to the exact measured date of the closest encounter', () => {
    for (const centre of Object.keys(CENTRES) as Centre[]) {
      const w = watch(centre, start)
      const best = ranking(w, 1, 'closest')[0]
      const at = best.closestAt / (w.samples - 1)
      expect(w.current(at)).toEqual({ id: best.id, index: best.closestAt, distance: best.closest })
      expect(dayAt(centre, start, at)).toBe(start + best.closestAt * CADENCE[centre])
      expect(ranking(w, 1, 'closest')[0]).toEqual(best)
    }
  })
  it('counts every measurement exactly once and matches the moving connector after scrubbing', () => {
    for (const c of Object.keys(CENTRES) as Centre[]) {
      const w = watch(c, start)
      expect(w.samples).toBeLessThan(65536)
      for (const i of [0, 1, 91, samplesFor(c) - 1, 202, samplesFor(c), 0]) {
        const at = i / samplesFor(c), ranked = ranking(w, at)
        expect(dayAt(c, start, at)).toBe(start + i * CADENCE[c])
        expect(ranked.reduce((sum, n) => sum + n.count, 0)).toBe(i + 1)
        expect(ranked.sort((a, b) => a.distance - b.distance)[0].id).toBe(w.current(at).id)
      }
    }
  })
})

it('states the exact assumptions that make the seven globes fit', () => {
  expect(moonDistance(0)).toBe(PERIGEE)
  expect(moonDistance(.5)).toBe(EARTH_MOON_KM)
  expect(moonDistance(1)).toBe(APOGEE)
  expect(rowLength).toBeCloseTo(376135.3, 1)
  expect(spareRoom(EARTH_MOON_KM)).toBeCloseTo(149.2, 1)
  expect(spareRoom(PERIGEE)).toBeLessThan(-20950)
  expect(spareRoom(APOGEE)).toBeGreaterThan(21249)
  for (const d of [PERIGEE, EARTH_MOON_KM, APOGEE]) {
    const centres = rowPlaces(d)
    let edge = BODIES.earth.km
    for (const id of ROW) {
      const r = rowWidth(id) / 2
      expect(centres[id] - r).toBeGreaterThanOrEqual(edge - .0001)
      edge = centres[id] + r
    }
  }
})

it('cannot fit all seven equators, or even the pole-on row at a typical perigee', () => {
  const equators = ROW.reduce((sum, id) => sum + 2 * BODIES[id].km, 0)
  const surfaces = EARTH_MOON_KM - BODIES.earth.km - BODIES.moon.km
  expect(surfaces).toBe(376284.5)
  expect(equators).toBeGreaterThan(surfaces)
  expect(Math.round(spareRoom(PERIGEE))).toBe(-20951)
  expect(Math.round(spareRoom(EARTH_MOON_KM) / 10) * 10).toBe(150)
})
