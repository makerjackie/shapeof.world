import { act, createElement, lazy } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { ExperienceControls } from '~/components/ExperienceShell'
import type { WorldExperience } from '~/data/worlds/types'
import { resetWebglSupportCache } from '~/lib/webgl'
import { getWorldDownload } from '~/lib/world-download'
import { ExperienceRenderer } from './ExperienceRenderer'
import { ClientExperienceRenderer } from './ExperienceRenderer.client'

const { getRenderer, trackEvent } = vi.hoisted(() => ({ getRenderer: vi.fn(), trackEvent: vi.fn() }))

vi.mock('@tanstack/react-start', () => ({ createClientOnlyFn: (fn: unknown) => fn }))
vi.mock('@tanstack/react-start/client-only', () => ({}))
vi.mock('~/worlds/experience-registry', () => ({ getExperienceRenderer: getRenderer }))
vi.mock('~/lib/analytics', () => ({ trackEvent }))
vi.mock('~/data/world-artifacts', () => ({ worldArtifactManifest: { fallbackWorlds: [] } }))
vi.mock('~/i18n/index', () => ({
  useI18n: () => ({ locale: 'en', t: (key: string) => key, worldText: (world: WorldExperience) => world.id }),
}))
vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to }: { children: string; to: string }) => createElement('a', { href: to }, children),
}))

