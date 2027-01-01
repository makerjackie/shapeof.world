import { afterEach, describe, expect, it, vi } from 'vitest'
import { cabinetKey, localDay, pieces, preview, specimen, unpack } from '~/lib/cabinet'
import { chooseSlide, inspectShelf, keep, receiveAtShelf, sendToShelf } from '~/lib/cabinet-storage'
import { createSafeStorage } from '~/lib/storage'
import { framing, lightAt, openings } from './model'
import { frameFor } from './Hand'

const day = '2026-12-31'
const key = { id: 'lock', day } as const

afterEach(() => {
  vi.useRealTimers()
  sessionStorage.removeItem('sow.cabinet.arriving')
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  window.history.replaceState(null, '', '/')
  localStorage.removeItem(cabinetKey)
})

describe('a collection on one device', () => {
  it('distinguishes an explicitly empty preview from a real shelf', () => {
    expect(preview(null, day)).toBeNull()
    expect(preview('0', day)).toEqual({})
    expect(Object.keys(preview('1', day)!)).toEqual(pieces)
    expect(preview('lock,snowflake,unknown,lock', day)).toEqual({
      lock: key,
      snowflake: { id: 'snowflake', day, sky: specimen },
    })
  })

  it('never replaces the saved collection, and ignores fill outside development', () => {
    const changed = vi.fn()
    const saved = JSON.stringify({ lock: key })
    localStorage.setItem(cabinetKey, saved)
    for (const fill of ['1', '0', 'snowflake']) {
      window.history.replaceState(null, '', '/cabinet?fill=' + fill)
      vi.stubEnv('DEV', true)
      inspectShelf(changed)()
      expect(changed).toHaveBeenLastCalledWith(preview(fill, localDay(new Date())))
      vi.stubEnv('DEV', false)
      inspectShelf(changed)()
      expect(changed).toHaveBeenLastCalledWith({ lock: key })
      expect(localStorage.getItem(cabinetKey)).toBe(saved)
    }
  })

  it('retains the original sky and the calendar date at the visitor’s location', () => {
    expect(localDay(new Date(2026, 11, 31, 23, 58))).toBe(day)
    expect(localDay(new Date(2027, 0, 1, 0, 1))).toBe('2027-01-01')
    const slide = { id: 'snowflake', day: '2024-02-29', sky: 'uHkK' }
    expect(unpack(JSON.stringify({ snowflake: slide, lock: { ...key, unknown: 1 } }))).toEqual({
      snowflake: slide,
      lock: key,
    })
    for (const bad of ['', '*-', '123', 'uH'.repeat(31), null]) {
      expect(unpack(JSON.stringify({ snowflake: { ...slide, sky: bad }, lock: key }))).toEqual({ lock: key })
    }
    expect(unpack(JSON.stringify({ lock: { ...key, day: '2026-02-29' }, snowflake: key }))).toEqual({})
    expect(unpack('{')).toEqual({})
  })

  it('reads inside the lock and grants a first placement only once', async () => {
    const ice = { id: 'snowflake', day, sky: 'uH' }
    const request = vi.fn(async (_: string, _options: unknown, op: () => unknown) => {
      if (!localStorage.getItem(cabinetKey)) localStorage.setItem(cabinetKey, JSON.stringify({ snowflake: ice }))
      return op()
    })
    vi.stubGlobal('navigator', { locks: { request } })
    expect(await keep(key)).toBe(true)
    expect(await keep({ ...key, day: '2027-01-01' })).toBe(false)
    expect(request).toHaveBeenCalledWith(cabinetKey, { mode: 'exclusive' }, expect.any(Function))
    expect(unpack(localStorage.getItem(cabinetKey))).toEqual({ lock: key, snowflake: ice })
  })

  it('changes a slide only on confirmation and never accepts a different, newer offer by mistake', async () => {
    vi.stubGlobal('navigator', { locks: { request: async (_: string, _options: unknown, op: () => unknown) => op() } })
    const original = { id: 'snowflake', day, sky: specimen } as const
    const fresh = { ...original, day: '2027-01-01', sky: 'rR'.repeat(30) }
    const another = { ...fresh, sky: 'cF'.repeat(30) }
    const read = () => unpack(localStorage.getItem(cabinetKey))
    expect(await keep(original)).toBe(true)
    expect(await keep({ ...original, day: fresh.day })).toBe(false)
    expect(read()).toEqual({ snowflake: original })
    expect(await keep(fresh)).toBe(false)
    expect(read()).toEqual({ snowflake: original, nextSnowflake: fresh })
    expect(await keep(another)).toBe(false)
    expect(await chooseSlide(fresh, true)).toBe(false)
    expect(read()).toEqual({ snowflake: original, nextSnowflake: another })
    expect(await chooseSlide({ ...another, day }, false)).toBe(false)
    expect(await chooseSlide(another, false)).toBe(true)
    expect(read()).toEqual({ snowflake: original })
    await keep(fresh)
    expect(await chooseSlide(fresh, true)).toBe(true)
    expect(read()).toEqual({ snowflake: fresh })
    expect(await chooseSlide(fresh, false)).toBe(false)
  })

  it('only offers a different, well-formed crystal if an original exists', () => {
    const slide = { id: 'snowflake', day, sky: specimen }
    expect(unpack(JSON.stringify({ nextSnowflake: slide }))).toEqual({})
    for (const nextSnowflake of [slide, { ...slide, day: 'bad' }, key, { ...slide, sky: '*' }]) {
      expect(unpack(JSON.stringify({ snowflake: slide, nextSnowflake }))).toEqual({ snowflake: slide })
    }
  })

  it('hands a recent placement to the cabinet once, without adding it to the URL or the collection', () => {
    const url = window.location.href
    vi.useFakeTimers()
    sendToShelf('typhoon-eye')
    expect(receiveAtShelf()).toBe('typhoon-eye')
    expect(receiveAtShelf()).toBeUndefined()
    sendToShelf('snowflake')
    vi.advanceTimersByTime(31000)
    expect(receiveAtShelf()).toBeUndefined()
    sessionStorage.setItem('sow.cabinet.arriving', '{')
    expect(receiveAtShelf()).toBeUndefined()
    expect(window.location.href).toEqual(url)
    expect(localStorage.getItem(cabinetKey)).toBeNull()
  })

  it('does not pretend to save if shared storage is unavailable', async () => {
    vi.stubGlobal('navigator', {})
    expect(await keep(key)).toBe(false)
    const storage = createSafeStorage(() => {
      throw new Error('denied')
    })
    vi.stubGlobal('navigator', { locks: { request: async (_: string, _options: unknown, op: () => unknown) => op() } })
    expect(await keep(key, storage)).toBe(false)
    expect(localStorage.getItem(cabinetKey)).toBeNull()
  })

  it('updates the open shelf on a write in a second tab, including a site data reset', () => {
    const changed = vi.fn()
    const stop = inspectShelf(changed)
    localStorage.setItem(cabinetKey, JSON.stringify({ lock: key }))
    window.dispatchEvent(new StorageEvent('storage', { key: 'unrelated' }))
    expect(changed).toHaveBeenCalledTimes(1)
    window.dispatchEvent(new StorageEvent('storage', { key: cabinetKey }))
    expect(changed).toHaveBeenLastCalledWith({ lock: key })
    localStorage.removeItem(cabinetKey)
    window.dispatchEvent(new StorageEvent('storage', { key: null }))
    expect(changed).toHaveBeenLastCalledWith({})
    stop()
    window.dispatchEvent(new StorageEvent('storage', { key: cabinetKey }))
    expect(changed).toHaveBeenCalledTimes(3)
  })
})

