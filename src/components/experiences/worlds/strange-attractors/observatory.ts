import { film } from '~/components/experiences/world-kit/film'
import { strain } from '~/lib/frame-pace'
import { observeWorldReducedMotion, worldPrefersReducedMotion } from '~/lib/world-motion'
import { isWorldPaused, subscribeWorldPlayback } from '~/lib/world-playback'
import { CLASSIC, Grain, integrationStep, STEP, type Rules, type Side } from './model'
import { examples, type Shape } from './collection'
import { arrange, interpolate, lens, pick, project } from './optics'
import { painter } from './painter'
import { enlargement } from './loupe'
import { microscope, type SliceState } from './microscope'
import { personal, type View, type Visit } from './story'
import type { Stroke, Update } from './flow'

type Events = {
  grip: (active: boolean) => void
  stirred: (reformed: boolean) => void
  circle: (wing: Side) => void
  crossing: (side: Side) => void
  section: (cut: SliceState, power: number) => void
  tapGlass: () => void
  light: () => void
  failed: () => void
}
type Pair = [number, number]
const smooth = (f: number) => (f = Math.min(1, Math.max(0, f)), f * f * (3 - 2 * f))
const controls = (view: View) => view === 'dial' || view === 'drawers' || personal(view)

export function capacity(width: number, height: number, cores: number) {
  return Math.min(width, height) <= 540 ? cores < 6 ? 65536 : 81920 : cores < 6 ? 196608 : 262144
}