describe('world renderer loading', () => {
  let container: HTMLDivElement
  let root: Root
  let resolveWorld: (module: { default: () => ReturnType<typeof createElement> }) => void
  const world = { id: 'slow-world', renderer: 'slow-world', poster: '/poster.webp', fallback: 'poster' } as WorldExperience
  const controls = {} as ExperienceControls

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'performance', 'requestAnimationFrame', 'cancelAnimationFrame'] })
    vi.spyOn(performance, 'getEntriesByType').mockReturnValue([])
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    trackEvent.mockClear()
    getWorldDownload(world.renderer).meter.lastActivity = performance.now()
    getWorldDownload(world.renderer).meter.setManifest({ files: [['/pending-world.js']] })
    const pendingWorld = lazy(() => new Promise<{ default: () => ReturnType<typeof createElement> }>((resolve) => {
      resolveWorld = resolve
    }))
    getRenderer.mockReturnValue(pendingWorld)
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
    resetWebglSupportCache()
    vi.restoreAllMocks()
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  async function renderWorld(nextWorld = world) {
    getWorldDownload(nextWorld.renderer).meter.setManifest({ files: [['/pending-world.js']] })
    await act(async () => root.render(createElement(ClientExperienceRenderer, { world: nextWorld, controls })))
  }

  it('offers retry and a way to all worlds when the actual world chunk stays pending for 20 seconds', async () => {
    await renderWorld()
    expect(container.textContent).toContain('experience.opening')
    act(() => vi.advanceTimersByTime(19_999))
    expect(container.querySelector('[role="alert"]')).toBeNull()
    act(() => vi.advanceTimersByTime(1))
    expect(container.querySelector('[role="alert"]')?.textContent).toContain('experience.fallback.stalled')
    expect(container.querySelector('button')?.textContent).toBe('system.retry')
    expect(container.querySelector('a[href="/worlds"]')).not.toBeNull()
    expect(container.querySelector('a[href="/feedback"]')).not.toBeNull()
    expect(trackEvent).toHaveBeenCalledExactlyOnceWith({ event: 'experience_load_timeout', worldId: world.id, value: 'stalled' })
  })

  it('clears the timer once a world loads normally', async () => {
    await renderWorld()
    act(() => vi.advanceTimersByTime(5_000))
    await act(async () => resolveWorld({ default: () => createElement('canvas', { 'aria-label': 'Ready world' }) }))
    expect(container.querySelector('canvas')).not.toBeNull()
    act(() => vi.advanceTimersByTime(20_000))
    expect(trackEvent).not.toHaveBeenCalledWith(expect.objectContaining({ event: 'experience_load_timeout' }))
    expect(trackEvent).toHaveBeenCalledWith(expect.objectContaining({ event: 'experience_renderer_ready', worldId: world.id }))
    expect(container.querySelector('[role="alert"]')).toBeNull()
  })

  it('lets the world replace its timeout message when the pending download eventually finishes', async () => {
    await renderWorld()
    act(() => vi.advanceTimersByTime(20_000))
    expect(container.querySelector('[role="alert"]')).not.toBeNull()
    await act(async () => resolveWorld({ default: () => createElement('canvas') }))
    expect(container.querySelector('canvas')).not.toBeNull()
    expect(container.querySelector('[role="alert"]')).toBeNull()
  })

  it('gives a newly selected world its own loading period', async () => {
    await renderWorld()
    act(() => vi.advanceTimersByTime(20_000))
    await renderWorld({ ...world, id: 'other-world', renderer: 'other-world' })
    expect(container.querySelector('[role="alert"]')).toBeNull()
    expect(container.textContent).toContain('experience.opening')
    act(() => vi.advanceTimersByTime(20_000))
    expect(trackEvent).toHaveBeenLastCalledWith({ event: 'experience_load_timeout', worldId: 'other-world', value: 'stalled' })
  })
  it('does not show a progress bar for an opening shorter than 400 ms', async () => {
    await renderWorld()
    act(() => vi.advanceTimersByTime(399))
    expect(container.querySelector('[role="progressbar"]')).toBeNull()
    await act(async () => resolveWorld({ default: () => createElement('canvas') }))
    act(() => vi.advanceTimersByTime(1000))
    expect(container.querySelector('[role="progressbar"]')).toBeNull()
  })

  it('uses an indeterminate bar when the denominator is unavailable', async () => {
    await renderWorld()
    act(() => vi.advanceTimersByTime(400))
    const bar = container.querySelector('[role="progressbar"]')
    expect(bar).not.toBeNull()
    expect(bar?.hasAttribute('aria-valuenow')).toBe(false)
    expect(container.querySelector('[data-loaded="0"]')).not.toBeNull()
  })

  it('keeps a slow download open past 12 and 20 seconds while bytes arrive', async () => {
    await renderWorld()
    for (let i = 0; i < 5; i++) {
      act(() => vi.advanceTimersByTime(10_000))
      getWorldDownload(world.renderer).meter.activity(16384, performance.now())
      expect(container.querySelector('[role="alert"]')).toBeNull()
    }
    act(() => vi.advanceTimersByTime(19_999))
    expect(container.querySelector('[role="alert"]')).toBeNull()
    act(() => vi.advanceTimersByTime(1))
    expect(container.querySelector('[role="alert"]')).not.toBeNull()
    expect(trackEvent).toHaveBeenCalledWith({ event: 'experience_load_timeout', worldId: world.id, value: 'stalled' })
  })

  it('reports a rejected world import as error immediately', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    getRenderer.mockReturnValue(lazy(() => Promise.reject(new Error('World chunk download failed (404)'))))
    await renderWorld()
    expect(container.querySelector('[role="alert"]')).not.toBeNull()
    expect(trackEvent).toHaveBeenCalledWith({ event: 'experience_error', worldId: world.id, value: 'error' })
    expect(trackEvent).not.toHaveBeenCalledWith(expect.objectContaining({ event: 'experience_load_timeout' }))
  })

  it('only blocks GL-dependent worlds, even when the next renderer is opened without remounting', async () => {
    const context = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    const needsGL: WorldExperience = { ...world, runtime: 'scene-3d', experiencePolicy: { entryMode: 'direct', shellMode: 'minimal' } }
    await act(async () => root.render(createElement(ExperienceRenderer, { world: needsGL, controls })))
    expect(context).toHaveBeenCalledWith('webgl2')
    expect(container.querySelector('[role="alert"]')?.textContent).toContain('experience.fallback.webgl')
    expect(trackEvent).toHaveBeenCalledWith({ event: 'experience_error', worldId: world.id, value: 'webgl-unavailable' })

    const software: WorldExperience = {
      ...needsGL, id: 'software-world', renderer: 'software-world',
      experiencePolicy: { ...needsGL.experiencePolicy, canvasFallback: true },
    }
    await act(async () => root.render(createElement(ExperienceRenderer, { world: software, controls })))
    await act(async () => vi.advanceTimersByTimeAsync(100))
    await act(async () => resolveWorld({ default: () => createElement('canvas', { 'aria-label': '2D alternative' }) }))
    expect(container.querySelector('canvas[aria-label="2D alternative"]')).not.toBeNull()
    expect(container.querySelector('[role="alert"]')).toBeNull()
    expect(trackEvent).not.toHaveBeenCalledWith(expect.objectContaining({ event: 'experience_error', worldId: software.id }))
  })

  it('keeps one poster through both imports and the first blank canvas, then drops it on timeout', async () => {
    const ctx = { clearRect: vi.fn(), drawImage: vi.fn(), getImageData: () => ({ data: new Uint8ClampedArray(640) }) }
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as unknown as ReturnType<HTMLCanvasElement['getContext']>)
    await act(async () => root.render(createElement(ExperienceRenderer, { world, controls })))
    const poster = container.querySelector('.canvas-loading--poster img')
    expect(poster?.closest('.canvas-loading--poster')?.getAttribute('aria-hidden')).toBe('true')
    await act(async () => vi.advanceTimersByTimeAsync(100))
    expect(container.querySelector('.canvas-loading--poster img')).toBe(poster)
    await act(async () => resolveWorld({ default: () => createElement('canvas') }))
    await act(async () => vi.advanceTimersByTimeAsync(100))
    expect(container.querySelector('canvas')).not.toBeNull()
    expect(container.querySelector('.canvas-loading--poster img')).toBe(poster)
    expect(ctx.drawImage).toHaveBeenCalled()
    await act(async () => vi.advanceTimersByTimeAsync(3900))
    expect(container.querySelector('.canvas-loading--poster')).toBeNull()
  })

  it('renders the outer client-only boundary and resolves the world', async () => {
    await act(async () => root.render(createElement(ExperienceRenderer, { world, controls })))
    await act(async () => vi.advanceTimersByTimeAsync(100))
    await act(async () => resolveWorld({ default: () => createElement('canvas') }))
    expect(container.querySelector('canvas')).not.toBeNull()
  })

})
