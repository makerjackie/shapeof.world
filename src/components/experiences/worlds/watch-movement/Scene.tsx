import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Html, OrbitControls, PerformanceMonitor } from '@react-three/drei'
import { DepthOfField, EffectComposer, N8AO, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing'
import { ToneMappingMode, type DepthOfFieldEffect } from 'postprocessing'
import { Suspense, useEffect, useMemo, useRef, useState, type ComponentRef, type MutableRefObject } from 'react'
import * as T from 'three'
import { freeRoom } from '~/components/experiences/world-kit/FitView'
import { isWorldPaused } from '~/lib/world-playback'
import { Pin } from '~/components/experiences/world-kit'
import { PIECES, type Piece } from './content'
import { advance, DEFAULT_SETTINGS, FORK, LINE, type Point, type WatchState } from './model'
import { Movement } from './Movement'
import type { Step } from './slowmo'

type Shot = { target: T.Vector3Tuple; from: T.Vector3Tuple; radius: number; wide: number }
/** The movement lies flat: its x stays x, its y points away from the visitor, its thickness points up. */
const laid = (x: number, y: number, z: number): T.Vector3Tuple => [x, z, -y]
const line = -LINE * Math.PI / 180
/** Along the line from escape wheel to balance; the camera squares up to it. */
const along = (d: number): Point => [FORK[0] + Math.cos(line) * d, FORK[1] - Math.sin(line) * d]
/** Where to look for one step: the pin in the fork, or the stone at work (entry stone on one beat, exit on the next). */
function detail(step: Step, exit: boolean): Point {
  if (step === 'push') return local(3.6, 0)
  return local(-.45, (step === 'kick') === exit ? -1.15 : 1.15)
}
export type Focus = { step: Step; exit: boolean } | null
function shotFor(close: boolean, upright: boolean, focus: Focus): Shot {
  if (close && focus) {
    const front = upright ? [-Math.cos(line) * .3, .95, -Math.sin(line) * .3] : [-Math.sin(line) * .36, .93, Math.cos(line) * .36]
    return { target: laid(...detail(focus.step, focus.exit), 1.9), from: front as T.Vector3Tuple, radius: focus.step === 'push' ? 1.85 : 1.6, wide: focus.step === 'push' ? 1.85 : 1.6 }
  }
  if (!close) return upright
    ? { target: laid(.4, -.2, 1), from: [-.3, 1, .5], radius: 14.4, wide: 15.6 }
    : { target: laid(.9, -.6, 1.4), from: [-.34, .78, .68], radius: 12.4, wide: 15.4 }
  // On a simple the same line runs up the screen: escape wheel below, balance above.
  return upright
    ? { target: laid(...along(1.5), 1.9), from: [-Math.cos(line) * .36, .93, -Math.sin(line) * .36], radius: 5.4, wide: 3.1 }
    : { target: laid(...along(1.35), 1.9), from: [-Math.sin(line) * .4, .92, Math.cos(line) * .4], radius: 2.9, wide: 5 }
}
const UP = new T.Vector3(0, 1, 0)
const isUpright = ({ width, height }: { width: number; height: number }) => width <= 720 || width / height < .9
/** How far the studio is turned, and the camera bearing it was set up for. */
const LAMPS = { whole: { turn: 0, bearing: -.464 }, close: { turn: -.3, bearing: line * -1 } }

function Clock({ state, playing, pace, onFrame }: { state: MutableRefObject<WatchState>; playing: boolean; pace: (s: WatchState, dt: number) => number; onFrame: (dt: number) => void }) {
  useFrame((_, delta) => {
    if (!playing || document.hidden || isWorldPaused()) return
    const dt = Math.min(delta, .05)
    state.current = advance(state.current, pace(state.current, dt), DEFAULT_SETTINGS)
    onFrame(dt)
  })
  return null
}

/** The lamps walk round with the visitor, a little slower, so no side goes dark and the finishes still move. */
function Lamps({ close, sun }: { close: boolean; sun: T.DirectionalLight }) {
  const at = useRef<number | null>(null), clock = useRef(0), bearing = useRef<number | null>(null)
  useFrame(({ scene, camera, controls }, delta) => {
    const target = (controls as unknown as { target?: T.Vector3 } | null)?.target
    if (!target) return
    const now = Math.atan2(camera.position.x - target.x, camera.position.z - target.z), last = bearing.current ?? now
    bearing.current = last + Math.atan2(Math.sin(now - last), Math.cos(now - last))
    const lamp = close ? LAMPS.close : LAMPS.whole, to = lamp.turn + (bearing.current - lamp.bearing) * .88
    clock.current += Math.min(delta, .05)
    at.current = T.MathUtils.damp(at.current ?? to, to, 2.4, delta)
    scene.environmentRotation.y = at.current + Math.sin(clock.current * .32) * (close ? .035 : .11)
    sun.position.set(-13, 22, -12).applyAxisAngle(UP, at.current)
  })
  return null
}

const PINS: Record<Piece, T.Vector3Tuple> = {
  escape: laid(...local(-3.6, 1.15), 2), stone: laid(...local(.35, 1.62), 2.05), fork: laid(...local(2, 0), 2.05),
  pin: laid(...local(4.35, .62), 2.1), balance: laid(...local(2.5, 3.12), 3.05),
}
/** Millimetres along the line and to its left, from the pallet staff. */
function local(d: number, left: number): Point {
  const [x, y] = along(d); return [x + Math.sin(line) * left, y + Math.cos(line) * left]
}
/** Up close only the piece at work is named, on whichever stone is working. */
function Pins({ names, show, onPick, focus }: { focus: Focus; names: Record<Piece, string>; show: readonly Piece[]; onPick: (p: Piece) => void }) {
  const named: readonly Piece[] = !focus ? PIECES : focus.step === 'push' ? ['pin', 'fork'] : ['stone']
  const lower = focus && focus.step !== 'push' && (focus.step === 'kick') === focus.exit
  const at = (id: Piece) => id === 'stone' && lower ? laid(...local(.35, -1.62), 2.05) : PINS[id]
  return <>{named.map(id => <Html key={id} center position={at(id)} zIndexRange={[1, 0]}><Pin label={names[id]} always={show.includes(id)} onClick={() => onPick(id)} /></Html>)}</>
}

function CameraRig({ close, reset, focus }: { close: boolean; reset: number; focus: Focus }) {
  const { camera, size } = useThree(), controls = useRef<ComponentRef<typeof OrbitControls>>(null)
  const flight = useRef<{ t: number; from: T.Vector3; to: T.Vector3; a: T.Vector3; b: T.Vector3 } | null>(null)
  const free = freeRoom(size.width, size.height, !close), shift = useRef<{ x: number; y: number } | null>(null)
  const upright = isUpright(size)
  // The close-up title sits top left, so the subject leans right and down.
  const room = !close ? free : upright ? { ...free, y: .57 } : size.height <= 510 ? { ...free, x: .6, y: .52, width: .72 } : { ...free, x: focus ? .6 : .54, y: .5, width: .8 }
  const first = useRef(true)
  useEffect(() => {
    if (!(camera instanceof T.PerspectiveCamera)) return
    const shot = shotFor(close, upright, focus), half = Math.tan(T.MathUtils.degToRad(camera.fov / 2))
    const distance = Math.max(shot.radius / (half * room.height), shot.wide / (half * size.width / size.height * room.width))
    const target = new T.Vector3(...shot.target), to = new T.Vector3(...shot.from).normalize().multiplyScalar(distance)
    const orbit = controls.current
    if (first.current || !orbit) {
      camera.position.copy(target).add(to); orbit?.target.copy(target); camera.lookAt(target); orbit?.update(); first.current = false
    } else flight.current = { t: 0, from: camera.position.clone().sub(orbit.target), to, a: orbit.target.clone(), b: target }
  }, [close, upright, reset, focus, camera])
  useFrame((_, delta) => {
    if (!(camera instanceof T.PerspectiveCamera)) return
    const orbit = controls.current, f = flight.current
    if (f && orbit) {
      f.t = Math.min(1, f.t + Math.min(delta, .05) / (close && focus ? 1.1 : 1.9))
      const e = f.t * f.t * f.t * (f.t * (f.t * 6 - 15) + 10)
      const length = Math.exp(T.MathUtils.lerp(Math.log(f.from.length()), Math.log(f.to.length()), e))
      const way = f.from.clone().normalize().lerp(f.to.clone().normalize(), e).normalize().multiplyScalar(length)
      orbit.target.lerpVectors(f.a, f.b, e); camera.position.copy(orbit.target).add(way); camera.lookAt(orbit.target)
      if (f.t === 1) { flight.current = null; orbit.update() }
    }
    const x = (room.x - .5) * size.width, y = (room.y - .5) * size.height, now = shift.current ??= { x, y }
    now.x = T.MathUtils.damp(now.x, x, 3.5, delta); now.y = T.MathUtils.damp(now.y, y, 3.5, delta)
    camera.setViewOffset(size.width, size.height, -now.x, -now.y, size.width, size.height)
  })
  return <OrbitControls ref={controls} makeDefault enablePan={false} enableDamping dampingFactor={.07} minDistance={6} maxDistance={200} minPolarAngle={.05} maxPolarAngle={1.45} onStart={() => { flight.current = null }} />
}

/** A shallow lens in the close-up, nearly everything sharp in the whole view. */
function Lens({ close }: { close: boolean }) {
  const { camera, controls } = useThree(), lens = useRef<DepthOfFieldEffect>(null)
  useFrame((_, delta) => {
    const effect = lens.current, orbit = controls as unknown as { target?: T.Vector3 } | null
    if (!effect || !orbit?.target) return
    const coc = effect.cocMaterial as unknown as { worldFocusDistance: number; worldFocusRange: number }
    coc.worldFocusDistance = camera.position.distanceTo(orbit.target)
    coc.worldFocusRange = T.MathUtils.damp(coc.worldFocusRange, close ? 3.4 : 34, 2.5, delta)
    effect.bokehScale = T.MathUtils.damp(effect.bokehScale, close ? 3.2 : 1.6, 2.5, delta)
  })
  return <DepthOfField ref={lens} worldFocusDistance={60} worldFocusRange={34} bokehScale={1.6} />
}

/** The dark surface it lies on; it fades into the background. */
function Table() {
  const material = useMemo(() => {
    const m = new T.MeshStandardMaterial({ color: '#15181d', roughness: .42, metalness: .55, transparent: true })
    m.onBeforeCompile = s => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position.xy;')
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vAt;').replace('#include <opaque_fragment>', 'diffuseColor.a = pow(smoothstep(44., 12., length(vAt)), 1.6);\n#include <opaque_fragment>')
    }
    return m
  }, [])
  return <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -1.45, 0]} receiveShadow material={material}><circleGeometry args={[46, 96]} /></mesh>
}

