import { ANATOMY, containAnchor, layoutLabels, type AnatomyId } from './anatomy'
import { INITIAL_SLICE, projectPoint, slicePoint, type Camera, type Reading, type Slice, type Vec3 } from './fields'
import type { Pose } from './journey'
import { worldPrefersReducedMotion } from '~/lib/world-motion'
import { orbit } from './engine/camera.js'

/** Where the camera sits for each step, on wide screens and on tall ones. */
export const VIEWS = {
  watch: { wide: { yaw: -2.9, pitch: .085, dist: 2.75, ty: .52 }, tall: { yaw: -2.9, pitch: .12, dist: 3.5, ty: .50 } },
  log: { wide: { yaw: -2.62, pitch: .19, dist: 1.95, ty: .36 }, tall: { yaw: -2.62, pitch: .20, dist: 2.75, ty: .36 } },
  soot: { wide: { yaw: -2.9, pitch: .12, dist: 2.05, ty: .44 }, tall: { yaw: -2.9, pitch: .14, dist: 2.9, ty: .42 } },
  wind: { wide: { yaw: -2.9, pitch: .16, dist: 2.1, ty: .38 }, tall: { yaw: -2.9, pitch: .18, dist: 2.95, ty: .36 } },
  cover: { wide: { yaw: -2.75, pitch: .17, dist: 2.35, ty: .36 }, tall: { yaw: -2.75, pitch: .2, dist: 3.2, ty: .36 } },
  water: { wide: { yaw: -3.0, pitch: .20, dist: 2.15, ty: .38 }, tall: { yaw: -3.0, pitch: .22, dist: 3, ty: .36 } },
  /** After the fire: low by the coals, looking up. */
  night: { wide: { yaw: -2.9, pitch: -.20, dist: 3.1, ty: .84 }, tall: { yaw: -2.9, pitch: -.12, dist: 3.4, ty: .72 } },
} satisfies Record<string, { wide: Pose; tall: Pose }>
const limit = (x: number, low: number, high: number) => Math.min(high, Math.max(low, x))
export type Positions = Record<AnatomyId, Vec3 | null>
export type ViewHooks = {
  signal: AbortSignal
  positions(): Positions
  change(): void
  sample(p: Vec3, time: number): Promise<Reading | null>
  time(): number
  onInteract(): void
  onPose?(pose: Pose): void
  onReading(reading: Reading | null): void
  onError(error: Error): void
  visibleTip?(): [number, number] | null | undefined
  /** A tap on the picture where no cut is open. */
  onTap?(): void
}

/** Both engines use the same orbit, ray-plane intersection, point readings
 * and labels. A click locks the coordinate so hovering on the way to the
 * Save button cannot replace the reading. A new click moves it. */
