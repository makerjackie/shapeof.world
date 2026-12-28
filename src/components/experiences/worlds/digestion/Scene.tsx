import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { useShareCapture } from '~/components/experiences/useShareableState'
import { useExperienceI18n } from '~/i18n/experience'
import { assetUrl } from '~/lib/asset-host'
import { useSiteBgm } from '~/lib/site-bgm'
import { cancelWorldFrame, isWorldPaused, requestWorldFrame, subscribeWorldPlayback } from '~/lib/world-playback'
import { Director, type Live } from './director'
import { ui, story } from './copy'
import { makeFoley } from './foley'
import { ceiling, cycleSeconds, hoursPerSecond, roundHour, transport } from './model'
import { advanceTrace, tracePanel } from './trace'

export type Controls = {
  eye: Director
  sound: ReturnType<typeof makeFoley>
  position: () => number | undefined
}
type Props = {
  live: Live
  api: RefObject<Controls | null>
  pins: RefObject<HTMLDivElement | null>
  marker: RefObject<HTMLDivElement | null>
  update: (change: Partial<Live>) => void
  select: (key: string | null) => void
  onPhase: (n: number) => void
  onFailure: (failed: boolean) => void
}

function gestures(canvas: HTMLCanvasElement, eye: Director, tap: (key: string | null) => void) {
  type Hand = {x: number; y: number; x0: number; y0: number}
  const hands = new Map<number, Hand>()
  let dragged = false
  function gap() {
    const [a,b] = hands.values()
    return Math.max(8, Math.hypot(a.x-b.x, a.y-b.y))
  }
  function down(e: PointerEvent) {
    if (e.button !== 0 || hands.size >= 2) return
    const x = e.clientX, y = e.clientY
    dragged = hands.size > 0
    hands.set(e.pointerId,{x,y,x0:x,y0:y})
    canvas.setPointerCapture(e.pointerId)
    canvas.dataset.drag = 'true'
  }
  function move(e: PointerEvent) {
    const hand = hands.get(e.pointerId)
    if (!hand) return
    const {clientX:x,clientY:y} = e
    if (!dragged && Math.hypot(x-hand.x0,y-hand.y0) < 5) return
    dragged = true
    const pinch = hands.size === 2 ? gap() : 0
    const dx = x-hand.x, dy = y-hand.y
    hand.x=x
    hand.y=y
    if (pinch) eye.move(0,0,gap()/pinch)
    else {
      const weight = Math.PI / Math.max(300, Math.min(canvas.clientWidth,canvas.clientHeight)*.68)
      eye.move(-dx*weight,dy*weight,1)
    }
  }
  function up(e: PointerEvent) {
    if (!hands.delete(e.pointerId)) return
    if (hands.size === 0) {
      delete canvas.dataset.drag
      if (!dragged && e.type === 'pointerup') tap(eye.pick(e.clientX,e.clientY))
    }
  }
  function wheel(e: WheelEvent) {
    e.preventDefault()
    const scale = e.deltaMode === 1 ? 15 : e.deltaMode === 2 ? canvas.clientHeight : 1
    eye.move(0,0,Math.exp(-Math.max(-190,Math.min(190,e.deltaY*scale))*(e.ctrlKey ? .008 : .0016)))
  }
  canvas.addEventListener('pointerdown', down)
  canvas.addEventListener('pointermove', move)
  canvas.addEventListener('pointerup', up)
  canvas.addEventListener('pointercancel', up)
  canvas.addEventListener('lostpointercapture', up)
  canvas.addEventListener('wheel', wheel, {passive:false})
  return () => {
    canvas.removeEventListener('pointerdown', down)
    canvas.removeEventListener('pointermove', move)
    canvas.removeEventListener('pointerup', up)
    canvas.removeEventListener('pointercancel', up)
    canvas.removeEventListener('lostpointercapture', up)
    canvas.removeEventListener('wheel', wheel)
  }
}

