import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from 'react'
import { MathUtils, PerspectiveCamera, Quaternion, TextureLoader, Vector3, Vector4 } from 'three'
import { freeRoom } from '~/components/experiences/world-kit/FitView'
import { worldPrefersReducedMotion } from '~/lib/world-motion'
import { Airflow } from './Airflow'
import { clamp, eyeOpening, flight, megi, nextWind, smooth, windRadiusFor } from './model'
import { StormRenderer, type StormLook } from './storm'

export type ModeId = 'look' | 'fly' | 'cut' | 'tune'
/** Values that change every frame. The controls write targets, the scene moves toward them. */
export type Live = { flight: number; loop: number; sea: number; wind: number; hours: number }

const files = ['storm', 'relief', 'land', 'near', 'wide'].map(name => `/assets/typhoon-eye/v1/${name}.webp`)
export const cutTall = 3

type View = { target: [number, number, number]; radius: number; yaw: number; pitch: number; sun: [number, number, number]; exposure: number }
const views: Record<Exclude<ModeId, 'fly'>, View> = {
  look: { target: [0, 0, 20], radius: 470, yaw: 0.42, pitch: 0.8, sun: [-0.9, 0.3, -0.3], exposure: 0.92 },
  cut: { target: [0, 13, 8], radius: 112, yaw: 0.22, pitch: 0.4, sun: [-0.75, 0.55, 0.36], exposure: 0.92 },
  tune: { target: [0, 0, 0], radius: 430, yaw: 0.2, pitch: 1.02, sun: [-0.86, 0.38, -0.34], exposure: 0.92 },
}

export function Scene({ mode, live, view, onTick }: { mode: ModeId; live: RefObject<Live>; view: number; onTick: (delta: number) => void }) {
  return (
    <Canvas className="typhoon-canvas" dpr={[1, 1.75]} camera={{ fov: 34, near: 0.05, far: 20000 }} gl={{ antialias: false, alpha: false, powerPreference: 'high-performance' }}>
      <Storm mode={mode} live={live} view={view} onTick={onTick} />
    </Canvas>
  )
}

