import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { MathUtils, PerspectiveCamera, Quaternion, TextureLoader, Vector2, Vector3, Vector4 } from 'three'
import { freeRoom } from '~/components/experiences/world-kit/FitView'
import { worldPrefersReducedMotion } from '~/lib/world-motion'
import { Airflow } from './Airflow'
import { clamp, eyeOpening, flight, gust, megi, nextWind, senses, smooth, windRadiusFor } from './model'
import { Rain, type Shower } from './Rain'
import type { ShotName, StormSound } from './sound'
import { StormRenderer, type StormLook } from './storm'

export type ModeId = 'look' | 'fly' | 'cut' | 'tune'
/** Values that change every frame. The controls write targets, the scene moves toward them. */
export type Live = { flight: number; loop: number; sea: number; wind: number; hours: number }

const files = ['storm', 'relief', 'land', 'near', 'wide'].map(name => `/assets/typhoon-eye/v1/${name}.webp`)
export const cutTall = 3

type View = { target: [number, number, number]; radius: number; yaw: number; pitch: number; sun: [number, number, number]; exposure: number }
/** Rises from one point to the top and falls to the other. */
const hump = (from: number, top: number, to: number, at: number) => smooth(from, top, at) * (1 - smooth(top, to, at))
const views: Record<Exclude<ModeId, 'fly'>, View> = {
  look: { target: [0, 0, 20], radius: 470, yaw: 0.42, pitch: 0.8, sun: [-0.9, 0.3, -0.3], exposure: 0.92 },
  cut: { target: [0, 13, 8], radius: 112, yaw: 0.22, pitch: 0.4, sun: [-0.75, 0.55, 0.36], exposure: 0.92 },
  tune: { target: [0, 0, 0], radius: 430, yaw: 0.2, pitch: 1.02, sun: [-0.86, 0.38, -0.34], exposure: 0.92 },
}

export function Scene({ mode, live, view, sound, onTick }: { mode: ModeId; live: RefObject<Live>; view: number; sound: RefObject<StormSound | null>; onTick: (delta: number) => void }) {
  // Slow computers get a softer picture instead of a jerky one.
  const [sharp, setSharp] = useState(1.75)
  const soften = useCallback(() => setSharp(now => Math.max(1, now - 0.375)), [])
  return (
    <Canvas className="typhoon-canvas" dpr={[1, sharp]} camera={{ fov: 34, near: 0.05, far: 20000 }} gl={{ antialias: false, alpha: false, powerPreference: 'high-performance' }}>
      <Storm mode={mode} live={live} view={view} sound={sound} onTick={onTick} onSlow={soften} />
    </Canvas>
  )
}

