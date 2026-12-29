import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import { MathUtils, PerspectiveCamera, Vector3 } from 'three'
import { freeRoom } from '~/components/experiences/world-kit/FitView'
import { FAR_TALL, NEAR_TALL, onGlobe, R, tallAt } from './geo'
import type { Live } from './live'
import { film } from '~/components/experiences/world-kit/film'

/** Where the camera looks: a place on the ground, how far away, how far tipped over, and which way it faces (0 is north). */
export type View = { lon: number; lat: number; distance: number; tilt: number; facing: number }
type Fit = Partial<View> & { /** move the picture right and down by this share of the screen */ nudge?: readonly [number, number] }
/** `upright` and `flat` adjust the view for phones held upright and sideways; `short` and `low` for the small ones. */
export type Shot = View & { nudge?: Fit['nudge']; upright?: Fit; flat?: Fit; short?: Fit; low?: Fit; /** draw heights this many times too tall here */ tall?: number; /** the sun this many degrees east of the view: low morning light */ dawn?: number }
const rad = Math.PI / 180

export function Rig({ shot, shotKey, live, beside, drift, onTap, onHold }: {
  shot: Shot
  /** A new key flies there; otherwise the visitor keeps the view they made. */
  shotKey: string
  live: Live
  beside: boolean
  /** Sway gently until the visitor takes hold. */
  drift: boolean
  onTap: (lon: number, lat: number) => void
  /** A finger goes down on this place, or lets go again. Returns true when the place takes the hand. */
  onHold?: (lon: number, lat: number, down: boolean) => boolean
}) {
  const { camera, gl, size } = useThree()
  const aim = useRef<View>({ ...shot }), now = useRef<View | null>(null), held = useRef(false), offset = useRef<{ x: number; y: number } | null>(null)
  const tap = useRef(onTap), hold = useRef(onHold), holding = useRef(false); tap.current = onTap; hold.current = onHold
  const aspect = size.width / size.height
  const back = MathUtils.clamp(1.16 / aspect, 1, 1.9)
  const grip = aspect < .9 ? 'upright' : size.height <= 510 ? 'flat' : 'wide'
  const fitted: Shot = { ...shot, ...(grip === 'upright' ? shot.upright : grip === 'flat' ? shot.flat : undefined), ...(grip === 'upright' && size.height < 700 ? shot.short : grip === 'flat' && size.width <= 720 ? shot.low : undefined) }
  const latest = useRef<{ shot: Shot; back: number }>({ shot: fitted, back }); latest.current = { shot: fitted, back }

  useEffect(() => {
    const { shot: next, back: far } = latest.current
    aim.current = { ...next, distance: next.distance * far }
    held.current = false
  }, [shotKey, back, grip])

  useEffect(() => {
    const el = gl.domElement
    const points = new Map<number, { x: number; y: number }>()
    let moved = 0, spread = 0, turn = 0, middle = 0
    const pan = (dx: number, dy: number) => {
      const a = aim.current, s = (now.current ?? a).distance * .062 / el.clientHeight * 8.6
      const c = Math.cos(a.facing * rad), n = Math.sin(a.facing * rad)
      const right = -dx * s, ahead = dy * s / Math.max(.45, Math.cos(a.tilt * rad))
      a.lon += (right * c + ahead * n) / Math.max(.3, Math.cos(a.lat * rad)); a.lat = MathUtils.clamp(a.lat + ahead * c - right * n, -60, 72)
    }
    const zoom = (by: number) => { aim.current.distance = MathUtils.clamp(aim.current.distance * by, 2.4, 70); held.current = true }
    const pair = () => { const [a, b] = [...points.values()]; return { d: Math.hypot(a!.x - b!.x, a!.y - b!.y), t: Math.atan2(b!.y - a!.y, b!.x - a!.x), y: (a!.y + b!.y) / 2 } }
    /** The place on the ground under the finger. High ground stands closer, so it is met first. */
    const under = (e: PointerEvent, reach: number): [number, number] | null => {
      if (!(camera instanceof PerspectiveCamera)) return null
      const box = el.getBoundingClientRect()
      const ray = new Vector3((e.clientX - box.left) / box.width * 2 - 1, 1 - (e.clientY - box.top) / box.height * 2, .5).unproject(camera).sub(camera.position).normalize()
      const b = camera.position.dot(ray), c = camera.position.lengthSq() - reach * reach, d = b * b - c
      if (d < 0) return null
      const hit = camera.position.clone().addScaledVector(ray, -b - Math.sqrt(d))
      return [Math.atan2(hit.x, hit.z) / rad, Math.asin(hit.y / reach) / rad]
    }
    const release = () => { if (holding.current) { holding.current = false; hold.current?.(0, 0, false) } }
    const down = (e: PointerEvent) => {
      if (points.size === 0 && hold.current && !(e.buttons & 2)) { const at = under(e, R * 1.016); if (at) holding.current = hold.current(at[0], at[1], true) } else release()
      points.set(e.pointerId, { x: e.clientX, y: e.clientY }); el.setPointerCapture(e.pointerId)
      if (points.size === 1) moved = 0
      if (points.size === 2) { const p = pair(); spread = p.d; turn = p.t; middle = p.y; moved = 99 }
    }
    const move = (e: PointerEvent) => {
      const last = points.get(e.pointerId)
      if (!last) return
      const dx = e.clientX - last.x, dy = e.clientY - last.y
      points.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved += Math.abs(dx) + Math.abs(dy)
      if (moved < 5 || holding.current) return
      held.current = true
      const a = aim.current
      if (points.size === 2) {
        const p = pair()
        zoom(spread / Math.max(1, p.d)); a.facing -= MathUtils.clamp(((p.t - turn + Math.PI * 3) % (Math.PI * 2)) - Math.PI, -.3, .3) / rad
        a.tilt = MathUtils.clamp(a.tilt - (p.y - middle) * .22, 0, 72); spread = p.d; turn = p.t; middle = p.y
      } else if (e.buttons & 2 || e.shiftKey || e.ctrlKey) { a.facing += dx * .3; a.tilt = MathUtils.clamp(a.tilt - dy * .25, 0, 72) } else pan(dx, dy)
    }
    const up = (e: PointerEvent) => {
      const was = points.size
      points.delete(e.pointerId)
      if (holding.current) { release(); return }
      if (e.type !== 'pointerup' || was !== 1 || moved >= 5) return
      const at = under(e, R * 1.008); if (at) tap.current(...at)
    }
    const wheel = (e: WheelEvent) => { e.preventDefault(); zoom(Math.exp(MathUtils.clamp(e.deltaY, -120, 120) * (e.ctrlKey ? .008 : .0014))) }
    const menu = (e: Event) => e.preventDefault()
    el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up)
    el.addEventListener('wheel', wheel, { passive: false }); el.addEventListener('contextmenu', menu)
    return () => {
      el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up)
      el.removeEventListener('wheel', wheel); el.removeEventListener('contextmenu', menu)
    }
  }, [camera, gl])

  useFrame((_, delta) => {
    if (!(camera instanceof PerspectiveCamera)) return
    const goal = { ...aim.current }
    if (drift && !held.current) goal.lon += Math.sin(live.time * .16) * 13
    const at = now.current ??= { ...goal }
    const ease = 1 - Math.exp(-Math.min(delta, .1) * (held.current ? 11 : 2.1))
    const spin = ((goal.lon - at.lon + 540) % 360 + 360) % 360 - 180
    at.lon += spin * ease; at.lat += (goal.lat - at.lat) * ease; at.tilt += (goal.tilt - at.tilt) * ease; at.facing += (goal.facing - at.facing) * ease
    at.distance *= Math.exp(Math.log(goal.distance / at.distance) * ease)
    const { tall, dawn } = latest.current.shot, first = !offset.current
    live.tall = tall || live.tall > FAR_TALL ? live.tall + ((tall ?? FAR_TALL - .1) - live.tall) * (first ? 1 : ease) : MathUtils.clamp(tallAt(at.distance / back), NEAR_TALL, FAR_TALL)
    live.dawn += ((dawn === undefined ? 0 : 1) - live.dawn) * (first ? 1 : ease)
    onGlobe(at.lon - 16 + (16 + (dawn ?? 0)) * live.dawn, 24, 1, live.sun)

    const up = onGlobe(at.lon, at.lat, 1), east = new Vector3(Math.cos(at.lon * rad), 0, -Math.sin(at.lon * rad)), north = up.clone().cross(east)
    const ahead = north.multiplyScalar(Math.cos(at.facing * rad)).addScaledVector(east, Math.sin(at.facing * rad))
    const focus = up.clone().multiplyScalar(R)
    camera.position.copy(focus).addScaledVector(up, at.distance * Math.cos(at.tilt * rad)).addScaledVector(ahead, -at.distance * Math.sin(at.tilt * rad))
    camera.up.copy(ahead).multiplyScalar(Math.cos(at.tilt * rad)).addScaledVector(up, Math.sin(at.tilt * rad))
    camera.lookAt(focus)
    camera.near = Math.max(.05, at.distance * .05); camera.far = 700

    const room = freeRoom(size.width, size.height, beside), [right, below] = latest.current.shot.nudge ?? [0, 0], x = (room.x - .5 + right) * size.width, y = (room.y - .5 + below) * size.height
    const shift = offset.current ??= { x, y }
    shift.x = MathUtils.damp(shift.x, x, 3.5, delta); shift.y = MathUtils.damp(shift.y, y, 3.5, delta)
    camera.setViewOffset(size.width, size.height, -shift.x, -shift.y, size.width, size.height)
    film({ camera, live, view: at, aim: aim.current, delta })
  })
  return null
}
