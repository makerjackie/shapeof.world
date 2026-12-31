import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { MathUtils, Matrix4, PerspectiveCamera, Vector2, Vector3, Vector4 } from 'three'
import { useFine } from '~/components/experiences/world-kit/fine'
import { freeRoom } from '~/components/experiences/world-kit/FitView'
import { useWorldReducedMotion } from '~/lib/world-motion'
import { Airflow } from './Airflow'
import { Globe } from './globe'
import { approach, coasting, diveCamera, navigate, type Orbit } from './orbit'
import { between, clamp, cloudVeil, cutView, eyeOpening, eyePitch, eyeStart, eyeStops, eyeSun, flight, gust, heatLoop, mapHeight, megi, nextWind, parcelTurn, plates, senses, smooth, windAt, windMap, windRadiusFor, type PlateId, type Probe } from './model'
import { Plates } from './plates'
import { Rain, type Shower } from './Rain'
import type { ShotName, StormSound } from './sound'
import { Stage, type Showing } from './stage'
import { StormRenderer, type StormLook } from './storm'
import { WindTrails } from './WindMap'

export type ModeId = 'globe' | 'look' | 'fly' | 'wind' | 'cut' | 'tune'
/** Values that change every frame. The controls write targets, the scene moves toward them. `wait` holds the flight while the next picture loads. */
export type Live = { mode: ModeId; orbit: Orbit; ambient: boolean; close: boolean; sky: boolean; flight: number; loop: number; sea: number; wind: number; hours: number; probe: Probe; playing: boolean; seek: number; wait: boolean }

type Kit = { plates: Plates; stage: Stage; storm: StormRenderer | null; globe: Globe | null }

/** Lightning on the way through the eyewall: when, how far to the side (radians) and how far away (km). */
const strikes = [[0.7475, -0.34, 1.9], [0.7615, 0.30, 1.35], [0.7735, 0.10, 1.25]] as const
/** Rises from one point to the top and falls to the other. */
const hump = (from: number, top: number, to: number, at: number) => smooth(from, top, at) * (1 - smooth(top, to, at))
/** Where a view stands relative to what it looks at. */
const standing = (id: PlateId, target: [number, number, number]) => {
  const [x, y, z] = plates[id].at.map((value, i) => value - target[i])
  return { target, distance: Math.hypot(x, y, z), yaw: Math.atan2(x, z), pitch: Math.atan2(y, Math.hypot(x, z)) }
}
const views = {
  detail: { target: [0, 11, 0] as [number, number, number], distance: 171, yaw: 0.76, pitch: 1.06 },
  cut: standing('cut', [0, 6.5, 0]),
  tune: { target: [0, 12, 0] as [number, number, number], distance: 1160, yaw: 0.2, pitch: 1.06 },
}
/** How far each view may be turned before the picture runs out: sideways, down, up, nearer, farther. */
const reach = { look: [Infinity, 0.33, 1.13, 0.15, 3.3], cut: [0.11, 0.062, 0.074, 0.55, 1.08], tune: [Infinity, 0.98, 0.5, 0.17, 2.1] } as const

export function Scene({ mode, live, view, sound, onAtlas, onTick }: { mode: ModeId; live: RefObject<Live>; view: number; sound: RefObject<StormSound | null>; onAtlas: (observed: boolean) => void; onTick: (delta: number) => void }) {
  // Slow computers get a softer picture instead of a jerky one.
  const [sharp, setSharp] = useState(() => typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches ? 2 : 1.5)
  const [dpr, watch, finer] = useFine([1, sharp], 0.36, true)
  const soften = useCallback(() => { if (!finer) setSharp(now => Math.max(1, now - 0.25)) }, [finer])
  return (
    <Canvas className="typhoon-canvas" dpr={dpr} camera={{ fov: 34, near: 0.05, far: 20000 }} gl={{ antialias: false, alpha: false, powerPreference: 'high-performance' }}>
      {watch}
      <Storm mode={mode} live={live} view={view} sound={sound} onAtlas={onAtlas} onTick={onTick} onSlow={soften} />
    </Canvas>
  )
}