function Storm({ mode, live, view, sound, onTick, onSlow }: { mode: ModeId; live: RefObject<Live>; view: number; sound: RefObject<StormSound | null>; onTick: (delta: number) => void; onSlow: () => void }) {
  const { gl, camera, size, scene } = useThree()
  const [storm, relief, land, near, wide] = useLoader(TextureLoader, files)
  const light = Math.min(size.width, size.height) < 520
  const renderer = useRef<StormRenderer | null>(null)
  useLayoutEffect(() => {
    const made = new StormRenderer(gl, { storm, relief, land, near, wide }, light)
    made.onSlow = onSlow
    renderer.current = made
    return () => { made.dispose(); renderer.current = null }
    // Quality is chosen once; it then follows the frame rate.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gl, storm, relief, land, near, wide])

  const calm = useMemo(() => worldPrefersReducedMotion(), [])
  const drag = useRef({ yaw: 0, pitch: 0, zoom: 1, vyaw: 0, vpitch: 0, held: false, still: 0 })
  const move = useRef({ from: new Vector3(), turn: new Quaternion(), at: 1, shift: { x: 0, y: 0 }, ready: false })
  const look = useRef<StormLook>({ wind: megi.wind, eye: 1, wall: 9.5, tall: 1, cut: 1e5, tint: 0, air: 1, haze: 1, sun: new Vector3(...views.look.sun), sunPower: 3, exposure: 1, glass: 0, mist: 0, spray: 0, near: 0, gale: 50, blow: new Vector2(1, 0), mixed: 0, swell: 1, going: new Vector3(0, 0, 1), glow: 0, sea: megi.sea, seaShow: 0, flash: new Vector4(), speed: 1 })
  const shower = useRef<Shower>({ amount: 0, flow: new Vector3(), light: 1 })
  const bolt = useRef({ next: 3, strokes: [] as Array<{ after: number; power: number }>, gustNext: 4, lastFlight: 0, clock: 0 })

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

  const spots = useMemo(() => ({ want: new Vector3(), turn: new Quaternion(), aim: new Vector3(), sun: new Vector3(), side: new Vector3(), helper: new PerspectiveCamera() }), [])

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
    let exposure: number, glow = 0, speed = 1, haze = 1
    const felt = senses(values.flight)
    bolt.current.clock += delta
    const clock = bolt.current.clock, blowing = gust(clock)
    if (mode === 'fly') {
      dragged.pitch = clamp(dragged.pitch, -1.2, 1.2)
      const heading = path.heading - dragged.yaw
      const pitch = clamp(MathUtils.degToRad(path.pitch) + dragged.pitch, -1.45, 1.45)
      // Bumps grow toward the eyewall and stop at its inner edge.
      const rough = calm ? 0 : felt.rough * (0.55 + 0.9 * blowing)
      const lift = rough * Math.min(0.022, path.height * 0.13) * (Math.sin(clock * 1.7) * 0.6 + Math.sin(clock * 0.83 + 1) * 0.8)
      want.set(path.x, path.height + lift - (path.x ** 2 + path.z ** 2) / 12742, path.z)
      const shake = rough * 0.0055
      const yawed = heading + rough * 0.03 * Math.sin(clock * 0.9 + 2) + shake * Math.sin(clock * 47)
      const pitched = pitch + rough * (0.035 * Math.sin(clock * 1.31) + 0.02 * Math.sin(clock * 2.7 + 1)) + shake * (Math.sin(clock * 61) + 0.6 * Math.sin(clock * 38 + 1))
      aim.set(Math.sin(yawed) * Math.cos(pitched), Math.sin(pitched), Math.cos(yawed) * Math.cos(pitched))
      // The plane leans into its turns: down to the waves, then in toward the wall.
      const bank = calm ? 0 : 0.2 * hump(0.555, 0.59, 0.63, values.flight) - 0.13 * hump(0.63, 0.66, 0.69, values.flight) - 0.26 * hump(0.69, 0.722, 0.76, values.flight)
      const roll = bank + rough * (0.10 * Math.sin(clock * 0.71) + 0.05 * Math.sin(clock * 1.9 + 0.7))
      helper.position.set(0, 0, 0); helper.up.set(0, 1, 0); helper.lookAt(aim); helper.rotateZ(roll)
      turn.copy(helper.quaternion)
      state.going.set(Math.sin(path.heading), 0, Math.cos(path.heading))
      const s = values.flight
      sun.set(-0.9, 0.3 + 1.0 * smooth(0.25, 0.72, s), -0.3)
      exposure = MathUtils.lerp(0.92 - 0.14 * smooth(0.04, 0.18, s), 2.5, smooth(0.28, 0.35, s))
      exposure = MathUtils.lerp(exposure, 2.9, smooth(0.55, 0.7, s))
      exposure = MathUtils.lerp(exposure, 2.2, felt.wall)
      exposure = MathUtils.lerp(exposure, 1.2, smooth(0.797, 0.825, s))
      glow = 0.14 * smooth(0.79, 0.82, s)
      haze = 1 - 0.78 * smooth(0.31, 0.38, s) + 0.78 * smooth(0.79, 0.812, s)
      speed = MathUtils.lerp(MathUtils.lerp(1, 0.3, smooth(0.2, 0.5, s)), 0.05, smooth(0.52, 0.62, s))
      speed = MathUtils.lerp(speed, 0.2, smooth(0.74, 0.82, s))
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
    state.air = MathUtils.damp(state.air, mode === 'cut' ? 0.16 : mode === 'fly' ? 1 - 0.8 * smooth(0.31, 0.37, values.flight) * (1 - smooth(0.79, 0.812, values.flight)) : 0.8, 3, delta)
    state.sun.lerp(sun.normalize(), 1 - Math.exp(-delta * 2.5)).normalize()
    state.exposure = MathUtils.damp(state.exposure, exposure, mode === 'fly' ? 1.7 : 3, delta)
    state.haze = MathUtils.damp(state.haze, haze, 3, delta)
    const flying = mode === 'fly' ? ease : 0
    state.glass = MathUtils.damp(state.glass, flying * felt.glass, 2.2, delta)
    state.mist = flying * felt.mist * (0.75 + 0.25 * blowing)
    state.spray = flying * felt.spray * (0.6 + 0.8 * blowing)
    state.near = flying * (1 - smooth(3, 4.4, path.height))
    // Waves run with the wind; inside the eye swell arrives from every side.
    const around = Math.hypot(path.x, path.z) || 1, inward = 0.36
    state.blow.set((path.z - path.x * inward) / around, (-path.x - path.z * inward) / around)
    state.mixed = 1 - smooth(9, 21, path.radius)
    state.gale = Math.max(12, felt.wind, 44 * state.mixed)
    state.swell = 1 - 0.3 * felt.inEye
    const drops = shower.current
    drops.amount = flying * felt.rain * (calm ? 0.3 : 0.65 + 0.35 * blowing)
    drops.flow.set(state.blow.x, 0, state.blow.y).multiplyScalar(felt.wind * (0.7 + 0.5 * blowing)).addScaledVector(state.going, -90)
    drops.flow.y = -9
    drops.light = 0.62 + 1.4 * state.flash.w
    state.glow = glow; state.speed = speed * (calm ? 0.4 : 1)
    state.sea = mode === 'tune' ? values.sea : megi.sea
    state.seaShow = MathUtils.damp(state.seaShow, mode === 'tune' ? 0.8 : mode === 'cut' ? 0.9 : 0, 3, delta)
    /* --- Lightning and sound --- */
    const sky = bolt.current, player = sound.current
    const right = spots.side.set(1, 0, 0).applyQuaternion(camera.quaternion)
    const stormy = flying * smooth(0.36, 0.5, values.flight) * (1 - felt.inEye)
    state.flash.w *= Math.exp(-delta * 13)
    sky.next -= delta
    for (const stroke of sky.strokes) { stroke.after -= delta; if (stroke.after <= 0) state.flash.w = Math.max(state.flash.w, stroke.power) }
    sky.strokes = sky.strokes.filter(stroke => stroke.after > 0)
    if (sky.next < 0) {
      sky.next = MathUtils.lerp(7, 3.4, felt.wall) + Math.random() * 5
      if (stormy > 0.3) {
        const angle = path.heading + (Math.random() - 0.5) * 1.5, away = 0.7 + Math.random() ** 2 * 3.6
        state.flash.set(path.x + Math.sin(angle) * away * 1.6, 0.9 + Math.random() * 1.6, path.z + Math.cos(angle) * away * 1.6, state.flash.w)
        // One discharge flickers several times. Visitors who asked for less motion only hear it.
        if (!calm) sky.strokes = [0, 0.06 + Math.random() * 0.05, 0.17 + Math.random() * 0.1, 0.36 + Math.random() * 0.2].slice(0, 2 + Math.floor(Math.random() * 3)).map((after, i) => ({ after, power: i === 0 ? 1 : 0.45 + Math.random() * 0.5 }))
        const from = Math.sin(angle) * right.x + Math.cos(angle) * right.z
        const near = away < 1.6
        // Thunder covers a kilometre in three seconds.
        player?.shot(near ? 'thunder1' : (Math.random() < 0.5 ? 'thunder2' : 'thunder3') as ShotName, near ? 0.95 : 0.7, away / 0.34, from, clamp((away - 0.7) / 5))
      }
    }
    sky.gustNext -= delta
    if (sky.gustNext < 0 && stormy > 0.3 && blowing > 0.68) { sky.gustNext = 5 + Math.random() * 5; player?.shot('gust', 0.35 + 0.4 * felt.rough, 0, Math.random() * 1.6 - 0.8) }
    if (mode === 'fly' && sky.lastFlight < 0.787 && values.flight >= 0.787 && values.flight - sky.lastFlight < 0.02) player?.shot('burst', 0.9)
    sky.lastFlight = values.flight
    const howl = 0.72 + 0.42 * blowing
    if (mode === 'fly') {
      const dry = 1 - smooth(0.29, 0.35, values.flight), closing = smooth(0.5, 0.75, values.flight), eye = felt.inEye
      const toWall = (path.x * right.x + path.z * right.z) / around
      player?.update({
        high: dry * (0.42 + 0.4 * smooth(0.08, 0.27, values.flight)),
        band: smooth(0.28, 0.36, values.flight) * (1 - 0.7 * felt.wall) * (1 - eye) * (0.68 + 0.17 * closing) * howl,
        wall: (0.75 * closing * (0.35 + 0.65 * felt.wall)) * howl * (1 - eye) + 0.24 * eye * (1 - 0.35 * smooth(0.82, 1, values.flight)),
        rain: felt.rain * 0.75 * (0.8 + 0.3 * blowing),
        sea: felt.low * 0.8 * (1 - 0.8 * eye),
        eye: eye * 0.72,
      }, 0.72 * eye, toWall)
    } else if (mode === 'tune') player?.update({ high: 0.22, band: 0.42 * smooth(12, 50, values.wind) * howl, wall: 0.42 * smooth(45, 85, values.wind) * howl, rain: 0, sea: 0, eye: 0 }, 0.45, 0)
    else player?.update({ high: mode === 'cut' ? 0.22 : 0.4, band: mode === 'cut' ? 0.16 * howl : 0, wall: 0, rain: 0, sea: 0, eye: 0 }, 0.5, 0)
    if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__typhoon = { values, state, engine, drag: dragged, sound: sound.current }
    // Films of this world are recorded with their own camera moves. Nothing defines this for visitors.
    const film = (window as unknown as { __film?: (now: object) => void }).__film
    film?.({ camera, scene, state, values, drops, engine, delta })
    engine.render(camera, state, delta)
    const clear = gl.autoClear
    gl.autoClear = false
    gl.render(scene, camera)
    gl.autoClear = clear
  }, 1)

  return <><Airflow shown={mode === 'cut'} live={live} /><Rain shower={shower} few={light} /></>
}
