import { agitation, clamp, current, recent, vesselTime, type CupId } from './bench'
import { shelf } from './tour'
import { formulas, labels } from './names'
import { cloudFocus } from './glass'
import { CAPACITY_ML } from './model'
import type { BottleFrame, CupFrame, LabFrame, Point, Quality } from './frame'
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

/** The beaker, and the counter it stands on. In portrait the bottles stand in front of it, otherwise beside it. */
export function placement(view: Viewport) {
  const { width: w, height: h, clean } = view
  const tall = upright(w, h), small = h <= 510 && !tall
  const sheet = !clean && tall && view.cardTop
  const table = clean ? h * .8 : sheet ? Math.max(180, sheet - 24) :
    tall ? h - bottleRow(view).height * .62 - 96 : small ? h - 84 : h - Math.max(143, h * .168)
  const top = clean ? h * .16 : sheet ? Math.min(105, table * .32) :
    tall ? Math.max(Math.min(230, h * .3), (view.titleBottom ?? 0) + 14) : small ? 66 : Math.max(104, h * .18)
  const width = Math.min(w * (tall ? .64 : .42), Math.max(74, (table - top) / (tall ? 1.42 : 1.46)))
  const cx = clean ? w * (tall ? .5 : .46) : tall ? w / 2 : w * (small ? .575 : .592)
  return { cx, width, height: width * 1.16, bottom: table }
}
/** Portrait: how tall the front row is. The names on the labels stay readable on the smallest phone. */
function bottleRow({ height: h }: Viewport) {
  const height = clamp(h * .152, 112, 176)
  return { height, width: height / 2.02 }
}

export type Shelf = Pick<BottleFrame, 'id' | 'name' | 'formula' | 'amber' | 'tint' | 'reach'>
export function standing(view: Viewport, cup: CupFrame, row: readonly Shelf[]): BottleFrame[] {
  const tall = upright(view.width, view.height)
  if (tall && view.cardTop && !view.clean) return []
  const width = tall ? bottleRow(view).width : clamp(cup.width * .275, 52, 150)
  const base = tall ? view.height - (view.clean ? view.height * .06 : 88) : cup.bottom + cup.width * .012
  const first = tall ? view.clean ? cup.cx - width * .72 : view.width * .066 + width / 2 : cup.cx + cup.width * .56 + width * .78
  return row.map((b, i) => ({
    ...b, x: first + i * width * (tall ? 1.3 : 1.26), base, width, height: width * 2.02,
    target: { x: cup.tip.x + cup.width * .016, y: cup.tip.y }, over: cup, front: tall,
  }))
}

function frameOf(r: Runner, view: Viewport, id: CupId): CupFrame {
  const { bench: b, cup, aim, reagent, indicator } = r.state
  const { cx, width, height, bottom } = placement(view)
  const time = vesselTime(b, id), v = b[id]!
  const a = b.mode === 'gas' ? current(b, id).reading : v.reading
  const frozen = id === 'B' && b.comparison === 'snapshot'
  const active = id === cup && !frozen
  const flight = active ? r.flight : null
  const x = flight?.dose.x ?? aim
  const surface = bottom - .07 * width - (height - .16 * width) * (a.volume / CAPACITY_ML)
  const tip = { x: cx + x * width, y: bottom - height - width * .2 }
  const impacts = recent(v, time), motion = agitation(b, id)
  const source = impacts.slice().reverse().find(e => b.mode === 'snow' ? e.solid > 1e-7 : b.mode === 'gas' ? e.gas > 0 : true)
  const age = source?.age ?? 24, stirAge = time - v.stirred
  const focus = {
    x: cx + (source?.x ?? 0) * width * Math.exp(-age * .13),
    y: surface + Math.min(bottom - surface - width * .11, width * .18),
  }
  const frame: CupFrame = {
    id, active, frozen, cx, bottom, width, height, tip, surface, focus, aim: x,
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
  const active = frameOf(r, view, r.state.cup)
  const { reagent, aim: _aim, bench: b } = r.state
  const row = r.frozen ? [] : standing(view, active, shelf(r.stop, reagent).map(id => ({
    id, name: labels[id][view.locale], formula: formulas[id], amber: false, tint: null, reach: r.reach[id] ?? 0,
  })))
  const pour = r.pour && b.time >= r.pour.from ? {
    head: b.time - r.pour.from, tail: b.time - r.pour.until, seconds: .31, tint: null,
  } : null
  return { ...view, bottles: row, pour, reduced: r.reduced, paused: r.state.paused, cups: [active], active, lens: lensGeometry(view, r.state.lens) }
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
export const aimAt = (cup: CupFrame, px: number) => clamp((px - cup.cx) / cup.width, -.32, .32)
