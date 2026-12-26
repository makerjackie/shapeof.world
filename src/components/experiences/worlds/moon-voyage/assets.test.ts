import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Store } from './act'
import { PICTURES, Planets } from './planets'
import type { Stage } from './stage'

describe('late orbital imagery', () => {
  let store: Store
  beforeEach(() => {
    vi.useFakeTimers()
    vi.stubGlobal('createImageBitmap', vi.fn())
    store = new Store({} as Stage, new Planets(true), { eagle: 'eagle', site: 'site', near: 'near', plain: 'plain' }, true)
  })
  afterEach(() => {
    store.dispose()
    store.planets.dispose()
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  it('tries the small atlas once and switches back when the primary comes back', async () => {
    let blocked = true
    const request = vi.fn(async (url: string) => {
      if (blocked && url === PICTURES.day) throw Error('offline')
      return { ok: true, arrayBuffer: async () => new ArrayBuffer(1) }
    })
    vi.stubGlobal('fetch', request)
    vi.stubGlobal('createImageBitmap', async () => ({ width: blocked ? 1024 : 4096, close() {} }))
    const day = () => store.picture(PICTURES.day)
    expect(day()).toBeUndefined()
    await vi.advanceTimersByTimeAsync(1)
    expect(day()).toBeUndefined()
    await vi.advanceTimersByTimeAsync(1)
    const small = day()
    expect(small?.image).toMatchObject({ width: 1024 })
    expect(day()).toBe(small)
    expect(request.mock.calls.map(([url]) => url)).toEqual([PICTURES.day, '/assets/solar-system/v2/earth-1k.webp'])
    blocked = false
    await vi.advanceTimersByTimeAsync(4100)
    expect(day()).toBe(small)
    await vi.advanceTimersByTimeAsync(1)
    expect(day()?.image).toMatchObject({ width: 4096 })
    expect(request).toHaveBeenCalledTimes(3)
  })

  it('can skip a late orbital strip but never invents a landing height', async () => {
    vi.stubGlobal('fetch', () => new Promise(() => {}))
    expect(store.landMap('rise')).toBeUndefined()
    expect(store.orbitTile('rise')).toBeUndefined()
    expect(store.patchMap('florida')).toBeUndefined()
    expect(store.tile('near', 'near')).toBeUndefined()
    await vi.advanceTimersByTimeAsync(1801)
    expect(store.landMap('rise')).toBeNull()
    expect(store.orbitTile('rise')).toBeNull()
    expect(store.patchMap('florida')).toBeNull()
    expect(store.tile('near', 'near')).toBeUndefined()
  })

  it('continues with a lit globe and no fine relief if both atlases failed', async () => {
    vi.stubGlobal('fetch', async () => { throw Error('offline') })
    for (let i = 0; i < 2; i++) {
      store.picture(PICTURES.moon)
      store.picture(PICTURES.shape)
      store.cloudMap()
      await vi.advanceTimersByTimeAsync(1)
    }
    const u = store.planets.uniforms
    expect(store.picture(PICTURES.moon)).toBe(u.uMoonMap.value)
    expect(store.picture(PICTURES.shape)).toBe(u.uMoonShape.value)
    expect(store.cloudMap()).toBe(u.uClouds.value)
  })
})