export function observatory(canvas: HTMLCanvasElement, initial: Visit, events: Events) {
  let quiet = worldPrefersReducedMotion()
  // At rest the single grain paints once. The shared opening poster samples
  // the canvas twice, after compositing, before it can uncover the picture.
  const gl = canvas.getContext('webgl2', {
    antialias: false, alpha: false, depth: false, powerPreference: 'high-performance',
    preserveDrawingBuffer: quiet,
  })
  if (!gl) throw new Error('WebGL 2')
  let { view, rules, shape } = initial
  let l = lens(canvas.clientWidth || 1, canvas.clientHeight || 1)
  const n = capacity(l.width, l.height, navigator.hardwareConcurrency)
  let now = 0, frame = 0, last = 0, elapsed = 0
  let stopped = false, held = false, hidden = document.hidden, closed = false, interrupted = false
  let dpr = 1, pressure = 0, pauseAt = 0
  let layout = Number(controls(view)), oldLayout = layout, angleTime = 0
  let pose = arrange(l, rules, view, shape, 0, layout), grain = new Grain()
  const solo = () => view === 'opening' || view === 'one'
  const collected = () => view === 'drawers' || personal(view)
  let release: Update['release'] = collected() ? 4 : 1, previous = pose, seen = false
  let kick: Stroke | undefined, gust = 0, wind = 0, settling = 0, accumulated = 0, singleTime = 0
  let pin = -1, depth = 0, cursor: Pair = [0, 0], tail: Pair = [0, 0]
  let changing = view === 'dial' && rules.rho !== CLASSIC.rho
  let count = collected() ? Math.min(n, 98304) : changing ? Math.min(n, 65536) : n
  let flowTime = 0, flight = 1, hatch: Pair = [-2, 0], clearVelocity = false, orient = false
  let nextHatch: Pair = hatch, turnover = 1.31
  let shutter = Number(view === 'night'), oldShutter = shutter, dusk = 0
  let blend = solo() ? 0 : 1, from = blend
  let invalid = true
  function refresh() { invalid = true; wake() }
  const ticks = painter(gl, n, refresh)
  let lastCut = 0
  const scope = microscope(cut => {
    if (view !== 'slice') return
    lastCut = elapsed
    const sheet = scope.cut.sheet
    const stable = arrange(l, CLASSIC, 'slice', 'lorenz', 0, 0)
    events.section(cut, sheet && cut.zoom > .28 ? enlargement(l, stable, sheet, cut.zoom) : 0)
  }, wake)
  if (view === 'slice') scope.reset(initial.z, initial.zoom)
  if (personal(view)) void ticks.warmPortrait().catch(() => {})
  function wake() {
    if (!closed && !stopped && !interrupted && !frame && !hidden && !isWorldPaused()) {
      if (dusk) { window.clearTimeout(dusk); dusk = 0 }
      frame = requestAnimationFrame(advance)
    }
  }
  function resize() {
    const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1
    l = lens(w, h)
    dpr = Math.min(Math.max(1, devicePixelRatio), 2, Math.max(1, Math.sqrt(2.7e6 / (w * h))))
    pose = arrange(l, rules, view, shape, angleTime, layout)
    if (view === 'slice' && scope.cut.sheet) scope.announce()
    refresh()
  }
  function draw() {
    ticks.draw({ lens: l, pose, clock: now, count, grain, pinched: held, shape, flight, hatch, shutter,
      single: 1 - blend, cloud: seen ? blend : 0, rules, dpr,
      cut: view === 'slice' ? scope.cut : undefined, opacity: quiet ? 1 : smooth(flowTime / .83) })
  }

  function flow(seconds: number, dark: boolean) {
    const dial = view === 'dial'
    // Let new initial conditions lose their transient. Adapt playback speed,
    // never the step size of the differential equation.
    flowTime += seconds
    let speed = .337 + .86 * Math.max(1 - smooth((flowTime - .64) / 1.4), Math.min(wind, 1))
    if (dial && changing) {
      // Successive detents discard the previous transient. Start at the
      // lower rate while the hand is turning, then spend those steps on the
      // chosen orbit. Extending the plateau preserves the settling time.
      const boost = 1.3 + 7.4 * smooth((flowTime - .08) / .26)
      speed = rules.rho === 28 ? .32 + 7.4 * (1 - smooth((flowTime - .64) / 1.18))
        : .3 + boost * (1 - smooth((flowTime - 1.46) / 1.28))
    } else if (collected()) {
      const e = examples[shape]
      const span = turnover / 1.31
      speed = e.speed + e.warm / (1.19 * span) * (1 - smooth((flowTime / span - .84) / .7))
    } else if (view === 'slice') speed = .54 + .63 * (1 - smooth(flowTime / 1.3))
    accumulated += seconds * speed
    const h = shape === 'lorenz' ? integrationStep(rules) : examples[shape].h
    const steps = Math.min(dial ? 160 : collected() ? 96 : 14, Math.floor(accumulated / h))
    accumulated = Math.min(accumulated - steps * h, h * 95)
    if (pin !== -1 && view === 'dust') {
      const length = Math.hypot(cursor[0] - tail[0], cursor[1] - tail[1])
      const force = Math.min(1.25, length / (pose.radius * .18) + seconds * 2.6)
      kick = { from: tail, to: cursor, radius: Math.max(74, pose.radius * .56), force: Math.max(kick?.force ?? 0, force) }
      tail = cursor
    }
    if (steps || release || kick || gust || clearVelocity || view === 'slice') {
      ticks.update(count, { lens: l, pose, rules, steps, seconds, elapsed: flowTime, shape,
        plane: view === 'slice' ? scope.cut.height : 0, flight, hatch, clearVelocity,
        release, stroke: kick, gust, previous }, dark)
      clearVelocity = false
      if (release >= 3) {
        hatch = nextHatch
        flight = release === 3 ? 0 : 1
      }
      seen = true; release = 0; kick = undefined; gust = 0
    }
    if (flight < 1) {
      flight = quiet ? 1 : Math.min(1, flowTime / turnover)
      if (flight === 1) clearVelocity = true
    }
    wind = Math.max(0, wind - seconds)
    if (view === 'dust' && pin === -1 && settling > 0) {
      settling = Math.max(0, settling - seconds)
      if (!settling) events.stirred(true)
    }
  }

  function trace(seconds: number) {
    // Keep listening to the original single speck after the light goes out.
    singleTime += seconds * (view === 'opening' ? .235 : personal(view) ? 1.17 : .53)
    while (singleTime >= STEP) {
      const x = grain.p[0], z = grain.p[2], side = grain.step()
      if (view === 'slice') {
        if (z < scope.cut.height && grain.p[2] >= scope.cut.height) events.tapGlass()
      } else {
        if (x * grain.p[0] < 0) events.crossing(x < 0 ? 'right' : 'left')
        if (view === 'one' && side) events.circle(side)
      }
      singleTime -= STEP
    }
    if (quiet) pauseAt -= seconds
  }

  function advance(time: number) {
    frame = 0
    if (hidden || interrupted || closed || stopped || isWorldPaused()) return
    const raw = last ? Math.max(0, (time - last) / 1000) : 1 / 60
    const dark = view === 'night' && shutter === 1 && elapsed > (quiet ? .016 : 3.8)
    const dt = Math.min(dark ? .12 : .05, raw)
    last = time
    if (!dark) {
      pressure = Math.max(0, pressure + (strain(raw, false) > .023 ? dt : -dt * .8))
      if (pressure > 1.2 && dpr > 1) { dpr = Math.max(1, dpr * .84); pressure = 0 }
    }
    if (!quiet) now += dt
    elapsed += dt
    const sliceMoving = view === 'slice' && scope.frame(dt, quiet)
    if (!held && !quiet) angleTime += dt
    if (!held) {
      const progress = quiet ? 1 : smooth(elapsed / 1.04)
      layout = oldLayout + (Number(controls(view)) - oldLayout) * progress
      const next = arrange(l, rules, view, shape, angleTime, layout)
      pose = orient ? interpolate(previous, next, progress) : next
      if (progress === 1) orient = false
    }
    shutter = oldShutter + (Number(view === 'night') - oldShutter) * (quiet ? 1 : smooth(elapsed / (view === 'night' ? 3.76 : .98)))
    blend = from + ((solo() ? 0 : 1) - from) * (quiet ? 1 : smooth(elapsed / .94))
    if (solo()) {
      if (!held && (!quiet || now < pauseAt)) trace(dt)
    } else {
      flow(dt, dark)
      if (view === 'slice' || personal(view)) trace(dt)
    }
    if (!dark || invalid) {
      invalid = false
      draw()
      film({ view, count: solo() ? 1 : count, grain: grain.p, screen: project(l, pose, grain.p), rules, elapsed, dpr,
        shape, flight, shutter, plane: scope.cut.height, zoom: scope.cut.zoom, solved: !!scope.cut.sheet })
    }
    const atRest = view === 'dial' && rules.rho <= 12 && elapsed > 3.3
    const settled = quiet && view !== 'night' &&
      (solo() ? held || now >= pauseAt : elapsed - lastCut > 3.3 && !wind && !settling && pin === -1 && !sliceMoving)
    if (dark) dusk = window.setTimeout(wake, 75)
    else if (!atRest && !settled) wake()
    else last = 0
  }

  function at(event: PointerEvent): Pair {
    const box = canvas.getBoundingClientRect()
    return [event.clientX - box.left, event.clientY - box.top]
  }
  function lift(point: Pair) {
    held = true
    const [x, y, near] = project(l, pose, grain.p)
    depth = near
    if (Math.hypot(x - point[0], y - point[1]) > 26) grain.place(pick(l, pose, ...point, depth))
    events.grip(true)
  }
  function press(event: PointerEvent) {
    if (event.button !== 0) return
    if (view === 'night') { events.light(); return }
    if (view === 'slice') {
      event.preventDefault()
      canvas.setPointerCapture(event.pointerId)
      scope.down(event.pointerId, at(event))
      return
    }
    if (controls(view) || pin !== -1) return
    event.preventDefault()
    pin = event.pointerId
    canvas.setPointerCapture(pin)
    cursor = tail = at(event)
    if (solo()) lift(cursor)
    else {
      kick = { from: tail, to: cursor, radius: Math.max(88, pose.radius * .6), force: .94 }
      events.stirred(false)
      settling = 2.12; wind = 1.35
    }
    wake()
  }
  function drag(event: PointerEvent) {
    if (view === 'slice') return scope.move(event.pointerId, at(event), l, pose)
    if (pin !== event.pointerId) return
    cursor = at(event)
    if (held) grain.place(pick(l, pose, ...cursor, depth))
    else wind = 1.35
    wake()
  }
  function releaseGrip() {
    held = false; pauseAt = now + 5
    events.grip(false)
  }
  function drop(event: PointerEvent) {
    if (view === 'slice') return scope.up(event.pointerId, event.type !== 'pointerup')
    if (pin !== event.pointerId) return
    if (held) releaseGrip()
    else if (cursor !== tail) kick = { from: tail, to: cursor, radius: Math.max(74, pose.radius * .56), force: .78 }
    pin = -1; wake()
  }
  function wheel(event: WheelEvent) {
    if (view !== 'slice') return
    event.preventDefault()
    scope.wheel(event.deltaY * (event.deltaMode === 1 ? 22 : event.ctrlKey ? 7 : 1))
  }
  function activate() {
    if (view === 'slice') scope.key('Enter')
    else if (view === 'night') events.light()
    else if (view === 'dust') blow()
    else if (solo()) {
      if (held) releaseGrip()
      else {
        const [x, y] = project(l, pose, grain.p)
        cursor = [x, y]; lift(cursor)
      }
    }
    wake()
  }
  function accessibleClick(event: MouseEvent) {
    // A screen reader may invoke the button without pointer events.
    if (event.detail === 0) activate()
  }
  function key(event: KeyboardEvent) {
    if (event.metaKey || event.ctrlKey || event.altKey) return
    const action = event.key === 'Enter' || event.key === ' '
    if (view === 'slice') {
      if (!scope.key(event.key)) return
    } else if (action) {
      if (!event.repeat) activate()
    } else if (held && event.key.startsWith('Arrow')) {
      cursor[0] += 12 * (Number(event.key === 'ArrowRight') - Number(event.key === 'ArrowLeft'))
      cursor[1] += 12 * (Number(event.key === 'ArrowDown') - Number(event.key === 'ArrowUp'))
      grain.place(pick(l, pose, ...cursor, depth))
    } else return
    event.preventDefault(); wake()
  }
  function clearHand() {
    if (pin !== -1 && canvas.hasPointerCapture(pin)) canvas.releasePointerCapture(pin)
    if (held) releaseGrip()
    pin = -1
    kick = undefined; gust = wind = 0
    scope.clear()
  }
  function stop() {
    cancelAnimationFrame(frame); window.clearTimeout(dusk)
    last = frame = dusk = 0
  }
  function visible() {
    hidden = document.hidden; last = 0
    if (hidden) { clearHand(); stop() }
    else refresh()
  }
  function motion() { quiet = worldPrefersReducedMotion(); pauseAt = 0; wake() }
  function lost(event: Event) { event.preventDefault(); interrupted = true; events.failed() }
  function blow() { gust = 1.55; wind = 1.6; settling = 2.2; events.stirred(false); wake() }
  function choose(next: Shape, settings: Rules, source: Pair = [-2, 0]) {
    const tuning = view === 'own' && shape === next && seen
    previous = pose; shape = next; rules = settings; orient = false
    count = Math.min(n, 98304, count)
    if (count < 65536) count = Math.min(n, 65536)
    nextHatch = source
    turnover = tuning ? .88 : 1.31
    if (!tuning) angleTime = 0
    accumulated = flowTime = 0
    release = seen && !quiet ? 3 : 4
    wake()
  }
  canvas.addEventListener('pointerdown', press)
  canvas.addEventListener('pointermove', drag)
  canvas.addEventListener('pointerup', drop)
  canvas.addEventListener('pointercancel', drop)
  canvas.addEventListener('lostpointercapture', drop)
  canvas.addEventListener('keydown', key)
  canvas.addEventListener('click', accessibleClick)
  canvas.addEventListener('wheel', wheel, { passive: false })
  canvas.addEventListener('webglcontextlost', lost)
  document.addEventListener('visibilitychange', visible)
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  const off = subscribeWorldPlayback({ onResume: visible, onPause: () => { clearHand(); stop() } })
  const unwatch = observeWorldReducedMotion(motion)
  resize()

  return {
    go(next: Visit) {
      clearHand()
      if (next.view === 'opening' || (next.view === 'one' && !solo())) grain = new Grain()
      if (view === 'slice') scope.dispose()
      if (next.view === 'slice') { ticks.clearPlate(); scope.reset(next.z, next.zoom) }
      const keep = seen && !solo() && next.view !== view && shape === next.shape &&
        rules.sigma === next.rules.sigma && rules.rho === next.rules.rho && rules.beta === next.rules.beta
      previous = pose; oldLayout = layout; from = blend; oldShutter = shutter
      clearVelocity = view === 'slice' || flight < 1
      const before = view
      view = next.view
      orient = keep && view !== 'night' && before !== 'night'
      settling = elapsed = accumulated = pauseAt = lastCut = 0; changing = false
      if (keep) {
        if (view === 'slice') flowTime = 0
        release = 0
        if (before === 'night' || view === 'night') clearVelocity = false
        else if (flight < 1) flight = 1
      } else if (collected()) {
        choose(next.shape, next.rules)
      } else {
        shape = 'lorenz'; rules = CLASSIC; count = n; flight = 1
        flowTime = 0; release = 1
      }
      if (view === 'one') pauseAt = now + 5
      if (view === 'own') void ticks.warmPortrait().catch(() => {})
      wake()
    },
    lift() { view = 'one'; pauseAt = now + 5; wake() },
    predict() { pauseAt = now + 4; wake() },
    blow, choose, scope,
    setRules(next: Rules) {
      if (view === 'own') {
        elapsed = 0
        choose(shape, next)
        return
      }
      previous = pose; rules = next; oldLayout = layout; changing = true; orient = false
      count = Math.min(n, 65536)
      elapsed = accumulated = flowTime = 0
      release = seen ? 2 : 1; wake()
    },
    pause(value: boolean) {
      stopped = value
      if (value) stop()
      else wake()
    },
    snapshot() {
      draw()
      return canvas.toDataURL('image/jpeg', .93)
    },
    async wallpaper() {
      const selected = rules
      await ticks.warmPortrait()
      // A quick click after a dial change must print the chosen attractor
      // rather than transient seeds. Discard the request if the choice changes.
      const valid = () => !closed && !interrupted && view === 'own' && rules === selected
      while (valid() && (release || flight < 1 || flowTime < turnover + .36)) {
        await new Promise(resolve => requestAnimationFrame(resolve))
      }
      if (!valid()) return null
      const phone = lens(432, 936)
      const print = arrange(phone, rules, 'own', shape, angleTime, 1)
      // Frame the art for a lock screen. No DOM, controls, or caption.
      print.lift -= .31
      try {
        ticks.draw({ lens: phone, pose: print, clock: now, count, grain, pinched: false, shape, rules, dpr: 3,
          single: 0, cloud: 1, flight: 1 })
        return new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', .96))
      } finally { draw() }
    },
    dispose() {
      closed = true; stop(); clearHand(); scope.dispose()
      unwatch(); off(); observer.disconnect()
      document.removeEventListener('visibilitychange', visible)
      canvas.removeEventListener('pointerdown', press)
      canvas.removeEventListener('pointermove', drag)
      canvas.removeEventListener('pointerup', drop)
      canvas.removeEventListener('pointercancel', drop)
      canvas.removeEventListener('lostpointercapture', drop)
      canvas.removeEventListener('keydown', key)
      canvas.removeEventListener('click', accessibleClick)
      canvas.removeEventListener('wheel', wheel)
      canvas.removeEventListener('webglcontextlost', lost)
      ticks.dispose()
    },
  }
}