function Storm({ mode, live, view, sound, onAtlas, onTick, onSlow }: { mode: ModeId; live: RefObject<Live>; view: number; sound: RefObject<StormSound | null>; onAtlas: (observed: boolean) => void; onTick: (delta: number) => void; onSlow: () => void }) {
  const { gl, camera, size, scene } = useThree()
  const light = Math.min(size.width, size.height) < 520 || navigator.hardwareConcurrency <= 4
  const kit = useRef<Kit | null>(null)
  useLayoutEffect(() => {
    const made: Kit = { plates: new Plates(gl, light), stage: new Stage(gl), storm: null, globe: null }
    kit.current = made
    return () => { made.plates.dispose(); made.stage.dispose(); made.storm?.dispose(); made.globe?.dispose(); kit.current = null }
    // Quality is chosen once; it then follows the frame rate.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gl])
  const calm = useWorldReducedMotion()
  const drag = useRef({ yaw: 0, pitch: 0, zoom: 1, vyaw: 0, vpitch: 0, held: false, touched: false })
  const move = useRef({ ready: false, seek: 0, mode, still: 0, sweep: 0, clock: 0, wallTime: 0, version: 0, reference: 0, observed: false, volume: false, sink: false, width: 0, height: 0 })
  const look = useRef<StormLook>({ wind: megi.wind, wall: 9.5, eye: 1, tall: 1, cut: 1e5, tint: 0, cirrus: 1, glow: 0, sea: megi.sea, seaShow: 0, map: 0, air: 1, haze: 1, sun: new Vector3(...eyeSun), sunPower: 3, exposure: 0.8, glass: 0, mist: 0, spray: 0, deep: 0, near: 0, gale: 50, blow: new Vector2(1, 0), mixed: 0, swell: 1, going: new Vector3(0, 0, 1), flash: new Vector4(0, 0, 0, 0), speed: 1 })
  const shower = useRef<Shower>({ amount: 0, long: 1, flow: new Vector3(), light: 1, still: false })
  const bolt = useRef({ next: 1.9, gustNext: 4, lastFlight: 0, clock: 0 })
  const showing = useRef<Showing>({ first: null, second: null, depth: null, mix: 0, live: null, liveMix: 0, white: 0, fog: new Vector3(), ahead: new Vector2(0.5, 0.5), sun: new Vector3(), time: 0, aspect: 1, scale: 1 })

  // Another way of looking, or back to the start: dissolve over from the last picture.
  useLayoutEffect(() => {
    const prior = move.current.mode
    const following = (prior === 'globe' && mode === 'look') || (prior === 'look' && mode === 'globe' && !drag.current.touched)
    if (!following || calm) kit.current?.stage.jump()
    Object.assign(drag.current, { yaw: 0, pitch: 0, zoom: 1, vyaw: 0, vpitch: 0, touched: false })
    move.current.still = 0
  }, [mode, view, calm])

  useEffect(() => {
    if (mode === 'wind') return
    const element = gl.domElement
    if (mode === 'globe') return navigate(element, live.current.orbit, calm)
    const fingers = new Map<number, { x: number; y: number }>()
    let spread = 0
    const down = (event: PointerEvent) => { element.setPointerCapture(event.pointerId); fingers.set(event.pointerId, { x: event.clientX, y: event.clientY }); Object.assign(drag.current, { held: true, touched: true }); spread = 0 }
    const moveTo = (event: PointerEvent) => {
      const last = fingers.get(event.pointerId)
      if (!last) return
      const dx = event.clientX - last.x, dy = event.clientY - last.y
      fingers.set(event.pointerId, { x: event.clientX, y: event.clientY })
      const now = drag.current
      if (fingers.size > 1) {
        const [a, b] = [...fingers.values()]
        const next = Math.hypot(a.x - b.x, a.y - b.y)
        if (spread) now.zoom *= spread / next
        spread = next
        return
      }
      const pace = (mode === 'fly' ? 1.7 : 1.1) / element.clientHeight
      now.vyaw = -dx * pace; now.vpitch = dy * pace
      now.yaw += now.vyaw; now.pitch += now.vpitch
    }
    const up = (event: PointerEvent) => { fingers.delete(event.pointerId); spread = 0; drag.current.held = fingers.size > 0 }
    const wheel = (event: WheelEvent) => {
      event.preventDefault()
      if (mode === 'look' && coasting(live.current.orbit, event)) return
      drag.current.zoom *= Math.exp(clamp(event.deltaY, -120, 120) * 0.0016)
    }
    element.addEventListener('pointerdown', down); element.addEventListener('pointermove', moveTo)
    element.addEventListener('pointerup', up); element.addEventListener('pointercancel', up); element.addEventListener('wheel', wheel, { passive: false })
    return () => {
      element.removeEventListener('pointerdown', down); element.removeEventListener('pointermove', moveTo)
      element.removeEventListener('pointerup', up); element.removeEventListener('pointercancel', up); element.removeEventListener('wheel', wheel)
    }
  }, [gl, mode, live, calm])

  const spots = useMemo(() => ({ want: new Vector3(), aim: new Vector3(), side: new Vector3(), sun: new Vector3(), helper: new PerspectiveCamera(), size: new Vector2(), view: new Matrix4(), last: new Matrix4() }), [])

  useFrame((_, raw) => {
    const made = kit.current
    if (!made || live.current.mode !== mode || !(camera instanceof PerspectiveCamera)) return
    const delta = Math.min(raw, 0.1)
    const values = live.current, state = look.current, dragged = drag.current, moving = move.current
    onTick(delta)
    if (calm && values.mode !== mode) return
    const s = values.flight
    const direct = !moving.ready || moving.seek !== values.seek || moving.mode !== mode || calm
    const jumped = moving.ready && moving.seek !== values.seek
    moving.ready = true; moving.mode = mode
    const stopped = !values.playing
    // Seeking stops the traveller; pausing explicitly also stops the weather.
    const alive = values.ambient
    const elapsed = stopped ? 0 : delta
    const weatherTime = alive ? delta * (calm ? 0.3 : 1) : 0
    moving.clock += weatherTime
    if (mode !== 'fly' || s < eyeStart) moving.wallTime = 0
    else moving.wallTime += weatherTime
    if (mode === 'cut') {
      const descending = values.loop >= 0.82
      if (moving.sink !== descending && !calm) made.stage.jump()
      moving.sink = descending
    }
    if (jumped) {
      moving.seek = values.seek
      made.stage.jump(); made.storm?.forget()
      state.flash.w = 0; bolt.current.next = 1.9; bolt.current.gustNext = 2.4
      Object.assign(dragged, { yaw: 0, pitch: 0, zoom: 1, vyaw: 0, vpitch: 0, touched: false })
      moving.still = 0
    }

    /* --- Camera --- */
    if (!dragged.held) {
      dragged.yaw += dragged.vyaw; dragged.pitch += dragged.vpitch
      const slow = Math.exp(-delta * 9)
      dragged.vyaw *= slow; dragged.vpitch *= slow
    }
    const map = windMap(size.width, size.height)
    const upright = size.width / size.height < 0.9
    const sideways = !upright && size.height <= 510
    // In landscape even the narrow phones use the kit's side-by-side layout.
    const orbital = mode === 'globe'
    const overview = orbital || mode === 'look'
    // Keep the hemisphere ready for an immediate return. Release it
    // before the visitor opens the close view or the large panoramas.
    if (made.globe && (!overview || (mode === 'look' && values.close))) {
      made.globe.dispose()
      made.globe = null
    }
    const trip = values.orbit
    const room = freeRoom(sideways ? Math.max(721, size.width) : size.width, size.height, overview)
    const { want, aim, helper } = spots
    const path = flight(s), felt = senses(s)
    bolt.current.clock += elapsed
    // A held flight position keeps the camera still, even as the rain blows by.
    const clock = bolt.current.clock, blowing = gust(moving.clock)
    let shiftX = 0, shiftY = 0, lens: number
    if (orbital) {
      const pose = diveCamera(trip, helper, size.width, size.height, room)
      want.copy(helper.position)
      lens = pose.fov; shiftX = pose.shiftX; shiftY = pose.shiftY
    } else if (mode === 'fly') {
      const inside = smooth(0.8, 0.9, s)
      const [near, wide, sky] = upright ? [60, 74, 84] : [46, 58, 72]
      dragged.zoom = clamp(dragged.zoom, 0.55, 1.16)
      lens = MathUtils.lerp(MathUtils.lerp(near, wide, smooth(0, 0.2, s)), sky, inside) * dragged.zoom
      // Space is a full globe, so a look out of the side window cannot leave the view.
      const base = MathUtils.degToRad(eyePitch(s, path.pitch, values.sky))
      dragged.pitch = clamp(dragged.pitch, -1.50 - base, 1.50 - base)
      const heading = path.heading - dragged.yaw, pitch = base + dragged.pitch
      // Bumps grow toward the eyewall and stop at its inner edge.
      const rough = calm ? 0 : felt.rough * (0.55 + 0.9 * gust(clock))
      const lift = rough * Math.min(0.022, path.height * 0.13) * (Math.sin(clock * 1.7) * 0.6 + Math.sin(clock * 0.83 + 1) * 0.8)
      want.set(path.x, path.height + lift - (path.x ** 2 + path.z ** 2) / 12742, path.z)
      const shake = rough * 0.0055
      const yawed = heading + rough * 0.03 * Math.sin(clock * 0.9 + 2) + shake * Math.sin(clock * 47)
      const pitched = pitch + rough * (0.035 * Math.sin(clock * 1.31) + 0.02 * Math.sin(clock * 2.7 + 1)) + shake * (Math.sin(clock * 61) + 0.6 * Math.sin(clock * 38 + 1))
      aim.set(Math.sin(yawed) * Math.cos(pitched), Math.sin(pitched), Math.cos(yawed) * Math.cos(pitched)).add(want)
      // The plane leans into its turns: down to the waves, then in toward the wall.
      const bank = calm ? 0 : 0.2 * hump(0.555, 0.59, 0.63, s) - 0.13 * hump(0.63, 0.66, 0.69, s) - 0.26 * hump(0.69, 0.722, 0.76, s)
      const roll = bank + rough * (0.10 * Math.sin(clock * 0.71) + 0.05 * Math.sin(clock * 1.9 + 0.7))
      helper.up.set(0, 1, 0); helper.position.copy(want); helper.lookAt(aim); helper.rotateZ(roll)
    } else if (mode === 'wind') {
      lens = 34
      want.set(0, size.height / (2 * Math.tan(MathUtils.degToRad(17)) * map.scale) + mapHeight, 0)
      helper.up.set(0, 0, -1); helper.position.copy(want); helper.lookAt(aim.set(0, 0, 0))
      shiftX = map.centreX - size.width / 2; shiftY = map.centreY - size.height / 2
    } else {
      const detail = mode === 'look' && values.close
      const base = detail ? views.detail : mode === 'look' ? approach(upright) : views[mode], [side, low, high, close, far] = reach[mode]
      dragged.yaw = clamp(dragged.yaw, -side, side); dragged.pitch = clamp(dragged.pitch, -low, high); dragged.zoom = clamp(dragged.zoom, close, far)
      lens = mode === 'cut' ? (upright ? 66 : 38) * dragged.zoom : 34
      const distance = mode === 'cut' ? base.distance : Math.max(75, (detail && upright ? 205 : base.distance) * dragged.zoom)
      const yaw = base.yaw + dragged.yaw, pitch = Math.min(1.54, base.pitch + dragged.pitch)
      aim.set(...base.target)
      want.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(distance).add(aim)
      if (mode === 'cut') {
        const offset = upright ? 0 : sideways ? 0.1 : 0.06
        const aspect = size.width / size.height
        // Leave the top and bottom intact even at the furthest pinch.
        lens = Math.min(lens, 70, MathUtils.radToDeg(2 * Math.atan(2.12 / aspect)))
        const follow = cutView(values.loop, aspect, lens, offset, want.x, want.y, want.z)
        aim.set(Math.sin(follow.yaw), Math.tan(follow.pitch), -Math.cos(follow.yaw)).add(want)
        shiftX = size.width * offset
      } else {
        shiftX = (room.x - 0.5) * size.width
        shiftY = (room.y - 0.5) * size.height
      }
      helper.up.set(0, 1, 0); helper.position.copy(want); helper.lookAt(aim)
    }
    camera.position.copy(want); camera.quaternion.copy(helper.quaternion)
    camera.fov = lens
    camera.setViewOffset(size.width, size.height, -shiftX, -shiftY, size.width, size.height)
    camera.updateMatrixWorld()
    if (orbital) trip.project?.(camera, size.width, size.height, delta)

    /* --- Weather, only where it is drawn live --- */
    if (mode === 'tune') {
      const hours = elapsed * 12
      values.wind = nextWind(values.wind, values.sea, hours)
      values.hours += hours
    } else values.wind = megi.wind
    const flying = mode === 'fly' ? 1 : 0
    const adjust = (from: number, to: number, rate = 3) => direct ? to : MathUtils.damp(from, to, rate, delta)
    state.wind = values.wind
    state.eye = eyeOpening(values.wind)
    state.wall = 9.5 + (windRadiusFor(values.wind) - megi.windRadius) * 0.8
    state.map = mode === 'wind' ? 1 : 0
    state.seaShow = mode === 'tune' ? 0.65 : 0
    state.sea = values.sea
    state.sunPower = overview ? 3.45 : 3
    state.cirrus = mode === 'wind' ? 0.38 : mode === 'fly' ? 0.98 : 0.70
    if (mode === 'fly') {
      let exposure = MathUtils.lerp(0.92 - 0.14 * smooth(0.04, 0.18, s), 2.5, smooth(0.28, 0.35, s))
      exposure = MathUtils.lerp(exposure, 2.9, smooth(0.55, 0.7, s))
      exposure = MathUtils.lerp(exposure, 2.4, felt.wall)
      state.air = adjust(state.air, 1 - 0.8 * smooth(0.31, 0.37, s) * (1 - smooth(0.79, 0.812, s)))
      state.sun.set(-0.9, 0.3 + 0.70 * smooth(0.25, 0.72, s), -0.3).normalize()
      state.exposure = adjust(state.exposure, exposure, 3.2)
      state.haze = adjust(state.haze, 1 - 0.78 * smooth(0.31, 0.38, s))
    } else {
      state.air = 0.83
      state.haze = 1
      if (mode === 'look' && values.close) state.sun.set(-0.69, 0.22, -0.68)
      else if (overview) {
        state.sun.set(-0.36, 0.124, -0.91)
        if (orbital) state.sun.lerp(spots.sun.set(-0.59, 0.73, -0.345), 1 - smooth(0.37, 0.955, trip.at))
      } else if (mode === 'wind') state.sun.set(-0.85, 0.33, -0.47)
      else state.sun.set(0.51, 0.165, -0.88)
      state.sun.normalize()
      state.exposure = mode === 'wind' ? 0.78 : overview ? 0.87 : 0.91
    }
    state.glass = adjust(state.glass, flying * felt.glass, 2.2)
    state.mist = flying * felt.mist * (0.75 + 0.25 * blowing)
    state.spray = flying * felt.spray * (0.6 + 0.8 * blowing)
    state.deep = flying * felt.deep
    state.near = flying * (1 - smooth(3, 4.4, path.height))
    // Waves run with the wind.
    const around = Math.hypot(path.x, path.z) || 1, inward = 0.36
    state.blow.set((path.z - path.x * inward) / around, (-path.x - path.z * inward) / around)
    state.mixed = 1 - smooth(9, 21, path.radius)
    state.gale = Math.max(12, felt.wind, 44 * state.mixed)
    state.swell = 1 - 0.3 * felt.inEye
    state.going.set(Math.sin(path.heading), 0, Math.cos(path.heading))
    const throughCloud = MathUtils.lerp(1, 0.3, smooth(0.2, 0.5, s))
    state.speed = (flying ? MathUtils.lerp(throughCloud, 0.05, smooth(0.52, 0.62, s)) : mode === 'wind' ? 0.52 : 1) * (calm ? 0.4 : 1)
    const drops = shower.current
    drops.still = !alive
    drops.amount = flying * felt.rain * (calm ? 0.3 : 0.65 + 0.35 * blowing)
    drops.flow.set(state.blow.x, 0, state.blow.y).multiplyScalar(felt.wind * (0.7 + 0.5 * blowing)).addScaledVector(state.going, -90)
    drops.flow.y = -9
    drops.light = 0.78 + 0.35 * felt.wall + 0.55 * state.flash.w
    drops.long = 1 + 1.1 * felt.wall

    /* --- Lightning and sound --- */
    const sky = bolt.current, player = sound.current
    const right = spots.side.set(1, 0, 0).applyQuaternion(camera.quaternion)
    const stormy = flying * smooth(0.36, 0.5, s) * (1 - felt.inEye)
    state.flash.w *= Math.exp(-weatherTime * 9)
    if (state.flash.w < 0.01 || stormy < 0.1) state.flash.w = 0
    if (stormy > 0.3) sky.next -= weatherTime
    // On the way through the wall the lightning comes on cue. Whoever stops there gets the rest at random.
    const cue = !jumped && !stopped && s > sky.lastFlight && s - sky.lastFlight < 0.01 ? strikes.find(([at]) => sky.lastFlight < at && s >= at) : undefined
    if (sky.next < 0 || cue) {
      sky.next = MathUtils.lerp(6.2, 3.4, felt.wall) + Math.random() * 2.8
      if (stormy > 0.3) {
        const angle = path.heading + (cue ? cue[1] * (upright ? 0.45 : 1) : (Math.random() - 0.5) * (upright ? 0.6 : 1.18)), away = cue ? cue[2] : 1.25 + Math.random() ** 2 * 2.36
        // One local discharge and a fading glow, with the sound delayed by range.
        if (!calm) state.flash.set(path.x + Math.sin(angle) * away, 0.85 + Math.random() * 0.8, path.z + Math.cos(angle) * away, 1)
        const from = Math.sin(angle) * right.x + Math.cos(angle) * right.z
        const near = away < 1.6
        // Thunder covers a kilometre in three seconds.
        player?.shot(near ? 'thunder1' : (Math.random() < 0.5 ? 'thunder2' : 'thunder3') as ShotName, near ? 0.95 : 0.7, away / 0.34, from, clamp((away - 0.7) / 5))
      }
    }
    sky.gustNext -= weatherTime
    if (alive && sky.gustNext < 0 && stormy > 0.3 && blowing > 0.68) { sky.gustNext = 5 + Math.random() * 5; player?.shot('gust', 0.35 + 0.4 * felt.rough, 0, Math.random() * 1.6 - 0.8) }
    if (!jumped && !stopped && mode === 'fly' && sky.lastFlight < 0.787 && s >= 0.787 && s - sky.lastFlight < 0.02) player?.shot('burst', 0.9)
    sky.lastFlight = s
    const howl = 0.92 + 0.08 * blowing
    if (mode === 'fly') {
      const dry = 1 - smooth(0.29, 0.35, s), closing = smooth(0.5, 0.75, s), eye = felt.inEye
      const toWall = (path.x * right.x + path.z * right.z) / around
      player?.update({
        high: dry * 0.82 * smooth(0.08, 0.27, s),
        band: smooth(0.28, 0.36, s) * (1 - 0.7 * felt.wall) * (1 - eye) * (0.68 + 0.17 * closing) * howl,
        wall: (0.75 * closing * (0.35 + 0.65 * felt.wall)) * howl * (1 - eye) + 0.24 * eye * (1 - 0.35 * smooth(0.82, 1, s)),
        rain: felt.rain * 0.75 * (0.92 + 0.08 * blowing),
        sea: felt.low * 0.8 * (1 - 0.8 * eye),
        eye: eye * 0.72,
      }, 0.72 * eye, toWall, Math.min(1, felt.wind / megi.wind))
    } else if (mode === 'wind') {
      player?.probe(values.probe.radius, values.probe.angle)
    } else if (mode === 'cut') {
      // Listen from the moving parcel. Spray gives way to rain in the wall,
      // then the distant gale falls behind as the air reaches the top.
      const air = heatLoop(values.loop), flow = windAt(air.radius) / megi.wind
      const high = smooth(4, 13, air.height), sinking = air.stage === 'sink' ? 1 : 0
      const ocean = 1 - smooth(0.8, 5.5, air.height), wet = (1 - high) * (1 - sinking)
      const roar = wet * flow * howl
      player?.update({
        high: 0.15 + 0.4 * high, band: roar * 0.43, wall: roar * flow * 0.74,
        rain: wet * flow * 0.36, sea: ocean * (0.26 + flow * 0.47), eye: sinking * 0.7,
      }, 0.11 + 0.5 * high + 0.22 * sinking, -Math.cos(parcelTurn(values.loop)))
    } else if (mode === 'tune') {
      const growing = smooth(12, 62, values.wind)
      player?.update({
        high: 0.16, band: 0.41 * growing * howl, wall: 0.54 * smooth(42, 85, values.wind) * howl,
        rain: growing * 0.22, sea: 0.12 + 0.10 * growing, eye: 0,
      }, 0.45, 0)
    } else {
      const near = !orbital && values.close ? 1 : 0
      const gain = orbital ? smooth(0.18, 0.95, trip.at) : 1
      player?.update({ high: 0.35 * gain, band: 0.12 * gain + near * 0.16, wall: near * 0.20 * howl, rain: 0, sea: 0, eye: near * 0.12 }, 0.62, 0)
    }

    // Films of this world are recorded with their own camera moves. Nothing defines this for visitors.
    const film = (window as unknown as { __film?: (now: object) => void }).__film
    film?.({ camera, scene, state, values, drops, engine: made.storm, plates: made.plates, stage: made.stage, showing: showing.current, delta })
    if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__typhoon = { values, state, kit: made, drag: dragged, sound: sound.current, moving, showing: showing.current }

    /* --- Which pictures to show --- */
    const { plates: stills, stage } = made, picture = showing.current
    const inEye = mode === 'fly' && s >= eyeStart
    const [first, second, mix] = inEye ? between(eyeStops, s) : ['cut' as const, null, 0] as const
    fetchAhead(stills, mode, s)
    const layered = mode === 'cut' || inEye
    const waiting = layered && (!stills.ready(first) || (second && !stills.ready(second)))
    const fallback = waiting && (stills.overdue(first) || (second && stills.overdue(second)))
    // First present the small hemisphere. Creating the volume also bakes
    // its noise atlas, so give the browser time to paint before doing it.
    const globe = orbital ? (made.globe ??= new Globe(gl)) : null
    const blend = orbital ? smooth(0.485, 0.842, trip.at) : 1
    const volume = blend > 0 && (!layered || Boolean(fallback))
    if (moving.volume !== volume) {
      if (layered && (mode === 'cut' || s > 0.815)) stage.jump()
      moving.volume = volume
      made.storm?.forget()
    }
    if (volume || (globe && globe.frames >= 2)) {
      const storm = made.storm ??= new StormRenderer(gl, light)
      globe?.prime(storm)
      // Only the storm's centre is visible on the gauge. Distant cloud
      // and the continents must never hold up the first reading.
      storm.requestMaps(mode !== 'wind' || size.width / size.height > 4)
      if (moving.reference !== storm.revision) {
        moving.reference = storm.revision
        moving.still = 0
        if (!orbital && storm.observed && !moving.observed && !calm) stage.jump()
      }
    }
    // A slow texture link must never strand a visitor at the eyewall.
    if (fallback) {
      state.air = mode === 'cut' ? 0.19 : 0.66
      state.haze = 1
      state.near = 0
      state.exposure = 1.1
      state.sun.set(...eyeSun)
    }
    state.cut = mode === 'cut' ? 0 : 1e5
    const ready = globe && blend < 1 ? globe.ready : volume ? Boolean(made.storm) : !waiting
    values.wait = (mode === 'cut' || mode === 'fly') && !ready

    // A paused picture is left alone once everything has settled.
    gl.getDrawingBufferSize(spots.size)
    spots.view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    // A DPR change clears the WebGL drawing buffer without changing the
    // camera matrix. Redraw even a paused view at the new physical size.
    if (moving.version !== stills.revision || moving.width !== spots.size.x || moving.height !== spots.size.y) {
      moving.version = stills.revision; moving.width = spots.size.x; moving.height = spots.size.y; moving.still = 0
    }
    const sameView = spots.view.equals(spots.last)
    const survey = mode === 'tune' ? 'tune' : mode === 'look' && values.close ? 'detail' : overview ? 'look' : null
    const sharpening = blend < 1 && globe?.sharpening
    moving.still = ready && !alive && !sharpening && sameView && !stage.changing && !stills.busy ? moving.still + 1 : 0
    // Leave a little slack between wheel ticks. At the landing, let
    // the original full-size temporal samples settle before handoff.
    moving.sweep = orbital && !sameView ? 0.13 : Math.max(0, moving.sweep - delta)
    spots.last.copy(spots.view)
    // A GPU fence can defer a sample. Finish the paused volume even
    // when forty animation callbacks arrived before its last phase.
    if (moving.still > 40 && !(survey && volume && !made.storm?.settled)) return

    if (made.storm) made.storm.onSlow = onSlow
    // One hidden draw compiles the close passes before the descent.
    const warm = globe && !volume && made.storm?.observed && !made.storm.mapped
    const sweeping = orbital && trip.at < 0.90 && (!volume || moving.sweep > 0)
    const drewStorm = (volume || warm) && made.storm?.render(camera, state, delta, !alive, sweeping, survey)
    if (globe && !volume && !warm && alive) made.storm?.drift(delta)
    // When both GPU frames are in flight, let the queue drain instead
    // of re-compositing the old storm. A paused volume can still take
    // a finer globe layer, and chapter dissolves need their own ticks.
    if (survey && volume && !drewStorm && (alive || !sameView) && (orbital || !stage.changing)) return
    const before = gl.autoClear
    gl.autoClear = false
    if (ready) {
      const at = values.flight, { x: width, y: height } = spots.size
      picture.first = picture.second = picture.depth = picture.live = null
      picture.mix = 0; picture.liveMix = 0
      if (globe && blend < 1) {
        globe.render(camera, state.sun, made.storm, delta)
        picture.first = globe.picture.texture
      }
      if (volume) { picture.live = made.storm!.picture.texture; picture.liveMix = blend }
      else if (!globe) {
        const time = inEye ? moving.wallTime : moving.clock
        stills.draw(first, 0, camera, width, height, time, delta)
        picture.first = stills.targets[0].texture; picture.depth = stills.targets[0].depthTexture
        if (second && mix > 0) { stills.draw(second, 1, camera, width, height, time, delta); picture.second = stills.targets[1].texture; picture.mix = mix }
      }
      picture.white = flying * cloudVeil(at)
      if (at < 0.5) {
        picture.fog.set(0.76, 0.83, 0.90).lerp(spots.side.set(0.34, 0.42, 0.51), smooth(0.292, 0.325, at))
      } else {
        picture.fog.set(0.40, 0.45, 0.50).lerp(spots.side.set(0.90, 0.925, 0.945), smooth(0.785, 0.791, at))
      }
      picture.ahead.set(0.5, 0.5); picture.time = moving.clock; picture.aspect = size.width / size.height
      picture.scale = 1 / (2 * Math.tan(MathUtils.degToRad(camera.fov) / 2))
      const sun = spots.sun.set(...eyeSun).transformDirection(camera.matrixWorldInverse)
      if (mode === 'fly' && at >= eyeStart && sun.z < -0.05) {
        sun.applyMatrix4(camera.projectionMatrix)
        picture.sun.set(sun.x / 2 + 0.5, sun.y / 2 + 0.5, 1)
      } else picture.sun.z = 0
    }
    stage.draw(ready ? picture : null, delta)
    gl.render(scene, camera)
    gl.autoClear = before
    if (drewStorm) made.storm?.presented()
    if ((volume || orbital) && !stage.changing && made.storm?.mapped && !moving.observed) {
      moving.observed = true
      onAtlas(true)
    }
  }, 1)

  return <>{mode === 'wind' && <WindTrails still={calm} few={light} />}<Airflow shown={mode === 'cut'} live={live} /><Rain shower={shower} few={light} /></>
}

/** Small pictures first, then whatever the visitor will need next; what lies behind is let go. */
function fetchAhead(stills: Plates, mode: ModeId, at: number) {
  if (mode === 'cut') {
    stills.keep(['cut'])
    stills.want('cut')
  } else if (mode === 'fly') {
    // Only one full-size panorama lives in memory until it is time for the next.
    if (at < 0.65) { stills.keep(['gate']); stills.want('gate', false) }
    else if (at < 0.845) { stills.keep(['gate', 'half']); stills.want('gate'); stills.want('half', at > 0.80) }
    else if (at < 0.91) { stills.keep(['gate', 'half', 'eye']); stills.want('gate'); stills.want('half'); stills.want('eye', false) }
    else if (at < 0.98) { stills.keep(['half', 'eye']); stills.want('half'); stills.want('eye') }
    else { stills.keep(['eye']); stills.want('eye') }
  } else stills.keep([])
}