export function Scene(props: Props) {
  const { live, api, pins, marker } = props
  const tx = useExperienceI18n()
  const { muted } = useSiteBgm()
  const current = useRef(props)
  current.current = props
  const canvas = useRef<HTMLCanvasElement>(null)
  const [loading,setLoading] = useState(false)
  const [failed,setFailed] = useState(false)
  const [generation,retry] = useState(0)
  useEffect(() => {
    current.current.onFailure(failed)
    if (failed && marker.current) marker.current.style.visibility = 'hidden'
  },[failed,marker])
  // Pressing Play replaces three short choices with a taller molecular key.
  // Fit that key and the real 3D atom in the same paint. Waiting for the next
  // animation tick leaves the pin behind the flag button on short phones.
  const panel = live.trace && (live.focus ? 'info' : tracePanel(live.trace,live.playing))
  useLayoutEffect(() => {
    const eye = api.current?.eye
    const s = current.current.live
    if (!panel || !s.trace || !eye?.readyFor(s.beat) || document.hidden || isWorldPaused()) return
    try { eye.tick(s,0,true) }
    catch (reason) { eye.onFailure(reason) }
  },[api,panel])

  const ready = useRef(false)
  const mute = useRef(muted)
  mute.current = muted
  useEffect(() => {
    if (ready.current) api.current?.sound.enable(!muted)
  },[muted,api])

  useShareCapture(useCallback(() => api.current?.eye.capture(current.current.live) ?? null,[api]))

  // The challenge and the original 24 h comparison can still run if the
  // graphics context never started or did not recover after a loss.
  const textPlayback = failed && live.playing && (!!live.trace || live.beat === 'fates' && live.running)
  useEffect(() => {
    if (!textPlayback) return
    const epoch = live.reset
    let cursor = current.current.live.trace?.time ?? 0
    let previous = 0, elapsed = 0, frame = 0
    const resetClock = () => { previous = 0 }
    const tick = (now: number) => {
      const s = current.current.live
      if (!s.playing || epoch !== s.reset) return
      const dt = previous ? Math.max(0, Math.min(.12, (now-previous)/1000)) : 0
      previous = now
      if (document.hidden) resetClock()
      else if (s.trace) {
        const next = advanceTrace(s, s.trace, cursor, dt)
        cursor = next.trace.time
        if (next.beat !== s.beat || !next.playing || cursor-s.trace.time >= .095) current.current.update(next)
        if (!next.playing) return
      } else if (s.beat === 'fates' && s.running) {
        elapsed += dt * hoursPerSecond
        if (elapsed >= .5) {
          elapsed -= .5
          const hours = roundHour(s.hours+.5)
          current.current.update({hours, running:hours < ceiling})
          if (hours >= ceiling) return
        }
      } else return
      frame = requestWorldFrame(tick)
    }
    const unsubscribe = subscribeWorldPlayback({ onResume: resetClock })
    document.addEventListener('visibilitychange',resetClock)
    frame = requestWorldFrame(tick)
    return () => {
      cancelWorldFrame(frame)
      document.removeEventListener('visibilitychange',resetClock)
      unsubscribe()
    }
  },[textPlayback,live.reset])

  useEffect(() => {
    const surface = canvas.current!
    let frame = 0, previous = 0, phase = -1, elapsed = 0
    let phaseBeat: Live['beat'] | undefined
    let stopped = false, background = document.hidden, paused = isWorldPaused()
    const fail = (reason: unknown) => {
      if (stopped) return
      console.warn('Digestion view',reason)
      current.current.update({ playing:false })
      stopped = true
      api.current?.sound.hide(true)
      api.current = null
      setFailed(true)
      setLoading(false)
    }
    let eye: Director
    try { eye = new Director(surface,()=>current.current.live) }
    catch (e) { fail(e); return }
    const sound = makeFoley()
    let cursor = 0, cursorEpoch = -1
    api.current = { eye, sound, position: () => cursorEpoch === current.current.live.reset ? cursor : undefined }
    eye.onFailure = fail
    eye.onLoad = setLoading
    eye.onDraw = f => {
      const s = current.current.live
      if (s.beat !== f.beat) { elapsed = 0; return }
      sound.update(f)
      if (s.trace) { elapsed = 0; phaseBeat = undefined; return }
      const t = f.beat === 'cell' ? f.age%cycleSeconds : f.age%6
      const k = f.beat === 'uptake' ? transport(f.age).phase :
        f.beat === 'cell' ? (t < 2 ? 0 : t < 5.85 ? 1 : 2) :
        f.beat === 'breath' ? (t < 1.44 ? 0 : t < 3.1 ? 1 : 2) : 0
      if (phaseBeat !== f.beat || phase !== k) {
        phaseBeat = f.beat
        phase = k
        current.current.onPhase(k)
      }
      if (s.beat === 'fates' && s.running && s.playing) {
        elapsed += f.dt*hoursPerSecond
        if (elapsed >= .5) {
          elapsed -= .5
          const hours = roundHour(s.hours+.5)
          current.current.update({hours,running:hours<ceiling})
        }
      } else elapsed = 0
    }
    eye.onView = view => current.current.update({view})
    eye.onMarker = (x,y,visible,angle) => {
      const node = marker.current
      if (!node) return
      node.style.visibility = visible ? 'visible' : 'hidden'
      if (visible) {
        node.style.transform = `translate3d(${Math.round(x)}px,${Math.round(y)}px,0)`
        if (angle === undefined) node.style.removeProperty('--carbon-heading')
        else node.style.setProperty('--carbon-heading',angle+'deg')
        node.toggleAttribute('data-direction',angle !== undefined)
        const side = x < surface.clientWidth - 160 ? 'right' : 'left'
        if (node.dataset.side !== side) node.dataset.side = side
      }
    }
    eye.onPin = (i,x,y,show) => {
      const node = pins.current?.children[i] as HTMLElement | undefined
      if (node) {
        node.style.transform = `translate3d(${Math.round(x)}px,${Math.round(y)}px,0)`
        node.style.visibility = show ? 'visible' : 'hidden'
      }
    }
    function paint(now: number) {
      frame = 0
      if (stopped || background || paused) return
      const dt = previous ? (now-previous)/1000 : 0
      const s = current.current.live
      let picture = s
      if (s.trace) {
        const trace = s.trace
        if (cursorEpoch !== s.reset || !s.playing) {
          cursorEpoch = s.reset
          cursor = trace.time
        } else if (eye.readyFor(s.beat)) {
          // Freeze on a lazy lens change and in the background. Publish
          // tenths to React, while drawing the actual sample every frame.
          const changes = advanceTrace(s, trace, cursor, dt)
          cursor = changes.trace.time
          const moved = changes.beat !== s.beat
          if (moved || !changes.playing || cursor-trace.time >= .095) current.current.update(changes)
          if (!moved) picture = { ...s, ...changes }
        }
      } else cursorEpoch = -1
      try { eye.tick(picture,dt) }
      catch (reason) { fail(reason); return }
      previous = now
      frame = requestWorldFrame(paint)
    }
    const sync = () => {
      previous = 0
      const suspended = background || paused || stopped
      sound.hide(suspended)
      if (suspended && frame) { cancelWorldFrame(frame); frame = 0 }
      if (!suspended && !frame) frame = requestWorldFrame(paint)
    }
    const visibility = () => { background = document.hidden; sync() }
    const unsubscribe = subscribeWorldPlayback({
      onPause() { paused = true; sync() }, onResume() { paused = false; sync() },
    })
    const enable = () => {
      if (stopped) return
      ready.current = true
      sound.enable(!mute.current)
    }
    let recovery = 0
    const lost = (e: Event) => {
      e.preventDefault()
      stopped = true
      api.current = null
      sync()
      // The browser will allocate a fresh set of WebGL objects on restore.
      // Release this renderer while its original context is still lost.
      detach()
      eye.dispose()
      setLoading(true)
      current.current.update({playing:false})
      if (marker.current) marker.current.style.visibility = 'hidden'
      window.clearTimeout(recovery)
      recovery = window.setTimeout(() => { setLoading(false); setFailed(true) },5000)
    }
    const restored = () => {
      window.clearTimeout(recovery)
      current.current.update({playing:false})
      setFailed(false)
      setLoading(false)
      retry(n => n+1)
    }
    const detach = gestures(surface,eye,key=>current.current.select(key))
    surface.addEventListener('webglcontextlost', lost)
    surface.addEventListener('webglcontextrestored', restored)
    document.addEventListener('visibilitychange', visibility)
    window.addEventListener('pointerdown',enable,true)
    window.addEventListener('keydown',enable,true)
    if (ready.current) enable()
    sync()
    return () => {
      stopped = true
      if (frame) cancelWorldFrame(frame)
      window.clearTimeout(recovery)
      unsubscribe()
      detach()
      document.removeEventListener('visibilitychange',visibility)
      surface.removeEventListener('webglcontextlost', lost)
      surface.removeEventListener('webglcontextrestored', restored)
      window.removeEventListener('pointerdown',enable,true)
      window.removeEventListener('keydown',enable,true)
      api.current = null
      sound.dispose()
      eye.dispose()
    }
  },[api,pins,marker,generation])

  return <>
    <canvas className="digestion-scene" role="img" aria-hidden={failed || undefined} aria-label={tx(story[live.beat].title)}
      ref={canvas} key={generation} data-scene={live.beat} data-food={live.pick} data-cut={live.open}
      data-active={live.exercise} data-playing={live.playing} data-hours={live.hours}
      data-tracking={live.trace ? 'carbon' : undefined}
      data-view={`${live.view.yaw.toFixed(2)},${live.view.pitch.toFixed(2)},${live.view.zoom.toFixed(2)}`} />
    {loading && <div className="digestion-load" role="status">{tx(ui.loading)}</div>}
    {failed && <div className="digestion-failed" role="alert" data-still={!!live.trace}>
      {!live.trace && live.beat === 'meal' && <img src={assetUrl('/assets/posters/digestion.webp')} alt="" />}
      <p>{tx(ui.fallback)} <button type="button" onClick={()=>{
        current.current.update({playing:false})
        setFailed(false)
        retry(n=>n+1)
      }}>{tx(ui.retry)}</button></p>
    </div>}
  </>
}
