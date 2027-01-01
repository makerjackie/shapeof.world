import { act, createElement, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { DataTexture } from 'three'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cabinetKey, specimen, unpack, type Slide } from '~/lib/cabinet'
import { keep } from '~/lib/cabinet-storage'
import { resetSiteBgmControllerForTests, SITE_BGM_MUTE_KEY } from '~/lib/site-bgm'
import { handle } from './Handling'
import { Header } from './Header'
import { Exchange } from './Exchange'

vi.mock('~/i18n', () => ({ useI18n: () => ({ locale: 'zh', t: (s: string) => s }) }))
vi.mock('@tanstack/react-router', () => ({
  Link: ({ to, children }: { to: string; children: ReactNode }) => createElement('a', { href: to }, children),
}))

let main: HTMLElement, root: Root
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('coarse') }))
  main = document.createElement('main')
  document.body.appendChild(main)
  root = createRoot(main)
})
afterEach(() => {
  act(() => root.unmount())
  main.remove()
  resetSiteBgmControllerForTests()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.useRealTimers()
  sessionStorage.removeItem('sow.clear')
  localStorage.removeItem(SITE_BGM_MUTE_KEY)
  localStorage.removeItem(cabinetKey)
})

describe('site controls on the cabinet', () => {
  it('shares the speaker preference, can hide and restore the words and can put a piece down', async () => {
    vi.useFakeTimers()
    const put = vi.fn()
    act(() => root.render(createElement(Header, { put })))
    const tap = (selector: string) => act(() => main.querySelector<HTMLButtonElement>(selector)!.click())
    expect(main.querySelector('a')?.getAttribute('href')).toBe('/')
    const speaker = main.querySelector('.site-bgm-toggle')!
    const before = speaker.getAttribute('aria-pressed')
    await tap('.site-bgm-toggle')
    expect(speaker.getAttribute('aria-pressed')).not.toBe(before)
    expect(localStorage.getItem(SITE_BGM_MUTE_KEY)).toBe(before === 'true' ? '0' : '1')
    await tap('.experience-overlay-toggle')
    await vi.advanceTimersByTimeAsync(305)
    expect(main.dataset.words).toBe('away')
    expect(main.dataset.overlaysHidden).toBe('true')
    expect(sessionStorage.getItem('sow.clear')).toBe('1')
    act(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    })
    expect(main.dataset.clear).toBe('false')
    expect(main.dataset.words).toBeUndefined()
    expect(sessionStorage.getItem('sow.clear')).toBeNull()
    await tap('.wk-round')
    expect(put).toHaveBeenCalledOnce()
  })
})

it('does not send a drawer tap through to the newly mounted return button', () => {
  const controller = new AbortController()
  const noop = vi.fn()
  const surface = document.createElement('div')
  main.appendChild(surface)
  handle(
    surface,
    {
      hand: () => undefined,
      wake: noop,
      take: noop,
      put: noop,
      action: noop,
      change: noop,
      paint: noop,
    },
    controller.signal,
  )
  const touch = (kind: 'piece' | 'mark') => {
    const target = document.createElement('button')
    target.dataset[kind] = 'tshirt-world'
    surface.appendChild(target)
    return target.dispatchEvent(new Event('touchend', { bubbles: true, cancelable: true }))
  }
  expect(touch('piece')).toBe(false)
  expect(touch('mark')).toBe(true)
  controller.abort()
  expect(touch('piece')).toBe(true)
})

describe('asking about a second crystal', () => {
  const original: Slide = { id: 'snowflake', sky: specimen, day: '2026-12-31' }
  const next: Slide = { id: 'snowflake', sky: 'cd'.repeat(30), day: '2027-01-01' }
  const read = () => unpack(localStorage.getItem(cabinetKey))
  const sample = new DataTexture(new Uint8Array([248, 31]), 1, 1).image
  const show = async (zh: boolean) => {
    const prepare = vi.fn(async (_slide: Slide, _signal: AbortSignal) => sample)
    await act(async () => root.render(createElement(Exchange, { prepare, zh, slide: next })))
    return prepare.mock.calls[0][1]
  }
  beforeEach(async () => {
    vi.stubGlobal('navigator', { locks: { request: async (_: string, _opts: unknown, fn: () => unknown) => fn() } })
    vi.spyOn(
      HTMLCanvasElement.prototype as { getContext: (kind: '2d') => CanvasRenderingContext2D | null },
      'getContext',
    ).mockReturnValue({
      createImageData: () => ({ data: new Uint8ClampedArray(4) }),
      putImageData: vi.fn(),
    } as unknown as CanvasRenderingContext2D)
    await keep(original)
    await keep(next)
  })
  it.each([true, false])('leaves the old slide in place until the explicit answer (accept=%s)', async (accept) => {
    const signal = await show(!accept)
    expect(main.querySelector('time')?.dateTime).toBe(next.day)
    expect(main.textContent).toContain(accept ? 'Keep original' : '留原片')
    expect(read()).toEqual({ snowflake: original, nextSnowflake: next })
    act(() => root.render(null))
    expect(signal.aborted).toBe(true)
    expect(read()).toEqual({ snowflake: original, nextSnowflake: next })
    await show(accept)
    await act(async () => main.querySelectorAll('button')[Number(accept)].click())
    expect(read()).toEqual({ snowflake: accept ? next : original })
  })
  it('does not approve an unseen crystal saved in another tab', async () => {
    await show(true)
    const later = { ...next, sky: 'BB'.repeat(30) }
    await keep(later)
    await act(async () => main.querySelectorAll('button')[1].click())
    expect(main.textContent).toContain('原片还在')
    expect(read()).toEqual({ snowflake: original, nextSnowflake: later })
  })
})
