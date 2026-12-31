import { BOTTOM, TOP, type Section } from './section'
import type { Cut } from './glass'
import { project, type Lens, type Pose } from './optics'

export type SliceState = { z: number; zoom: number; moved: boolean; failed: boolean }
// Preserve the offset of the finger from the centre of the moving slab.
// Invert the perspective division as the slab travels towards the eye.
export function heightAfterDrag(l: Lens, pose: Pose, from: number, dy: number) {
  const a = project(l, pose, [0, 0, from])[1]
  const slope = (l.camera[1] - a - dy) / l.camera[2]
  const dir = Math.cos(pose.pitch) + slope * Math.sin(pose.pitch)
  return pose.z0 + (slope * 6.2 + l.camera[3] - pose.lift) / (pose.scale * pose.aspect * Math.max(.1, dir))
}
const clamp = (v: number) => Math.max(0, Math.min(2, v))
const ease = (f: number) => f * f * (3 - 2 * f)
type Pair = [number, number]

/** All gestures use the same plane and focus. The high-precision calculation
 * is only started when the glass stops, and never blocks a pointer move. */
export function microscope(change: (state: SliceState) => void, wake: () => void) {
  const cut: Cut = { height: BOTTOM, zoom: 0, moved: false }
  let timer = 0, snap = 0, worker: Worker | undefined, pending: number | undefined, failure = false
  const fingers = new Map<number, Pair>()
  let distance = 0, startY = 0, startZ = 0, shifted = false, two = false
  let focus = 0, zoomFrom = 0, progress = 1, duration = .98, glide = 1, origin = 0, demo = false
  function announce() {
    change({ z: cut.height, zoom: focus, moved: cut.moved, failed: failure })
    wake()
  }
  function cancel() {
    window.clearTimeout(timer)
    worker?.terminate(); worker = undefined; pending = undefined
  }
  function calculate(delay = 90) {
    if (pending === cut.height || cut.sheet?.z === cut.height) return
    cancel()
    failure = false
    pending = cut.height
    timer = window.setTimeout(() => {
      const fail = () => { failure = true; cancel(); announce() }
      try {
        worker = new Worker(new URL('./section.worker.ts', import.meta.url), { type: 'module' })
        worker.onmessage = ({ data }: MessageEvent<{ z: number; section: Section | null }>) => {
          if (data.z !== cut.height) return
          cut.sheet = data.section
          if (!cut.sheet) fail()
          else { cancel(); announce() }
        }
        worker.onerror = fail
        worker.postMessage(pending)
      } catch { fail() }
    }, delay)
  }
  function level(v: number, dragging = false) {
    // A pointer can move more than a hundred times in one sweep. Paint at
    // every height, but publish the number on release or when the worker
    // catches up with a pause. Keyboard changes are always announced.
    const captionChanges = !cut.moved || focus > 0 || failure
    window.clearTimeout(snap)
    glide = 1; demo = false
    const z = Math.max(BOTTOM, Math.min(TOP, v))
    if (z !== cut.height) { cut.sheet = null; cut.height = z }
    zoomFrom = focus = cut.zoom = 0; progress = 1; cut.moved = true
    calculate()
    if (dragging && !captionChanges) wake()
    else announce()
  }
  function zoom(to: number, time = 1.16) {
    window.clearTimeout(snap)
    if (glide < 1) level(27)
    demo = false; glide = 1
    if (to > 0) {
      if (!cut.moved) level(cut.height)
      calculate(0)
    }
    zoomFrom = cut.zoom; focus = clamp(to); progress = 0; duration = time
    announce()
  }
  function span() {
    const [a, b] = [...fingers.values()]
    return Math.hypot(a[0] - b[0], a[1] - b[1])
  }
  function clear() { window.clearTimeout(snap); fingers.clear(); two = false }
  // A pinch ending a hair short of the last split should still reach the
  // precision notice. While fingers are down the magnification stays continuous.
  function settle() {
    const nearest = Math.round(focus)
    if (focus !== nearest && Math.abs(focus - nearest) < .07) zoom(nearest, .16)
  }
  function push(magnify = false) {
    origin = cut.height; glide = 0; demo = magnify; cut.moved = true
    announce()
  }
  function step() {
    if (failure) level(cut.height)
    else if (!cut.moved) push()
    else zoom(focus < .92 ? 1 : focus < 1.94 ? 2 : 0)
  }
  return {
    cut,
    reset(z: number, magnification: number) {
      clear(); cancel()
      cut.height = z; cut.zoom = 0; cut.sheet = null
      cut.moved = z !== BOTTOM || !!magnification
      failure = false; focus = magnification; demo = false; glide = 1; zoomFrom = 0; progress = 0
      if (cut.moved) calculate(0)
    },
    level, zoom, step, clear, announce,
    show() {
      if (cut.moved) zoom(1)
      else push(true)
    },
    frame(dt: number, quiet: boolean) {
      if (glide < 1) {
        glide = quiet ? 1 : Math.min(1, glide + dt / .95)
        cut.height = origin + (27 - origin) * ease(glide)
        if (glide === 1) {
          calculate(0)
          if (demo) zoom(1, 1.28)
          else announce()
        }
      }
      if (progress < 1 && (cut.sheet || !focus)) {
        progress = quiet ? 1 : Math.min(1, progress + dt / duration)
        cut.zoom = zoomFrom + (focus - zoomFrom) * ease(progress)
      }
      return glide < 1 || (progress < 1 && !!cut.sheet)
    },
    down(id: number, p: Pair) {
      if (fingers.size >= 2) return
      fingers.set(id, p)
      if (fingers.size === 2) { two = true; distance = span(); return }
      startY = p[1]; startZ = cut.height; shifted = false; two = false
    },
    move(id: number, p: Pair, l: Lens, pose: Pose) {
      if (!fingers.has(id)) return
      fingers.set(id, p)
      if (fingers.size === 2) {
        const d = span()
        if (distance > 8 && d > 8) zoom(focus + 1.55 * Math.log(d / distance), .095)
        distance = d
      } else if (!two) {
        const dy = p[1] - startY
        if (Math.abs(dy) < 3 && !shifted) return
        shifted = true
        level(heightAfterDrag(l, pose, startZ, dy), true)
      }
    },
    up(id: number, cancel: boolean) {
      if (!fingers.delete(id)) return
      if (!fingers.size && shifted) announce()
      if (!cancel && !two && !shifted) step()
      if (two && !fingers.size) settle()
    },
    wheel(delta: number) {
      zoom(focus - delta / 480, .21)
      snap = window.setTimeout(settle, 180)
    },
    key(key: string) {
      if (key === 'ArrowUp' || key === 'ArrowRight') level(cut.height + 1)
      else if (key === 'ArrowDown' || key === 'ArrowLeft') level(cut.height - 1)
      else if (key === 'Home') level(BOTTOM)
      else if (key === 'End') level(TOP)
      else if (key === '+' || key === '=') zoom(Math.min(2, Math.floor(focus) + 1))
      else if (key === '-' || key === 'Escape') zoom(Math.max(0, Math.ceil(focus) - 1))
      else if (key === 'Enter' || key === ' ') step()
      else return false
      return true
    },
    dispose() { clear(); cancel() },
  }
}