function Storm({ mode, live, view, onTick }: { mode: ModeId; live: RefObject<Live>; view: number; onTick: (delta: number) => void }) {
  const { gl, camera, size, scene } = useThree()
  const [storm, relief, land, near, wide] = useLoader(TextureLoader, files)
  const light = Math.min(size.width, size.height) < 520
  const renderer = useRef<StormRenderer | null>(null)
  useLayoutEffect(() => {
    const made = new StormRenderer(gl, { storm, relief, land, near, wide }, light)
    renderer.current = made
    return () => { made.dispose(); renderer.current = null }
    // Quality is chosen once; it then follows the frame rate.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gl, storm, relief, land, near, wide])

  const calm = useMemo(() => worldPrefersReducedMotion(), [])
  const drag = useRef({ yaw: 0, pitch: 0, zoom: 1, vyaw: 0, vpitch: 0, held: false, still: 0 })
  const move = useRef({ from: new Vector3(), turn: new Quaternion(), at: 1, shift: { x: 0, y: 0 }, ready: false })
  const look = useRef<StormLook>({ wind: megi.wind, eye: 1, wall: 9.5, tall: 1, cut: 1e5, tint: 0, air: 1, haze: 1, sun: new Vector3(...views.look.sun), sunPower: 3, exposure: 1, rain: 0, glow: 0, sea: megi.sea, seaShow: 0, flash: new Vector4(), speed: 1 })
  const flashIn = useRef(3)

  // A new mode starts from wherever the camera is and glides to its own view.
  useLayoutEffect(() => {
    const now = move.current
    now.from.copy(camera.position); now.turn.copy(camera.quaternion)
    now.at = now.ready ? 0 : 1
    Object.assign(drag.current, { yaw: 0, pitch: 0, zoom: 1, vyaw: 0, vpitch: 0, still: 0 })
  }, [mode, view, camera])

  useEffect(() => {
    const element = gl.domElement
    const fingers = new Map<number, { x: number; y: number }>()
    let spread = 0
    const down = (event: PointerEvent) => { element.setPointerCapture(event.pointerId); fingers.set(event.pointerId, { x: event.clientX, y: event.clientY }); drag.current.held = true; spread = 0 }
    const moveTo = (event: PointerEvent) => {
      const last = fingers.get(event.pointerId)
      if (!last) return
      const dx = event.clientX - last.x, dy = event.clientY - last.y
      fingers.set(event.pointerId, { x: event.clientX, y: event.clientY })
      const now = drag.current
      now.still = 0
      if (fingers.size > 1) {
        const [a, b] = [...fingers.values()]
        const next = Math.hypot(a.x - b.x, a.y - b.y)
        if (spread) now.zoom = clamp(now.zoom * (spread / next), 0.3, 2.2)
        spread = next
        return
      }
      const pace = 3.4 / element.clientHeight
      now.vyaw = -dx * pace; now.vpitch = dy * pace
      now.yaw += now.vyaw; now.pitch += now.vpitch
    }
    const up = (event: PointerEvent) => { fingers.delete(event.pointerId); spread = 0; drag.current.held = fingers.size > 0 }
    const wheel = (event: WheelEvent) => { event.preventDefault(); drag.current.zoom = clamp(drag.current.zoom * Math.exp(clamp(event.deltaY, -120, 120) * 0.0016), 0.3, 2.2) }
    element.addEventListener('pointerdown', down); element.addEventListener('pointermove', moveTo)
    element.addEventListener('pointerup', up); element.addEventListener('pointercancel', up); element.addEventListener('wheel', wheel, { passive: false })
    return () => {
      element.removeEventListener('pointerdown', down); element.removeEventListener('pointermove', moveTo)
      element.removeEventListener('pointerup', up); element.removeEventListener('pointercancel', up); element.removeEventListener('wheel', wheel)
    }
  }, [gl])

  const spots = useMemo(() => ({ want: new Vector3(), turn: new Quaternion(), aim: new Vector3(), sun: new Vector3(), helper: new PerspectiveCamera() }), [])

  useFrame((_, raw) => {
    const engine = renderer.current
    if (!engine || !(camera instanceof PerspectiveCamera)) return
    const delta = Math.min(raw, 0.1)
    const values = live.current, state = look.current, dragged = drag.current, moving = move.current
    onTick(delta)

    /* --- Camera --- */
    if (!dragged.held) {
      dragged.yaw += dragged.vyaw; dragged.pitch += dragged.vpitch
      const slow = Math.exp(-delta * 14)
      dragged.vyaw *= slow; dragged.vpitch *= slow
      dragged.still += delta
    }
    const room = freeRoom(size.width, size.height, mode === 'look')
    const upright = size.width <= 720 || size.width / size.height < 0.9
    camera.fov = MathUtils.damp(camera.fov, mode === 'fly' ? (upright ? 72 : 58) : 34, 2.4, delta)
    const { want, turn, aim, sun, helper } = spots
    const path = flight(values.flight)
    let exposure: number, rain = 0, glow = 0, speed = 1, haze = 1
    if (mode === 'fly') {
      dragged.pitch = clamp(dragged.pitch, -1.2, 1.2)
      const heading = path.heading - dragged.yaw
      const pitch = clamp(MathUtils.degToRad(path.pitch) + dragged.pitch, -1.45, 1.45)
      // Bumps grow in the eyewall and stop at its inner edge.
      const rough = calm ? 0 : smooth(0.5, 0.68, values.flight) * (1 - smooth(0.76, 0.8, values.flight))
      const t = performance.now() / 1000
      const bump = rough * 0.011
      want.set(path.x, path.height - (path.x ** 2 + path.z ** 2) / 12742 , path.z)
      aim.set(Math.sin(heading) * Math.cos(pitch), Math.sin(pitch), Math.cos(heading) * Math.cos(pitch))
      aim.x += Math.sin(t * 17) * bump; aim.y += (Math.sin(t * 23) + Math.sin(t * 9.1)) * bump
      helper.position.set(0, 0, 0); helper.up.set(Math.sin(t * 7) * rough * 0.03, 1, 0); helper.lookAt(aim)
      turn.copy(helper.quaternion)
      const s = values.flight
      sun.set(-0.9, 0.3 + 1.0 * smooth(0.25, 0.72, s), -0.3)
      exposure = MathUtils.lerp(0.92 - 0.14 * smooth(0.04, 0.2, s), 2.5, smooth(0.31, 0.42, s))
      exposure = MathUtils.lerp(exposure, 2.9, smooth(0.6, 0.72, s))
      exposure = MathUtils.lerp(exposure, 1.25, smooth(0.79, 0.82, s))
      rain = smooth(0.42, 0.5, s) * 0.45 + smooth(0.6, 0.68, s) * 0.55
      rain *= 1 - smooth(0.765, 0.79, s)
      glow = 0.14 * smooth(0.77, 0.82, s)
      haze = 1 - 0.78 * smooth(0.34, 0.45, s) + 0.78 * smooth(0.77, 0.81, s)
      speed = MathUtils.lerp(1, 0.3, smooth(0.25, 0.6, s))
    } else {
      const base = views[mode]
      if (mode === 'look' && !calm && dragged.still > 2) dragged.yaw += delta * 0.012
      dragged.pitch = clamp(dragged.pitch, 0.06 - base.pitch, 1.5 - base.pitch)
      const yaw = base.yaw + dragged.yaw, pitch = base.pitch + dragged.pitch
      const half = Math.tan(MathUtils.degToRad(17))
      const tallness = mode === 'cut' ? 0.42 : 0.72
      const distance = Math.max((base.radius * tallness) / (half * room.height), (base.radius * (mode === 'cut' && upright ? 0.74 : 1)) / (half * (size.width / size.height) * room.width)) * dragged.zoom
      aim.set(...base.target)
      want.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(distance).add(aim)
      helper.up.set(0, 1, 0); helper.position.copy(want); helper.lookAt(aim); turn.copy(helper.quaternion)
      sun.set(...base.sun); exposure = base.exposure
      if (mode === 'cut') speed = 0.45
    }
    moving.ready = true
    if (moving.at < 1) moving.at = calm ? 1 : Math.min(1, moving.at + delta / 2.4)
    const ease = moving.at * moving.at * (3 - 2 * moving.at)
    camera.position.lerpVectors(moving.from, want, ease)
    camera.quaternion.slerpQuaternions(moving.turn, turn, ease)
    const free = mode === 'fly' ? { x: 0, y: 0 } : { x: (room.x - 0.5) * size.width, y: (room.y - 0.5) * size.height }
    const first = !moving.shift.x && !moving.shift.y && moving.at >= 1
    moving.shift.x = first ? free.x : MathUtils.damp(moving.shift.x, free.x, 4, delta); moving.shift.y = first ? free.y : MathUtils.damp(moving.shift.y, free.y, 4, delta)
    camera.setViewOffset(size.width, size.height, -moving.shift.x, -moving.shift.y, size.width, size.height)
    camera.updateMatrixWorld()

    /* --- Weather --- */
    if (mode === 'tune') { const hours = delta * 12; values.wind = nextWind(values.wind, values.sea, hours); values.hours += hours } else values.wind = MathUtils.damp(values.wind, megi.wind, 1.6, delta)
    state.wind = values.wind
    state.eye = eyeOpening(values.wind)
    state.wall = 9.5 + (windRadiusFor(values.wind) - megi.windRadius) * 0.8
    const pace = moving.at >= 1 && first ? 100 : 3.2
    state.tall = MathUtils.damp(state.tall, mode === 'cut' ? cutTall : 1, pace, delta)
    // The knife comes in from the front.
    if (mode === 'cut') state.cut = Math.abs(state.cut) < 0.05 ? 0 : MathUtils.damp(Math.min(state.cut, 260), 0, 3, delta)
    else state.cut = state.cut > 900 ? 1e5 : Math.max(state.cut, 4) * Math.exp(delta * 4.2)
    state.tint = MathUtils.damp(state.tint, mode === 'cut' ? 1 : 0, 3, delta)
    state.air = MathUtils.damp(state.air, mode === 'cut' ? 0.16 : mode === 'fly' ? 1 - 0.8 * smooth(0.34, 0.43, values.flight) * (1 - smooth(0.78, 0.81, values.flight)) : 0.8, 3, delta)
    state.sun.lerp(sun.normalize(), 1 - Math.exp(-delta * 2.5)).normalize()
    state.exposure = MathUtils.damp(state.exposure, exposure, mode === 'fly' ? 1.7 : 3, delta)
    state.haze = MathUtils.damp(state.haze, haze, 3, delta)
    state.rain = rain; state.glow = glow; state.speed = speed * (calm ? 0.4 : 1)
    state.sea = mode === 'tune' ? values.sea : megi.sea
    state.seaShow = MathUtils.damp(state.seaShow, mode === 'tune' ? 0.8 : mode === 'cut' ? 0.9 : 0, 3, delta)
    // Lightning in the wall, only for visitors who have not asked for less motion.
    state.flash.w *= Math.exp(-delta * 9)
    flashIn.current -= delta
    if (!calm && flashIn.current < 0) {
      flashIn.current = 1.6 + Math.random() * 3.5
      if (mode === 'fly' && values.flight > 0.44 && values.flight < 0.77) {
        const a = path.heading + (Math.random() - 0.5) * 1.1
        state.flash.set(path.x + Math.sin(a) * 9, 5 + Math.random() * 4, path.z + Math.cos(a) * 9, 1)
      }
    }
    if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__typhoon = { values, state, engine, drag: dragged }
    engine.render(camera, state, delta)
    const clear = gl.autoClear
    gl.autoClear = false
    gl.render(scene, camera)
    gl.autoClear = clear
  }, 1)

  return <Airflow shown={mode === 'cut'} live={live} />
}
