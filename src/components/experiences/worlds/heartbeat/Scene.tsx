import { OrbitControls, PerformanceMonitor } from '@react-three/drei'
import { useFine } from '~/components/experiences/world-kit/fine'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Bloom, EffectComposer, SMAA } from '@react-three/postprocessing'
import { Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentRef, type MutableRefObject } from 'react'
import * as T from 'three'
import { useShareCapture } from '~/components/experiences/useShareableState'
import { isWorldPaused, subscribeWorldPlayback } from '~/lib/world-playback'
import { useWorldReducedMotion } from '~/lib/world-motion'
import { Landmarks, ProjectLandmarks } from './Landmarks'
import type { PinId, Shot } from './content'
import type { View } from './Heart'
import { Wires } from './Signal'
import { Body, useWarmHeart } from './Body'
import { Film } from './tone'
import { limitedHeart, lowerHeartDensity } from './quality'
import { Tour, type Trip } from './Tour'
import { film } from '~/components/experiences/world-kit/film'
import { unhurried } from '~/lib/frame-pace'

export type Mode = 'beat' | 'open' | 'follow' | 'signal' | 'rate'
const UP = new T.Vector3(0, 1, 0)
const isUpright = ({ width, height }: { width: number; height: number }) =>
  !(height <= 510 && width > height) && (width <= 720 || width / height < .9)
/** The part of the picture the words and controls leave free. */
function roomFor(mode: Mode, upright: boolean, height: number) {
  if (upright) {
    const small = height < 690
    if (mode === 'beat') return { x: .5, y: .56, width: .94, height: small ? .45 : .51 }
    if (mode === 'signal' || mode === 'rate') return { x: .5, y: small ? .45 : .46, width: .94, height: small ? .27 : .35 }
    return { x: .5, y: small ? .5 : .52, width: .94, height: small ? .35 : .44 }
  }
  if (height <= 510) return { x: .71, y: .49, width: .52, height: .68 }
  return mode === 'beat' ? { x: .67, y: .49, width: .58, height: .76 } : { x: .69, y: .47, width: .54, height: .74 }
}

type Room = ReturnType<typeof roomFor>

/** A translated title may wrap. In the immersive view the whole stage is free. */
function useStageRoom(mode: Mode, shotKey: string, card: boolean) {
  const { gl, size } = useThree()
  const upright = isUpright(size)
  const [room, setRoom] = useState<Room>(() => roomFor(mode, upright, size.height))
  useLayoutEffect(() => {
    const root = gl.domElement.closest<HTMLElement>('.wk')
    if (!root) return
    const title = root.querySelector<HTMLElement>(card ? '.wk-card' : '.wk-title')
    const lower = Array.from(root.querySelectorAll<HTMLElement>('.wk-steps, .wk-transport, .wk-tools, .wk-hint, .hb-trace, .hb-shares'))
    const measure = () => {
      const h = root.clientHeight
      if (!h) return
      let next = roomFor(mode, upright, h)
      if (title && !title.offsetHeight && lower.every(el => !el.offsetHeight)) {
        next = { x: .5, y: .5, width: .93, height: .85 }
      } else if (upright && title) {
        const top = title.offsetTop + title.offsetHeight + 7
        const bottom = Math.min(h, ...lower.filter(el => el.offsetHeight).map(el => el.offsetTop)) - 8
        next.y = (top + bottom) * .5 / h
        next.height = Math.max(.21, (bottom - top) / h * .97)
      }
      setRoom(prev => prev.x === next.x && prev.y === next.y && prev.width === next.width && prev.height === next.height ? prev : next)
    }
    measure()
    const observer = new ResizeObserver(measure)
    if (title) observer.observe(title)
    lower.forEach(el => observer.observe(el))
    return () => observer.disconnect()
  }, [gl, mode, shotKey, card, upright, size.width, size.height])
  useLayoutEffect(() => {
    if (mode !== 'follow') return
    const style = gl.domElement.style
    style.setProperty('--hb-left', ((room.x - room.width * .5) * 100) + '%')
    style.setProperty('--hb-top', ((room.y - room.height * .5) * 100) + '%')
    style.setProperty('--hb-bottom', ((room.y + room.height * .5) * 100) + '%')
  }, [gl, mode, room])
  return room
}