describe('one piece of furniture', () => {
  it('fits on a desk, with a longer continuous walk on a phone', () => {
    expect(framing(1440, 900)).toMatchObject({ format: 'wide', total: 900 })
    expect(framing(390, 844)).toMatchObject({ format: 'tall' })
    expect(framing(390, 844).total).toBeGreaterThan(844)
    expect(frameFor('snowflake', 390, 844).roll).toBeLessThan(-1.2)
  })
  it.each(['wide', 'tall'] as const)('keeps the occupied and dusty %s compartments disjoint', format => {
    const boxes = openings(format)
    expect(boxes).toHaveLength(pieces.length + 7)
    for (const [i, [x, y, w, h]] of boxes.entries()) {
      expect(Math.min(w, h)).toBeGreaterThan(0)
      for (const [u, v, a, b] of boxes.slice(0, i))
        expect(Math.abs(u - x) >= w + a || Math.abs(v - y) >= h + b).toBe(true)
    }
  })
  it('lights by local clock time, including either side of midnight', () => {
    expect(lightAt(23.99)).toEqual(lightAt(0))
    expect(lightAt(22).night).toBe(1)
    expect(lightAt(8).night).toBe(0)
    expect(lightAt(17.5).warm).toBeGreaterThan(lightAt(8).warm)
    expect(lightAt(6).night).toBeCloseTo(0.5)
    expect(lightAt(19).night).toBeCloseTo(0.5)
  })
})
