import { agitation, clamp, current, recent, vesselTime, type CupId } from './bench'
import { cloudFocus } from './glass'
import { CAPACITY_ML } from './model'
import type { CupFrame, LabFrame, Point, Quality } from './frame'
import type { Runner } from './runner'

export interface Viewport {
  width: number
  height: number
  dpr: number
  locale: 'zh' | 'en'
  quality: Quality
  clean: boolean
  cardTop?: number
  titleBottom?: number
  toolbarLeft?: number
  lowerEdge?: number
}
/** Measure only moving scenes. Gaps catch slow presentation when CPU time
 * inside draw() is short. A paused tab, a 30 Hz screen and occasional long
 * frames should not individually lower the running world's detail level. */
export function frameBudget() {
  let last = 0, intervals = 0, elapsed = 0, late = 0, expensive = 0
  function reset() {
    last = intervals = elapsed = late = expensive = 0
  }
  function sample(time: number, drawMs: number) {
    const gap = Math.min(100, time - last)
    const first = !last
    last = time
    if (first || gap <= 0) return false
    elapsed += gap
    if (gap >= 40) late++
    if (drawMs > 21) expensive++
    if (++intervals < 36) return false
    const slow = (late >= 8 && elapsed > intervals * 35.5) || expensive >= 11
    reset()
    return slow
  }
  return { sample, reset }
}

export function upright(w: number, h: number) {
  return (w <= 720 || w / h <= .9) && !(h <= 510 && w > h)
}
export function canPair(w: number, h: number) { return w >= 980 && h > 530 && w / h > 1.04 }

export function placement(view: Viewport, pair: boolean, id: CupId) {
  const { width: w, height: h, clean } = view
  const tall = upright(w, h), small = h <= 510 && !tall
  const sheet = !clean && tall && view.cardTop
  const table = clean ? h * .825 : sheet ? Math.max(180, sheet - 18) :
    tall ? Math.min(h - 167, (view.lowerEdge ?? h - 120) - 47) : small ? h - 86 : h - Math.max(143, h * .17)
  // In portrait the tube enters from the right, just below the copy. Keep
  // the full vessel above an open sheet, including at 320 CSS px.
  const top = clean ? h * .125 : sheet ? Math.min(105, table * .32) :
    tall ? Math.max(Math.min(248, h * .35), (view.titleBottom ?? 0) + 16) :
      small ? 65 : Math.max(94, h * .128)
  const width = Math.min(w * (pair ? clean ? .37 : .262 : tall ? .79 : .44), Math.max(74, (table - top) / 1.45))
  const height = width * 1.16
  const middle = clean || tall ? w / 2 : w * (pair ? .617 : .649)
  const cx = pair ? middle + (id === 'A' ? -1 : 1) * Math.min(w * .161, width * .645) : middle
  return { cx, width, height, bottom: table }
}

