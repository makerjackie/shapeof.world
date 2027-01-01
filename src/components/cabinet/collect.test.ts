import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cabinetKey, specimen, unpack } from '~/lib/cabinet'
import { receiveAtShelf } from '~/lib/cabinet-storage'
import { Collector } from './collect'

const fly = vi.hoisted(() => vi.fn())
const haptic = vi.hoisted(() => vi.fn())
vi.mock('./flight', () => ({ flight: fly }))
vi.mock('~/lib/app-bridge', () => ({ haptic }))
vi.mock('~/lib/world-motion', () => ({ worldPrefersReducedMotion: () => false }))

const stop: Array<() => void> = []
const note = () => document.querySelector<HTMLAnchorElement>('.cabinet-note')
const shelf = () => unpack(localStorage.getItem(cabinetKey))
function visit() {
  const collector = new Collector()
  stop.push(collector.listen())
  return collector
}
beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date(2027, 0, 1, 0, 3))
  vi.stubGlobal('navigator', { locks: { request: async (_: string, _options: unknown, op: () => unknown) => op() } })
})
afterEach(() => {
  while (stop.length) stop.pop()!()
  for (const name of ['lang', 'data-oneworld-ghost-active', 'data-oneworld-guide-action-active'])
    document.documentElement.removeAttribute(name)
  localStorage.removeItem(cabinetKey)
  sessionStorage.removeItem('sow.cabinet.told')
  sessionStorage.removeItem('sow.cabinet.arriving')
  vi.unstubAllGlobals()
  vi.clearAllMocks()
  vi.useRealTimers()
})

describe('the trip from a world to the cabinet', () => {
  it('gives no gesture credit for an idle clock or a dispatched input and skips guided actions', async () => {
    const source = visit()
    expect(source.manual).toBe(false)
    for (const name of ['click', 'input', 'pointerdown', 'keydown']) {
      let during = true
      window.addEventListener(
        name,
        () => {
          during = source.manual
        },
        { once: true },
      )
      window.dispatchEvent(new Event(name))
      expect(during).toBe(false)
      expect(source.manual).toBe(false)
    }
    for (const key of ['data-oneworld-ghost-active', 'data-oneworld-guide-action-active']) {
      document.documentElement.setAttribute(key, 'qingming-scroll')
      await source.give({ id: 'qingming-scroll' })
      document.documentElement.removeAttribute(key)
    }
    expect(shelf()).toEqual({})
    expect(fly).not.toHaveBeenCalled()
    expect(haptic).not.toHaveBeenCalled()
  })
  it('flights and haptics are per object, while the short message is per tab', async () => {
    document.documentElement.lang = 'zh-CN'
    const storm = visit()
    await Promise.all([storm.give({ id: 'typhoon-eye' }), storm.give({ id: 'typhoon-eye' })])
    expect(shelf()['typhoon-eye']?.day).toBe('2027-01-01')
    expect(haptic).toHaveBeenCalledTimes(1)
    expect(note()?.textContent).toBe('收进柜子了')
    expect(note()?.pathname).toBe('/zh/cabinet')
    expect(note()?.search).toBe('')
    expect(note()?.rel).not.toContain('nofollow')
    note()!.addEventListener('click', (e) => e.preventDefault(), { once: true })
    note()!.click()
    expect(receiveAtShelf()).toBe('typhoon-eye')
    expect(receiveAtShelf()).toBeUndefined()
    await vi.advanceTimersByTimeAsync(3799)
    expect(note()).not.toBeNull()
    await vi.advanceTimersByTimeAsync(1)
    expect(note()).toBeNull()
    await visit().give({ id: 'typhoon-eye' })
    await visit().give({ id: 'qingming-scroll' })
    await visit().give({ id: 'watch-movement' })
    expect(fly).toHaveBeenCalledTimes(3)
    expect(haptic).toHaveBeenCalledTimes(3)
    expect(note()).toBeNull()
  })
  it('keeps the first crystal, day and simulation off the link, with no second flight for another sky', async () => {
    document.documentElement.lang = 'en'
    const ice = visit()
    const crystal = { sky: specimen, thickness: new Float32Array(8), wide: 2 }
    await ice.give({ id: 'snowflake', crystal })
    expect(fly.mock.calls[0][3]).toBe(crystal)
    expect(note()?.pathname).toBe('/cabinet')
    expect(note()?.textContent).toBe('Saved in your cabinet')
    expect(note()?.search).toBe('')
    vi.setSystemTime(new Date(2027, 0, 2, 10))
    await ice.give({ id: 'snowflake', crystal: { ...crystal, sky: 'cd'.repeat(30) } })
    expect(fly).toHaveBeenCalledOnce()
    expect(haptic).toHaveBeenCalledOnce()
    expect(shelf().snowflake).toEqual({ id: 'snowflake', day: '2027-01-01', sky: specimen })
    expect(shelf().nextSnowflake?.day).toBe('2027-01-02')
    expect(localStorage.getItem(cabinetKey)).not.toContain('thickness')
    stop.pop()!()
    expect(note()).toBeNull()
  })
  it('keeps the lock’s own timing, cancels the message on exit and does not grant a repeat', async () => {
    const onKey = vi.fn(() => true)
    const key = visit()
    await key.give({ id: 'lock', onKey })
    expect(onKey).toHaveBeenCalledOnce()
    expect(fly).not.toHaveBeenCalled()
    expect(haptic).toHaveBeenCalledWith('tap', 0.6)
    await vi.advanceTimersByTimeAsync(1700)
    expect(note()).toBeNull()
    stop.pop()!()
    await vi.advanceTimersByTimeAsync(900)
    expect(note()).toBeNull()
    await visit().give({ id: 'lock', onKey })
    expect(onKey).toHaveBeenCalledOnce()
    expect(haptic).toHaveBeenCalledOnce()
  })
  it('cannot display a saved message or issue a tap when storage is denied', async () => {
    vi.stubGlobal('navigator', { locks: undefined })
    await visit().give({ id: 'watch-movement' })
    expect(shelf()).toEqual({})
    expect(note()).toBeNull()
    expect(haptic).not.toHaveBeenCalled()
    expect(fly).not.toHaveBeenCalled()
  })
})
