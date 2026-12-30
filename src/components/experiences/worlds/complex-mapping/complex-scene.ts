import { worldPrefersReducedMotion } from '~/lib/world-motion'
import { join, TAU, wrap, type Complex } from './complex-mapping-model'
import { layout, makeRenderer, type Paper } from './renderer'

export const CHAPTERS = ['walk', 'unfold', 'roll'] as const
export type Chapter = (typeof CHAPTERS)[number]
type Gesture = { x: number; y: number }
type Move = { start: number; duration: number; from: Paper; target: Paper; kind: 'turn' | 'intro' | 'fold' }
const clamp = (x: number) => Math.max(0, Math.min(1, x))
const ease = (t: number) => t * t * (3 - 2 * t)
const mix = (a: number, b: number, t: number) => a + (b - a) * t

const opening: Paper = { flat: 0, turns: 1, zoom: .419, rotate: .091, mount: 1, pressing: false }
const openCut: Paper = { ...opening, turns: 0, zoom: 0, rotate: 0, mount: 0 }
const sloping: Paper = { ...opening, flat: 1, mount: 0 }
const corner = { re: .109, im: -.743 }

function startOf(chapter: Chapter) {
  return { ...({ walk: opening, unfold: openCut, roll: sloping }[chapter]) }
}

function duringDrag(step: Chapter, flat: number, turns: number): Paper {
  if (step === 'unfold') return { ...openCut, flat }
  const mount = ease(clamp(1 - flat / .145))
  // The ink has already been turned and registered on the strip. Only the
  // shape of the paper changes as it rolls up.
  return { ...opening, flat, turns, mount, stamp: flat === 0 ? corner : undefined }
}

// Leave the cut open when the offset is between two whole repeats. Only the
// beginning and end of a turn need time to remove or restore the white margins.
function inMotion(step: Chapter, { from, target, kind }: Move, raw: number): Paper {
  if (kind === 'fold') {
    return duringDrag(step, mix(from.flat, target.flat, ease(raw)), target.turns)
  }
  const unmount = kind === 'turn' && (target.turns !== from.turns || target.flat !== from.flat || target.mount !== from.mount)
  const start = unmount ? .23 * from.mount : 0
  const end = unmount ? 1 - .23 * target.mount : 1
  const t = ease(clamp((raw - start) / (end - start)))
  let mount = mix(from.mount, target.mount, t)
  if (unmount) {
    mount = 0
    if (raw < start) mount = from.mount * (1 - ease(raw / start))
    if (raw > end) mount = target.mount * ease((raw - end) / (1 - end))
  }
  return {
    ...target, mount,
    flat: mix(from.flat, target.flat, t),
    zoom: mix(from.zoom, target.zoom, t),
    rotate: mix(from.rotate, target.rotate, t),
    turns: mix(from.turns, target.turns, t),
    stamp: undefined,
  }
}

