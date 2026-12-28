import { useLayoutEffect, useRef } from 'react'

export type Box = { left: number; right: number; top: number; bottom: number }
export type Frame = {
  x: number; y: number
  w: number; h: number
  clean: boolean
  blocks: Box[]
  /** The way to the Moon runs down the screen instead of across it. */
  upright?: boolean
}
/**
 * Which way the row of planets runs. A square space suits both, and one more
 * line of text must not turn the planets on their side halfway through.
 */
export const standsUp = (w: number, h: number, before?: boolean) => w < h * (before === undefined ? 1.2 : before ? 1.45 : .95)
export const uprightIn = (f: Frame) => f.upright ?? standsUp(f.w, f.h)
export const isLow = (w: number, h: number) => h <= 510 && w > h
export const isTall = (w: number, h: number) => !isLow(w, h) && (w <= 720 || w / h < .9)

/**
 * Reserve the actual controls, including an extra line in the other language.
 * Only ResizeObserver / a change of page furniture triggers a layout read.
 * Projecting the labels in the animation loop must never force reflow.
 */
export function useFrameRoom(canvas: HTMLCanvasElement, width: number, height: number, key: string) {
  const value = useRef<Frame>({ x: .5, y: .5, w: width, h: height, clean: false, blocks: [] })
  useLayoutEffect(() => {
    const stage = canvas.closest<HTMLElement>('.wk'), page = canvas.closest('.experience-page')
    if (!stage) return
    // A new view or a turned phone decides afresh.
    value.current.upright = undefined
    const measure = () => {
      const { width: w, height: h, left: x, top: y } = stage.getBoundingClientRect()
      if (!w || !h) return
      const hidden = page?.getAttribute('data-overlays-hidden') === 'true'
      const guide = hidden && page?.getAttribute('data-guide-autoplay') === 'true'
      const clean = hidden && !guide
      const tall = isTall(w, h), low = isLow(w, h), gap = low ? 5 : 10
      let l = gap, t = clean ? gap : low ? 52 : guide ? 56 : 70, r = w - gap, b = h - gap
      const blocks: Box[] = [{ left: 0, right: w, top: 0, bottom: t }]
      const read = (selector: string) => {
        const el = stage.querySelector<HTMLElement>(selector)
        if (!el) return null
        const box = el.getBoundingClientRect()
        if (box.width < 1 || box.height < 1) return null
        const rect = { left: box.left - x, top: box.top - y, right: box.right - x, bottom: box.bottom - y }
        blocks.push(rect)
        return rect
      }
      if (!clean) {
        const title = read('.wk-title'), bar = !hidden && read('.wk-steps'), controls = !hidden && read('.wk-transport')
        const tools = !hidden && read('.wk-tools'), options = !hidden && read('.wk-tabs')
        read('.wk-hint'); read('.ss-flight-chart')
        const card = !hidden && (read('.ss-comparison') ?? read('.vg-data'))
        if (title) {
          if (tall) t = Math.max(t, title.bottom + gap)
          else l = Math.min(w * .47, title.right + gap)
        }
        if (bar) b = Math.min(b, bar.top - gap)
        if (controls) b = Math.min(b, controls.top - gap)
        if (options) t = Math.max(t, options.bottom + gap)
        if (tools && tools.bottom - tools.top > 65) r = Math.min(r, tools.left - gap)
        if (card) {
          if (tall) b = Math.min(b, card.top - gap)
          else l = Math.max(l, Math.min(w * .47, card.right + gap))
        }
      }
      // Retain a minimum view during the short outgoing/incoming panel transition.
      if (stage.querySelector('.ss-flight-chart')) {
        stage.style.setProperty('--ss-cx', (l + r) / 2 + 'px')
        stage.style.setProperty('--ss-cy', (t + b) / 2 + 'px')
        stage.style.setProperty('--ss-span', Math.min(r - l, 1.85 * (b - t), 620) + 'px')
      }
      const fw = Math.max(r - l, w * .3), fh = Math.max(b - t, h * .2)
      value.current = { x: (r + l) / (2 * w), y: (b + t) / (2 * h), w: fw, h: fh, clean, blocks, upright: standsUp(fw, fh, value.current.upright) }
    }
    const sizes = new ResizeObserver(measure)
    const bind = () => {
      sizes.disconnect(); sizes.observe(stage)
      stage.querySelectorAll('.wk-title,.wk-steps,.wk-transport,.wk-tools,.wk-tabs,.ss-comparison,.vg-data,.ss-flight-chart').forEach(node => sizes.observe(node))
      measure()
    }
    const parts = new MutationObserver(bind), shell = new MutationObserver(measure)
    parts.observe(stage, { childList: true })
    if (page) shell.observe(page, { attributes: true, attributeFilter: ['data-overlays-hidden', 'data-guide-autoplay'] })
    bind()
    return () => { sizes.disconnect(); shell.disconnect(); parts.disconnect() }
  }, [canvas, width, height, key])
  return value
}
