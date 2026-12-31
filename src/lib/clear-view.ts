/**
 * A world without a word over it.
 *
 *   arriving  a world has just opened: nothing but the picture for a moment, then the words float up. A touch brings
 *             them at once, and belongs to the world.
 *   shown     the words are there.
 *   clear     chosen with the clear button and kept for every world. Dragging and pinching reach the world as always.
 *             A single tap only calls the words back; they leave again when nobody has touched the screen for a while.
 *
 * The website's shell and the page inside the app both use it. The app's own buttons follow `around`; `extra` names what
 * the site has around a world, which leaves in the clear view too. `bare` says when a world may use the whole screen: the
 * shell's data-overlays-hidden.
 */
import './clear-view.css'

/** Words and controls that stand at a place of their own. The same list is in clear-view.css. */
const WORDS = '[data-experience-overlay], .wk-title, .wk-steps, .wk-modes, .wk-tools, .wk-hint, .wk-tabs, .wk-film, .wk-readout, .wk-transport, .guide-tour, .guide-replay, .guide-stage-copy, .ghost-hint, .experience-freebar, .wk > [class$="-credit"], .opening-alone'
/** Names that hang on something in the picture: they fade, but do not float. */
const PINS = '.wk-pin, .li-mark, .mp-mark, .se-known, .nt-name, .dt-tag, .hospital-name, .ey-tag, .ey-part, .ss-names, .pe-mark, .ip-part-tag, .wt-pin'
/** Shadows under the words. Pseudo-elements cannot be found, only asked for. */
const SHADES: [string, string?][] = [['.wk', '::before'], ['.hospital-stage', '::before'], ['.va-world', '::after'], ['.ts-stage', '::after'], ['.fs', '::after'], ['.vg-canvas', '::after'], ['.qm-shade']]
const FADE = 300
/** How the words come: at once for a finger that asks for them, and without any hurry when they come by themselves. */
const CALLED = { duration: 460, delay: 40, lift: 12, easing: 'cubic-bezier(.22, .7, .25, 1)' }
const GENTLY = { duration: 1000, delay: 160, lift: 20, easing: 'cubic-bezier(.3, .1, .2, 1)' }
/** A finger that stays down this long, or goes this far, means the world and not the words. */
const HOLD = 240, SLIP = 9
/** So long the words stay after the last touch. */
export const LINGER = 5000

export type ClearView = {
  /** A world is opening: its words are away until `come`, or until somebody touches the screen. */
  arrive: () => void
  /** The words may come, after so many milliseconds. */
  come: (after: number) => void
  /** The world is alive and its cover gone: from now on it may use the whole screen. */
  alive: () => void
  clear: (on: boolean) => void
  /** Something around the world was touched. */
  touched: () => void
  /** Somebody has the screen read out: nothing leaves by itself. */
  patient: (on: boolean) => void
  stop: () => void
}

type Held = { event: PointerEvent; target: EventTarget; timer: number }