export function createComplexScene(canvas: HTMLCanvasElement, update: (shown: boolean) => void, fail: (error: unknown) => void) {
  let step: Chapter = 'walk', paper = startOf(step)
  if (!worldPrefersReducedMotion()) paper.zoom -= .055
  let frame = 0, move: Move | null = null, disposed = false, first = true
  let shown = false, draggingStamp = false
  const pointers = new Map<number, Gesture>()
  const signal = (value: boolean) => { if (value !== shown) { shown = value; update(value) } }
  const redraw = () => {
    if (!frame && !disposed && !document.hidden) frame = requestAnimationFrame(paint)
  }
  let renderer = makeRenderer(canvas, redraw, fail)

  function paint(now: number) {
    frame = 0
    if (disposed || document.hidden) return
    if (move) {
      if (move.start < 0) move.start = now
      const raw = clamp((now - move.start) / move.duration)
      if (raw === 1) { paper = move.target; move = null }
      else { paper = inMotion(step, move, raw); redraw() }
    }
    paper.pressing = pointers.size > 0
    if (!renderer.draw(paper)) return
    if (first) {
      first = false
      canvas.dataset.ready = 'yes'
      if (!worldPrefersReducedMotion() && step === 'walk' && !pointers.size && !move) {
        glide({ ...opening }, 1400, 'intro')
      }
    }
  }

  function glide(target: Paper, duration = 1180, kind: Move['kind'] = 'turn') {
    if (worldPrefersReducedMotion()) {
      move = null
      paper = target
    } else {
      move = { start: -1, duration, from: paper, target, kind }
    }
    redraw()
  }

  function enter(chapter: Chapter) {
    pointers.clear()
    delete canvas.dataset.held
    step = chapter
    canvas.dataset.mode = step
    signal(false)
    glide(startOf(step))
  }

  function finish() {
    if (step === 'walk') return
    const target = duringDrag(step, step === 'unfold' ? 1 : 0, 1)
    glide(target, 1340, move?.kind === 'turn' ? 'turn' : 'fold')
    signal(true)
  }

  function alternate() {
    const current = move?.target ?? paper
    const turns = current.turns === 1 ? -1 : current.turns === -1 ? 2 : 1
    glide({ ...opening, turns, stamp: current.stamp ?? corner }, 1160)
  }

  const room = () => layout(canvas.clientWidth, canvas.clientHeight, paper.flat)
  function onPage(point: Gesture): Complex {
    const bounds = canvas.getBoundingClientRect()
    const { x, y, angle, radius } = room()
    const dx = (point.x - bounds.left - x) / radius, dy = (y + bounds.top - point.y) / radius
    return { re: dx * Math.cos(angle) + dy * Math.sin(angle), im: dy * Math.cos(angle) - dx * Math.sin(angle) }
  }

  // A new gesture takes over an automatic fold at its exact position. While
  // entering a new chapter it edits the arriving sheet, without snapping to it.
  function heldPaper() {
    if (move?.kind === 'turn') return move.target
    move = null
    return paper
  }

  function positionStamp(point: Gesture) {
    const p = onPage(point)
    const s = .81 / Math.max(.81, Math.hypot(p.re, p.im))
    heldPaper().stamp = { re: p.re * s, im: p.im * s }
    redraw()
  }

  function slide(change: number) {
    if (step === 'walk') return
    const current = heldPaper()
    const flat = clamp(current.flat + change)
    Object.assign(current, duringDrag(step, flat, current.turns))
    signal(step === 'roll' ? flat === 0 : flat === 1)
    redraw()
  }

  function zoom(delta: number, rotate = 0) {
    // Rebase by the exact similarity of the rolled print. This bounds the state
    // without a stop, a crossfade, or accumulated per-layer interpolation error.
    const { scale, angle } = join(1)
    const current = heldPaper()
    const depth = current.zoom + delta
    const layers = Math.round(depth / Math.log(scale))
    current.zoom = depth - layers * Math.log(scale)
    current.rotate = wrap(current.rotate + rotate - layers * angle, TAU)
    redraw()
  }

  function down(e: PointerEvent) {
    if (e.button !== 0 || pointers.size === 2) return
    canvas.setPointerCapture(e.pointerId)
    const point = { x: e.clientX, y: e.clientY }
    if (!pointers.size) {
      const current = heldPaper()
      draggingStamp = step === 'roll' && shown && !!current.stamp
      if (draggingStamp) positionStamp(point)
      if (!draggingStamp && step !== 'walk') signal(step === 'unfold' ? current.flat === 1 : current.flat === 0)
      canvas.dataset.held = 'yes'
    }
    pointers.set(e.pointerId, point)
    redraw()
  }

  function drag(e: PointerEvent) {
    const before = pointers.get(e.pointerId)
    if (!before) return
    const after = { x: e.clientX, y: e.clientY }
    pointers.set(e.pointerId, after)
    if (draggingStamp) { positionStamp(after); return }
    const { radius, tall } = room()
    if (pointers.size === 2) {
      const pivot = Array.from(pointers.values()).find(p => p !== after)!
      const dx = before.x - pivot.x, dy = pivot.y - before.y
      const ux = after.x - pivot.x, uy = pivot.y - after.y
      const delta = Math.log(Math.max(9, Math.hypot(ux, uy)) / Math.max(9, Math.hypot(dx, dy)))
      if (step === 'walk') zoom(delta, wrap(Math.atan2(uy, ux) - Math.atan2(dy, dx), TAU))
      else slide(delta)
      return
    }
    const x = after.x - before.x, up = before.y - after.y
    if (step === 'walk') zoom(up * 1.66 / radius, -x / radius)
    else slide((tall ? up : x) / (1.07 * radius))
  }

  function release(e: PointerEvent) {
    if (!pointers.delete(e.pointerId) || pointers.size) return
    delete canvas.dataset.held
    draggingStamp = false
    redraw()
  }

  function wheel(e: WheelEvent) {
    e.preventDefault()
    const amount = -e.deltaY * (e.deltaMode === 1 ? .065 : e.ctrlKey ? .009 : .00238)
    if (step === 'walk') zoom(amount)
    else slide(amount)
  }
  function key(e: KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey) return
    const up = ['ArrowUp', '+', '='].includes(e.key)
    if (!up && !['ArrowDown', '-'].includes(e.key)) return
    e.preventDefault()
    if (step === 'walk') zoom(up ? .18 : -.18)
    else slide(up ? .125 : -.125)
  }

  const observer = new ResizeObserver(redraw)
  observer.observe(canvas)
  const events = new AbortController()
  const { signal: listen } = events
  canvas.addEventListener('pointerdown', down, { signal: listen })
  canvas.addEventListener('pointermove', drag, { signal: listen })
  for (const name of ['pointerup','pointercancel','lostpointercapture'] as const) canvas.addEventListener(name, release, { signal: listen })
  canvas.addEventListener('wheel', wheel, { signal: listen, passive: false })
  canvas.addEventListener('keydown', key, { signal: listen })
  canvas.addEventListener('webglcontextlost', e => e.preventDefault(), { signal: listen })
  canvas.addEventListener('webglcontextrestored', () => {
    renderer.dispose()
    try { renderer = makeRenderer(canvas, redraw, fail); redraw() } catch (error) { fail(error) }
  }, { signal: listen })
  document.addEventListener('visibilitychange', redraw, { signal: listen })
  canvas.dataset.mode = step
  redraw()
  return {
    enter, finish, alternate,
    capture: () => renderer.draw(paper) ? canvas.toDataURL('image/jpeg', .93) : null,
    dispose() {
      disposed = true
      cancelAnimationFrame(frame)
      events.abort()
      observer.disconnect()
      renderer.dispose()
    },
  }
}
