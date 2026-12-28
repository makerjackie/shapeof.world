import type { SceneProps } from '../contract'
import { assemble } from './assemble'
import { arrive, depart, unfold, viewKey, type Flight } from './transit'
import { gpu, type Painter } from './hardware'
import { software } from './software'
import { axes, clamp, dot, fit, guided, rayPick, type Assembly, type Frame, type Pose } from './space'

interface Orbit { yaw: number; pitch: number; zoom: number; used: boolean; dx: number; dy: number }
const neutral = (): Orbit => ({ yaw: 0, pitch: 0, zoom: 1, used: false, dx: 0, dy: 0 })

export function pixelRatio(width: number, height: number, low: boolean, dpr: number) {
  // Cap the framebuffer independently of the device's reported scale factor.
  const budget = low ? 910_000 : 3_200_000
  return Math.min(low ? 1.22 : 2.45, low ? dpr : Math.max(1.48, dpr), Math.sqrt(budget / Math.max(1, width * height)))
}

function initialLowPower() {
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory
  return (memory !== undefined && memory <= 3) || navigator.hardwareConcurrency <= 4
}

interface Finger { x: number; y: number }
const distance = (a: Finger, b: Finger) => Math.hypot(a.x - b.x, a.y - b.y)

/** Match the host card's cover aspect and the site's unlabelled cutaway background. */
function cover(canvas: HTMLCanvasElement) {
  const card = document.createElement('canvas')
  card.width = 1080
  card.height = 918
  try {
    const ctx = card.getContext('2d', { alpha: false })
    if (!ctx) return null
    // CSS elliptical radial gradient at 49% 50%, extending to the farthest corner.
    ctx.save()
    ctx.translate(card.width * .49, card.height / 2)
    ctx.scale(card.width * .51, card.height / 2)
    const sky = ctx.createRadialGradient(0, 0, 0, 0, 0, Math.SQRT2)
    sky.addColorStop(0, '#183858')
    sky.addColorStop(.55, '#091925')
    sky.addColorStop(.98, '#040c17')
    ctx.fillStyle = sky
    ctx.fillRect(-2, -2, 4, 4)
    ctx.restore()
    const scale = Math.min(1030 / canvas.width, 802 / canvas.height)
    const w = canvas.width * scale, h = canvas.height * scale
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(canvas, (card.width - w) / 2, (card.height - h) / 2 - 30, w, h)
    const png = card.toDataURL('image/png')
    return png.startsWith('data:image/png;base64,') ? png : null
  } finally {
    card.width = card.height = 0
  }
}

