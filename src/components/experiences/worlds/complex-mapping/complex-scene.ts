import { markWorldContact } from '~/lib/app-bridge'
import { observeWorldReducedMotion, worldPrefersReducedMotion } from '~/lib/world-motion'
import { advanceBlade, atAtlasPoint, atlasPosition } from './atlas-model'
import { alignTilt, clamp, GLASS, join, PERIOD, TAU, TILT, wrap } from './complex-mapping-model'
import { interpolate, type Action, type Frame, type Motion } from './motion'
import {
  BLADE_COUNT, closeToAfrica, completed, focusLens, folding, moveStamp, ORIGIN, SLIT_END, startOf, zoomBy,
  type Moment, type Paper, type Point, type Stop,
} from './print-state'
import { layout, lensPose, makeRenderer } from './renderer'
import { createSound } from './sound'

type Drag = 'zoom' | 'lens' | 'shears' | 'strip' | 'rotate' | 'stamp' | 'peel' | 'island'
type Pixel = { x: number; y: number }
const distance = (p: Point, q: Point) => Math.hypot(p.re - q.re, p.im - q.im)

export function createComplexScene(canvas: HTMLCanvasElement, initial: Moment,
    report: (m: Moment) => void, fail: (error: unknown) => void) {
  let stop = initial.stop, shown = initial.shown
  let paper: Paper = { ...initial.paper }, frame: Frame = paper
  let raf = 0, move: Motion | null = null, disposed = false, first = true
  let drag: Drag = 'zoom', downAt: Point = ORIGIN, moved = false, pinched = false
  let grip: Point = ORIGIN, handAngle = 0, latched = false
  let lastBrush = 0, wheelTimer = 0, lastStroke = -1
  const pointers = new Map<number, Pixel>()
  const sound = createSound()
  const room = () => layout(canvas.clientWidth, canvas.clientHeight, frame.flat)
  const redraw = () => {
    if (!raf && !disposed && !document.hidden) raf = requestAnimationFrame(paint)
  }
  let renderer = makeRenderer(canvas, redraw, fail)
  function publish() {
    canvas.dataset.mode = stop
    canvas.dataset.shown = String(shown)
    report({ stop, shown, paper: { ...paper } })
  }
  function signal(done: boolean) {
    if (done === shown) return
    shown = done
    publish()
  }

  function stroke(progress: number, last: boolean) {
    const k = Math.floor(progress * BLADE_COUNT)
    if (last || k !== lastStroke) sound.hit(last ? 'through' : 'snip')
    lastStroke = k
  }
  function onMotion(action: Action, prev: Frame, value: Frame, end: boolean) {
    if (action === 'cut' && value.cut > prev.cut) stroke(value.cut, value.cut === 1)
    if (action === 'map') {
      if (prev.peel < SLIT_END && value.peel > prev.peel)
        stroke(clamp(value.peel / SLIT_END), value.peel >= SLIT_END)
      if (value.peel > SLIT_END) sound.brush(.75)
    }
    if (action === 'angle' || action === 'fold') sound.brush(.82)
    if (!end) return
    if (action === 'angle') sound.hit('snap')
    if (action === 'fold' || action === 'map') sound.hit('unroll')
    if (action === 'lens') sound.hit('loupe')
  }

  function paint(now: number) {
    raf = 0
    if (disposed || document.hidden || !renderer.prepare(paper)) return
    const flight = move
    if (flight) {
      if (flight.start < 0) flight.start = now
      const t = clamp((now - flight.start) / flight.duration)
      const next = interpolate(stop, flight, t, room().tall)
      onMotion(flight.action, frame, next, t === 1)
      frame = next
      if (t === 1) { move = null; delete canvas.dataset.motion }
      else redraw()
    } else frame = paper
    if (!renderer.draw(frame, pointers.size > 0)) return
    if (first) {
      first = false
      canvas.dataset.ready = 'yes'
    }
  }
  function stopMoving() {
    move = null
    delete canvas.dataset.motion
  }
  function glide(to: Paper, action: Action = 'arrive', duration = 1180) {
    paper = to
    if (worldPrefersReducedMotion()) {
      onMotion(action, frame, to, true)
      frame = paper
      stopMoving()
    } else {
      move = { start: -1, duration, from: frame, to: paper, action }
      canvas.dataset.motion = action
    }
    redraw()
  }
  // On an automatic fold, take over at exactly the current curvature.
  // For a chapter change, the gesture belongs to the newly selected stop.
  function takeOver() {
    if (!move) return
    const action = move.action
    if (action === 'fold' || action === 'angle' || action === 'compare' ||
      action === 'map' || (action === 'cut' && frame.cut < 1)) {
      paper = { ...frame }
      if (action === 'compare') signal(closeToAfrica(paper.island))
      else signal(false)
    }
    frame = paper
    stopMoving()
    redraw()
  }
  function releaseAll() {
    latched = false
    window.clearTimeout(wheelTimer)
    for (const key of pointers.keys()) if (canvas.hasPointerCapture(key)) canvas.releasePointerCapture(key)
    pointers.clear()
    delete canvas.dataset.held
  }
  function enter(next: Stop) {
    releaseAll()
    // Finishing the cut already leaves the sheet in the first pose of
    // “Unroll”. Only the words change. Do not draw 1.18 s of identical frames.
    const inPlace = !move && stop === 'cut' && shown && next === 'unfold' && !paper.lens
    stop = next
    lastStroke = -1
    shown = false
    if (inPlace) frame = paper = startOf(stop)
    else glide(startOf(stop))
    publish()
  }
  function finish() {
    releaseAll()
    if (move?.action === 'arrive') takeOver()
    shown = true
    // The scissors or paper start moving on the next painted frame.
    if (stop === 'cut' || stop === 'globe' || stop === 'align' || stop === 'unfold' || stop === 'roll') markWorldContact()
    const to = completed(stop, paper)
    switch (stop) {
      case 'inset': glide(to, 'lens', 1570); break
      case 'cut': glide(to, 'cut', 1540); break
      case 'unfold':
      case 'roll': glide(to, 'fold', 1370); break
      case 'align': glide(to, 'angle', 1130); break
      case 'globe': glide(to, 'map', paper.peel >= SLIT_END ? 1060 : 1600); break
      case 'compare': glide(to, 'compare', 1390); break
      default: break
    }
    publish()
  }
  function alternate() {
    const turns = paper.turns === 1 ? -1 : paper.turns === -1 ? 2 : 1
    glide({ ...paper, turns }, 'twist', 1180)
    publish()
  }

  function onPage(point: Pixel): Point {
    const bounds = canvas.getBoundingClientRect()
    const { x, y, angle, radius } = room()
    const dx = (point.x - bounds.left - x) / radius, dy = (y + bounds.top - point.y) / radius
    return { re: dx*Math.cos(angle) + dy*Math.sin(angle), im: dy*Math.cos(angle) - dx*Math.sin(angle) }
  }
  function lensUnder(p: Point): Point | null {
    const desk = room(), { angle } = desk
    const lens = lensPose(paper, desk)
    if (!lens.visibility) return null
    const c = {
      re: lens.x*Math.cos(angle) + lens.y*Math.sin(angle),
      im: lens.y*Math.cos(angle) - lens.x*Math.sin(angle),
    }
    const a = lens.shaft - angle
    const x = p.re-c.re, y = p.im-c.im, r = paper.lens ? GLASS.size : 1
    const hit = Math.hypot(x,y) < r*.327 ||
      (Math.abs(y*Math.cos(a)-x*Math.sin(a)) < .115*r && x*Math.cos(a)+y*Math.sin(a)>0 && Math.hypot(x,y)<1.2*r)
    return hit ? c : null
  }
  function chooseGesture(p: Point): Drag {
    if (stop === 'compare') return 'island'
    if (stop === 'globe') return 'peel'
    if (stop === 'align') return 'rotate'
    if (lensUnder(p)) return 'lens'
    if (stop === 'cut') return 'shears'
    if (paper.stamp) return 'stamp'
    if (stop === 'inset' && distance(p, ORIGIN) < .24) return 'lens'
    if (stop === 'unfold' || stop === 'roll') return 'strip'
    return 'zoom'
  }

  function brush(delta: number) {
    const now = performance.now()
    sound.brush(Math.abs(delta) * 1000 / Math.max(8,Math.min(55,now-lastBrush)))
    lastBrush = now
  }
  function fold(change: number) {
    const old = paper.flat, flat = clamp(old + change)
    if (flat === old) return
    Object.assign(paper, folding(stop, flat))
    brush(change)
    const done = stop === 'roll' ? flat === 0 : flat === 1
    if (done && !shown) sound.hit('unroll')
    signal(done)
    redraw()
  }
  function snip(change: number) {
    if (change <= 0 || shown) return
    if (stop === 'globe') {
      const was = paper.peel
      paper.peel = clamp(was + change)
      if (was < SLIT_END) stroke(clamp(paper.peel / SLIT_END), paper.peel >= SLIT_END)
      else brush(change)
      if (paper.peel === 1) sound.hit('unroll')
      signal(paper.peel === 1)
    } else {
      paper.cut = clamp(paper.cut + change)
      stroke(paper.cut, paper.cut === 1)
      if (paper.cut === 1) {
        frame = { ...paper }
        glide(completed('cut', paper), 'open', 800)
        signal(true)
      }
    }
    redraw()
  }
  function turn(angle: number) {
    if (latched) return
    const was = join(paper.turns).tilt
    const next = alignTilt(angle, was)
    paper.turns = next === TILT ? 1 : Math.tan(next)*TAU/PERIOD
    // A continuous pull (including trackpad inertia) ends at the catch.
    // A fresh grip can lift it away again to inspect the gap.
    if (next === TILT && !shown) { latched = true; sound.hit('snap') }
    else if (next !== was) brush(next-was)
    signal(next === TILT)
    redraw()
  }
  function placeIsland(p: Point) {
    paper.island = atAtlasPoint(p)
    signal(closeToAfrica(paper.island))
    redraw()
  }
  function placeLens(p: Point, held = false) {
    paper.lens = held && distance(p, ORIGIN) > .9 ? p : focusLens(p)
    if (stop === 'inset' && paper.lens === ORIGIN && !shown) {
      paper.zoom = 0
      signal(true)
    }
    redraw()
  }
  function enlarge(amount: number, twist = 0) {
    zoomBy(paper, amount, stop === 'inset' ? 0 : twist)
    redraw()
  }
  function down(e: PointerEvent) {
    if (e.button !== 0 || pointers.size === 2) return
    canvas.setPointerCapture(e.pointerId)
    const pixel = { x: e.clientX, y: e.clientY }
    if (!pointers.size) {
      window.clearTimeout(wheelTimer)
      latched = false
      takeOver()
      downAt = onPage(pixel)
      drag = chooseGesture(downAt)
      moved = pinched = false
      grip = ORIGIN
      if (drag === 'lens' || drag === 'island') {
        const mark = drag === 'lens' ? lensUnder(downAt) : atlasPosition(paper.island)
        if (mark && (drag === 'lens' || distance(mark, downAt) < .24))
          grip = { re: mark.re-downAt.re, im: mark.im-downAt.im }
        else if (drag === 'island') placeIsland(downAt)
        else placeLens(downAt)
      } else if (drag === 'stamp') paper.stamp = moveStamp(downAt)
      else if (drag === 'rotate') handAngle = join(paper.turns).tilt
      if (drag === 'strip') signal(stop === 'unfold' ? paper.flat === 1 : paper.flat === 0)
      canvas.dataset.held = drag
    } else pinched = true
    pointers.set(e.pointerId, pixel)
    redraw()
  }
  function moveHand(e: PointerEvent) {
    const before = pointers.get(e.pointerId)
    if (!before) return
    const after = { x: e.clientX, y: e.clientY }
    pointers.set(e.pointerId, after)
    const { radius, tall, angle } = room()
    if (pointers.size === 2) {
      const pivot = Array.from(pointers.values()).find(p => p !== after)!
      const dx = before.x-pivot.x, dy = pivot.y-before.y, ux = after.x-pivot.x, uy = pivot.y-after.y
      const delta = Math.log(Math.max(9,Math.hypot(ux,uy)) / Math.max(9,Math.hypot(dx,dy)))
      const twist = wrap(Math.atan2(uy,ux)-Math.atan2(dy,dx),TAU)
      if (stop === 'walk' || stop === 'inset' || stop === 'sign') enlarge(delta,twist)
      else if (stop === 'align') { handAngle += twist; turn(handAngle) }
      else if (drag === 'strip') fold(delta)
      return
    }
    if (pinched) return
    const point = onPage(after)
    moved ||= distance(point, downAt)*radius > 3
    const x = (after.x - before.x)/radius, up = (before.y - after.y)/radius
    switch (drag) {
      case 'lens':
        if (moved) placeLens({ re: point.re+grip.re, im: point.im+grip.im }, true)
        break
      case 'stamp': paper.stamp = moveStamp(point); redraw(); break
      case 'island': placeIsland({ re: point.re+grip.re, im: point.im+grip.im }); break
      case 'zoom': enlarge(up*1.66,-x); break
      case 'shears': snip(tall ? up + .38*x : x/1.02); break
      case 'peel': {
        const drop = x * Math.sin(angle) - up * Math.cos(angle)
        if (paper.peel < SLIT_END) {
          // A rounded touch coordinate can miss the bottom of the ball by a pixel.
          const cut = advanceBlade(paper.peel / SLIT_END, drop, 1.5 / radius)
          snip(cut * SLIT_END - paper.peel)
        } else snip(drop * (1 - SLIT_END))
        break
      }
      case 'strip': fold((tall ? up : x)/1.07); break
      case 'rotate': {
        const cx = downAt.re, cy = downAt.im+.506
        const norm = Math.max(.27, cx*cx+cy*cy)
        const sweep = ((point.im-downAt.im)*cx-(point.re-downAt.re)*cy)/norm
        turn(handAngle + (Math.hypot(cx,cy) > .17 ? sweep : point.re-downAt.re))
        break
      }
    }
  }

  function release(e: PointerEvent) {
    if (!pointers.delete(e.pointerId) || pointers.size) return
    latched = false
    delete canvas.dataset.held
    if (!pinched && e.type !== 'pointercancel') {
      if (drag === 'lens') {
        // It is the brass ring, not the end of the long handle, that lands.
        if (moved && paper.lens && distance(paper.lens, ORIGIN) > .9) {
          const lens = distance(paper.lens, ORIGIN) > 1.12 ?
            (stop === 'inset' ? startOf('inset').lens : undefined) : focusLens(paper.lens)
          glide({ ...paper, lens }, 'arrive', 800)
        } else if (!moved && !paper.lens) {
          glide({ ...paper, lens: ORIGIN }, 'arrive', 900)
          if (stop === 'inset') signal(true)
        }
        sound.hit('loupe')
      }
      if (drag === 'peel' && !shown && paper.peel >= SLIT_END) finish()
    } else if (paper.lens) {
      paper.lens = focusLens(paper.lens)
    }
    publish()
    redraw()
  }
  function change(delta: number) {
    takeOver()
    switch (stop) {
      case 'walk': case 'inset': case 'sign': enlarge(delta); break
      case 'cut': snip(delta); break
      case 'globe': snip(delta); break
      case 'align': turn(join(paper.turns).tilt + delta * .18); break
      case 'unfold': case 'roll': fold(delta); break
      case 'compare': {
        const p = atlasPosition(paper.island)
        placeIsland({ re: p.re+.116*delta, im: p.im-delta })
        break
      }
    }
  }
  function wheel(e: WheelEvent) {
    e.preventDefault()
    const amount = -e.deltaY*(e.deltaMode === 1 ? .065 : e.ctrlKey ? .009 : .00238)
    change(amount)
    window.clearTimeout(wheelTimer)
    wheelTimer = window.setTimeout(() => { latched = false; publish() }, 100)
  }
  function key(e: KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey) return
    const direction = ['w','s','a','d'].indexOf(e.key.toLowerCase())
    if (direction >= 0 && (paper.lens || paper.stamp || stop === 'compare')) {
      e.preventDefault()
      takeOver()
      const p = paper.lens ?? paper.stamp ?? atlasPosition(paper.island)
      const stride = paper.lens && distance(p, ORIGIN) < .084 ? .1 : .06
      const v = { re: p.re+[0,0,-stride,stride][direction], im: p.im+[stride,-stride,0,0][direction] }
      if (paper.lens) placeLens(v)
      else if (paper.stamp) { paper.stamp = moveStamp(v); redraw() }
      else placeIsland(v)
    } else {
      const up = ['ArrowUp', '+', '='].includes(e.key)
      if (!up && !['ArrowDown', '-'].includes(e.key)) return
      e.preventDefault()
      if (!e.repeat) latched = false
      change((up || (stop === 'globe' && e.key === 'ArrowDown') ? 1 : -1)*(stop === 'align' ? .082 : .125))
    }
    publish()
  }

  const observer = new ResizeObserver(redraw)
  observer.observe(canvas)
  const events = new AbortController()
  const { signal: listen } = events
  canvas.addEventListener('pointerdown', down, { signal: listen })
  canvas.addEventListener('pointermove', moveHand, { signal: listen })
  for (const name of ['pointerup','pointercancel','lostpointercapture'] as const) canvas.addEventListener(name, release, { signal: listen })
  canvas.addEventListener('wheel', wheel, { signal: listen, passive: false })
  canvas.addEventListener('keydown', key, { signal: listen })
  canvas.addEventListener('webglcontextlost', e => {
    e.preventDefault()
    renderer.dispose()
    stopMoving()
    frame = paper
  }, { signal: listen })
  canvas.addEventListener('webglcontextrestored', () => {
    try { renderer = makeRenderer(canvas, redraw, fail); redraw() } catch (error) { fail(error) }
  }, { signal: listen })
  document.addEventListener('visibilitychange', redraw, { signal: listen })
  const stopObserving = observeWorldReducedMotion(() => {
    if (worldPrefersReducedMotion() && move) { stopMoving(); frame = paper; redraw() }
  })
  canvas.dataset.mode = stop
  canvas.dataset.shown = String(shown)
  redraw()
  return {
    enter, finish, alternate,
    capture: () => renderer.capture(paper, frame),
    dispose() {
      disposed = true
      window.clearTimeout(wheelTimer)
      cancelAnimationFrame(raf)
      stopObserving()
      observer.disconnect()
      events.abort()
      sound.dispose()
      renderer.dispose()
    },
  }
}
