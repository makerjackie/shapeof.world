/**
 * The desk: one sheet of paper, one brush and whoever is painting. Turns fingers into marks (shanshui.ts), lays them
 * on the wet paper (ink.ts) and keeps a list of what was painted so it can be taken back, shared or saved.
 */
import { worldPrefersReducedMotion } from '~/lib/world-motion'

import { makeSheet, TICK, type Sheet } from './ink'
import { drawSeal } from './seal'
import { birds, boat, clamp, isLow, isTall, kindOf, later, lookOf, mountain, opening, pine, quicker, ridgeOf, ridgePiece, rock, seat, shore, stroke, unitOf, walk, type Deed, type Kind, type Marks, type Pt } from './shanshui'

export const STEPS = ['look', 'wet', 'dry', 'mist', 'old', 'own'] as const
export type StepId = (typeof STEPS)[number]
export const WET = .95, DRY = .05

type Live = Deed & { kind: Kind | null; laid: number; pointer: number }
type Ghost = { path: Pt[]; at: number }
export type Desk = ReturnType<typeof openDesk>

/** Where the point of the brush is in its picture, as a share of the side. */
const TIP = { x: .17, y: .91 }
const CLOSEST = 3.2

export function openDesk(canvas: HTMLCanvasElement, brush: HTMLElement, told: {
  /** What is on the paper of the last step. Kept outside, so a link can bring it along. */
  deeds: Deed[]
  touch: (water: number) => void
  now: () => { step: StepId; water: number }
  done: () => void
  painted: () => void
  failed: () => void
}) {
  const touch = matchMedia('(pointer: coarse)').matches
  const still = worldPrefersReducedMotion() || new URLSearchParams(location.search).has('capture')
  let sheet: Sheet | null = null, size = { width: 1, height: 1 }, gone = false
  let live: Live | null = null, wiping: { pointer: number; at: Pt; far: number } | null = null, ghost: Ghost | null = null
  /** The last mountain of the two water steps: the dial paints it again with more or less water. */
  let last: Deed | null = null, sealAt: Pt | null = null
  /** How many times faster than life the page paints what it paints by itself. */
  let rush = 1, calm = 0
  /** The opening picture gets its red seal when the last stroke is down. */
  let signed = true
  let hand: Pt | null = null, hover: Pt | null = null, idle = 0, touched = false, seenBrush = -1
  /** The part of the paper in view: its middle, in pixels of the paper, and how close. */
  let eye = { x: 0, y: 0, zoom: 1 }

  const unit = () => unitOf(size)
  const px = (p: Pt): Pt => ({ x: p.x * size.width, y: p.y * size.height })
  const share = (p: Pt): Pt => ({ x: p.x / size.width, y: p.y / size.height })
  const on = (...points: [number, number][]) => points.map(([x, y]) => px({ x, y }))
  const newSeed = () => 1 + Math.floor(Math.random() * 1294)

  /** Where the page's own stroke goes. The waiting brush shows the same way. */
  const way = (step: StepId): Pt[] | null => {
    const tall = isTall(size)
    if (step === 'wet') return tall ? on([.08, .5], [.5, .49], [.92, .5]) : on([.36, .5], [.62, .48], [.92, .49])
    if (step === 'dry') return tall ? on([.16, .7], [.6, .66], [1.02, .64]) : on([.44, .76], [.7, .68], [1.02, .64])
    if (step === 'mist') return tall ? on([.04, .68], [.5, .655], [.97, .68]) : on([.33, .685], [.64, .66], [.96, .685])
    return null
  }
  const marksOf = (deed: Deed, kind = kindOf(deed.path.map(px), size)): Marks => {
    const u = unit(), path = deed.path.map(px), first = path[0], end = path[path.length - 1]
    if (kind === 'mountain') return mountain(path, deed.water, u, deed.seed, 0)
    if (kind === 'birds') return birds(first.x, first.y, 13 * u, deed.water, deed.seed, 0)
    if (kind === 'boat') return boat(first.x, first.y, 105 * u, Math.min(.5, deed.water), deed.seed, 0, first.x > size.width / 2 ? -1 : 1)
    const [low, top] = first.y > end.y ? [first, end] : [end, first], high = Math.max(90 * u, low.y - top.y)
    return pine(low.x, low.y, high, deed.water, deed.seed, 0, (top.x - low.x) / high || .3)
  }
  const stamp = () => { if (sealAt) sheet?.seal(sealAt.x * size.width, sealAt.y * size.height, 60 * unit()) }

  const sign = () => { signed = true; const tall = isTall(size); sheet?.seal(size.width * (tall ? .12 : .945), size.height * (tall ? .81 : .235), 46 * unit()) }

  const enter = (step: StepId, from?: StepId) => {
    if (!sheet) return
    const u = unit(), { width: w, height: h } = size, tall = isTall(size)
    // The far mountain someone has just painted stays, and the near one goes in front of it.
    const stays = step === 'dry' && from === 'wet' && last && last.water > .55
    live = null; ghost = null; wiping = null; touched = false; idle = 0; rush = 1; signed = step !== 'look'; eye = { x: w / 2, y: h / 2, zoom: 1 }; canvas.parentElement?.removeAttribute('data-near')
    if (stays) { last = null; return }
    last = null; sheet.clear(); if (!still) canvas.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: 450, easing: 'ease-out' })
    if (step === 'look') { sheet.lay(opening(size)); sheet.skip(still ? 12 : 1.6) }
    if (step === 'dry') { sheet.lay(mountain(tall ? on([.08, .5], [.92, .49]) : on([.34, .5], [.9, .48]), WET, u, 14, 0)); rush = 5 }
    if (step === 'mist') {
      const ground = h * (tall ? .775 : .825)
      sheet.lay(mountain(tall ? on([.08, .75], [.5, .52], [.92, .75]) : on([.38, .75], [.62, .42], [.9, .75]), .3, u, 31, 0, 1100, h * .46, ground))
      sheet.lay(shore(w * (tall ? .02 : .33), w * (tall ? .98 : .95), ground, .1, u, 9, 1)); rush = 4
    }
    if (!told.deeds.length) sealAt = null
    if (step === 'own' && told.deeds.length) {
      told.deeds.forEach((deed, i) => sheet!.lay(later(quicker(marksOf(deed), .1), i * .4)))
      sheet.skip(told.deeds.length * .4 + 2.6); stamp()
    }
    if (still) finish()
  }
  /** Paints the rest of what is waiting at once. */
  const finish = () => { for (let i = 0; sheet?.busy && i < 900; i++) sheet.tick(); if (still) sheet?.skip(3); rush = 1; if (!signed) sign() }

  const build = () => {
    const box = canvas.getBoundingClientRect()
    size = { width: Math.max(1, Math.round(box.width)), height: Math.max(1, Math.round(box.height)) }
    sheet?.dispose(); sheet = makeSheet(canvas, size, touch)
    if (!sheet) { told.failed(); return }
    sheet.setStamp(drawSeal()); last = null; enter(told.now().step)
  }

  const press = (p: Pt, pointer: number) => {
    const { step, water } = told.now()
    if (step === 'look' || step === 'old') return
    told.touch(water)
    if (step === 'mist') { wiping = { pointer, at: p, far: 0 }; return }
    sheet?.keep()
    live = { path: [share(p)], water, seed: newSeed(), kind: step === 'own' ? null : 'mountain', laid: 1, pointer }
  }
  const drag = (p: Pt) => {
    if (!sheet) return
    const u = unit()
    if (wiping) {
      const gone = Math.hypot(p.x - wiping.at.x, p.y - wiping.at.y)
      if (gone < 1) return
      sheet.rinse(wiping.at, p, 84 * u); wiping.far += gone; wiping.at = p
      if (wiping.far > size.width * .16) told.done()
      return
    }
    if (!live) return
    const before = px(live.path[live.path.length - 1])
    if (Math.hypot(p.x - before.x, p.y - before.y) < 1.5) return
    live.path.push(share(p))
    const path = live.path.map(px)
    if (!live.kind && Math.hypot(p.x - path[0].x, p.y - path[0].y) > 26) live.kind = kindOf(path, size)
    if (live.kind === 'mountain') {
      const ridge = ridgeOf(path, live.water, u, live.seed, false), depth = lookOf(live.water).depth * u
      for (; live.laid < ridge.length; live.laid++) sheet.lay(ridgePiece(ridge[live.laid - 1], ridge[live.laid], live.water, depth, u, live.seed, 0))
    } else if (live.kind === 'pine') {
      sheet.lay({ dabs: stroke(path.slice(-2), () => 1.4 * u, { ink: lookOf(live.water).ink * .12, water: .1, dry: .4, seed: live.seed, at: 0, pace: 1e6 }), falls: [] })
    }
  }
  const release = () => {
    wiping = null
    const it = live; live = null
    if (!it || !sheet) return
    const u = unit(), path = it.path.map(px), kind = it.kind ?? kindOf(path, size), { step } = told.now()
    // Too short to be a mountain where only a mountain will do: take it off the paper again.
    if (step !== 'own' && Math.abs(path[path.length - 1].x - path[0].x) < size.width * .1) { sheet.back(); return }
    if (kind === 'mountain') {
      const ridge = ridgeOf(path, it.water, u, it.seed), depth = lookOf(it.water).depth * u
      for (let i = Math.max(1, it.laid); i < ridge.length; i++) sheet.lay(ridgePiece(ridge[i - 1], ridge[i], it.water, depth, u, it.seed, (i - it.laid) * .012))
      sheet.lay(rock(ridge, it.water, depth, u, it.seed, .1, 1.7))
    } else sheet.lay(marksOf(it, kind))
    const deed = { path: it.path, water: it.water, seed: it.seed }
    if (step === 'own') { told.deeds.push(deed); told.painted() } else last = deed
    told.done()
  }

  const along = (path: Pt[], far: number): Pt | null => {
    let left = far
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1], b = path[i], d = Math.hypot(b.x - a.x, b.y - a.y)
      if (left <= d) return { x: a.x + (b.x - a.x) * left / d, y: a.y + (b.y - a.y) * left / d }
      left -= d
    }
    return null
  }
  const lengthOf = (path: Pt[]) => path.reduce((sum, p, i) => i ? sum + Math.hypot(p.x - path[i - 1].x, p.y - path[i - 1].y) : 0, 0)

  const carry = (dt: number) => {
    const { step } = told.now(), path = way(step), down = !!(live || wiping), quiet = worldPrefersReducedMotion()
    let at = down ? hand : hover, seen = at ? 1 : 0
    if (!at && path && !touched && rush === 1) {
      // Nobody has painted yet: the brush goes over the way by itself without touching the paper.
      idle += dt
      const t = idle % 4.4, k = quiet ? 0 : clamp(t / 2.6)
      at = along(path, lengthOf(path) * k * k * (3 - 2 * k) * .999)
      seen = quiet ? 1 : clamp(Math.min(t / .4, (4.1 - t) / .5))
    }
    if (step === 'look' || step === 'old') seen = 0
    if (at) {
      const side = 300 * Math.pow(unit(), .7), up = down ? 0 : 7, x = (at.x - eye.x) * eye.zoom + size.width / 2, y = (at.y - eye.y) * eye.zoom + size.height / 2
      brush.style.width = brush.style.height = `${side}px`
      brush.style.transform = `translate3d(${x - TIP.x * side + up}px, ${y - TIP.y * side - up}px, 0)`
    }
    if (seen !== seenBrush) { brush.style.opacity = String(seen); seenBrush = seen }
  }

  let raf = 0, before = performance.now(), debt = 0
  const frame = (time: number) => {
    raf = requestAnimationFrame(frame)
    if (!sheet) return
    const dt = clamp((time - before) / 1000, 0, .05); before = time
    if (ghost) {
      if (ghost.at === 0) press(ghost.path[0], -1)
      ghost.at += dt * 850 * unit()
      const p = along(ghost.path, ghost.at)
      if (p) { drag(p); hand = p } else { ghost = null; touched = true; release() }
    }
    carry(dt)
    if (sheet.still) return
    debt = Math.min(debt + dt, TICK * 2.2)
    for (; debt >= TICK; debt -= TICK) for (let i = 0; i < rush; i++) sheet.tick()
    if (!signed && !sheet.busy) sign()
    if (rush > 1 && !sheet.busy) { calm += dt; if (calm > .25) { rush = 1; calm = 0 } }
    sheet.draw({ x: eye.x / size.width, y: 1 - eye.y / size.height, zoom: eye.zoom })
  }

  const screen = (e: { clientX: number; clientY: number }): Pt => { const box = canvas.getBoundingClientRect(); return { x: e.clientX - box.left, y: e.clientY - box.top } }
  const paper = (p: Pt): Pt => ({ x: eye.x + (p.x - size.width / 2) / eye.zoom, y: eye.y + (p.y - size.height / 2) / eye.zoom })
  /** Up close the words would lie on dark ink: the stylesheet takes them away. */
  const near = () => canvas.parentElement?.toggleAttribute('data-near', eye.zoom > 1.25)
  /** Brings the paper closer around a point of the screen that stays where it is, and moves it along. */
  const lean = (at: Pt, zoom: number, dx = 0, dy = 0) => {
    const under = paper(at), z = clamp(zoom, 1, CLOSEST), w = size.width / 2 / z, h = size.height / 2 / z
    eye = { zoom: z, x: clamp(under.x - (at.x + dx - size.width / 2) / z, w, size.width - w), y: clamp(under.y - (at.y + dy - size.height / 2) / z, h, size.height - h) }
    near(); sheet?.touch()
  }
  const wheel = (e: WheelEvent) => { if (told.now().step === 'old') return; e.preventDefault(); lean(screen(e), eye.zoom * Math.exp(-clamp(e.deltaY, -60, 60) * .006)) }

  const fingers = new Map<number, Pt>()
  const down = (e: PointerEvent) => {
    if (e.button || !sheet) return
    canvas.setPointerCapture?.(e.pointerId); fingers.set(e.pointerId, screen(e)); touched = true
    if (ghost) { ghost = null; release() }
    if (fingers.size > 1) { if (live) { live = null; sheet.back() } wiping = null; return }
    if (rush > 1) finish()
    hand = paper(screen(e)); press(hand, e.pointerId)
  }
  const move = (e: PointerEvent) => {
    if (e.pointerType === 'mouse') hover = paper(screen(e))
    const was = fingers.get(e.pointerId)
    if (!was) return
    const is = screen(e)
    if (fingers.size === 2) {
      const other = [...fingers].find(([id]) => id !== e.pointerId)![1], gap = Math.hypot(was.x - other.x, was.y - other.y) || 1
      lean({ x: (was.x + other.x) / 2, y: (was.y + other.y) / 2 }, eye.zoom * Math.hypot(is.x - other.x, is.y - other.y) / gap, (is.x - was.x) / 2, (is.y - was.y) / 2)
    }
    fingers.set(e.pointerId, is)
    if (e.pointerId !== (live?.pointer ?? wiping?.pointer)) return
    hand = paper(is)
    for (const one of e.getCoalescedEvents?.() ?? [e]) drag(paper(screen(one)))
  }
  const leave = () => { hover = null }
  const up = (e: PointerEvent) => { fingers.delete(e.pointerId); if (e.pointerId === (live?.pointer ?? wiping?.pointer)) release() }

  canvas.addEventListener('pointerdown', down); canvas.addEventListener('pointermove', move); canvas.addEventListener('pointerleave', leave); canvas.addEventListener('wheel', wheel, { passive: false })
  window.addEventListener('pointerup', up, true); window.addEventListener('pointercancel', up, true)
  build(); raf = requestAnimationFrame(frame)
  let wait = 0
  const observer = new ResizeObserver(() => {
    const box = canvas.getBoundingClientRect()
    // A phone's address bar coming and going is no reason to start over.
    if (Math.abs(box.width - size.width) < 2 && Math.abs(box.height - size.height) < size.height * .16) return
    clearTimeout(wait); wait = window.setTimeout(() => { if (!gone) build() }, 180)
  })
  observer.observe(canvas)

  let soaking = 0
  return {
    enter,
    /** The button paints for whoever has not. */
    show() { const path = way(told.now().step); if (path) { finish(); ghost = { path, at: 0 } } },
    /** The dial moved: the same stroke again, with this much water. */
    soak(water: number) {
      if (!last || live || told.now().step === 'own') return
      const deed = last = { ...last, water }
      clearTimeout(soaking)
      soaking = window.setTimeout(() => { if (gone || last !== deed || !sheet) return; sheet.back(); sheet.lay(quicker(marksOf(deed), .16)); rush = still ? 1 : 5; if (still) finish() }, 70)
    },
    /** A few strokes for whoever does not know where to begin: far hills, a near cliff, a pine, a boat, birds. */
    help() {
      if (!sheet) return
      const tall = isTall(size), low = isLow(size), turn = !low && Math.random() < .5, x = (v: number) => turn ? 1 - v : v, j = () => (Math.random() - .5) * .05, y = tall && size.height < 700 ? .035 : 0
      const plan: [number, [number, number][]][] = [
        [.98, tall ? [[-.02, .46 + y], [.5, .44 + y], [1.02, .46 + y]] : [[low ? .47 : .12, .5], [.62, .46], [1.02, .48]]],
        [.74, tall ? [[.32, .55 + y], [1.04, .53 + y]] : [[.5, .57], [1.04, .54]]],
        [.05, tall ? [[1.06, .68], [.8, .71], [.46, .8]] : [[1.05, .64], [.84, .68], [.6, .84]]],
        [.05, tall ? [[.74, .75], [.62, .51]] : [[.79, .76], [.7, .42]]],
        [.1, [[tall ? .24 : low ? .44 : .36, low ? .62 : .74 - y * 1.6]]], [.3, [[tall ? .3 : .46, tall ? .36 : .25]]],
      ]
      plan.forEach(([water, points], i) => {
        const dy = j(), deed: Deed = { path: points.map(([a, b]) => ({ x: x(a), y: b + dy * .5 })), water, seed: newSeed() }
        if (i === 3) {
          // The pine grows out of the cliff painted just before it. On the left it has to stay below the words.
          const cliff = told.deeds[told.deeds.length - 1], foot = share(seat(cliff.path.map(px), cliff.water, unit(), cliff.seed, deed.path[0].x * size.width))
          const high = clamp(deed.path[0].y - deed.path[1].y, .1, turn && !tall ? Math.max(.16, foot.y - .33) : 1)
          deed.path = [foot, { x: deed.path[1].x, y: foot.y - high }]
        }
        told.deeds.push(deed); sheet!.lay(later(marksOf(deed), [0, .8, 2, 3.2, 4, 4.4][i]))
      })
      if (still) finish()
      told.painted()
    },
    undo() { told.deeds.pop(); told.painted(); enter('own') },
    seal() {
      // The emptiest of the places where a seal usually goes: off the strokes, near an edge, clear of the words.
      const tall = isTall(size), low = isLow(size), side = 44 * unit()
      const spots = (tall ? [[.88, .36 + (size.height < 700 ? .06 : 0)], [.12, .36 + (size.height < 700 ? .06 : 0)], [.12, .5], [.88, .5], [.12, .62], [.88, .62], [.12, .71], [.88, .71]]
        : low ? [[.95, .2], [.95, .4], [.95, .62], [.42, .2], [.42, .62]] : [[.945, .2], [.945, .34], [.945, .62], [.945, .76], [.06, .62], [.06, .74], [.4, .16], [.4, .76]]).map(([x, y]) => px({ x, y }))
      const drawn = told.deeds.flatMap(deed => { const kind = kindOf(deed.path.map(px), size), reach = kind === 'boat' ? 62 : kind === 'birds' ? 50 : kind === 'pine' ? 46 : 12; return walk(deed.path.map(px), 14).map(q => ({ ...q, reach: reach * unit(), deep: kind === 'mountain' ? (1 - deed.water * .6) * lookOf(deed.water).depth * unit() * .55 : 0 })) })
      const room = (p: Pt) => Math.min(260 * unit(), ...drawn.map(q => Math.hypot(q.x - p.x, p.y > q.y ? Math.max(0, p.y - q.y - q.deep) : q.y - p.y) - q.reach - side))
      const again = !!sealAt, best = spots.reduce((a, b) => room(b) > room(a) + 6 * unit() ? b : a); sealAt = share(best)
      if (again) enter('own'); else stamp()
    },
    picture() { if (!sheet) return null; sheet.draw(); const url = canvas.toDataURL('image/jpeg', .94); sheet.touch(); return url },
    dispose() {
      gone = true; cancelAnimationFrame(raf); clearTimeout(wait); clearTimeout(soaking); observer.disconnect()
      canvas.removeEventListener('pointerdown', down); canvas.removeEventListener('pointermove', move); canvas.removeEventListener('pointerleave', leave); canvas.removeEventListener('wheel', wheel)
      window.removeEventListener('pointerup', up, true); window.removeEventListener('pointercancel', up, true)
      sheet?.dispose(); sheet = null
    },
  }
}
