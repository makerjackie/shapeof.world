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

const calls = ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced'] as const
/** Tells when a canvas has just been drawn. Some worlds draw once and then wait to be touched, and the browser empties
 * the buffer soon after: only in that moment can the picture be read. */
function hearDrawing(heard: (canvas: HTMLCanvasElement) => void) {
  const undo: (() => void)[] = []
  for (const type of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) for (const name of calls) {
    const all = type?.prototype as unknown as Record<string, ((...args: unknown[]) => void) | undefined> | undefined, own = all?.[name]
    if (!all || !own) continue
    const listening = function (this: WebGL2RenderingContext, ...args: unknown[]) { own.apply(this, args); heard(this.canvas as HTMLCanvasElement) }
    all[name] = listening
    undo.push(() => { if (all[name] === listening) all[name] = own })
  }
  return () => undo.forEach(one => one())
}

/** Starts at the renderer commit, independently of the existing download timeout.
 * Never request a context from the scene canvas: it may still be setting up WebGL. */
export function watchFirstFrame(stage: HTMLElement, show: (phase: 'fade' | 'done') => void) {
  let frame = 0, timer = 0, good = 0, finished = false
  let canvas: HTMLCanvasElement | undefined
  let context: CanvasRenderingContext2D | null = null
  // In the app everything is on the device already, so a late picture means a slow processor. There the four seconds only
  // run while the page is free to draw, and the picture is looked at right after it is drawn.
  const app = inApp(), deadline = window.setTimeout(finish, app ? 3 * FRAME_TIMEOUT : FRAME_TIMEOUT)
  const drawn = new Set<HTMLCanvasElement>()
  let free = 0, then = performance.now(), heard = false, seen = false, pictures = 0, settling = 0, looked = 0, cost = 0
  const unhear = app ? hearDrawing(one => { if (finished || seen) return; if (!drawn.size) queueMicrotask(look); drawn.add(one) }) : undefined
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
    window.clearTimeout(settling)
    cancelAnimationFrame(frame)
    errors.disconnect()
    unhear?.()
    canvas?.removeEventListener('webglcontextlost', finish)
    canvas = undefined
    context = null
  }
  function finish() {
    if (finished) return
    stop()
    show('done')
  }
  function read(from: HTMLCanvasElement) {
    if (!context) {
      const small = document.createElement('canvas')
      small.width = WIDTH
      small.height = HEIGHT
      context = small.getContext('2d', { willReadFrequently: true })
      if (!context) return undefined
    }
    context.clearRect(0, 0, WIDTH, HEIGHT)
    context.drawImage(from, 0, 0, WIDTH, HEIGHT)
    return hasPicture(context.getImageData(0, 0, WIDTH, HEIGHT).data)
  }
  /** After everything a frame draws. Two pictures in a row will do, or one that nothing is drawn over. */
  function look() {
    const all = [...drawn], start = performance.now()
    drawn.clear()
    // Reading makes the processor wait for the picture: never spend more than a quarter of the time on it.
    if (finished || seen || start - looked < 3 * cost) return
    const root = stage.querySelector('.scoped-world-stage')?.shadowRoot ?? stage, main = mainCanvas(root), size = main ? main.clientWidth * main.clientHeight : 0
    try {
      const big = all.filter(one => one === main || size > 0 && one.clientWidth * one.clientHeight >= .9 * size)
      if (!big.length) return
      heard ||= big.includes(main!)
      pictures = big.some(one => one.width && one.height && read(one)) ? pictures + 1 : 0
    } catch { return }
    looked = performance.now(); cost = looked - start
    window.clearTimeout(settling)
    if (pictures > 1) seen = true
    else if (pictures) settling = window.setTimeout(() => { seen = true }, 150)
  }
  const again = () => { timer = window.setTimeout(() => { frame = requestAnimationFrame(sample) }, 64) }
  function sample() {
    if (finished) return
    if (app) {
      const now = performance.now()
      free += Math.min(100, now - then); then = now
      if (free > FRAME_TIMEOUT) return finish()
    }
    const host = stage.querySelector('.scoped-world-stage'), root = host?.shadowRoot ?? stage
    const next = mainCanvas(root)
    // On a busy phone the canvas may come a moment after the world. Those with a page of their own always bring one.
    if (!next && app && (host || free < 300)) return again()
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
      const style = getComputedStyle(canvas)
      const visible = style.visibility !== 'hidden' && style.display !== 'none' && Number(style.opacity || 1) > .1
      if (visible && canvas.width && canvas.height) {
        const picture = seen ? true : heard ? false : read(canvas)
        if (picture === undefined) return finish()
        good = seen ? 2 : picture ? good + 1 : 0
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
    else again()
  }
  frame = requestAnimationFrame(sample)
  return stop
}