/** Flies the camera to each stop, then leaves it to the visitor. Following a cell, it carries the visitor's angle along. */
type Controller = MutableRefObject<ComponentRef<typeof OrbitControls> | null>
function Rig({ mode, shot, shotKey, reset, view, trip, spin, card, controls }: { controls: Controller; card: boolean; view: MutableRefObject<View>; mode: Mode; shot: Shot; shotKey: string; reset: number; trip: MutableRefObject<Trip>; spin: MutableRefObject<boolean> }) {
  const reduced = useWorldReducedMotion()
  const { camera, scene, size, invalidate } = useThree(), room = useStageRoom(mode, shotKey, card)
  useLayoutEffect(() => { invalidate() }, [room, shotKey, invalidate])
  const lastFit = useRef<{ distance: number; key: string; reset: number } | null>(null)
  const arch = useRef(0), bend = useMemo(() => new T.Vector3(), [])
  const cutFrame = useRef(shotKey === 'rooms' ? 1 - T.MathUtils.smoothstep(view.current.open, .45, .90) : 0)
  const flight = useRef<{ t: number; from: T.Vector3; to: T.Vector3; a: T.Vector3; b: T.Vector3 } | null>(null), shift = useRef<{ x: number; y: number } | null>(null), first = useRef(true), sway = useRef(0), aim = useMemo(() => new T.Vector3(), [])
  useEffect(() => { sway.current = 0 }, [mode, reset])
  useEffect(() => {
    if (!(camera instanceof T.PerspectiveCamera)) return
    const half = Math.tan(T.MathUtils.degToRad(camera.fov / 2)), distance = Math.max(shot.radius / (half * room.height), shot.radius * (shot.wide ?? 1) / (half * size.width / size.height * room.width))
    const to = new T.Vector3(...shot.from).normalize().multiplyScalar(distance), orbit = controls.current, target = new T.Vector3(...shot.at)
    // Following one leaflet should not undo the visitor's rotation or
    // magnification each time a translated caption wraps onto another line.
    const was = lastFit.current
    if (orbit && shotKey === 'sounds' && was?.key === shotKey && was.reset === reset) {
      to.copy(flight.current?.to ?? camera.position.clone().sub(orbit.target)).multiplyScalar(distance / was.distance)
    }
    lastFit.current = { distance, key: shotKey, reset }
    if (first.current || !orbit || reduced) { arch.current = 0; flight.current = null; camera.position.copy(target).add(to); orbit?.target.copy(target); camera.lookAt(target); orbit?.update(); first.current = false }
    else flight.current = { t: 0, from: camera.position.clone().sub(orbit.target), to, a: orbit.target.clone(), b: target }
    // Reframe on orientation changes and major layout changes, never during a pinch.
  }, [camera, shot, shotKey, reset, room.width, room.height, size.width, size.height, reduced])
  useFrame(({ frameloop }, delta) => {
    if (!(camera instanceof T.PerspectiveCamera)) return
    const orbit = controls.current, f = flight.current, dt = Math.min(delta, .1)
    const tracking = mode === 'follow'
    const previous = arch.current
    const swingTo = tracking ? trip.current.arch : 0
    const framing = arch.current = reduced || !tracking ? swingTo : T.MathUtils.damp(previous, swingTo, 5, dt)
    if (tracking) {
      const { point, place } = trip.current
      const inside = place !== 'body' && place !== 'lungs'
      const focus = isUpright(size) ? (inside ? .60 : .92) : (inside ? .42 : .78)
      aim.set(...shot.at).lerp(point, focus)
      // Looking across the crest separates the ascending and descending
      // aorta. The traveller can still orbit or zoom relative to this view.
      aim.lerp(bend.set(-5, 43, -25).lerp(point, .18 + .73 * trip.current.descent), framing)
    } else aim.set(...shot.at)
    if (f && orbit) {
      f.t = Math.min(1, f.t + dt / 1.05); if (mode === 'follow') f.b.copy(aim)
      const e = f.t * f.t * f.t * (f.t * (f.t * 6 - 15) + 10), a = new T.Spherical().setFromVector3(f.from), b = new T.Spherical().setFromVector3(f.to), swing = Math.atan2(Math.sin(b.theta - a.theta), Math.cos(b.theta - a.theta))
      orbit.target.lerpVectors(f.a, f.b, e); camera.position.copy(orbit.target).add(new T.Vector3().setFromSpherical(new T.Spherical(T.MathUtils.lerp(a.radius, b.radius, e), T.MathUtils.lerp(a.phi, b.phi, e), a.theta + (swing + framing * .89) * e))); camera.lookAt(orbit.target)
      if (f.t === 1) { flight.current = null; orbit.update() }
    } else if (orbit) {
      if (tracking) {
        const by = aim.sub(orbit.target).multiplyScalar(reduced ? 1 : 1 - Math.exp(-5.5 * dt))
        if (frameloop === 'demand' && (by.lengthSq() > 1e-6 || Math.abs(framing - swingTo) > .0001)) invalidate()
        orbit.target.add(by)
        camera.position.add(by).sub(orbit.target).applyAxisAngle(UP, (framing - previous) * .89).add(orbit.target)
        camera.lookAt(orbit.target)
      }
      else if (!reduced && shotKey === 'front' && spin.current) { const was = sway.current; sway.current += dt; camera.position.sub(orbit.target).applyAxisAngle(UP, (Math.sin(sway.current * .16) - Math.sin(was * .16)) * .55).add(orbit.target) }
    }
    const x = (room.x - .5) * size.width, y = (room.y - .5) * size.height, now = shift.current ??= { x, y }
    now.x = reduced ? x : T.MathUtils.damp(now.x, x, 3.5, delta)
    now.y = reduced ? y : T.MathUtils.damp(now.y, y, 3.5, delta)
    if (frameloop === 'demand' && (flight.current || Math.abs(now.x - x) + Math.abs(now.y - y) > .1)) invalidate()
    // Halfway through the cut the arch stands much taller than the rooms.
    // Follow the same damping as the section plane. Work in model millimetres
    // so a visitor's own zoom and angle remain independent of this framing.
    const partial = shotKey === 'rooms' ? 1 - T.MathUtils.smoothstep(view.current.open, .45, .90) : 0
    const amount = cutFrame.current = T.MathUtils.damp(cutFrame.current, partial, 6.5, delta)
    const available = room.height * size.height
    const scale = Math.min(available, room.width * size.width / (shot.wide ?? 1)) / (2 * shot.radius)
    const short = size.height < 390 && !isUpright(size)
    const fit = Math.min(1, available / Math.max(1, scale * (short ? 188 : 170)))
    const lift = (short ? 33 : 25) * scale * fit * amount
    camera.zoom = T.MathUtils.lerp(1, fit, amount) * (1 + .21 * framing)
    camera.setViewOffset(size.width, size.height, -now.x, -now.y - lift, size.width, size.height)
    film({ camera, orbit, scene, view: view.current, trip: trip.current, delta })
  }, -1)
  return <OrbitControls ref={controls} makeDefault enablePan={false} enableDamping dampingFactor={.07} minDistance={90} maxDistance={2200} minPolarAngle={.1} maxPolarAngle={3.04} onStart={() => { flight.current = null; spin.current = false }} />
}

