import {act, createElement} from 'react'
import {createRoot} from 'react-dom/client'
import {afterEach, expect, it, vi} from 'vitest'
import {ReactionLab} from './reaction-lab'

vi.mock('~/i18n', () => ({useI18n: () => ({locale: 'zh'})}))
vi.mock('~/i18n/experience', () => ({useExperienceI18n: () => (value: string) => value}))
vi.mock('~/components/experiences/world-kit', () => import('~/components/experiences/world-ui'))

afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it('switches neon directly in reduced motion, ignores rapid repeats and lets the visitor compare again', () => {
  vi.useFakeTimers()
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  class Observer { observe() {} disconnect() {} }
  vi.stubGlobal('ResizeObserver', Observer)
  vi.stubGlobal('IntersectionObserver', Observer)
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  const host = document.createElement('div')
  const root = createRoot(host)
  const onPower = vi.fn(), onSpectrum = vi.fn(), onDiscovery = vi.fn()
  const render = (active: boolean) => act(() => root.render(createElement(ReactionLab, {
    symbol: 'Ne', reduced: true, active, onInteract: vi.fn(), onDiscovery, onPower, onSpectrum,
    discoveries: new Set<string>(),
  })))
  const click = (button: HTMLButtonElement) => act(() => button.click())
  try {
    render(true)
    const power = host.querySelector<HTMLButtonElement>('.pm-neon-power')!
    expect(power.getAttribute('aria-pressed')).toBe('false')
    click(power)
    expect(power.getAttribute('aria-pressed')).toBe('true')
    expect(onDiscovery).toHaveBeenCalledExactlyOnceWith('Ne-power')
    expect(host.querySelector('.pm-lab-condition')?.textContent).toContain('氖原子')
    click(power)
    expect(onPower).toHaveBeenCalledExactlyOnceWith(true)
    vi.advanceTimersByTime(350)
    render(false)
    click(power)
    expect(onPower).toHaveBeenCalledTimes(1)
    render(true)
    click(power)
    expect(power.getAttribute('aria-pressed')).toBe('false')
    expect(onPower).toHaveBeenLastCalledWith(false)
    expect(host.querySelector('.pm-lab-result')?.textContent).toBe('')
    click(host.querySelector<HTMLButtonElement>('.pm-neon-heading button')!)
    expect(onSpectrum).toHaveBeenCalledTimes(1)
  } finally {
    act(() => root.unmount())
  }
})