export function createView(canvas: HTMLCanvasElement, hooks: ViewHooks) {
  const mobile = () => canvas.clientWidth < 721 && canvas.clientWidth < canvas.clientHeight * 1.15
  const home = () => (mobile() ? VIEWS.watch.tall : VIEWS.watch.wide)
  const state = {
    ...home(), fov: 38, paused: false, speed: 1, annotations: false,
    activeAnnotation: null as AnatomyId | null, slice: { ...INITIAL_SLICE },
    pixelScale: 1, occluded: false, fuel: 1, gravity: 1, gustUntil: 0,
  }
  const camera = (): Camera => orbit({
    yaw: state.yaw, pitch: state.pitch, dist: state.dist, target: [0, state.ty, 0], fov: state.fov,
  })
  let flight: { from: Pose; to: Pose; start: number } | null = null
  const land = () => { flight = null }
  /** Moves the camera to a view in 1.2 s. A hand on the picture takes over at any time. */
  const flyTo = (to: Partial<Pose>) => {
    const { yaw, pitch, dist, ty } = state, end = { yaw, pitch, dist, ty, ...to }
    if (worldPrefersReducedMotion()) { land(); Object.assign(state,end); hooks.change(); return }
    end.yaw = yaw + Math.atan2(Math.sin(end.yaw-yaw),Math.cos(end.yaw-yaw))
    flight = { from: { yaw, pitch, dist, ty }, to: end, start: performance.now() }
    hooks.change()
  }
  const glide = (now: number) => {
    if (!flight) return
    const t = limit((now-flight.start)/1200,0,1), k = 1-(1-t)**3
    for (const key of ['yaw','pitch','dist','ty'] as const) state[key] = flight.from[key]+(flight.to[key]-flight.from[key])*k
    if (t >= 1) land()
    hooks.change()
  }
  /** Low enough to look up at the sky, never below the ground. */
  const lowest = () => Math.max(-.3,Math.asin(limit((.14-state.ty)/state.dist,-1,1)))
  let point: Vec3 | null = null, pinned = false, lastProbe = 0, request = 0
  const clear = () => {
    request++
    point = null
    pinned = false
    hooks.onReading(null)
  }
  const focus = (id: AnatomyId) => {
    const positions = hooks.positions()
    return id === 'wood' ? positions.root ?? positions.wood : positions[id]
  }
  const sample = async (at: Vec3) => {
    const version = ++request
    lastProbe = performance.now()
    point = at
    const value = await hooks.sample(at, hooks.time())
    if (hooks.signal.aborted || request !== version) return null
    if (value) hooks.onReading(value)
    return value
  }
  const read = (at: Vec3) => { void sample(at).catch(hooks.onError) }
  const measure = (now: number, updated = false) => {
    if (updated && state.activeAnnotation) {
      const p = focus(state.activeAnnotation)
      if (p) read(p)
      else clear()
    } else if (point && state.slice.enabled && now - lastProbe > 112) read(point)
  }
  let lastPose = ''
  const overlay = (cam: Camera) => {
    const { yaw, pitch, dist, ty } = state
    const stamp = [yaw,pitch,dist,ty].join('/')
    if (!pointers.size && !flight && stamp !== lastPose) {
      lastPose = stamp
      hooks.onPose?.({ yaw, pitch, dist, ty })
    }
    const root = canvas.parentElement
    if (!root) return
    const width = canvas.clientWidth, height = canvas.clientHeight
    const aspect = width / Math.max(1, height)
    const handle = root.querySelector<HTMLElement>('[data-cf-plane-handle]')
    if (handle) {
      const uv = projectPoint(cam, state.slice.horizontal ? [-.54, state.slice.offset, 0] : [-.54, .53, state.slice.offset], aspect)
      handle.style.display = uv ? 'block' : 'none'
      if (uv) {
        handle.style.left = limit(uv[0]*width, 54, width-54) + 'px'
        handle.style.top = limit(uv[1]*height, 32, height-34) + 'px'
      }
    }
    const marker = root.querySelector<HTMLElement>('[data-cf-probe-marker]')
    if (marker) {
      const uv = point && state.slice.enabled ? projectPoint(cam, point, aspect) : null
      marker.style.display = uv ? 'block' : 'none'
      if (uv) {
        marker.style.left = uv[0]*100 + '%'
        marker.style.top = uv[1]*100 + '%'
      }
    }
    if (!state.annotations) return
    const positions = hooks.positions()
    const anchors = ANATOMY.filter(a => !state.activeAnnotation || state.activeAnnotation === a.id).map(a => {
      const real = positions[a.id]
      const uv = (a.id === 'tip' ? hooks.visibleTip?.() : null) ?? projectPoint(cam, real ?? a.position, aspect)
      return containAnchor({ id: a.id, x: (uv?.[0] ?? .5)*width, y: (uv?.[1] ?? 0)*height }, width, height)
    })
    const select = <E extends Element>(key: string, id: string) =>
      root.querySelector<E>('[data-cf-' + key + '="' + id + '"]')
    for (const p of layoutLabels(anchors, width, height)) {
      const exists = !!positions[p.id as AnatomyId]
      const button = select<HTMLButtonElement>('pin',p.id)
      const edge = select<SVGPathElement>('edge',p.id)
      const dot = select<SVGCircleElement>('anchor',p.id)
      const line = select<SVGPathElement>('leader',p.id)
      if (button) {
        button.dataset.offscreen = String(p.offscreen && exists)
        button.dataset.absent = String(!exists)
        button.style.left = p.left + 'px'
        button.style.top = p.top + 'px'
        button.style.width = p.width + 'px'
      }
      if (edge) {
        edge.style.display = exists && p.offscreen ? '' : 'none'
        edge.setAttribute('transform','translate(' + p.x + ' ' + p.y + ') rotate(' + p.angle + ')')
      }
      if (dot) {
        dot.style.display = exists && !p.offscreen ? '' : 'none'
        dot.setAttribute('cx', String(p.x))
        dot.setAttribute('cy', String(p.y))
      }
      if (line) {
        line.style.display = exists && !state.activeAnnotation ? '' : 'none'
        line.setAttribute('d', 'M' + (p.left+12) + ' ' + (p.top+22) + ' L' + p.x + ' ' + p.y)
      }
    }
  }
  const pointers = new Map<number, [number, number]>()
  let gesture: { x: number; y: number; moved: boolean } | null = null
  const opts = { signal: hooks.signal }
  const pick = (e: PointerEvent, lock: boolean) => {
    const r = canvas.getBoundingClientRect()
    const p = slicePoint(camera(), (e.clientX-r.left)/r.width, (e.clientY-r.top)/r.height, r.width/r.height, state.slice)
    if (p) { pinned = lock; read(p); hooks.change() }
  }
  canvas.addEventListener('pointerdown', e => {
    hooks.onInteract()
    canvas.focus({ preventScroll: true })
    canvas.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId,[e.clientX,e.clientY])
    gesture = { x: e.clientX, y: e.clientY, moved: pointers.size > 1 }
  },opts)
  canvas.addEventListener('pointermove', e => {
    const old = pointers.get(e.pointerId)
    if (!old || !gesture) {
      if (!pinned && e.pointerType === 'mouse' && state.slice.enabled && performance.now()-lastProbe > 100) pick(e,false)
      return
    }
    const other = [...pointers.entries()].find(([id]) => id !== e.pointerId)?.[1]
    if (other) {
      const a = Math.hypot(old[0]-other[0],old[1]-other[1])
      const b = Math.hypot(e.clientX-other[0],e.clientY-other[1])
      land()
      state.dist = limit(state.dist*a/Math.max(b,1),.72,4.6)
      gesture.moved = true
    } else if (gesture.moved || Math.hypot(e.clientX-gesture.x,e.clientY-gesture.y) > 4) {
      gesture.moved = true
      land()
      state.yaw -= (e.clientX-old[0])*.005
      state.pitch = limit(state.pitch+(e.clientY-old[1])*.004,lowest(),1.25)
    }
    pointers.set(e.pointerId,[e.clientX,e.clientY])
    hooks.change()
  },opts)
  const release = (e: PointerEvent) => {
    if (!pointers.delete(e.pointerId)) return
    if (e.type === 'pointerup' && gesture && !gesture.moved) {
      if (state.slice.enabled) pick(e,true)
      else if (!pointers.size) hooks.onTap?.()
    }
    hooks.change()
    const a = pointers.values().next().value
    gesture = a ? { x: a[0], y: a[1], moved: true } : null
  }
  canvas.addEventListener('pointerup',release,opts)
  canvas.addEventListener('pointercancel',release,opts)
  canvas.addEventListener('lostpointercapture',release,opts)
  window.addEventListener('blur', () => { pointers.clear(); gesture = null; hooks.change() },opts)
  canvas.addEventListener('wheel', e => {
    e.preventDefault()
    hooks.onInteract()
    land()
    state.dist = limit(state.dist*Math.exp(e.deltaY*.001),.72,4.6)
    hooks.change()
  }, { ...opts, passive: false })
  canvas.addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey) return
    if (!e.key.startsWith('Arrow') && !['+','=','-','Escape'].includes(e.key)) return
    land()
    if (e.key === 'ArrowLeft') state.yaw -= .12
    else if (e.key === 'ArrowRight') state.yaw += .12
    else if (e.key === 'ArrowUp') state.pitch = limit(state.pitch+.08,-.02,1.25)
    else if (e.key === 'ArrowDown') state.pitch = limit(state.pitch-.08,lowest(),1.25)
    else if (e.key === '+' || e.key === '=') state.dist = limit(state.dist*.9,.72,4.6)
    else if (e.key === '-') state.dist = limit(state.dist*1.1,.72,4.6)
    else if (e.key === 'Escape') clear()
    else return
    e.preventDefault()
    hooks.onInteract()
    hooks.change()
  },opts)
  const resetCamera = () => {
    flyTo({ ...home(), ...(state.annotations ? { pitch: .14, dist: mobile() ? 3.25 : 2.82, ty: .5 } : {}) })
  }
  const setSlice = (patch: Partial<Slice>) => {
    land()
    Object.assign(state.slice,patch)
    if (patch.horizontal !== undefined || patch.offset !== undefined || patch.enabled === false) clear()
    if (patch.enabled) {
      state.activeAnnotation = null
      state.annotations = false
      Object.assign(state, { yaw: .65, ty: .83, pitch: .24, dist: mobile() ? 4.4 : 3.35 })
    }
    if (patch.enabled === false) resetCamera()
    if (state.slice.enabled && (patch.enabled || patch.horizontal !== undefined)) {
      state.pitch = state.slice.horizontal ? .92 : .24
      state.ty = state.slice.horizontal ? state.slice.offset : .83
      state.dist = state.slice.horizontal ? (mobile() ? 3.7 : 2.94) : (mobile() ? 4.15 : 3.35)
    }
    if (state.slice.enabled && state.slice.horizontal && patch.offset !== undefined) state.ty = patch.offset
    hooks.change()
  }
  return {
    look: (view: keyof typeof VIEWS) => flyTo(mobile() ? VIEWS[view].tall : VIEWS[view].wide),
    state, camera, overlay, measure, resetCamera, setSlice,
    point: () => point,
    flyTo, glide,
    setPose(pose: Pose) { land(); Object.assign(state,pose); hooks.change() },
    setAnnotations(on: boolean) {
      state.annotations = on
      state.activeAnnotation = null
      if (on) { clear(); state.slice.enabled = false; resetCamera() }
      hooks.change()
    },
    selectAnnotation(id: AnatomyId, cut = false) {
      const a = ANATOMY.find(a => a.id === id)
      if (!a) return null
      clear()
      const current = focus(id), position = current ?? a.position
      if (cut) {
        setSlice({ ...INITIAL_SLICE, enabled: true, field: a.field, horizontal: !!a.horizontal,
          offset: a.horizontal ? position[1] : position[2] })
      } else {
        state.annotations = true
        state.activeAnnotation = id
        state.slice.enabled = false
        flyTo({ ...a.camera, ...(id === 'tip' ? { ty: limit(.4+(position[1]-.8)*.25,.35,.84) }
          : id === 'smoke' ? { ty: limit(position[1]-.12,.35,1.35) } : {}) })
      }
      if (current || cut) { pinned = true; read(position) }
      hooks.change()
      return { position, available: !!current, slice: { ...state.slice } }
    },
    focusRoot() { Object.assign(state, { yaw: .35, pitch: .12, dist: 1.2, ty: .14 }); hooks.change() },
    probeAt(p: Vec3) { pinned = true; hooks.change(); return sample(p) },
  }
}
