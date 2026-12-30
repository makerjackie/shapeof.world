import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FRAME_TIMEOUT, hasPicture, POSTER_FADE, watchFirstFrame } from './first-frame'

function pixels(color: (x: number, y: number) => number[]) {
  const rgba = new Uint8ClampedArray(16 * 10 * 4)
  for (let i = 0; i < 160; i++) rgba.set(color(i % 16, Math.floor(i / 16)), i * 4)
  return rgba
}
const blank = pixels(() => [22, 32, 49, 255])
const picture = pixels((x, y) => [2, 4, x > 4 && y < 7 ? 58 : 6, 255])

describe('a 16 × 10 sample of the scene', () => {
  it('ignores a clear colour, hidden RGB, near-black noise and a smooth backdrop', () => {
    expect(hasPicture(blank)).toBe(false)
    expect(hasPicture(pixels(() => [255, 255, 255, 255]))).toBe(false)
    expect(hasPicture(pixels((x, y) => [x * 15, y * 27, 0, 0]))).toBe(false)
    expect(hasPicture(pixels(x => [x % 4, 0, 0, 255]))).toBe(false)
    expect(hasPicture(pixels((x, y) => [10 + x * 12, y * 22, 30, 255]))).toBe(false)
  })
  it('sees detail in a dark scene, an alpha silhouette, and horizontal and vertical edges', () => {
    expect(hasPicture(picture)).toBe(true)
    expect(hasPicture(pixels(x => [0, 0, 0, x < 10 ? 255 : 0]))).toBe(true)
    expect(hasPicture(pixels((_, y) => [255, y < 5 ? 200 : 245, 255, 255]))).toBe(true)
  })
})

