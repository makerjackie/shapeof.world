import { inApp } from '~/lib/app-bridge'

const WIDTH = 16, HEIGHT = 10
export const FRAME_TIMEOUT = 4000
export const POSTER_FADE = 500

/** Look for an edge on either axis. A smooth lighting gradient can be present
 * before the model arrives. Premultiply RGB so invisible pixels do not count. */
export function hasPicture(rgba: Uint8ClampedArray) {
  const channel = (i: number) => i % 4 === 3 ? rgba[i] : rgba[i] * rgba[i - i % 4 + 3] / 255
  const edge = (i: number, step: number) => Math.abs(2 * channel(i) - channel(i - step) - channel(i + step)) >= 20
  const row = WIDTH * 4
  for (let i = 0; i < rgba.length; i++) {
    const x = i % row
    if (x >= 4 && x < row - 4 && edge(i, 4)) return true
    if (i >= row && i < rgba.length - row && edge(i, row)) return true
  }
  return false
}

function mainCanvas(root: HTMLElement | ShadowRoot) {
  let main: HTMLCanvasElement | undefined, area = -1
  for (const canvas of root.querySelectorAll('canvas')) {
    const size = canvas.clientWidth * canvas.clientHeight
    if (size > area) { area = size; main = canvas }
  }
  return main
}

const failure = '.experience-fallback, .renderer-error, [role="alert"], [class$="-failed"], [class$="-error"], [class$="-retry"], [class$="-broken"]'
const observeErrors = { childList: true, subtree: true, attributes: true, attributeFilter: ['role', 'hidden', 'aria-hidden'] }
const retry = /^(重试|重试加载|重新载入|再试一次|retry|try again|reload)$/i
function isError(el: Element) {
  // React Three Fiber supplies fallback HTML *inside* a healthy canvas.
  if (!el.matches(failure) && !(el.matches('button') && retry.test((el.getAttribute('aria-label') || el.textContent).trim()))) return false
  if (el.closest('canvas, [hidden], [aria-hidden="true"]')) return false
  return el.checkVisibility?.({ checkVisibilityCSS: true }) ?? true
}
function failed(root: Element | ShadowRoot) {
  return Array.from(root.querySelectorAll(failure + ', button')).some(isError)
}

/** Starts at the renderer commit, independently of the existing download timeout.
 * Never request a context from the scene canvas: it may still be setting up WebGL. */
export function watchFirstFrame(stage: HTMLElement, show: (phase: 'fade' | 'done') => void) {
  let frame = 0, timer = 0, good = 0, finished = false
  let canvas: HTMLCanvasElement | undefined
  let context: CanvasRenderingContext2D | null = null
  // In the app everything is on the device already: a late picture only means a slow processor, so the cover stays longer.
  const deadline = window.setTimeout(finish, inApp() ? 3 * FRAME_TIMEOUT : FRAME_TIMEOUT)
  const errors = new MutationObserver(records => {
    for (const record of records) {
      if (record.target instanceof Element && isError(record.target)) return finish()
      for (const node of record.addedNodes) {
        if (node instanceof Element && (isError(node) || failed(node))) return finish()
      }
    }
  })
  function stop() {
    finished = true
    window.clearTimeout(deadline)
    window.clearTimeout(timer)
    cancelAnimationFrame(frame)
    errors.disconnect()
    canvas?.removeEventListener('webglcontextlost', finish)
    canvas = undefined
    context = null
  }
  function finish() {
    if (finished) return
    stop()
    show('done')
  }
  function sample() {
    if (finished) return
    const root = stage.querySelector('.scoped-world-stage')?.shadowRoot ?? stage
    const next = mainCanvas(root)
    // A world with a page of its own adds its canvas a moment later.
    if (!next && root !== stage && inApp()) { timer = window.setTimeout(() => { frame = requestAnimationFrame(sample) }, 64); return }
    if (!next) return finish()
    if (canvas !== next) {
      if (failed(stage) || root !== stage && failed(root)) return finish()
      canvas?.removeEventListener('webglcontextlost', finish)
      canvas = next
      canvas.addEventListener('webglcontextlost', finish)
      errors.observe(stage, observeErrors)
      if (root !== stage) errors.observe(root, observeErrors)
      good = 0
    }
    try {
      if (!context) {
        const small = document.createElement('canvas')
        small.width = WIDTH
        small.height = HEIGHT
        context = small.getContext('2d', { willReadFrequently: true })
        if (!context) return finish()
      }
      const style = getComputedStyle(canvas)
      const visible = style.visibility !== 'hidden' && style.display !== 'none' && Number(style.opacity || 1) > .1
      if (visible && canvas.width && canvas.height) {
        context.clearRect(0, 0, WIDTH, HEIGHT)
        context.drawImage(canvas, 0, 0, WIDTH, HEIGHT)
        good = hasPicture(context.getImageData(0, 0, WIDTH, HEIGHT).data) ? good + 1 : 0
      } else good = 0
    } catch {
      // An unreadable (e.g. cross-origin) canvas must never hide a usable page.
      return finish()
    }
    if (good >= 2) {
      if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return finish()
      show('fade')
      timer = window.setTimeout(finish, POSTER_FADE)
    } else if (good) frame = requestAnimationFrame(sample)
    // Rejoin after the scene's own RAF. A WebGL back buffer can be discarded
    // after compositing. Poll slowly while blank, then confirm on the next frame.
    else timer = window.setTimeout(() => { frame = requestAnimationFrame(sample) }, 64)
  }
  frame = requestAnimationFrame(sample)
  return stop
}
