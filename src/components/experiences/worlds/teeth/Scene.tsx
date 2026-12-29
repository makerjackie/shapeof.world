import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import * as T from 'three'
import { useShareCapture } from '~/components/experiences/useShareableState'
import { Action } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { isWorldPaused } from '~/lib/world-playback'
import { aim, blend, clearShell, ease, frame, layout, position, travelTime, type Frame } from './camera'
import { annotations } from './annotations'
import { createExhibit } from './exhibit'
import { buildAnatomy, type PreparedAnatomy } from './contours'
import arrival from './arrival.webp?inline'
import { aperture, macroLens } from './optics'
import { ENTRANCE, NEUTRAL, WIDTH_RANGE, arrive, clamp, mix, ramp, toothState, type Gesture, type Part, type Visit } from './model'
import type { PlayFoley } from './foley'

type Props = {
  visit: Visit
  initial: Gesture
  reset: number
  reduced: boolean
  paused: boolean
  labels: boolean
  play: PlayFoley
  onPick: (part: Part | null) => void
  onHand: (hand: Gesture) => void
  onSlide: (t: number) => void
  onPredict: (mm: number) => void
  onHold: () => void
}

function start(canvas: HTMLCanvasElement, model: PreparedAnatomy, get: () => Props, opening: boolean) {
  const data = model.field
  const stage = canvas.closest<HTMLElement>('.wk')!
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' })
  const camera = new T.PerspectiveCamera(27, 1, 0.18, 1010)
  const exhibit = createExhibit(data, model)
  const lens = macroLens(renderer)
  let macro = aperture[get().visit.shot] ?? 0,
    allowBlur = true
  const screen = () => layout(stage, get().visit.shot === 'pit' || get().visit.shot === 'whole')
  const approaching = opening && get().visit.shot === 'slice'
  let l = approaching ? layout(stage, true) : screen(),
    fit = l,
    ratio = 0,
    limit = 2,
    age = 0,
    last = 0,
    raf = 0,
    measure = 0
  let suspended = false
  let visible = true,
    dirty = true,
    needsLayout = true,
    travel = 1,
    duration = 0,
    from: Frame | null = null
  // If Start was pressed during construction, keep the same continuous
  // move from the photograph of the pit to the healthy section.
  let visit = approaching ? arrive('pit') : get().visit,
    reset = get().reset,
    step = visit.shot,
    previous = toothState(visit)
  let hand = { ...get().initial },
    free = hand.yaw !== 0 || hand.pitch !== 0 || hand.zoom !== 1
  let current = frame(aim(visit, 0, free || get().reduced, free ? 1 : previous.cut), l, hand)
  let cut = previous.cut,
    ghost = previous.xray,
    reveal = Number(previous.arch),
    seat = Number(previous.support && !previous.implant)
  let cutStart = cut,
    ghostStart = ghost,
    revealStart = reveal,
    seatStart = seat
  let hovered: Part | null = null
  const pins = annotations(stage, camera, exhibit.anchor)
  let frames = 0,
    sample = 0
  const resize = () => {
    fit = screen()
    if (fit.width !== l.width || fit.height !== l.height || get().reduced || from) l = fit
    pins.update()
    const dpr = Math.min(window.devicePixelRatio || 1, limit, Math.sqrt(3300000 / (l.width * l.height)))
    if (
      Math.abs(dpr - ratio) > 0.002 ||
      Math.abs(canvas.width - l.width * dpr) > 1 ||
      Math.abs(canvas.height - l.height * dpr) > 1
    ) {
      renderer.setPixelRatio(dpr)
      renderer.setSize(l.width, l.height, false)
      ratio = dpr
    }
    needsLayout = false
    dirty = true
  }
  function render() {
    const view = free ? clearShell(current, data, cut) : current
    position(camera, view, l)
    exhibit.bg.target.value.set(current.px / l.width, 1 - current.py / l.height)
    exhibit.bg.aspect.value = l.width / l.height
    exhibit.update(visit, age, cut, ghost, reveal, seat, hovered, canvas.height)
    // Pull focus towards the visible upper crown during the final approach.
    const bias = step === 'contact' ? 2.63 : step === 'filling' ? 0.8 : 0
    lens.render(exhibit.scene, camera, view.radius - bias, macro)
    pins.draw(l, visit, travel > 0.75 || !from, cut)
    dirty = false
    if (!canvas.hasAttribute('data-ready')) canvas.dataset.ready = 'true'
  }
  function draw(dt: number) {
    const props = get()
    if (props.paused || isWorldPaused()) return
    const revealing = visit.through !== props.visit.through
    const jump = step !== props.visit.shot || reset !== props.reset || revealing
    if (revealing) props.onHand(NEUTRAL)
    if (visit !== props.visit || jump) dirty = true
    if (
      jump || visit.part !== props.visit.part || visit.section !== props.visit.section ||
      (step === 'predict' && (visit.done !== props.visit.done || (visit.guess === null) !== (props.visit.guess === null)))
    ) needsLayout = true
    visit = props.visit
    const next = toothState(visit)
    if (jump) {
      // A pointer held through a chapter change must never move the new model.
      points.clear()
      pinDrag = null
      canvas.style.cursor = ''
      duration = travelTime(step, visit.shot)
      from = current
      travel = 0
      // Returning from an open cut must not disclose the answer during flight.
      if (visit.shot === 'pit' || (visit.shot === 'predict' && !visit.done)) cut = ghost = 0
      cutStart = cut
      ghostStart = ghost
      revealStart = reveal
      seatStart = seat
      hand = { ...NEUTRAL }
      free = false
      hovered = null
      step = visit.shot
      reset = props.reset
    }
    if (!props.reduced) age += dt
    // A stationary surface has no pulsing vessels or moving light. The
    // observers still wake it for labels, resizes and control changes.
    const still = step === 'pit' || (step === 'predict' && !visit.done)
    if (needsLayout || (!props.reduced && !still && (measure += dt) > 0.42)) {
      resize()
      measure = 0
    }
    travel = props.reduced ? 1 : clamp(travel + dt / Math.max(duration, 0.001))
    if (l !== fit) {
      const w = props.reduced ? 1 : 1 - Math.exp(-dt * 15)
      const delta =
        Math.abs(l.px - fit.px) +
        Math.abs(l.py - fit.py) +
        Math.abs(l.safeHeight - fit.safeHeight) +
        Math.abs(l.safeWidth - fit.safeWidth)
      l =
        delta < 0.5
          ? fit
          : {
              ...fit,
              px: mix(l.px, fit.px, w),
              py: mix(l.py, fit.py, w),
              safeHeight: mix(l.safeHeight, fit.safeHeight, w),
              safeWidth: mix(l.safeWidth, fit.safeWidth, w),
            }
    }
    // Drop the photographic effect before reducing interaction quality.
    const desired = allowBlur && !free ? (aperture[step] ?? 0) : 0
    if (!dirty && still && !from && l === fit && Math.abs(macro - desired) < 0.0001) return
    macro = mix(macro, desired, props.reduced ? 1 : 1 - Math.exp(-dt * 7))
    const amount = free && step !== 'predict' ? 1 : from || props.reduced || step === 'predict' ? next.cut : cut
    const target = frame(aim(visit, age, free || props.reduced, amount), l, hand)
    // In a short portrait viewport the far cusp can rise behind the mineral control.
    if (step === 'mineral' && l.width < l.height) target.py += clamp((350 - l.safeHeight) * 0.24, 0, 36)
    if (from && travel < 1) {
      current = blend(from, target, travel)
      const p = ease(ramp(0.04, 0.96, travel))
      cut = mix(cutStart, next.cut, p)
      ghost = mix(ghostStart, next.xray, p)
      reveal = mix(revealStart, Number(next.arch), ramp(0, 0.92, travel))
      seat = mix(seatStart, Number(next.support && !next.implant), ramp(0.026, 0.79, travel))
      if (Math.abs(next.cut - cutStart) > 0.4 && travel > 0.16 && travel < 0.8) props.play('slice', 0.26)
    } else {
      current = target
      from = null
      const response = props.reduced ? 1 : 1 - Math.exp(-dt * 13)
      cut = step === 'slice' || step === 'predict' || Math.abs(next.cut - cut) < 0.001 ? next.cut : mix(cut, next.cut, response)
      ghost = next.xray
      reveal = Number(next.arch)
      seat = Number(next.support && !next.implant)
    }
    if (previous.cut !== next.cut || previous.xray !== next.xray) dirty = true
    previous = next
    if (!dirty && props.reduced) return
    render()
  }
  function loop(now: number) {
    if (!visible || document.hidden || suspended) {
      last = 0
      return
    }
    const dt = last ? Math.min(0.06, (now - last) * 0.001) : 1 / 60
    last = now
    if (dt > 0 && !get().paused && !get().reduced && !isWorldPaused()) {
      frames++
      sample += dt
      if (frames >= 45) {
        if (sample / frames > 0.032) {
          if (macro > 0.002 && allowBlur) allowBlur = false
          else if (limit > 1) {
            limit = Math.max(1, limit - 0.25)
            needsLayout = true
          }
        }
        frames = 0
        sample = 0
      }
    }
    draw(dt)
    raf = requestAnimationFrame(loop)
  }
  const sync = () => {
    cancelAnimationFrame(raf)
    last = 0
    dirty = true
    if (visible && !document.hidden && !suspended) raf = requestAnimationFrame(loop)
  }
  const monitor = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    sync()
  })
  monitor.observe(canvas)
  const observer = new ResizeObserver(() => {
    needsLayout = true
  })
  observer.observe(stage)
  const ui = new MutationObserver(() => {
    needsLayout = true
  })
  const shell = stage.closest('.experience-page')
  if (shell) ui.observe(shell, { attributes: true, attributeFilter: ['data-overlays-hidden', 'data-guide-autoplay'] })
  ui.observe(stage, { childList: true })
  const field = stage.querySelector('.teeth-field')
  if (field) ui.observe(field, { childList: true, subtree: true })
  document.addEventListener('visibilitychange', sync)
  const points = new Map<number, { x: number; y: number }>()
  let downX = 0,
    downY = 0,
    moved = false,
    slide = false,
    estimating = false,
    startValue = 0,
    span = 0,
    baseZoom = 1,
    part: Part | null = null
  function pinch() {
    const [a, b] = [...points.values()]
    return b ? Math.hypot(a.x - b.x, a.y - b.y) : 0
  }
  function pick(clientX: number, clientY: number) {
    const r = canvas.getBoundingClientRect()
    return exhibit.pick(camera, ((clientX - r.left) * 2) / r.width - 1, 1 - ((clientY - r.top) * 2) / r.height)
  }
  const engage = () => {
    get().onHold()
    if (!free) {
      const base = aim(visit, age, true, step === 'predict' ? cut : 1)
      // Preserve the orbit at the end of this flight. Cancelling its pan
      // and dolly would teleport straight from the fissure to the full arch.
      const pose = from ? aim(visit, age, get().reduced, cut) : current
      hand.yaw = Math.atan2(Math.sin(pose.yaw - base.yaw), Math.cos(pose.yaw - base.yaw))
      hand.pitch = pose.pitch - base.pitch
      free = true
    }
    dirty = true
  }
  const isHandle = (id: Part | null) =>
    (step === 'filling' && id === 'resin') ||
    (step === 'cap' && id === 'porcelain') ||
    (step === 'implant' && ['porcelain', 'abutment', 'fixture'].includes(id ?? '')) ||
    step === 'arches' ||
    step === 'contact'
  const displacement = (dy: number) => clamp(startValue + dy / Math.min(239, l.safeHeight * 0.43))
  // A label can cover the whole of a small filling on touch screens. Treat a
  // drag on the label just like a drag on the object, but preserve taps and
  // keyboard activation on the World Kit button.
  let pinDrag: { id: number; x: number; y: number; button: HTMLElement; sliding: boolean } | null = null
  let cancelClick: HTMLElement | null = null
  const pinDown = (e: PointerEvent) => {
    cancelClick = null
    if (e.button !== 0 || points.size || pinDrag || get().paused) return
    const button = (e.target as Element).closest<HTMLElement>('.teeth-anchor button')
    const key = button?.closest<HTMLElement>('[data-tooth-pin]')?.dataset.toothPin as Part | undefined
    if (!button || !key || !isHandle(key)) return
    button.setPointerCapture(e.pointerId)
    pinDrag = { id: e.pointerId, x: e.clientX, y: e.clientY, button, sliding: false }
    startValue = get().visit.value
  }
  const pinMove = (e: PointerEvent) => {
    if (!pinDrag || pinDrag.id !== e.pointerId) return
    const dy = e.clientY - pinDrag.y
    if (!pinDrag.sliding) {
      if (Math.abs(dy) < 5 || Math.abs(e.clientX - pinDrag.x) > Math.abs(dy)) return
      pinDrag.sliding = true
      get().onHold()
    }
    get().onSlide(displacement(dy))
  }
  const pinUp = (e: PointerEvent) => {
    if (pinDrag?.id !== e.pointerId) return
    cancelClick = pinDrag.sliding ? pinDrag.button : null
    pinDrag = null
  }
  const blockDraggedPin = (e: MouseEvent) => {
    if (e.detail > 0 && cancelClick?.contains(e.target as Node)) {
      e.stopPropagation()
      e.preventDefault()
    }
    cancelClick = null
  }
  function down(e: PointerEvent) {
    if (e.button !== 0 || get().paused || pinDrag) return
    canvas.setPointerCapture(e.pointerId)
    points.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (points.size === 1) {
      downX = e.clientX
      downY = e.clientY
      moved = false
      slide = false
      estimating = false
      startValue = step === 'predict' && !visit.done ? visit.guess ?? ENTRANCE.mm : visit.value
      part = pick(downX, downY)
    } else {
      span = pinch()
      baseZoom = hand.zoom
      moved = true
      slide = false
      estimating = false
      engage()
    }
  }
  function move(e: PointerEvent) {
    const prev = points.get(e.pointerId)
    if (!prev) return
    const dx = e.clientX - prev.x,
      dy = e.clientY - prev.y
    const sx = e.clientX - downX,
      sy = e.clientY - downY
    if (!moved) {
      if (Math.hypot(sx, sy) < 4) return
      moved = true
      const crown = step === 'predict' && part !== null
      estimating = crown && !visit.done && Math.abs(sx) >= Math.abs(sy)
      const beginCut = crown && !visit.done && visit.guess !== null && sy > 0
      slide = (isHandle(part) || (crown && visit.done) || beginCut) && Math.abs(sy) > Math.abs(sx)
      if (slide && beginCut) startValue = 0
      if (estimating || (slide && crown)) get().onHold()
      else engage()
    }
    points.set(e.pointerId, { x: e.clientX, y: e.clientY })
    dirty = true
    if (points.size > 1) {
      if (span > 1) zoomTo((baseZoom * pinch()) / span)
    } else if (estimating) {
      const span = Math.min(270, l.safeWidth * 0.55)
      get().onPredict(startValue + sx * (WIDTH_RANGE.max - WIDTH_RANGE.min) / span)
    } else if (slide) {
      get().onSlide(displacement(sy))
    } else {
      const scale = 3.84 / Math.max(290, Math.min(l.width, l.height))
      orbit(-dx * scale, dy * scale)
    }
    canvas.style.cursor = estimating ? 'ew-resize' : slide ? 'ns-resize' : 'grabbing'
  }
  function up(e: PointerEvent) {
    if (!points.delete(e.pointerId)) return
    if (points.size) return
    canvas.style.cursor = ''
    if (e.type === 'pointerup' && !moved && shell?.getAttribute('data-overlays-hidden') !== 'true') get().onPick(part)
    if (moved) get().onHand({ ...hand })
    part = null
  }
  function orbit(yaw: number, pitch: number) {
    if (from) {
      from.yaw += yaw
      from.pitch = clamp(from.pitch + pitch, -1.47, 1.47)
    }
    const angle = hand.yaw + yaw
    hand.yaw = Math.atan2(Math.sin(angle), Math.cos(angle))
    const base = aim(visit, age, true, step === 'predict' ? cut : 1).pitch
    hand.pitch = clamp(hand.pitch + pitch, -1.47 - base, 1.47 - base)
  }
  function zoomTo(value: number) {
    const next = clamp(value, 0.55, 3.6)
    if (from) from.radius *= hand.zoom / next
    hand.zoom = next
  }
  // Leave left/right, space and the range inputs to the shared controls.
  function keyboard(e: KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing || get().paused || isWorldPaused()) return
    const key = e.key.toLowerCase()
    if (!['a', 'd', 'w', 's', '=', '+', '-', 'home'].includes(key)) return
    e.preventDefault()
    engage()
    const amount = e.shiftKey ? 0.045 : 0.163
    if (key === 'home') {
      hand = { ...NEUTRAL }
      free = false
      from = current
      travel = 0
      duration = 0.56
      cutStart = cut
      ghostStart = ghost
      seatStart = seat
      revealStart = reveal
    } else if (key === '+' || key === '=' || key === '-') {
      zoomTo(hand.zoom * (key === '-' ? 1 / 1.15 : 1.15))
    } else orbit(key === 'a' ? -amount : key === 'd' ? amount : 0, key === 'w' ? amount : key === 's' ? -amount : 0)
    get().onHand({ ...hand })
  }
  function wheel(e: WheelEvent) {
    if (get().paused || isWorldPaused()) return
    e.preventDefault()
    engage()
    zoomTo(hand.zoom * Math.exp(-clamp(e.deltaY * (e.deltaMode === 1 ? 14 : 1), -140, 140) * 0.00175))
    get().onHand({ ...hand })
  }
  function focus(e: Event) {
    const elt = (e.target as Element)?.closest<HTMLElement>('[data-tooth-pin]')
    hovered = (elt?.dataset.toothPin as Part) ?? null
    dirty = true
  }
  function leave() {
    hovered = null
    dirty = true
  }
  stage.addEventListener('pointerdown', pinDown)
  stage.addEventListener('pointermove', pinMove)
  stage.addEventListener('pointerup', pinUp)
  stage.addEventListener('pointercancel', pinUp)
  stage.addEventListener('lostpointercapture', pinUp)
  stage.addEventListener('click', blockDraggedPin, true)
  stage.addEventListener('pointerover', focus)
  stage.addEventListener('focusin', focus)
  stage.addEventListener('focusout', leave)
  canvas.addEventListener('pointerdown', down)
  canvas.addEventListener('pointermove', move)
  canvas.addEventListener('pointerup', up)
  canvas.addEventListener('pointercancel', up)
  canvas.addEventListener('lostpointercapture', up)
  canvas.addEventListener('keydown', keyboard)
  canvas.addEventListener('wheel', wheel, { passive: false })
  resize()
  render()
  sync()
  return {
    hold(lost: boolean) {
      suspended = lost
      sync()
    },
    capture() {
      if (suspended) return null
      render()
      return canvas.toDataURL('image/jpeg', 0.92)
    },
    dispose() {
      cancelAnimationFrame(raf)
      observer.disconnect()
      ui.disconnect()
      monitor.disconnect()
      document.removeEventListener('visibilitychange', sync)
      stage.removeEventListener('pointerdown', pinDown)
      stage.removeEventListener('pointermove', pinMove)
      stage.removeEventListener('pointerup', pinUp)
      stage.removeEventListener('pointercancel', pinUp)
      stage.removeEventListener('lostpointercapture', pinUp)
      stage.removeEventListener('click', blockDraggedPin, true)
      stage.removeEventListener('pointerover', focus)
      stage.removeEventListener('focusin', focus)
      stage.removeEventListener('focusout', leave)
      canvas.removeEventListener('pointerdown', down)
      canvas.removeEventListener('pointermove', move)
      canvas.removeEventListener('pointerup', up)
      canvas.removeEventListener('pointercancel', up)
      canvas.removeEventListener('lostpointercapture', up)
      canvas.removeEventListener('keydown', keyboard)
      canvas.removeEventListener('wheel', wheel)
      lens.dispose()
      exhibit.dispose()
      renderer.dispose()
      delete canvas.dataset.ready
    },
  }
}