/** A single scene, canvas, view and render loop survive changes of chapter. */
export function mountScene(host: HTMLElement, first: SceneProps) {
  let canvas: HTMLCanvasElement
  let painter: Painter
  let gl: WebGL2RenderingContext | null = null
  let p = first
  let model: Assembly
  let base: Frame
  let frame: Frame
  let pose: Pose | undefined
  let flight: Flight | undefined
  let pickOrigin: { point: [number,number]; expires: number } | undefined
  let currentZoom = 1
  let cameraX = 0, cameraY = 0
  let reset = first.reset
  let low = initialLowPower()
  let slow = 0
  let closed = false
  let visible = !document.hidden
  let inView = true
  let width = 0, height = 0
  let raf = 0
  let time = 0
  let previous = 0
  let dirty = true
  const views = new Map<ReturnType<typeof viewKey>, Orbit>()
  const fingers = new Map<number, Finger>()
  let drag: Finger | undefined
  let down: Finger | undefined
  let pinch = 0
  let previousMidpoint: Finger | undefined
  let moved = false

  function view() {
    let v = views.get(viewKey(p))
    if (!v) { v = neutral(); views.set(viewKey(p), v) }
    return v
  }

  function resizeBuffer() {
    if (!width || !height) return
    const scale = pixelRatio(width, height, low, window.devicePixelRatio)
    const w = Math.max(1, Math.round(width * scale))
    const h = Math.max(1, Math.round(height * scale))
    if (canvas.width !== w) canvas.width = w
    if (canvas.height !== h) canvas.height = h
    canvas.dataset.quality = low ? 'low' : 'full'
  }

  function schedule() {
    if (!closed && visible && inView && !raf && width && height) raf = requestAnimationFrame(draw)
  }
  function invalidate() { dirty = true; schedule() }

  function draw(stamp: number) {
    raf = 0
    if (closed || !visible || !inView || !width || !height) return
    const elapsed = previous ? stamp - previous : 16
    if (!dirty && low && elapsed < 31) { schedule(); return }
    previous = stamp
    // Downgrade once after sustained missed frames; ignore page transitions and background pauses.
    if (!low && !p.reduced && elapsed < 260) {
      slow = clamp(slow + (elapsed > 41 ? 2 : -1), 0, 36)
      if (slow === 36) { low = true; resizeBuffer() }
    }
    const dt = Math.min(elapsed * .001, .066)
    if (!p.reduced) time += dt
    const orbit = view()
    const sway = p.reduced || orbit.used || fingers.size ? 0 : 1
    const close = !orbit.used && p.focus
    const target: Pose = {
      yaw: clamp(model.pose.yaw * (close ? .76 : 1) + orbit.yaw + sway * .058 * Math.sin(time * .41), -1.01, 1.02),
      pitch: clamp(model.pose.pitch * (close ? .8 : 1) + orbit.pitch + sway * .024 * Math.sin(time * .74), -.37, .83),
      roll: model.pose.roll,
    }
    const speed = p.reduced || !pose ? 1 : 1 - Math.exp(-dt * (fingers.size ? 34 : 10))
    if (!pose) pose = target
    pose.yaw += (target.yaw - pose.yaw) * speed
    pose.pitch += (target.pitch - pose.pitch) * speed
    pose.roll += (target.roll - pose.roll) * speed
    currentZoom += (orbit.zoom * model.magnify - currentZoom) * speed
    const basis = axes(pose)
    const focus = p.focus && model.lookAt
    // Follow the subject gently on a guided close-up. User panning takes precedence.
    const k = orbit.used ? 0 : .092
    const goalX = orbit.dx + (focus ? (dot(focus, basis.right) - base.x) * k : 0)
    const goalY = orbit.dy + (focus ? (dot(focus, basis.up) - base.y) * k : 0)
    cameraX += (goalX - cameraX) * speed
    cameraY += (goalY - cameraY) * speed
    frame = orbit.used
      ? { ...base, ...basis, scale: base.scale * currentZoom, x: base.x + cameraX, y: base.y + cameraY }
      : guided(fit(model, width, height, pose), currentZoom, cameraX, cameraY)
    if (flight && !p.reduced) {
      frame = unfold(frame,model,flight)
      frame.carry = arrive(frame, model, flight)
      if (frame.carry) flight.elapsed += dt
      else flight = undefined
    }
    painter.paint(frame, p.reduced ? -1 : time * (model.rate ?? 1))
    dirty = false
    if (!p.reduced) schedule()
  }

  function capture() {
    // WebGL may discard the drawing buffer after compositing. Replay just the last
    // complete frame synchronously, without advancing the clock or queueing a draw.
    if (closed || dirty || !frame || flight || !width || !height || !canvas.isConnected || gl?.isContextLost()) return null
    try {
      painter.paint(frame, p.reduced ? -1 : time * (model.rate ?? 1))
      const png = cover(canvas)
      return gl?.isContextLost() ? null : png
    } catch {
      return null
    }
  }

  function update(next: SceneProps) {
    if (closed) return
    if (reset !== next.reset) {
      views.clear()
      pose = undefined
      time = previous = 0
      cameraX = cameraY = 0
      reset = next.reset
    }
    if (frame && model && (viewKey(p) !== viewKey(next) || (next.stage === 'vision' && p.imageStep !== next.imageStep))) {
      const tap = pickOrigin && pickOrigin.expires >= performance.now() ? pickOrigin.point : undefined
      flight = depart(frame, model, p, next, tap)
      pickOrigin = undefined
      cancel()
    }
    if (next.reduced || p.reset !== next.reset) flight = undefined
    p = next
    if (!width || !height) return
    model = assemble(p, width / height)
    base = fit(model, width, height)
    painter.update(model, p.stage === 'vision' || p.stage === 'context' ? p.picture : null)
    canvas.dataset.stage = p.stage
    canvas.dataset.motion = p.reduced ? 'reduced' : 'live'
    invalidate()
  }

  function measure() {
    const bounds = host.getBoundingClientRect()
    const w = Math.round(bounds.width), h = Math.round(bounds.height)
    if (w === width && h === height) return
    width = w; height = h
    resizeBuffer()
    update(p)
  }

  function visibility() {
    visible = !document.hidden
    if (visible && inView) { previous = 0; invalidate() }
    else { cancelAnimationFrame(raf); raf = 0; cancel() }
  }

  function adjust(dx: number, dy: number, factor = 1, focal?: Finger, pan?: Finger) {
    const v = view()
    pickOrigin = undefined
    if (flight) flight.elapsed = Math.max(flight.elapsed,.36)
    v.used = true
    v.yaw = clamp(v.yaw - dx * .0072, -1.01 - model.pose.yaw, 1.02 - model.pose.yaw)
    v.pitch = clamp(v.pitch + dy * .006, -.37 - model.pose.pitch, .83 - model.pose.pitch)
    const before = v.zoom
    v.zoom = clamp(v.zoom * factor, .64, 2.8)
    if (frame && focal) {
      const k = (1 - before / v.zoom) / frame.scale
      v.dx += (focal.x - frame.width * .5) * k
      v.dy += (frame.height * .5 - focal.y) * k
    }
    if (frame && pan) {
      v.dx -= pan.x / frame.scale
      v.dy += pan.y / frame.scale
    }
    const margin = Math.max(0, .53 * (1 - 1 / v.zoom)) / base.scale
    v.dx = clamp(v.dx, -width * margin, width * margin)
    v.dy = clamp(v.dy, -height * margin, height * margin)
    invalidate()
  }

  function middle(a: Finger, b: Finger) {
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
  }
  const local = (e: MouseEvent) => {
    const bounds = canvas.getBoundingClientRect()
    return { x: e.clientX - bounds.left, y: e.clientY - bounds.top }
  }
  function start(e: PointerEvent) {
    if (e.button !== 0 || !frame || !model) return
    const pos = local(e)
    fingers.set(e.pointerId, pos)
    canvas.setPointerCapture(e.pointerId)
    if (fingers.size === 1) {
      moved = false
      down = drag = pos
    } else {
      moved = true
      const [a, b] = [...fingers.values()]
      pinch = distance(a, b)
      previousMidpoint = middle(a, b)
    }
    canvas.style.cursor = 'grabbing'
  }

  function move(e: PointerEvent) {
    if (!frame || !model) return
    const pos = local(e)
    if (!fingers.has(e.pointerId)) {
      if (e.pointerType === 'mouse') {
        canvas.style.cursor = rayPick(frame, model.blocks, pos.x, pos.y, model.paths) ? 'pointer' : 'grab'
      }
      return
    }
    fingers.set(e.pointerId, pos)
    if (down && distance(down, pos) > 6) moved = true
    if (fingers.size > 1) {
      const [a, b] = [...fingers.values()]
      const next = distance(a, b)
      const mid = middle(a, b)
      const delta = previousMidpoint ? { x: mid.x - previousMidpoint.x, y: mid.y - previousMidpoint.y } : undefined
      if (pinch > 4 && next > 4) adjust(0, 0, next / pinch, mid, delta)
      previousMidpoint = mid
      pinch = next
    } else if (drag && moved) {
      if (e.shiftKey) adjust(0, 0, 1, undefined, { x: pos.x - drag.x, y: pos.y - drag.y })
      else adjust(pos.x - drag.x, pos.y - drag.y)
    }
    drag = pos
  }
  function end(e: PointerEvent) {
    if (!fingers.has(e.pointerId)) return
    const pos = local(e)
    fingers.delete(e.pointerId)
    if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId)
    if (fingers.size > 0) { drag = fingers.values().next().value; return }
    canvas.style.cursor = 'grab'
    if (e.type === 'pointerup' && !moved && down && distance(down, pos) <= 6) {
      const result = rayPick(frame, model.blocks, pos.x, pos.y, model.paths, e.pointerType === 'touch')
      if (result) {
        if (['module','layer','edge','node'].includes(result[0])) {
          pickOrigin = { point:[pos.x / width,pos.y / height], expires:performance.now() + 330 }
        }
        p.onPick(...result)
      }
    }
    drag = down = undefined
  }
  function cancel() {
    for (const id of fingers.keys()) if (canvas?.hasPointerCapture(id)) canvas.releasePointerCapture(id)
    fingers.clear()
    pickOrigin = undefined
    if (canvas) canvas.style.cursor = 'grab'
    moved = true
    pinch = 0
    previousMidpoint = undefined
    drag = down = undefined
  }
  function wheel(e: WheelEvent) {
    if (!model || e.ctrlKey && e.deltaMode === 1) return
    e.preventDefault()
    const factor = (e.deltaMode === 0 ? 1 : 17) * (e.ctrlKey ? 3 : 1)
    adjust(0, 0, Math.exp(clamp(-e.deltaY * .00136 * factor, -.42, .42)), local(e))
  }
  function key(e: KeyboardEvent) {
    if (!model || e.altKey || e.metaKey || e.ctrlKey) return
    switch (e.key.toLowerCase()) {
      case 'a': adjust(-19, 0); break
      case 'd': adjust(19, 0); break
      case 'w': adjust(0, -19); break
      case 's': adjust(0, 19); break
      case '+':
      case '=': adjust(0, 0, 1.13); break
      case '-': adjust(0, 0, 1 / 1.13); break
      case 'home': views.delete(viewKey(p)); invalidate(); break
      default: return
    }
    e.preventDefault()
    e.stopPropagation()
  }

  function lose(e: Event) {
    e.preventDefault()
    if (closed) return
    remove()
    attach(false)
    resizeBuffer()
    update(p)
  }

  function attach(hardware: boolean) {
    canvas = document.createElement('canvas')
    canvas.style.cssText = 'position:absolute;inset:0;display:block;width:100%;height:100%;touch-action:none;cursor:grab'
    if (hardware) {
      try {
        gl = canvas.getContext('webgl2', {
          alpha: true, depth: true, stencil: false, antialias: !low, powerPreference: 'low-power',
        })
        if (gl && !gl.isContextLost()) {
          painter = gpu(gl)
          canvas.dataset.renderer = 'webgl2'
          canvas.addEventListener('webglcontextlost', lose)
        } else gl = null
      } catch {
        gl?.getExtension('WEBGL_lose_context')?.loseContext()
        gl = null
        // A WebGL canvas cannot be reused as a Canvas2D surface.
        attach(false)
        return
      }
    }
    if (!gl) {
      if (hardware) { attach(false); return }
      low = true
      painter = software(canvas.getContext('2d', { alpha: true })!)
      canvas.dataset.renderer = 'canvas2d'
    }
    host.appendChild(canvas)
    canvas.addEventListener('pointerdown', start)
    canvas.addEventListener('pointermove', move)
    canvas.addEventListener('pointerup', end)
    canvas.addEventListener('pointercancel', end)
    canvas.addEventListener('lostpointercapture', end)
    canvas.addEventListener('wheel', wheel, { passive: false })
    host.addEventListener('keydown', key)
  }

  function remove() {
    cancel()
    host.removeEventListener('keydown', key)
    canvas.removeEventListener('pointerdown', start)
    canvas.removeEventListener('pointermove', move)
    canvas.removeEventListener('pointerup', end)
    canvas.removeEventListener('pointercancel', end)
    canvas.removeEventListener('lostpointercapture', end)
    canvas.removeEventListener('wheel', wheel)
    canvas.removeEventListener('webglcontextlost', lose)
    painter.dispose()
    if (gl && !gl.isContextLost()) gl.getExtension('WEBGL_lose_context')?.loseContext()
    gl = null
    canvas.remove()
    canvas.width = canvas.height = 0
  }
  attach(true)
  measure()
  const resize = new ResizeObserver(measure)
  resize.observe(host)
  const intersection = new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting
    visibility()
  })
  intersection.observe(host)
  document.addEventListener('visibilitychange', visibility)
  return {
    update,
    capture,
    dispose() {
      if (closed) return
      closed = true
      cancelAnimationFrame(raf)
      document.removeEventListener('visibilitychange', visibility)
      intersection.disconnect()
      resize.disconnect()
      remove()
    },
  }
}
