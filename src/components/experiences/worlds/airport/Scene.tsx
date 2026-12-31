import { useCallback, useEffect, useRef } from 'react'
import { useShareCapture } from '~/components/experiences/useShareableState'
import { useExperienceI18n } from '~/i18n/experience'
import { Fine } from '~/lib/fine-screen'
import { subscribeWorldPlayback } from '~/lib/world-playback'
import type { Director } from './director'
import { Hold, WAITS } from './Hold'
import { clamp, isLab, sceneSeconds } from './model'
import { SCRIPT } from './script'
import { createAirport } from './simulation'
import type { createAirportSound } from './sound'

type Port = ReturnType<typeof createAirport>
type Mixer = ReturnType<typeof createAirportSound>
type Touch = { x: number; y: number }

function gestures(surface: HTMLCanvasElement, director: Director, port: Port) {
  const held = new Map<number, Touch>()
  let start: Touch = { x: 0, y: 0 }, dragging = false
  const point = (e: PointerEvent) => ({ x: e.clientX, y: e.clientY })
  const span = () => {
    const [one, two] = [...held.values()]
    return one && two ? Math.max(2, Math.hypot(one.x - two.x, one.y - two.y)) : 0
  }
  function down(e: PointerEvent) {
    if (e.button !== 0 || held.size >= 2) return
    surface.setPointerCapture(e.pointerId)
    start = point(e)
    held.set(e.pointerId, start)
    dragging = held.size > 1
  }
  function move(e: PointerEvent) {
    const before = held.get(e.pointerId)
    if (!before) return
    const v = director.view
    const prev = span(), next = point(e)
    if (!dragging && Math.hypot(next.x - start.x, next.y - start.y) < 5) return
    held.set(e.pointerId, next)
    dragging = true
    if (held.size > 1) {
      director.steer({ turn: v.turn, lift: v.lift, zoom: v.zoom * prev / span() })
      return
    }
    const scale = 3.8 / Math.max(420, Math.min(surface.clientWidth, surface.clientHeight))
    director.steer({ turn: v.turn - (next.x - before.x) * scale,
      lift: v.lift - (next.y - before.y) * scale, zoom: v.zoom })
  }
  function end(e: PointerEvent) {
    if (!held.delete(e.pointerId)) return
    if (e.type !== 'pointerup' || dragging || held.size) return
    const box = surface.getBoundingClientRect()
    const { step, note } = director.view
    const p = port.project(SCRIPT[step].focus)
    const hit = p.visible && Math.hypot(e.clientX - box.left - p.x, e.clientY - box.top - p.y) <
      clamp(Math.min(box.width, box.height) * .185, 47, 171)
    if (note || (hit && !surface.closest('[data-overlays-hidden="true"]'))) director.inspect()
    else director.toggle()
  }
  function wheel(e: WheelEvent) {
    e.preventDefault()
    const v = director.view
    const dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 320 : 1)
    director.steer({ turn: v.turn, lift: v.lift, zoom: v.zoom * Math.exp(clamp(dy, -128, 128) * (e.ctrlKey ? .009 : .0015)) })
  }
  surface.addEventListener('wheel', wheel, { passive: false })
  surface.addEventListener('pointerdown', down)
  surface.addEventListener('pointermove', move)
  surface.addEventListener('pointerup', end)
  surface.addEventListener('pointercancel', end)
  surface.addEventListener('lostpointercapture', end)
  return () => {
    surface.removeEventListener('wheel', wheel)
    surface.removeEventListener('pointerdown', down)
    surface.removeEventListener('pointermove', move)
    surface.removeEventListener('pointerup', end)
    surface.removeEventListener('pointercancel', end)
    surface.removeEventListener('lostpointercapture', end)
    held.clear()
  }
}

type SceneProps = {
  director: Director
  mixer: { current: Mixer | null }
  failed: boolean
  setFailed: (value: boolean) => void
}