/** A comparison frame parked on a valve only needs another draw after
 * an interaction, a restored tab, or a visible change in the 3D scene. */
function Clock({ onTick }: { onTick: (dt: number) => void }) {
  const { invalidate, frameloop } = useThree()
  useLayoutEffect(() => { if (frameloop === 'demand') invalidate() })
  useEffect(() => {
    if (frameloop !== 'demand') return
    const wake = () => invalidate()
    const unsubscribe = subscribeWorldPlayback({ onResume: wake })
    document.addEventListener('visibilitychange', wake)
    return () => {
      unsubscribe()
      document.removeEventListener('visibilitychange', wake)
    }
  }, [frameloop, invalidate])
  useFrame(({ gl }, delta) => {
    onTick(!document.hidden && !isWorldPaused() && !gl.getContext().isContextLost() ? Math.min(delta, .1) : 0)
  }, -5)
  return null
}

/** Keep the post-processing passes mounted across clock and caption changes.
 * The composer removes and rebuilds its depth targets if children change.
 * Retire lost GPU objects before the restored context takes over. */
function Finish({ pipeline }: { pipeline: MutableRefObject<ComponentRef<typeof EffectComposer> | null> }) {
  const gl = useThree(s => s.gl), invalidate = useThree(s => s.invalidate)
  const [generation, replace] = useState(0)
  const layers = useMemo(() => {
    const film = new Film()
    // SMAA already smooths the final composite, including the stencil
    // edges. Avoid a second, four-sample colour and depth target.
    const node = (
      <EffectComposer key={generation} ref={pipeline} stencilBuffer multisampling={0}>
        <Bloom mipmapBlur levels={5} intensity={.32} luminanceThreshold={1.1} luminanceSmoothing={.6} radius={.62} />
        <primitive object={film} />
        <SMAA />
      </EffectComposer>
    )
    return { film, node }
  }, [generation, pipeline])
  useEffect(() => () => layers.film.dispose(), [layers])
  useLayoutEffect(() => {
    const canvas = gl.domElement
    const lost = () => pipeline.current?.dispose()
    const restore = () => { replace(n => n + 1); invalidate() }
    canvas.addEventListener('webglcontextlost', lost)
    canvas.addEventListener('webglcontextrestored', restore)
    return () => {
      canvas.removeEventListener('webglcontextlost', lost)
      canvas.removeEventListener('webglcontextrestored', restore)
    }
  }, [gl, invalidate, pipeline])
  return layers.node
}