function frameOf(r: Runner, view: Viewport, id: CupId, pair: boolean): CupFrame {
  const { bench: b, cup, aim, reagent, indicator } = r.state
  const { cx, width, height, bottom } = placement(view, pair, id)
  const time = vesselTime(b, id), v = b[id]!
  const a = b.mode === 'gas' ? current(b, id).reading : v.reading
  const frozen = id === 'B' && b.comparison === 'snapshot'
  const active = id === cup && !frozen
  const flight = active ? r.flight : null
  const x = flight?.dose.x ?? aim
  const surface = bottom - .07 * width - (height - .16 * width) * (a.volume / CAPACITY_ML)
  const tip = { x: cx + x * width, y: bottom - height - width * .29 }
  const tall = upright(view.width, view.height)
  // Keep the upper tube clear of the shell's source and sound controls.
  const safeLeft = (view.toolbarLeft ?? view.width) - Math.max(18, width * .105)
  const toHeader = Math.atan2(safeLeft - tip.x, Math.max(27, tip.y - 32))
  const tilt = view.clean ? .291 : tall ? view.cardTop ?
    clamp(Math.atan2(view.width * .34 - tip.x, Math.max(35, tip.y - 30)), -.88, .28) :
    clamp(Math.atan2(view.width - tip.x + 22, Math.max(52, tip.y - 169)), .82, 1.28) :
      clamp(toHeader, -1.24, view.height <= 510 ? -.95 : .291)
  const impacts = recent(v, time), motion = agitation(b, id)
  const source = impacts.slice().reverse().find(e => b.mode === 'snow' ? e.solid > 1e-7 : b.mode === 'gas' ? e.gas > 0 : true)
  const age = source?.age ?? 24, stirAge = time - v.stirred
  const focus = {
    x: cx + (source?.x ?? 0) * width * Math.exp(-age * .13),
    y: surface + Math.min(bottom - surface - width * .11, width * .18),
  }
  const frame: CupFrame = {
    id, active, frozen, cx, bottom, width, height, tip, tilt, surface, focus, aim: x,
    fall: flight ? clamp((b.time - flight.start) / flight.duration) : null,
    experiment: b.mode, reagent: flight?.dose.reagent ?? reagent, seed: b.seed,
    time, capacity: CAPACITY_ML, volume: a.volume, solid: a.solid, gas: a.gas, escaped: a.escaped, ph: a.ph,
    ions: a.ions, acetic: a.species.HAc, acetate: a.species.Ac,
    color: indicator ? a.color : null, impacts, stirAge, stirAges: motion.ages, stir: motion.strength,
  }
  if (b.mode === 'snow' && a.solid > 0) frame.focus = cloudFocus(frame)
  return frame
}

export function frameFor(r: Runner, view: Viewport): LabFrame {
  const { width: w, height: h } = view
  const paired = !!r.bench.B && canPair(w, h)
  const cups = (paired ? ['A', 'B'] as const : [r.state.cup]).map(id => frameOf(r, view, id, paired))
  const active = cups.find(c => c.id === r.state.cup) ?? cups[0]
  return { ...view, reduced: r.reduced, paused: r.state.paused, cups, active, lens: lensGeometry(view, r.state.lens) }
}

export function lensGeometry(view: Viewport, lens: Runner['state']['lens']) {
  const { width: w, height: h, clean } = view
  const tall = upright(w, h), small = !tall && h <= 510
  const y1 = clean ? .045 * h : tall ? view.cardTop ? 75 : Math.max(Math.min(h * .32, 208), view.titleBottom ?? 0) : small ? 49 : 78
  const y2 = clean ? .955 * h : tall ? view.cardTop ? view.cardTop - 15 : h - 208 : small ? h - 106 : h - 183
  const radius = Math.max(58, Math.min((y2 - y1) / 2, (tall || clean ? .448 : .294) * w))
  const center = { x: (clean || tall ? .5 : .61) * w, y: (y1 + y2) / 2 }
  const zoom = lens.zoom * lens.zoom * (3 - 2 * lens.zoom)
  return { zoom, center, radius, progress: lens.progress, time: lens.time, track: lens.track }
}

/** Use one coordinate system for the pins, pointer capture and liquid simulation. */
export function localPoint(clientX: number, clientY: number, box: DOMRectReadOnly, frame: LabFrame): Point {
  return { x: (clientX - box.left) * frame.width / box.width, y: (clientY - box.top) * frame.height / box.height }
}
export function hitCup(c: CupFrame, p: Point) {
  return Math.abs(p.x - c.cx) <= c.width * .54 && p.y >= c.bottom - c.height - c.width * .1 && p.y <= c.bottom + 10
}
export function hitDropper(c: CupFrame, p: Point) {
  const dx = p.x - c.tip.x, dy = p.y - c.tip.y, angle = c.tilt ?? .291
  const axial = dx * Math.sin(angle) - dy * Math.cos(angle)
  const cross = dx * Math.cos(angle) + dy * Math.sin(angle)
  return Math.hypot(dx, dy - .04 * c.width) < Math.max(32, c.width * .11) ||
    (axial > 0 && axial <= c.width * 1.08 && Math.abs(cross) < Math.max(30, c.width * .125))
}
export const aimAt = (cup: CupFrame, px: number) => clamp((px - cup.cx) / cup.width, -.32, .32)
