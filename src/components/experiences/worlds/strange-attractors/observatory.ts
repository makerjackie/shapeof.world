import { film } from '~/components/experiences/world-kit/film'
import { observeWorldReducedMotion, worldPrefersReducedMotion } from '~/lib/world-motion'
import { isWorldPaused, subscribeWorldPlayback } from '~/lib/world-playback'
import { CLASSIC, Grain, integrationStep, STEP, type Rules, type Side } from './model'
import { compose, lens, pick, project } from './optics'
import { painter } from './painter'
import type { Stroke } from './flow'

export const VIEWS = ['opening', 'one', 'dust', 'dial'] as const
export type View = typeof VIEWS[number]
type Events = {
  pinch: () => void
  stirred: (reformed: boolean) => void
  circle: (side: Side) => void
  crossing: (side: Side) => void
  failed: () => void
}
type Pair = [number, number]
const smooth = (f: number) => (f = Math.min(1, Math.max(0, f)), f * f * (3 - 2 * f))

export function capacity(width: number, height: number, cores: number) {
  return Math.min(width, height) <= 540 ? cores < 6 ? 65536 : 81920 : cores < 6 ? 196608 : 262144
}

export function observatory(canvas: HTMLCanvasElement, view: View, rules: Rules, events: Events) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, powerPreference: 'high-performance' })
  if (!gl) throw new Error('WebGL 2')
  let l = lens(canvas.clientWidth || 1, canvas.clientHeight || 1)
  const n = capacity(l.width, l.height, navigator.hardwareConcurrency)
  let now = 0, frame = 0, last = 0, elapsed = 0, quiet = worldPrefersReducedMotion()
  let stopped = false, held = false, hidden = document.hidden, closed = false, interrupted = false
  let dpr = 1, pressure = 0, pauseAt = 0
  let pose = compose(l, rules, view === 'dial', now), grain = new Grain()
  let release: 0 | 1 | 2 = 1, previous = pose, seen = false
  let kick: Stroke | undefined, gust = 0, wind = 0, settling = 0, accumulated = 0, singleTime = 0
  let pin = -1, depth = 0, cursor: Pair = [0, 0], tail: Pair = [0, 0]
  const solo = () => view === 'opening' || view === 'one'
  let changing = view === 'dial' && rules.rho !== CLASSIC.rho
  let count = changing ? Math.min(n, 65536) : n
  let flowTime = 0, angleTime = 0, layout = Number(view === 'dial'), oldLayout = layout
  const ticks = painter(gl, n, wake)
  let blend = solo() ? 0 : 1, from = blend
  function wake() {
    if (!closed && !stopped && !interrupted && !frame && !hidden && !isWorldPaused()) frame = requestAnimationFrame(advance)
  }
  function resize() {
    const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1
    l = lens(w, h)
    dpr = Math.min(Math.max(1, devicePixelRatio), 2, Math.max(1, Math.sqrt(2.7e6 / (w * h))))
    pose = compose(l, rules, view === 'dial', angleTime, layout)
    wake()
  }
  function draw() {
    ticks.draw({ lens: l, pose, clock: now, count, grain, pinched: held,
      single: 1 - blend, cloud: seen ? blend : 0, rules, dpr })
  }
  function flow(seconds: number) {
    const dial = view === 'dial'
    // Run through the long transient after a detent, then let the visitor
    // follow the settled flow. Speed changes, the numerical step never grows.
    flowTime += seconds
    const speed = dial && changing
      ? (rules.rho === 28 ? .32 + 7.4 * (1 - smooth((elapsed - .64) / 1.18))
        : .3 + 8.7 * (1 - smooth((elapsed - 1.28) / 1.28)))
      : .337 + .86 * Math.max(1 - smooth((flowTime - .64) / 1.4), Math.min(wind, 1))
    accumulated += seconds * speed
    const h = integrationStep(rules), steps = Math.min(dial ? 160 : 14, Math.floor(accumulated / h))
    accumulated = Math.min(accumulated - steps * h, .09)
    if (pin !== -1 && !held && !dial) {
      const length = Math.hypot(cursor[0] - tail[0], cursor[1] - tail[1])
      const force = Math.min(1.25, length / (pose.radius * .18) + seconds * 2.6)
      kick = { from: tail, to: cursor, radius: Math.max(74, pose.radius * .56), force: Math.max(kick?.force ?? 0, force) }
      tail = cursor
    }
    if (steps || release || kick || gust) {
      ticks.update(count, { lens: l, pose, rules, steps, seconds, elapsed: flowTime,
        release, stroke: kick, gust, previous })
      seen = true; release = 0; kick = undefined; gust = 0
    }
    wind = Math.max(0, wind - seconds)
    if (!dial && pin === -1 && settling > 0) {
      settling = Math.max(0, settling - seconds)
      if (!settling) events.stirred(true)
    }
  }
  function advance(time: number) {
    frame = 0
    if (hidden || interrupted || closed || isWorldPaused()) return
    const raw = last ? Math.max(0, (time - last) / 1000) : 1 / 60
    const dt = Math.min(.05, raw)
    last = time
    pressure = Math.max(0, pressure + (raw > .023 ? dt : -dt * .8))
    if (pressure > 1.2 && dpr > 1) { dpr = Math.max(1, dpr * .84); pressure = 0 }
    if (!quiet) now += dt
    elapsed += dt
    if (!held && !quiet) angleTime += dt
    if (!held) {
      layout = oldLayout + (Number(view === 'dial') - oldLayout) * (quiet ? 1 : smooth(elapsed / 1.04))
      pose = compose(l, rules, view === 'dial', angleTime, layout)
    }
    blend = from + ((solo() ? 0 : 1) - from) * (quiet ? 1 : smooth(elapsed / .94))
    if (solo()) {
      if (!held && (!quiet || now < pauseAt)) {
        singleTime += dt * (view === 'opening' ? .235 : .53)
        while (singleTime >= STEP) {
          const x = grain.p[0], side = grain.step()
          if (x * grain.p[0] < 0) events.crossing(x < 0 ? 'right' : 'left')
          if (side) events.circle(side)
          singleTime -= STEP
        }
        if (quiet) pauseAt -= dt
      }
    } else flow(dt)
    draw()
    film({ view, count: solo() ? 1 : count, grain: grain.p, screen: project(l, pose, grain.p), rules, elapsed, dpr })
    const atRest = view === 'dial' && rules.rho <= 12 && elapsed > 3.3
    const settled = quiet && (solo() ? held || now >= pauseAt : elapsed > 3.3 && !wind && !settling && pin === -1)
    if (!stopped && !atRest && !settled) wake()
    else last = 0
  }

  function at(event: PointerEvent): Pair {
    const box = canvas.getBoundingClientRect()
    return [event.clientX - box.left, event.clientY - box.top]
  }
  function press(event: PointerEvent) {
    if (view === 'dial' || pin !== -1 || event.button !== 0) return
    event.preventDefault()
    pin = event.pointerId
    canvas.setPointerCapture(pin)
    cursor = tail = at(event)
    if (solo()) {
      held = true
      const [x, y, near] = project(l, pose, grain.p)
      depth = near
      if (Math.hypot(x - cursor[0], y - cursor[1]) > 26) grain.place(pick(l, pose, ...cursor, depth))
      events.pinch()
    } else {
      kick = { from: tail, to: cursor, radius: Math.max(88, pose.radius * .6), force: .94 }
      events.stirred(false)
      settling = 2.12; wind = 1.35
    }
    wake()
  }
  function drag(event: PointerEvent) {
    if (pin !== event.pointerId) return
    cursor = at(event)
    if (held) grain.place(pick(l, pose, ...cursor, depth))
    else wind = 1.35
    wake()
  }
  function drop(event: PointerEvent) {
    if (pin !== event.pointerId) return
    if (held) { held = false; pauseAt = now + 5 }
    else if (cursor !== tail) {
      kick = { from: tail, to: cursor, radius: Math.max(74, pose.radius * .56), force: .78 }
    }
    pin = -1; wake()
  }
  function clearHand() {
    if (pin !== -1 && canvas.hasPointerCapture(pin)) canvas.releasePointerCapture(pin)
    pin = -1; held = false
    kick = undefined; gust = wind = 0
  }
  function visible() {
    hidden = document.hidden; last = 0
    if (hidden) { clearHand(); cancelAnimationFrame(frame); frame = 0 }
    else wake()
  }
  function motion() { quiet = worldPrefersReducedMotion(); pauseAt = 0; wake() }
  function lost(event: Event) { event.preventDefault(); interrupted = true; events.failed() }
  canvas.addEventListener('pointerdown', press)
  canvas.addEventListener('pointermove', drag)
  canvas.addEventListener('pointerup', drop)
  canvas.addEventListener('pointercancel', drop)
  canvas.addEventListener('lostpointercapture', drop)
  canvas.addEventListener('webglcontextlost', lost)
  document.addEventListener('visibilitychange', visible)
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  const off = subscribeWorldPlayback({ onResume: visible, onPause: clearHand })
  const unwatch = observeWorldReducedMotion(motion)
  resize()

  return {
    go(next: View) {
      clearHand()
      if (next === 'opening' || (next === 'one' && !solo())) grain = new Grain()
      const pass = seen && view === 'dust' && next === 'dial'
      previous = pose; oldLayout = layout; from = blend
      view = next; rules = CLASSIC; count = n; changing = false; settling = 0
      release = pass ? 0 : 1
      if (!pass) flowTime = 0
      elapsed = accumulated = pauseAt = 0
      if (next === 'one') pauseAt = now + 5
      wake()
    },
    lift() { view = 'one'; pauseAt = now + 5; wake() },
    predict() { pauseAt = now + 4; wake() },
    blow() { gust = 1.55; wind = 1.6; settling = 2.2; events.stirred(false); wake() },
    setRules(next: Rules) {
      previous = pose; rules = next; oldLayout = layout; changing = true
      count = Math.min(n, 65536)
      elapsed = accumulated = flowTime = 0
      release = seen ? 2 : 1; wake()
    },
    pause(value: boolean) {
      stopped = value
      if (value) { cancelAnimationFrame(frame); last = frame = 0 }
      else wake()
    },
    snapshot() {
      draw()
      return canvas.toDataURL('image/jpeg', .93)
    },
    dispose() {
      closed = true; cancelAnimationFrame(frame); clearHand()
      unwatch(); off(); observer.disconnect()
      document.removeEventListener('visibilitychange', visible)
      canvas.removeEventListener('pointerdown', press)
      canvas.removeEventListener('pointermove', drag)
      canvas.removeEventListener('pointerup', drop)
      canvas.removeEventListener('pointercancel', drop)
      canvas.removeEventListener('lostpointercapture', drop)
      canvas.removeEventListener('webglcontextlost', lost)
      ticks.dispose()
    },
  }
}