export function Scene({ view, trip, mode, resting, shot, shotKey, reset, spin, pins, picked, pinName, onPick, onTick }: {
  view: MutableRefObject<View>; trip: MutableRefObject<Trip>; mode: Mode; resting: boolean; shot: Shot; shotKey: string; reset: number; spin: MutableRefObject<boolean>
  pins: readonly PinId[]; picked: PinId | null; pinName: (id: PinId) => string; onPick: (id: PinId) => void; onTick: (dt: number) => void
}) {
  const limited = useMemo(() => typeof navigator !== 'undefined' && limitedHeart(navigator), [])
  const simple = useMemo(() => limited || (typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches), [limited])
  const [sharp, setSharp] = useState(limited ? 1 : 2)
  const layer = useRef<HTMLDivElement>(null), controls = useRef<ComponentRef<typeof OrbitControls>>(null)
  const composer = useRef<ComponentRef<typeof EffectComposer>>(null)
  // WebGL discards the last frame. Redraw it only if a share card asks for it.
  useShareCapture(useCallback(() => {
    const pipeline = composer.current, orbit = controls.current, camera = orbit?.object
    if (!pipeline || !orbit || !(camera instanceof T.PerspectiveCamera)) return null
    // MomentCard devotes the upper 68% of its 4:5 card to the picture.
    // Centre the same pose for that crop, without the reading-column offset.
    const source = pipeline.getRenderer().domElement, card = document.createElement('canvas')
    card.width = 1080
    card.height = 918
    const ctx = card.getContext('2d')
    if (!ctx || !source.width || !source.height) return null
    const aspect = card.width / card.height
    const h = Math.min(source.height, source.width / aspect), w = h * aspect
    const saved = camera.view && { ...camera.view }, zoom = camera.zoom, aspectBefore = camera.aspect
    try {
      const partial = mode === 'open' ? 1 - T.MathUtils.smoothstep(view.current.open, .45, .94) : 0
      const radius = mode === 'follow' ? 120 : shot.radius + 18 * partial
      const distance = camera.position.distanceTo(orbit.target)
      const half = Math.tan(T.MathUtils.degToRad(camera.fov / 2))
      camera.zoom = Math.min(zoom, .85 * (h / source.height) * distance * half / radius)
      camera.clearViewOffset()
      // In the lung and body views leave room for both the cell and its
      // connection to the heart. The dark footer covers the lowest edge.
      const focus = new T.Vector3()
      if (mode === 'follow') focus.set(-4, -8, -4).lerp(trip.current.point, .42).project(camera)
      const lift = mode === 'beat' || mode === 'rate' ? -.01 : .025 - .09 * partial
      camera.setViewOffset(source.width, source.height, focus.x * source.width / 2,
        lift * h - focus.y * source.height / 2, source.width, source.height)
      pipeline.render(0)
      ctx.drawImage(source, (source.width - w) / 2, (source.height - h) / 2, w, h, 0, 0, card.width, card.height)
      return card.toDataURL('image/png')
    } finally {
      camera.zoom = zoom
      camera.aspect = aspectBefore
      camera.view = saved
      camera.updateProjectionMatrix()
      pipeline.render(0)
    }
  }, [mode, shot, view, trip]))
  useWarmHeart(shotKey === 'surface' || mode === 'open' || mode === 'follow')
  // The full section has a second scene for the liquid, a stencil and
  // a travelling cut. Start at screen density. Fine can still increase
  // the resolution when the frame budget allows it.
  const [dpr, watching, finer] = useFine([Math.min(1, sharp), sharp], 0, true)
  return (
    <>
      <Canvas frameloop={resting ? 'demand' : 'always'} className={mode === 'follow' ? 'hb-circuit' : undefined} dpr={dpr} camera={{ fov: 24, near: 10, far: 3000 }} gl={{ antialias: false, stencil: true, powerPreference: 'high-performance' }}>
        {watching}
        <PerformanceMonitor iterations={8}
          onDecline={({ averages }) => {
            if (!finer && !unhurried() && !('__film' in globalThis)) setSharp(d => lowerHeartDensity(d, window.devicePixelRatio, averages))
          }}
          onIncline={() => { if (sharp < 1) setSharp(1) }} />
        <color attach="background" args={['#020203']} />
        <Suspense fallback={null}>
          <Clock onTick={onTick} />
          <Body view={view} simple={simple} />
          <Wires />
          {mode === 'follow' && <Tour view={view} trip={trip} />}
          <ProjectLandmarks layer={layer} ids={pins} picked={picked} />
        </Suspense>
        <Rig controls={controls} card={!!picked} view={view} mode={mode} shot={shot} shotKey={shotKey} reset={reset} trip={trip} spin={spin} />
        <Finish pipeline={composer} />
      </Canvas>
      <Landmarks layer={layer} ids={pins} name={pinName} picked={picked} onPick={onPick} />
    </>
  )
}
