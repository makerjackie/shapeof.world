import { useCallback, useEffect, useRef, useState } from 'react'
import { useShareCapture } from '~/components/experiences/useShareableState'
import { Action } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { Fine } from '~/lib/fine-screen'
import { useWorldReducedMotion } from '~/lib/world-motion'
import { cancelWorldFrame, requestWorldFrame, subscribeWorldPlayback } from '~/lib/world-playback'
import { strain } from '~/lib/frame-pace'
import { compound } from './compound'
import { Director, type Guide, type Live } from './director'
import { gestures } from './gestures'
import { markers, pinAt, pinsFor } from './pins'
import type { CompoundSound } from './sound'
import type { View } from './view'
import { footfall } from './walk'

type SceneProps = {
  guide: Guide; audio: CompoundSound
  /** A few times a second: the clock, the slider and what the picture has got to. */
  report: (visit: number, live: Live) => void
  hold: (view: View) => void
}
export type Reading = { visit: number; hour: number; t: number; action: number; cut: number; done: boolean }

export function Scene(props: SceneProps) {
  const tx = useExperienceI18n()
  const ref = useRef<HTMLCanvasElement>(null), pins = useRef<HTMLDivElement>(null)
  const [fault, setFault] = useState(false), [attempt, retry] = useState(0)
  // The day goes on if the graphics driver starts over.
  const simulation = useRef<Director | null>(null)
  const read = useRef<() => string | null>(() => null)
  useShareCapture(useCallback(() => read.current(), []))
  const reduced = useWorldReducedMotion()
  const names = pinsFor(props.guide)
  const latest = useRef({ ...props, names, reduced })
  latest.current = { ...props, names, reduced }

  useEffect(() => {
    const canvas = ref.current, layer = pins.current
    if (!canvas || !layer) return
    const stage = canvas.closest<HTMLElement>('.wk')
    let running = true, handle = 0, detach: undefined | (() => void)
    const fail = (error: unknown) => {
      console.error('Inside a neighborhood', error)
      if (running) setFault(true)
      cancelWorldFrame(handle)
      running = false
    }
    const mount = () => {
      if (!running) return
      const d = simulation.current ??= new Director(latest.current.guide, latest.current.reduced)
      const small = matchMedia('(pointer:coarse)').matches || Math.max(canvas.clientHeight, canvas.clientWidth) < 890
      const world = compound(canvas, small, fail), fine = new Fine(.45), labels = markers(layer)
      let w = 0, h = 0, at = 0, seconds = 0, ready = false, stale = false, throttled = 1, count = 0, late = 0, quick = 0, still = 0
      let told = 0, previous = latest.current.guide, wait = .3, veiled = '', tone = ''
      const resize = () => {
        w = Math.max(1, canvas.clientWidth); h = Math.max(1, canvas.clientHeight)
        const most = Math.sqrt((small ? 1.5e6 : 3.3e6) / (w * h))
        d.resize(w, h)
        world.resize(w, h, fine.ratio(w, h, Math.min(devicePixelRatio || 1, small ? 1.8 : 1.6, most) * throttled))
        labels.update(); still = 0
      }
      // Setting the size of a canvas wipes it, so that waits for the start of the next frame.
      const later = () => { stale = true }
      const observer = new ResizeObserver(later)
      observer.observe(canvas)
      resize()
      const release = gestures(canvas, d, () => {}, v => { if (!latest.current.guide.detail) latest.current.hold(v) })
      const rest = () => { at = 0; fine.rest(); count = late = 0; still = 0 }
      const unsubscribe = subscribeWorldPlayback({ onResume: rest, onPause: rest })
      const visible = () => { cancelWorldFrame(handle); rest(); if (!document.hidden && running) handle = requestWorldFrame(render) }
      const restored = () => { setFault(false); retry(n => n + 1) }
      const lost = (e: Event) => {
        e.preventDefault()
        canvas.dataset.ready = 'false'
        fail(new Error('WebGL context lost'))
        detach?.()
        detach = () => canvas.removeEventListener('webglcontextrestored', restored)
        canvas.addEventListener('webglcontextrestored', restored, { once: true })
      }
      canvas.addEventListener('webglcontextlost', lost)
      document.addEventListener('visibilitychange', visible)
      window.addEventListener('resize', later)
      const density = (s: number) => {
        if (fine.tick(s)) later()
        if (fine.on || s <= 0 || s > .22) return
        if (strain(s) > .027) late++
        if (++count < 48) return
        if (late > 15 && throttled > .6) { throttled = Math.max(.6, throttled * .84); later() }
        quick = late < 2 ? quick + 1 : 0
        if (quick >= 8 && throttled < 1) { throttled = Math.min(1, throttled + .08); quick = 0; later() }
        count = late = 0
      }
      function render(now: number) {
        if (!running || document.hidden) return
        try {
          if (stale) { stale = false; resize() }
          const { guide, names, audio, report, reduced } = latest.current
          const elapsed = at ? Math.max(0, (now - at) / 1000) : 0
          at = now
          const dt = Math.min(elapsed, .07)
          world.prepare(guide)
          // Keep the last picture while a new part is being built.
          if (!world.complete(guide, d.f)) { handle = requestWorldFrame(render); return }
          if (guide !== previous) {
            if (guide.visit !== previous.visit || guide.trial !== previous.trial || guide.detail !== previous.detail) { wait = .3; labels.update() }
            previous = guide; still = 0
          }
          if (!reduced || guide.running) seconds += dt
          const live = d.tick(guide, dt, seconds, reduced)
          if (!world.complete(guide, d.f)) { handle = requestWorldFrame(render); return }
          // A cut between two places gets a short dip instead of a jump.
          const place = live.shot ? d.f.focus === 'living' ? 'home' : d.f.focus : 'map'
          if (place !== veiled) {
            if (veiled) { canvas!.getAnimations().forEach(a => a.cancel()); canvas!.animate([{ opacity: .12 }, { opacity: 1 }], { duration: reduced ? 1 : 420, easing: 'ease-out' }) }
            veiled = place
          }
          const dusk = live.shot || live.hour < 5.8 || live.hour > 18 || d.f.rain > 40 ? 'night' : 'day'
          if (dusk !== tone) { tone = dusk; if (stage) stage.dataset.light = dusk; document.documentElement.dataset.compound = dusk }
          if (reduced && !live.moving && !guide.running && still > 50) { labels.draw(world.camera, names.map(n => ({ at: pinAt(n.id, live, d.f) })), w, h, false); handle = requestWorldFrame(render); return }
          still++
          world.paint(guide, live, d.f, d.view, guide.step === 'home', seconds)
          fine.show(world.gl)
          if (!ready) { ready = true; canvas!.dataset.ready = 'true'; rest() }
          wait -= dt
          labels.draw(world.camera, names.map(n => ({ at: pinAt(n.id, live, d.f) })), w, h, wait > 0)
          if (now - told > 130 || live.done) { told = now; report(guide.visit, live) }
          audio.update({
            step: guide.step, hour: live.hour, rain: d.f.rain, paused: guide.detail, pump: live.pumped, inside: !!live.shot,
            ride: live.action > .17 && live.action < .84 || d.f.focus === 'lift' && guide.step === 'evening' ? 2.4 : 0, power: live.power,
            foot: guide.step === 'evening' && guide.running ? footfall(live.t) : -1,
            car: guide.step === 'evening' && guide.running && live.t < .215 ? Math.min(1, live.t * 40, (.215 - live.t) * 40) : 0,
          })
          density(elapsed)
          handle = requestWorldFrame(render)
        } catch (e) { fail(e) }
      }
      read.current = () => {
        if (!running || !ready) return null
        const { guide, reduced } = latest.current
        const live = d.tick(guide, 0, seconds, reduced)
        world.paint(guide, live, d.f, d.view, guide.step === 'home', seconds)
        fine.show(world.gl)
        return canvas.toDataURL('image/jpeg', .92)
      }
      detach = () => {
        observer.disconnect(); unsubscribe(); release()
        document.removeEventListener('visibilitychange', visible)
        window.removeEventListener('resize', later)
        canvas.removeEventListener('webglcontextlost', lost)
        delete document.documentElement.dataset.compound
        labels.dispose(); world.dispose()
      }
      if (!document.hidden) render(performance.now())
    }
    handle = requestWorldFrame(() => { try { mount() } catch (e) { fail(e) } })
    return () => { running = false; cancelWorldFrame(handle); detach?.(); read.current = () => null }
  }, [attempt])

  return <>
    <canvas key={attempt} ref={ref} className="nh-scene" aria-label={tx('三维小区，拖动旋转，滚轮或双指缩放')} data-scene={props.guide.step} />
    <div className="nh-points" ref={pins} data-experience-overlay="true" aria-hidden="true">
      {names.map(({ id, label }) => <span key={id}><i className="nh-dot" /><b className="nh-name">{tx(label)}</b></span>)}
    </div>
    {fault && <div className="nh-fault" role="alert">
      <p>{tx('三维画面暂时无法显示。')}</p>
      <Action outline onClick={() => { setFault(false); retry(n => n + 1) }}>{tx('再次加载场景')}</Action>
    </div>}
  </>
}