export function clearView(page: HTMLElement, tell: { around: (shown: boolean, ms: number) => void; bare: (on: boolean) => void }, extra = ''): ClearView {
  let clear = false, shown = true, reader = false, living = false, bare = false, replaying = false, swallow = 0, leaving = 0, coming = 0, faded = 0
  let held: Held | undefined, fades: Animation[] = [], without = false
  const fingers = new Set<number>()
  const calm = () => document.documentElement.dataset.appReducedMotion === 'true' || matchMedia('(prefers-reduced-motion: reduce)').matches

  const setBare = (on: boolean) => { if (on !== bare) { bare = on; tell.bare(on) } }
  /** Only the outermost ones: what lies inside them goes along. */
  const outermost = (selector: string, root: HTMLElement | ShadowRoot = page) => [...root.querySelectorAll<HTMLElement>(selector)].filter((one) => !one.parentElement?.closest(selector))
  /** A world with a page of its own says which of its elements are words (ScopedWorld.tsx). */
  const inside = () => [...page.querySelectorAll<HTMLElement>('.scoped-world-stage[data-words]')].flatMap((host) => host.shadowRoot ? outermost(host.dataset.words!, host.shadowRoot) : [])
  const animate = (element: Element, frames: Keyframe[] | PropertyIndexedKeyframes, options: KeyframeAnimationOptions) => {
    try { fades.push(element.animate(frames, options)) } catch { /* An older browser changes at once. */ }
  }
  const still = () => { for (const one of fades.splice(0)) one.cancel() }

  function hide() {
    if (!shown) return
    shown = false
    window.clearTimeout(leaving)
    still()
    const away: KeyframeAnimationOptions = { duration: FADE, easing: 'ease-out', fill: 'forwards' }, gone = [{ opacity: 0, offset: 1 }]
    // While a story plays by itself its words stay: they are what is being told.
    const told = page.dataset.guideAutoplay === 'true' ? '.wk-title, .guide-tour' : ''
    without = clear && extra !== ''
    for (const one of [...outermost([WORDS, PINS, without && extra].filter(Boolean).join()), ...inside()]) if (!told || !one.matches(told)) animate(one, gone, away)
    for (const [selector, pseudoElement] of SHADES) for (const one of page.querySelectorAll(selector)) animate(one, gone, { ...away, pseudoElement })
    tell.around(false, FADE)
    faded = window.setTimeout(() => { page.dataset.words = 'away'; still(); if (clear && living) setBare(true) }, FADE)
  }

  function show(way = CALLED) {
    window.clearTimeout(coming)
    if (shown) return rest()
    shown = true
    window.clearTimeout(faded)
    still()
    setBare(false)
    delete page.dataset.words
    const float = !calm(), came: KeyframeAnimationOptions = { duration: float ? way.duration : FADE, easing: way.easing, fill: 'backwards' }, from = [{ opacity: 0, offset: 0 }]
    for (const one of [...outermost([WORDS, without && extra].filter(Boolean).join()), ...inside()]) {
      // The title first, what can be done with it right after.
      const delay = float && !one.matches('.wk-title, h1, header') ? way.delay : 0
      animate(one, from, { ...came, delay })
      if (float) animate(one, { transform: [`translateY(${way.lift}px)`, 'translateY(0)'] }, { ...came, delay, composite: 'add' })
    }
    for (const one of outermost(PINS)) animate(one, from, came)
    for (const [selector, pseudoElement] of SHADES) for (const one of page.querySelectorAll(selector)) animate(one, from, { ...came, pseudoElement })
    tell.around(true, came.duration as number)
    rest()
  }

  /** From here on nobody has touched anything. */
  function rest() {
    window.clearTimeout(leaving)
    if (!clear || !shown || reader || fingers.size) return
    leaving = window.setTimeout(() => {
      // Somebody is reading a sheet or writing.
      const busy = page.dataset.panelOpen === 'true' || document.querySelector('dialog[open]') || document.activeElement?.matches('input:not([type="range"], [type="checkbox"], [type="radio"]), textarea')
      if (busy) rest(); else hide()
    }, LINGER)
  }

  /** The finger meant the world after all: it gets the press that was kept back. */
  function handOver() {
    if (!held) return
    const { event, target, timer } = held
    held = undefined
    window.clearTimeout(timer)
    replaying = true
    try { target.dispatchEvent(new PointerEvent('pointerdown', event)) } finally { replaying = false }
  }

  const down = (event: PointerEvent) => {
    if (replaying || event.pointerType === 'mouse') return
    fingers.add(event.pointerId)
    window.clearTimeout(leaving)
    if (shown) return
    if (!clear) return show()
    if (held) return handOver()
    if (fingers.size > 1) return
    held = { event, target: event.composedPath()[0] ?? page, timer: window.setTimeout(handOver, HOLD) }
    event.stopImmediatePropagation()
  }
  const move = (event: PointerEvent) => {
    if (held?.event.pointerId !== event.pointerId) return
    if (Math.hypot(event.clientX - held.event.clientX, event.clientY - held.event.clientY) > SLIP) handOver()
    else event.stopImmediatePropagation()
  }
  const up = (event: PointerEvent) => {
    fingers.delete(event.pointerId)
    if (held?.event.pointerId !== event.pointerId) return rest()
    window.clearTimeout(held.timer)
    held = undefined
    event.stopImmediatePropagation()
    if (event.type === 'pointercancel') return
    // The click that belongs to this tap is still to come.
    swallow = performance.now() + 600
    show()
  }
  const after = (event: Event) => {
    if (performance.now() >= swallow) return
    if (event.type === 'click') swallow = 0
    event.stopImmediatePropagation()
    if (event.cancelable) event.preventDefault()
  }
  const key = (event: KeyboardEvent) => { if (event.key === 'Tab') show() }

  window.addEventListener('pointerdown', down, true)
  window.addEventListener('pointermove', move, true)
  window.addEventListener('pointerup', up, true)
  window.addEventListener('pointercancel', up, true)
  const AFTER = ['touchend', 'mousedown', 'mouseup', 'click'] as const
  for (const type of AFTER) window.addEventListener(type, after, { capture: true, passive: false })
  window.addEventListener('keydown', key, true)

  return {
    arrive() {
      still()
      shown = false
      page.dataset.words = 'away'
      tell.around(false, 0)
    },
    come(ms) {
      window.clearTimeout(coming)
      if (!shown && !clear) coming = window.setTimeout(() => show(GENTLY), ms)
    },
    alive() {
      living = true
      if (clear && !shown) setBare(true)
    },
    clear(on) {
      if (on === clear) return
      clear = on
      window.clearTimeout(coming)
      if (on) hide()
      else if (shown) rest()
      else show()
    },
    touched: () => rest(),
    patient(on) { reader = on; rest() },
    stop() {
      for (const timer of [leaving, coming, faded, held?.timer]) window.clearTimeout(timer)
      still()
      setBare(false)
      delete page.dataset.words
      window.removeEventListener('pointerdown', down, true)
      window.removeEventListener('pointermove', move, true)
      window.removeEventListener('pointerup', up, true)
      window.removeEventListener('pointercancel', up, true)
      for (const type of AFTER) window.removeEventListener(type, after, { capture: true })
      window.removeEventListener('keydown', key, true)
    },
  }
}
