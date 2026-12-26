import { isWorldPaused, subscribeWorldPlayback } from '~/lib/world-playback'
import { observeWorldReducedMotion, worldPrefersReducedMotion } from '~/lib/world-motion'
import { earth } from './earth'
import { flatView, type Scene } from './journey'
import type { Airport, Network } from './model'
import { flightPaths, type Pick, type Rect } from './routes'
import { clamp } from './sphere'
import { bound, frame, transition, turn, type Camera } from './view'

type Point = { x: number; y: number }
type Options = {
  selected(value: Pick | null): void
  moved(camera: Camera): void
  progress(time: number, scene: Scene, moving: boolean): void
}

/** One owner of the camera, paint clocks and pointer capture. Dragging,
 * changing the frame and restoring a link do not remount the graphics. */
export function atlas(root: HTMLElement, net: Network, initial: Camera, options: Options) {
  const sky = root.querySelector<HTMLElement>('.flight-earth')!
  const lights = root.querySelector<HTMLCanvasElement>('.flight-lines')!
  const page = root.closest<HTMLElement>('.experience-page')
  const stage = root.closest<HTMLElement>('.wk')!
  const paths = flightPaths(lights, net)
  let current: Camera = initial, target: Camera = initial
  let glide: { from: Camera; at: number; seconds: number } | null = null
  let scene: Scene, selected: Airport | null = null, english = false
  let width = 0, height = 0, reserved: Rect[] = [], clean = false
  let now = 0, last = 0, elapsed = 0, handle = 0, heard = 0
  let dirty = true, stopped = false, paused = false, userMotion = false
  let reduce = worldPrefersReducedMotion()
  let pinching = false, dragged = false, pressed: Point | undefined
  const pointers = new Map<number, Point>()

  const playing = () => !paused && (!reduce || userMotion)
  const visible = () => !stopped && !document.hidden && !isWorldPaused()
  function request() {
    if (visible() && !handle) handle = requestAnimationFrame(loop)
  }
  function refresh() { dirty = true; request() }
  const background = earth(sky, refresh)
  const view = () => frame(width, height, current, clean)

  function arrange() {
    const box = root.getBoundingClientRect()
    width = Math.round(box.width); height = Math.round(box.height)
    clean = page?.dataset.overlaysHidden === 'true' && page?.dataset.guideAutoplay !== 'true'
    const areas = [...stage.querySelectorAll<HTMLElement>('.wk-title,.wk-steps,.wk-tools,.flight-strip,.wk-card,.flight-notes,.wk-hint')]
    reserved = areas.filter(el => el.offsetWidth > 0).map(el => {
      const r = el.getBoundingClientRect()
      return { left:r.left-box.left, top:r.top-box.top, right:r.right-box.left, bottom:r.bottom-box.top }
    })
    if (!clean) reserved.push({ left: 0, right: width, top: 0, bottom: height < 500 ? 44 : 59 })
    refresh()
  }

  function paint(capture = false) {
    if (!width || !height || !scene) return
    if (dirty || capture) {
      const f = view(), moving = !capture && (glide !== null || pointers.size > 0)
      const ratio = Math.min(window.devicePixelRatio || 1, 2.5, Math.sqrt(4750000 / (width*height)))
      const scale = background.software ? Math.min(1, Math.sqrt((moving ? 94000 : 550000)/(width*height))) : ratio
      background.draw(f, scale)
      paths.layout(f, ratio, reserved, english, clean)
      dirty = false
    }
    paths.animate(elapsed, reduce && !userMotion)
  }

  function loop(stamp: number) {
    handle = 0
    if (!visible()) return
    const dt = !last ? 0 : clamp((stamp-last)/1000, 0, .08)
    last = stamp
    now += dt
    if (playing()) elapsed += dt
    if (glide) {
      const fraction = (now-glide.at)/glide.seconds
      if (fraction >= 1) { current = target; glide = null }
      else current = transition(glide.from, target, fraction)
      dirty = true
    }
    paint()
    if (scene && (now-heard > .05 || !playing())) {
      options.progress(elapsed, scene, !!glide || pointers.size > 0)
      heard = now
    }
    if (playing() || glide) request()
    else last = 0
  }

  function go(camera: Camera, duration: number) {
    target = bound(camera)
    if (reduce || paused || duration <= 0 || target.flat !== current.flat) {
      current = target; glide = null
    } else {
      glide = { from:current, at:now, seconds:duration }
    }
    refresh()
  }

  function commit() {
    options.moved(current)
    refresh()
  }
  function reset(next: Camera) {
    go(next, .71)
    options.moved(target)
  }
  function cancelFlight() {
    glide = null
    target = current
  }
  function pauseClock() {
    if (handle) cancelAnimationFrame(handle)
    handle = 0; last = 0
  }
  function onVisibility() {
    if (!visible()) pauseClock()
    else { last = 0; refresh() }
  }
  const unsubscribe = subscribeWorldPlayback({ onPause:pauseClock, onResume:onVisibility })
  const unwatch = observeWorldReducedMotion(() => {
    reduce = worldPrefersReducedMotion()
    userMotion = false
    if (reduce) { glide = null; current = target }
    refresh()
  })
  const events = new AbortController()
  const passive = { passive:true, signal:events.signal }
  document.addEventListener('visibilitychange', onVisibility, passive)
  window.addEventListener('resize', arrange, passive)
  const resize = new ResizeObserver(arrange)
  const chrome = new MutationObserver(arrange)
  if (page) chrome.observe(page,{ attributes:true, attributeFilter:['data-overlays-hidden','data-guide-autoplay'] })
  resize.observe(root)
  let follow = 0
  function reflow() {
    arrange()
    // Newly entered text can be a different number of lines after a font swap.
    resize.disconnect()
    resize.observe(root)
    for (const el of stage.querySelectorAll('.wk-title,.flight-strip,.wk-card,.wk-steps,.wk-tools')) resize.observe(el)
    window.clearTimeout(follow)
    follow = window.setTimeout(arrange, 380)
  }

  function local(e: PointerEvent): Point {
    const box = root.getBoundingClientRect()
    return { x:e.clientX - box.left, y:e.clientY - box.top }
  }
  function distance() {
    const [a,b] = [...pointers.values()]
    return a && b ? Math.max(1,Math.hypot(a.x-b.x,a.y-b.y)) : 1
  }

  root.addEventListener('pointerdown', e => {
    if (e.button !== 0 || pointers.size >= 2) return
    const at = local(e)
    if (!pointers.size) { dragged = false; pressed = at }
    pointers.set(e.pointerId,at)
    pinching = pointers.size === 2
    if (pinching) dragged = true
    root.setPointerCapture(e.pointerId)
    root.dataset.grab = 'true'
  }, passive)
  root.addEventListener('pointermove', e => {
    const previous = pointers.get(e.pointerId)
    if (!previous || !pressed || !width) return
    const at = local(e), before = pinching ? distance() : 0
    if (!dragged && Math.hypot(at.x-pressed.x, at.y-pressed.y) < 4) return
    dragged = true
    cancelFlight()
    pointers.set(e.pointerId,at)
    current = pinching ? bound({ ...current, zoom: current.zoom*distance()/before }) :
      turn(current,view(),at.x-previous.x,at.y-previous.y)
    target = current
    refresh()
  }, passive)
  function end(e: PointerEvent) {
    if (!pointers.delete(e.pointerId)) return
    pinching = false
    if (pointers.size) return
    pressed = undefined
    delete root.dataset.grab
    if (dragged) { commit(); return }
    if (e.type !== 'pointerup' || !width) return
    const at = local(e)
    options.selected(paths.pick(at.x,at.y,e.pointerType === 'touch' ? 21 : 11))
  }
  for (const name of ['pointerup','pointercancel','lostpointercapture'] as const) root.addEventListener(name, end, passive)
  let wheelTimer = 0
  root.addEventListener('wheel', e => {
    e.preventDefault()
    cancelFlight()
    const delta = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? height : 1)
    current = target = bound({ ...current, zoom:current.zoom * Math.exp(-clamp(delta,-160,160)*.0018) })
    refresh()
    window.clearTimeout(wheelTimer)
    wheelTimer = window.setTimeout(commit, 105)
  }, { passive:false, signal:events.signal })
  root.addEventListener('keydown', e => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey && e.key !== '+') return
    const key = e.key.toLowerCase()
    if (!['a','d','w','s','+','-','=','0'].includes(key)) return
    e.preventDefault()
    if (key === '0') { reset(scene.home); return }
    cancelFlight()
    const dx = key === 'd' ? -38 : key === 'a' ? 38 : 0
    const dy = key === 'w' ? 38 : key === 's' ? -38 : 0
    current = target = dx || dy ? turn(current,view(),dx,dy) :
      bound({ ...current, zoom:current.zoom * (key === '-' ? .8 : 1.25) })
    commit()
  }, { signal:events.signal })
  arrange()
  return {
    update(next: Scene, focus: Airport | null, en: boolean, camera: Camera) {
      const first = !scene, changed = scene !== next
      if (scene !== next || focus !== selected || en !== english) {
        english = en; selected = focus
        paths.change(next,focus)
      }
      scene = next
      if (changed) {
        elapsed = 0
        pointers.clear(); delete root.dataset.grab
        window.clearTimeout(wheelTimer)
        go(camera, first ? 0 : .84)
      } else if (camera.flat !== target.flat) go(camera,0)
      reflow()
    },
    reset,
    stop(value: boolean) {
      paused = value
      if (!value && reduce) userMotion = true
      if (paused && glide) { glide = null; current = target }
      refresh()
    },
    capture() {
      if (!width || !height || !scene) return null
      const output = document.createElement('canvas')
      // A phone screenshot would cut off either end of a wide itinerary
      // on the 1080 × 918 picture area. Reproject the existing geometry in
      // this frame and put the live buffers back in the same graphics task.
      output.width = 1080; output.height = 918
      const ctx = output.getContext('2d')
      if (!ctx) return null
      try {
        const fullRoute = current.flat && (scene.curve || scene.original || scene.page.id === 'plan')
        const camera = fullRoute ? flatView(scene,current) : current
        const f = frame(540,459,camera,true)
        f.cy = 209
        f.radius *= .87
        background.draw(f,2)
        paths.layout(f,2,[{ left:0,top:399,right:f.width,bottom:f.height }],english)
        paths.animate(elapsed,reduce && !userMotion)
        ctx.drawImage(background.canvas,0,0,output.width,output.height)
        ctx.drawImage(lights,0,0)
        return output.toDataURL('image/jpeg',.95)
      } finally {
        paint(true)
      }
    },
    dispose() {
      stopped = true
      pauseClock()
      window.clearTimeout(follow); window.clearTimeout(wheelTimer)
      events.abort(); unsubscribe(); unwatch()
      chrome.disconnect(); resize.disconnect()
      background.dispose()
      pointers.clear()
    },
  }
}