export function Scene({ state, playing, pace, close, reset, focus, onFrame, names, show, onPick }: {
  state: MutableRefObject<WatchState>; playing: boolean; pace: (s: WatchState, dt: number) => number; close: boolean; reset: number; focus: Focus
  onFrame: (dt: number) => void; names: Record<Piece, string>; show: readonly Piece[]; onPick: (p: Piece) => void
}) {
  const light = useMemo(() => { const l = new T.DirectionalLight('#fff2e0', 1.5); l.castShadow = true; l.shadow.mapSize.set(2048, 2048); l.shadow.radius = 5; l.shadow.bias = -.0004; l.shadow.normalBias = .02; const c = l.shadow.camera; c.left = c.bottom = -18; c.right = c.top = 18; c.near = 5; c.far = 60; return l }, [])
  // Touch devices get the lighter lens; every device drops resolution before it drops frames.
  const simple = useMemo(() => typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches, [])
  const [detail, setDetail] = useState(2)
  return (
    <Canvas shadows={{ type: T.PCFShadowMap }} dpr={[1, detail]} camera={{ fov: 26, near: .5, far: 420 }} gl={{ antialias: false, powerPreference: 'high-performance' }}>
      <PerformanceMonitor flipflops={2} onDecline={() => setDetail(d => Math.max(1, d - .35))} />
      <color attach="background" args={['#06080b']} />
      <primitive object={light} />
      <Table />
      <Suspense fallback={null}>
        <group rotation={[-Math.PI / 2, 0, 0]}><Movement state={state} close={close} /></group>
        {close && <Pins focus={focus} names={names} show={show} onPick={onPick} />}
      </Suspense>
      <Clock state={state} playing={playing} pace={pace} onFrame={onFrame} />
      <Lamps close={close} sun={light} />
      <CameraRig close={close} reset={reset} focus={focus} />
      <EffectComposer multisampling={simple ? 0 : 4}>
        <N8AO aoRadius={1.1} distanceFalloff={.6} intensity={3.2} color="#05060a" halfRes quality={simple ? 'performance' : 'medium'} />
        {simple ? <></> : <Lens close={close} />}
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
        <Vignette offset={.28} darkness={.62} />
        {simple ? <SMAA /> : <></>}
      </EffectComposer>
    </Canvas>
  )
}