export function Scene({ director, mixer, failed, setFailed }: SceneProps) {
  const tx = useExperienceI18n()
  const canvas = useRef<HTMLCanvasElement>(null)
  const markers = useRef<HTMLDivElement>(null)
  const current = director.snapshot()
  const active = useRef<Port | null>(null)
  const capture = useCallback(() => active.current?.picture() ?? null, [])
  useShareCapture(capture)
  useEffect(() => {
    const surface = canvas.current!
    const shell = surface.closest('.experience-page') as HTMLElement | null
    const v = director.view
    let width = Math.max(1, surface.clientWidth), height = Math.max(1, surface.clientHeight)
    let fine = new Fine(.37)
    let quality = 1, samples = 0, slow = 0, stable = 0
    const ratio = () => {
      const mobile = Math.min(width, height) < 620
      const base = Math.min(window.devicePixelRatio || 1, mobile ? 2.25 : 1.56, Math.sqrt(3.5e6 / (width * height)))
      return fine.ratio(width, height, base * quality)
    }
    let port: Port
    try { port = createAirport(surface, width, height, ratio()) }
    catch (error) { console.error('Airport renderer', error); setFailed(true); return }
    active.current = port
    const unbind = gestures(surface, director, port)
    let last = 0, raf = 0, dirty = true, lost = false, revision = -1, epoch = director.epoch()
    let cut = +v.cut, night = +v.night, immersive = false
    const orbit = { turn: v.turn, lift: v.lift, zoom: v.zoom }
    const reading = { right: width, bottom: height, amount: 0 }
    let settling = false, resizeOnFrame = false
    const fit = () => {
      width = Math.max(1, surface.clientWidth); height = Math.max(1, surface.clientHeight)
      port.resize(width, height, ratio())
      dirty = true
    }
    const size = new ResizeObserver(fit)
    size.observe(surface)
    function resetTime() { last = 0; dirty = true }
    const off = subscribeWorldPlayback({ onResume: resetTime })
    const outage = (event: Event) => {
      event.preventDefault()
      lost = true
      mixer.current?.update({ zone: 'gate', power: 0, motion: 0, proximity: 0 })
      setFailed(true)
    }
    const restore = () => {
      // A restored canvas can reuse its JS context object. Every GPU handle
      // cached by the finishing filter belongs to the previous generation.
      fine = new Fine(.37)
      lost = false; setFailed(false); resetTime(); fit()
    }
    document.addEventListener('visibilitychange', resetTime)
    window.addEventListener('resize', fit)
    surface.addEventListener('webglcontextlost', outage)
    surface.addEventListener('webglcontextrestored', restore)
    function tick(now: number) {
      raf = requestAnimationFrame(tick)
      if (document.hidden || lost) return
      const dt = last ? clamp((now - last) * .001, 0, .125) : 0
      last = now
      const clean = shell?.dataset.overlaysHidden === 'true' && shell.dataset.guideAutoplay !== 'true'
      const playing = director.playing()
      const updated = revision !== director.revision()
      if (resizeOnFrame) { fit(); resizeOnFrame = false }
      const showNote = v.note && !clean
      if (!dirty && !updated && !settling && !playing && reading.amount === +showNote &&
        cut === +v.cut && night === +v.night && immersive === clean) return
      if (!updated && playing) director.tick(dt)
      const jump = director.epoch() !== epoch || director.reduced()
      epoch = director.epoch()
      revision = director.revision()
      const travel = (a: number, b: number, speed: number) => jump ? b : a + clamp(b - a, -dt * speed, dt * speed)
      const home = v.zoom === 1 && v.turn === 0 && v.lift === 0
      const ease = (a: number, b: number) => !home || jump || Math.abs(a - b) < .0005 ? b : b + (a - b) * Math.exp(-dt * 10)
      orbit.zoom = ease(orbit.zoom, v.zoom); orbit.turn = ease(orbit.turn, v.turn); orbit.lift = ease(orbit.lift, v.lift)
      settling = orbit.zoom !== v.zoom || orbit.turn !== v.turn || orbit.lift !== v.lift
      if (showNote) {
        const card = surface.closest('.wk')?.querySelector('.wk-card')?.getBoundingClientRect()
        if (card) {
          const area = surface.getBoundingClientRect()
          const below = card.width > width * .72
          reading.right = below ? width : Math.max(1, card.left - area.left)
          reading.bottom = below ? Math.max(1, card.top - area.top) : height
          reading.amount = travel(reading.amount, 1, 2.65)
        }
      } else reading.amount = travel(reading.amount, 0, 2.65)
      cut = travel(cut, +v.cut, 1.54)
      night = travel(night, +v.night, 1.25)
      immersive = clean
      // Replaying the same instant also restores rolling stock, walkers and beacons.
      const sound = port.render({
        shot: v.step, u: v.u, cut, night, schedule: director.schedule(),
        time: sceneSeconds(v.step, v.u),
        orbit, immersive, playing: director.playing() && v.u < 1,
        reading: reading.amount > 0 ? reading : undefined,
      })
      // The handle and the words follow what they belong to. They are placed
      // after projection, without a React update per frame.
      if (markers.current) {
        const portrait = width <= 720 || width < height * .9, low = width > height && height <= 510
        const floor = height - (low ? 70 : portrait ? 150 : 108)
        const [handle, ...words] = Array.from(markers.current.children) as HTMLElement[]
        const free = !immersive && !v.note
        // On a phone the caption stands above the picture. Words that would slide
        // under it are left out, except the one about the pushback, which stops there.
        const copy = portrait ? surface.closest('.wk')?.querySelector('.airport-copy') : null
        const roof = copy ? copy.getBoundingClientRect().bottom - surface.getBoundingClientRect().top + 22 : 70
        const place = (el: HTMLElement, p: ReturnType<typeof port.project>, show: boolean, dx: number, dy: number, top = 70) => {
          el.style.visibility = show && p.visible ? 'visible' : 'hidden'
          el.style.transform = 'translate(' + Math.round(clamp(p.x, dx, width - dx)) + 'px,' + Math.round(clamp(p.y, top, floor - dy)) + 'px)'
        }
        place(handle, port.project(v.step === 'fuel' ? 'fuel' : 'cart'), free && director.movable(), 60, low && v.step === 'fuel' ? 24 : 62)
        const moment = director.minute(), p = director.schedule()
        for (const [i, { id, at }] of WAITS.entries()) {
          // The truck and the train drive off when they are done.
          const here = id === 'fuel' ? moment < p.fuel + .4 : id === 'bags' ? moment < p.bags - .6 : true
          const seat = port.project(at)
          place(words[i], seat, free && here && (id === 'push' || seat.y >= roof), 58, 20, roof)
        }
      }
      port.finish(fine)
      mixer.current?.update(sound)
      dirty = false
      if (dt > 0 && !updated && playing && !jump) {
        if (fine.tick(dt)) { resizeOnFrame = true; return }
        if (!fine.on && !('__film' in globalThis)) {
          samples++; if (dt > .041) slow++
          if (samples >= 56) {
            stable = slow < 2 ? stable + 1 : 0
            const next = slow > 15 ? Math.max(.64, quality * .83) : stable > 8 ? Math.min(1, quality + .08) : quality
            if (next !== quality) { quality = next; stable = 0; resizeOnFrame = true }
            samples = slow = 0
          }
        }
      }
    }
    raf = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(raf); off(); unbind(); size.disconnect()
      document.removeEventListener('visibilitychange', resetTime)
      window.removeEventListener('resize', fit)
      surface.removeEventListener('webglcontextlost', outage)
      surface.removeEventListener('webglcontextrestored', restore)
      active.current = null
      port.close()
    }
  }, [director, mixer, setFailed])

  return <>
    <canvas ref={canvas} className="airport-stage" aria-label={tx('湾港国际机场三维场景')} />
    {isLab(current.step) && !failed && <Hold director={director} view={current} plan={director.schedule()} box={markers} />}
    {failed && <div className="airport-fallback" role="status">
      <span>{tx('三维画面暂不可用。仍可按步骤阅读和调整延误。')}</span>
    </div>}
  </>
}
