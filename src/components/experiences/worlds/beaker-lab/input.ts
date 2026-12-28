import { setGuideAutoplay } from '~/components/experiences/GuideTour'
import { hitMicro } from './micro'
import { aimAt, hitCup, hitDropper, localPoint } from './layout'
import type { LabFrame, Point } from './frame'
import type { Reactor } from './atlas-runner'
import type { Runner } from './runner'

type Hand = { id: number; from: Point; started: number; tip: number; kind: 'drop' | 'cup' | 'lens'; moved: boolean; held: boolean }

/** The glass and microscope have no independent listeners. All gestures go through
 * this mapping, including touch capture, cancellation and lost focus. */
export function attachInput(canvas: HTMLCanvasElement, r: Runner | Reactor, get: () => LabFrame, redraw: () => void) {
  let hand: Hand | null = null
  let hold = 0
  const local = (e: PointerEvent) => localPoint(e.clientX, e.clientY, canvas.getBoundingClientRect(), get())
  const clear = () => {
    window.clearTimeout(hold)
    const h = hand
    hand = null
    if (h?.held) r.stopFlow()
    if (h && canvas.hasPointerCapture(h.id)) canvas.releasePointerCapture(h.id)
    canvas.removeAttribute('data-hold')
  }
  const takeOver = () => {
    if (canvas.closest('[data-guide-autoplay="true"]')) setGuideAutoplay('beaker-lab', false)
  }
  const down = (e: PointerEvent) => {
    if (!e.isPrimary || e.button !== 0 || hand) return
    // A finger often starts a stir on the Pin over the liquid. Capture from
    // either target, retaining the native button for keyboard activation.
    const onPin = e.target instanceof Element && !!e.target.closest('.wk-pin')
    if (e.target !== canvas && !onPin) return
    takeOver()
    const p = local(e)
    const f = get(), c = f.active
    const other = f.cups.find(cup => cup.id !== c.id && hitCup(cup, p))
    if (!r.state.lens.open && other) { r.select(other.id); return }
    if (r.panel && !r.state.lens.open && !hitCup(c, p) && !hitDropper(c, p)) { r.toggle(null); return }
    const kind = r.state.lens.open ? 'lens' : onPin ? 'cup' : hitDropper(c, p) && !c.frozen ? 'drop' : hitCup(c, p) ? 'cup' : null
    if (!kind) return
    e.preventDefault()
    canvas.setPointerCapture(e.pointerId)
    hand = { id: e.pointerId, kind, started: e.timeStamp, tip: c.tip.x, from: p, moved: false, held: false }
    if (kind === 'drop') {
      canvas.dataset.hold = 'true'
      hold = window.setTimeout(() => {
        if (!hand || hand.moved) return
        hand.held = true
        r.startFlow()
      }, 340)
    }
  }
  const move = (e: PointerEvent) => {
    if (!e.isPrimary || (!hand && e.target !== canvas)) return
    const p = local(e), f = get()
    if (!hand) {
      const link = r.state.lens.open ? 'reactionId' in r || !!hitMicro(f, p.x, p.y) :
        f.cups.some(c => hitCup(c, p)) || hitDropper(f.active, p)
      canvas.style.cursor = link ? 'pointer' : 'default'
      return
    }
    if (hand.id !== e.pointerId) return
    const distance = Math.hypot(p.x - hand.from.x, p.y - hand.from.y)
    if (hand.kind === 'drop' && distance > 5) {
      hand.moved = true
      r.aim(aimAt(f.active, hand.tip + p.x - hand.from.x))
      redraw()
    }
    if (hand.kind === 'cup' && !hand.moved && distance > 27 && !r.frozen) {
      hand.moved = true
      const speed = distance / Math.max(18, e.timeStamp - hand.started)
      const effort = Math.min(1, .24 + .62 * speed)
      r.edit({ type: 'stir', cup: r.state.cup, effort })
    }
    if (hand.kind === 'lens' && distance > 12) {
      hand.moved = true
      r.seek((p.x - f.lens.center.x + f.lens.radius) / (2 * f.lens.radius))
    }
  }
  const up = (e: PointerEvent) => {
    if (!hand || e.pointerId !== hand.id) return
    const h = hand, f = get(), p = local(e)
    clear()
    if (h.kind === 'drop') {
      if (!h.held && p.x >= 0 && p.x <= f.width && p.y >= 0 && p.y <= f.height) r.drop()
    } else if (!h.moved && h.kind === 'lens') {
      const track = 'reactionId' in r ? null : hitMicro(f, p.x, p.y)
      if (track && !('reactionId' in r)) r.follow(track)
      else if (r.panel) r.toggle(null)
      else r.playFilm()
    } else if (!h.moved && h.kind === 'cup') {
      if ('reactionId' in r) {
        if (r.doses) r.zoom(true)
        else if (!r.frozen) r.drop()
        return
      }
      const v = r.bench[r.state.cup]!
      if (!v.changes.length && !r.frozen && r.bench.mode === 'snow') r.drop()
      else r.zoom(true)
    }
  }
  const key = (e: KeyboardEvent) => {
    if (e.defaultPrevented || e.repeat || e.isComposing || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return
    const target = e.target instanceof Element ? e.target : null
    if (document.querySelector('dialog[open]')) return
    if (target?.closest('input,select,textarea,[contenteditable="true"]') &&
      !(e.key === 'Escape' && target.matches('input[type="range"]'))) return
    const stage = canvas.closest('.experience-stage')
    if (stage?.closest('[inert], [data-panel-open="true"]') || (target && !stage?.contains(target) && target !== document.body)) return
    const ch = e.key.toLowerCase()
    if (ch === 'escape' && stage?.closest('[data-overlays-hidden="true"]')) return
    if (ch === 'escape' && r.panel) r.toggle(null)
    else if ((ch === 'escape' || ch === 'm') && r.state.lens.open) r.zoom(false)
    else if (ch === 'p') r.pause()
    else if (ch === 'm') r.zoom(true)
    else if (ch === 'z' && !r.state.lens.open) r.undo()
    else if (ch === 'd' && !r.state.lens.open) r.drop()
    else if (ch === 's' && !r.state.lens.open) r.edit({ type: 'stir', cup: r.state.cup })
    else return
    takeOver()
    e.preventDefault()
  }
  const context = (e: Event) => e.preventDefault()
  const abort = new AbortController(), opts = { signal: abort.signal }
  const surface = canvas.parentElement ?? canvas
  surface.addEventListener('pointerdown', down, opts)
  // WebKit can acknowledge capture on the canvas and still deliver the
  // touch release to the original Pin. Listen on their common ancestor.
  surface.addEventListener('pointermove', move, opts)
  surface.addEventListener('pointerup', up, opts)
  canvas.addEventListener('lostpointercapture', clear, opts)
  surface.addEventListener('pointercancel', clear, opts)
  canvas.addEventListener('contextmenu', context, opts)
  // The shell handles unclaimed Escape on window. Claim it here only for
  // an open local card or microscope, without trapping browser navigation.
  document.addEventListener('keydown', key, opts)
  window.addEventListener('blur', clear, opts)
  window.addEventListener('pagehide', clear, opts)
  document.addEventListener('visibilitychange', clear, opts)
  return () => { abort.abort(); clear() }
}