describe('the poster after the renderer mounts', () => {
  let stage: HTMLDivElement
  let canvas: HTMLCanvasElement
  let dispose: () => void
  const show = vi.fn(), read = vi.fn(), draw = vi.fn()
  beforeEach(() => {
    vi.useFakeTimers()
    stage = document.body.appendChild(document.createElement('div'))
    canvas = stage.appendChild(document.createElement('canvas'))
    show.mockReset()
    draw.mockReset()
    read.mockReset().mockReturnValue({ data: blank })
    const mockContext = { clearRect: vi.fn(), drawImage: draw, getImageData: read }
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => mockContext as unknown as ReturnType<HTMLCanvasElement['getContext']>)
    vi.stubGlobal('matchMedia', () => ({ matches: false }))
  })
  afterEach(() => {
    dispose()
    stage.remove()
    vi.restoreAllMocks()
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('requires two consecutive pictures, stops sampling and finishes the half-second fade', () => {
    read.mockReturnValueOnce({ data: picture }).mockReturnValueOnce({ data: blank }).mockReturnValue({ data: picture })
    dispose = watchFirstFrame(stage, show)
    vi.advanceTimersByTime(32)
    expect(read).toHaveBeenCalledTimes(2)
    expect(show).not.toHaveBeenCalled()
    vi.advanceTimersByTime(160)
    expect(show.mock.calls).toEqual([['fade']])
    vi.advanceTimersByTime(POSTER_FADE)
    expect(show.mock.calls).toEqual([['fade'], ['done']])
    expect(read).toHaveBeenCalledTimes(4)
    expect(vi.getTimerCount()).toBe(0)
  })
  it('removes even an all-black scene at exactly four seconds without waiting another frame', () => {
    dispose = watchFirstFrame(stage, show)
    vi.advanceTimersByTime(FRAME_TIMEOUT - 1)
    expect(show).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(show.mock.calls).toEqual([['done']])
    expect(read.mock.calls.length).toBeLessThan(70)
    expect(vi.getTimerCount()).toBe(0)
  })
  it('reveals DOM and SVG on the first paint, without a probe or transition', () => {
    canvas.remove()
    stage.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'svg'))
    dispose = watchFirstFrame(stage, show)
    vi.advanceTimersByTime(16)
    expect(show.mock.calls).toEqual([['done']])
    expect(HTMLCanvasElement.prototype.getContext).not.toHaveBeenCalled()
  })
  it('checks the biggest visible area, ignores fallback markup in canvas and honours reduced motion', () => {
    const retry = canvas.appendChild(document.createElement('button'))
    retry.textContent = '重试'
    stage.insertBefore(document.createElement('canvas'), canvas)
    Object.defineProperties(canvas, { clientWidth: { value: 550 }, clientHeight: { value: 400 } })
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    read.mockReturnValue({ data: picture })
    dispose = watchFirstFrame(stage, show)
    vi.advanceTimersByTime(50)
    expect(draw).toHaveBeenCalledWith(canvas, 0, 0, 16, 10)
    expect(HTMLCanvasElement.prototype.getContext).toHaveBeenCalledTimes(1)
    expect(read).toHaveBeenCalledTimes(2)
    expect(show.mock.calls).toEqual([['done']])
  })
  it('can find a scoped scene after its effect has installed the shadow root', () => {
    const host = stage.appendChild(document.createElement('div'))
    host.className = 'scoped-world-stage'
    dispose = watchFirstFrame(stage, show)
    host.attachShadow({ mode: 'open' }).appendChild(canvas)
    vi.advanceTimersByTime(16)
    expect(draw).toHaveBeenCalledWith(canvas, 0, 0, 16, 10)
  })
  it('never holds an unreadable canvas or a lost WebGL context', () => {
    read.mockImplementationOnce(() => { throw new DOMException('tainted') })
    dispose = watchFirstFrame(stage, show)
    vi.advanceTimersByTime(16)
    expect(show.mock.calls).toEqual([['done']])
    dispose()
    dispose = watchFirstFrame(stage, show)
    vi.advanceTimersByTime(16)
    canvas.dispatchEvent(new Event('webglcontextlost'))
    expect(show.mock.calls).toEqual([['done'], ['done']])
  })
  describe('in the app', () => {
    let gl: { canvas: HTMLCanvasElement; drawArrays: () => void }
    beforeEach(() => {
      class Fake { canvas = canvas; drawArrays() { /* nothing to see */ } }
      vi.stubGlobal('WebGL2RenderingContext', Fake)
      window.ShapeOfWorldApp = { postMessage: vi.fn() }
      gl = new Fake()
    })
    afterEach(() => { delete window.ShapeOfWorldApp })

    it('sees a picture that is drawn once, even while it is still transparent', async () => {
      canvas.style.opacity = '0'
      dispose = watchFirstFrame(stage, show)
      vi.advanceTimersByTime(300)
      read.mockReturnValueOnce({ data: picture })
      gl.drawArrays()
      await Promise.resolve()
      vi.advanceTimersByTime(400)
      expect(read).toHaveBeenCalledTimes(1)
      expect(show).not.toHaveBeenCalled()
      canvas.style.opacity = '1'
      vi.advanceTimersByTime(100)
      expect(show.mock.calls).toEqual([['fade']])
      vi.advanceTimersByTime(POSTER_FADE)
      const plain = gl.drawArrays
      gl.drawArrays()
      await Promise.resolve()
      expect(read).toHaveBeenCalledTimes(1)
      expect(plain).toBe(gl.drawArrays)
      expect(vi.getTimerCount()).toBe(0)
    })
    it('does not take one picture for good when the next is blank', async () => {
      dispose = watchFirstFrame(stage, show)
      for (const data of [picture, blank, blank]) { read.mockReturnValueOnce({ data }); gl.drawArrays(); await Promise.resolve(); vi.advanceTimersByTime(40) }
      vi.advanceTimersByTime(400)
      expect(show).not.toHaveBeenCalled()
    })
    it('waits for a canvas that comes after the world, and not long for a world without one', () => {
      canvas.remove()
      dispose = watchFirstFrame(stage, show)
      vi.advanceTimersByTime(200)
      expect(show).not.toHaveBeenCalled()
      vi.advanceTimersByTime(300)
      expect(show.mock.calls).toEqual([['done']])
      dispose()
      show.mockReset()
      stage.appendChild(document.createElement('div')).className = 'scoped-world-stage'
      dispose = watchFirstFrame(stage, show)
      vi.advanceTimersByTime(2000)
      expect(show).not.toHaveBeenCalled()
    })
    it('gives a page that is free to draw four seconds, and a busy one more', () => {
      dispose = watchFirstFrame(stage, show)
      vi.advanceTimersByTime(FRAME_TIMEOUT + 200)
      expect(show.mock.calls).toEqual([['done']])
      dispose()
      show.mockReset()
      dispose = watchFirstFrame(stage, show)
      vi.setSystemTime(Date.now() + 5000)
      vi.advanceTimersByTime(FRAME_TIMEOUT - 500)
      expect(show).not.toHaveBeenCalled()
    })
  })
  it.each(['<button>Retry</button>', '<div role="alert">Failed</div>', '<div class="experience-fallback"></div>'])('reveals an error immediately: %s', async html => {
    dispose = watchFirstFrame(stage, show)
    vi.advanceTimersByTime(16)
    stage.insertAdjacentHTML('beforeend', html)
    await Promise.resolve()
    expect(show.mock.calls).toEqual([['done']])
    expect(vi.getTimerCount()).toBe(0)
  })
  it('ignores hidden retries and presents them as soon as they become available', async () => {
    const button = stage.appendChild(document.createElement('button'))
    button.textContent = '重试'
    button.hidden = true
    dispose = watchFirstFrame(stage, show)
    vi.advanceTimersByTime(16)
    expect(show).not.toHaveBeenCalled()
    button.hidden = false
    await Promise.resolve()
    expect(show.mock.calls).toEqual([['done']])
  })
  it('keeps the deadline even if a fade starts just before the limit', () => {
    dispose = watchFirstFrame(stage, show)
    vi.advanceTimersByTime(3750)
    read.mockReturnValue({ data: picture })
    vi.advanceTimersByTime(250)
    expect(show.mock.calls).toEqual([['fade'], ['done']])
    expect(vi.getTimerCount()).toBe(0)
  })
  it('drops animation, timeout, retry and error listeners when switching worlds', async () => {
    dispose = watchFirstFrame(stage, show)
    vi.advanceTimersByTime(32)
    dispose()
    canvas.dispatchEvent(new Event('webglcontextlost'))
    stage.insertAdjacentHTML('beforeend', '<button>重试</button>')
    await Promise.resolve()
    vi.advanceTimersByTime(5000)
    expect(show).not.toHaveBeenCalled()
    expect(read).toHaveBeenCalledTimes(1)
    expect(vi.getTimerCount()).toBe(0)
  })
})