// This small transparent WebP is the actual shell rendered with the opening
// camera. Size it with the same optical centre and the same scale as WebGL.
function FirstPose({ steady }: { steady: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const node = ref.current!
    const stage = node.closest<HTMLElement>('.wk')!
    const pose = aim(arrive('pit'), 0, false)
    const fit = () => {
      const l = layout(stage, true)
      const scale = Math.min(l.safeWidth / pose.width, l.safeHeight / pose.height)
      node.style.left = l.px + 'px'
      node.style.top = l.py + 'px'
      node.style.width = pose.width * scale + 'px'
      node.style.height = pose.height * scale + 'px'
    }
    node.style.setProperty('--tooth-photo', 'url("' + arrival + '")')
    fit()
    const observer = new ResizeObserver(fit)
    observer.observe(stage)
    const title = stage.querySelector('.wk-title')
    if (title) observer.observe(title)
    return () => observer.disconnect()
  }, [])
  return (
    <div className="teeth-first" aria-hidden="true" data-steady={steady} ref={ref}>
      <img src={arrival} alt="" draggable={false} decoding="sync" width={732} height={750} />
    </div>
  )
}

export function Scene(props: Props) {
  const tx = useExperienceI18n()
  const ref = useRef<HTMLCanvasElement>(null),
    latest = useRef(props)
  const anatomy = useRef<PreparedAnatomy | null>(null)
  const first = useRef(
    props.visit.shot === 'pit' &&
      !props.visit.part &&
      !props.initial.yaw &&
      !props.initial.pitch &&
      props.initial.zoom === 1,
  )
  const [opening, setOpening] = useState(first.current)
  latest.current = props
  const [failed, setFailed] = useState(false),
    [serial, retry] = useState(0)
  const render = useRef<ReturnType<typeof start> | null>(null)
  useShareCapture(useCallback(() => render.current?.capture() ?? null, []))
  useEffect(() => {
    const canvas = ref.current!
    let stopped = false,
      worker: Worker | undefined,
      timer = 0
    const build = (data: PreparedAnatomy) => {
      if (stopped || render.current) return
      worker?.terminate()
      anatomy.current = data
      try {
        render.current = start(canvas, data, () => latest.current, first.current && serial === 0)
      } catch (error) {
        console.error(error)
        setFailed(true)
      }
    }
    const fallback = () => {
      worker?.terminate()
      timer = window.setTimeout(() => {
        if (!stopped) build(buildAnatomy())
      }, 0)
    }
    // The sampled volume and both surfaces survive a graphics reset.
    const cached = anatomy.current
    if (cached) timer = window.setTimeout(() => build(cached), 0)
    else
      try {
        worker = new Worker(new URL('./anatomy.worker.ts', import.meta.url), { type: 'module' })
        worker.onmessage = (e: MessageEvent<PreparedAnatomy>) => build(e.data)
        worker.onerror = fallback
        worker.postMessage(null)
      } catch {
        fallback()
      }
    const lost = (e: Event) => {
      e.preventDefault()
      latest.current.onHold()
      render.current?.hold(true)
      delete canvas.dataset.ready
      setFailed(true)
    }
    const restored = () => {
      if (!render.current || stopped) return
      render.current.hold(false)
      setFailed(false)
    }
    canvas.addEventListener('webglcontextrestored', restored)
    canvas.addEventListener('webglcontextlost', lost)
    return () => {
      stopped = true
      worker?.terminate()
      window.clearTimeout(timer)
      canvas.removeEventListener('webglcontextlost', lost)
      canvas.removeEventListener('webglcontextrestored', restored)
      render.current?.dispose()
      render.current = null
    }
  }, [serial])
  return (
    <>
      {opening && !serial && !failed && <FirstPose steady={props.paused || props.reduced} />}
      <canvas
        ref={ref}
        key={serial}
        onTransitionEnd={(e) => {
          if (e.propertyName === 'opacity' && e.currentTarget.hasAttribute('data-ready')) setOpening(false)
        }}
        className="teeth-canvas"
        tabIndex={0}
        aria-keyshortcuts="W A S D + - Home"
        aria-label={tx(props.visit.shot === 'predict'
          ? '横拖牙面预测洞宽，剖开后上下拖动切面。也可以用下方滑杆。'
          : '牙齿三维模型。拖动或用 W A S D 旋转，加减键缩放，Home 复位。点击组织查看说明。')}
      />
      {failed && (
        <div className="teeth-error" role="alert">
          <p>{tx('当前无法启动三维画面。可先阅读模型说明。')}</p>
          <Action
            outline
            onClick={() => {
              setFailed(false)
              retry((n) => n + 1)
            }}
          >
            {tx('重试加载')}
          </Action>
        </div>
      )}
    </>
  )
}
