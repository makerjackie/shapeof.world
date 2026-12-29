import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { WebGLRenderer } from 'three'
import { Pictures, retryPictures } from './textures'

describe('planet map recovery', () => {
  const request = vi.fn()
  let pictures: Pictures
  beforeEach(() => {
    vi.useFakeTimers()
    vi.stubGlobal('window', { setTimeout, clearTimeout })
    vi.stubGlobal('fetch', request.mockReset().mockResolvedValue({ ok: false, status: 503 }))
    pictures = new Pictures({} as WebGLRenderer)
  })
  afterEach(() => {
    pictures.dispose()
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })
  it('shares a pending request and makes only one automatic retry before waiting for the button', async () => {
    for (let i = 0; i < 10; i++) pictures.get('jupiter-3k.webp')
    expect(request).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(5000)
    expect(request).toHaveBeenCalledTimes(2)
    retryPictures()
    expect(request).toHaveBeenCalledTimes(3)
  })
  it('cancels a pending retry if the view is closed', async () => {
    pictures.get('earth-1k.webp')
    await vi.advanceTimersByTimeAsync(10)
    pictures.dispose()
    await vi.advanceTimersByTimeAsync(5000)
    expect(request).toHaveBeenCalledTimes(1)
  })
})
