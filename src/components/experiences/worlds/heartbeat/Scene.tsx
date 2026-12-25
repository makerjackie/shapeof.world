import { Html, OrbitControls, PerformanceMonitor } from '@react-three/drei'
import { useFine } from '~/components/experiences/world-kit/fine'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { EffectComposer, N8AO, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import { Suspense, useEffect, useMemo, useRef, useState, type ComponentRef, type MutableRefObject } from 'react'
import * as T from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { Pin } from '~/components/experiences/world-kit'
import { isWorldPaused } from '~/lib/world-playback'
import { beat } from './flesh'
import type { PinId, Shot } from './content'
import { PINS } from './content'
import { Blood, Heart, locked, Wires, type View } from './Heart'
import { Tour, type Trip } from './Tour'
import { film } from '~/components/experiences/world-kit/film'

export type Mode = 'beat' | 'open' | 'follow' | 'signal' | 'rate'
const UP = new T.Vector3(0, 1, 0)
const isUpright = ({ width, height }: { width: number; height: number }) => width <= 720 || width / height < .9
/** The part of the picture the words and controls leave free. */
function roomFor(mode: Mode, upright: boolean, height: number) {
  if (upright) return mode === 'beat' ? { x: .5, y: .62, width: .96, height: .44 } : mode === 'signal' || mode === 'rate' ? { x: .5, y: .53, width: .94, height: .34 } : { x: .5, y: .6, width: .96, height: .42 }
  if (height <= 510) return mode === 'beat' || mode === 'follow' ? { x: .7, y: .47, width: .56, height: .72 } : { x: .7, y: .53, width: .56, height: .6 }
  return mode === 'beat' ? { x: .67, y: .5, width: .6, height: .78 } : { x: .69, y: .485, width: .58, height: .74 }
}

/** Flies the camera to each stop, then leaves it to the visitor. Following a cell, it carries the visitor's angle along. */
function Rig({ mode, shot, shotKey, reset, trip, spin }: { mode: Mode; shot: Shot; shotKey: string; reset: number; trip: MutableRefObject<Trip>; spin: MutableRefObject<boolean> }) {
  const { camera, size } = useThree(), controls = useRef<ComponentRef<typeof OrbitControls>>(null), upright = isUpright(size), room = roomFor(mode, upright, size.height)
  const flight = useRef<{ t: number; from: T.Vector3; to: T.Vector3; a: T.Vector3; b: T.Vector3 } | null>(null), shift = useRef<{ x: number; y: number } | null>(null), first = useRef(true), aim = useMemo(() => new T.Vector3(), [])
  useEffect(() => { locked.on = mode === 'follow'; return () => { locked.on = false } }, [mode])
  useEffect(() => {
    if (!(camera instanceof T.PerspectiveCamera)) return
    const half = Math.tan(T.MathUtils.degToRad(camera.fov / 2)), distance = Math.max(shot.radius / (half * room.height), shot.radius * (shot.wide ?? 1) / (half * size.width / size.height * room.width))
    const to = new T.Vector3(...shot.from).normalize().multiplyScalar(distance), orbit = controls.current, target = new T.Vector3(...shot.at)
    if (first.current || !orbit) { camera.position.copy(target).add(to); orbit?.target.copy(target); camera.lookAt(target); orbit?.update(); first.current = false }
    else flight.current = { t: 0, from: camera.position.clone().sub(orbit.target), to, a: orbit.target.clone(), b: target }
    // Changing the size of the window keeps the picture; turning the phone sets it up again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shotKey, upright, reset, camera])
  useFrame((_, delta) => {
    if (!(camera instanceof T.PerspectiveCamera)) return
    const orbit = controls.current, f = flight.current, dt = Math.min(delta, .05)
    if (mode === 'follow') { const { point, place } = trip.current; aim.set(...shot.at).lerp(point, place === 'body' ? .72 : place === 'lungs' ? .6 : .45) } else aim.set(...shot.at)
    if (f && orbit) {
      f.t = Math.min(1, f.t + dt / 1.7); if (mode === 'follow') f.b.copy(aim)
      const e = f.t * f.t * f.t * (f.t * (f.t * 6 - 15) + 10), a = new T.Spherical().setFromVector3(f.from), b = new T.Spherical().setFromVector3(f.to), swing = Math.atan2(Math.sin(b.theta - a.theta), Math.cos(b.theta - a.theta))
      orbit.target.lerpVectors(f.a, f.b, e); camera.position.copy(orbit.target).add(new T.Vector3().setFromSpherical(new T.Spherical(T.MathUtils.lerp(a.radius, b.radius, e), T.MathUtils.lerp(a.phi, b.phi, e), a.theta + swing * e))); camera.lookAt(orbit.target)
      if (f.t === 1) { flight.current = null; orbit.update() }
    } else if (orbit) {
      if (mode === 'follow') { const by = aim.sub(orbit.target).multiplyScalar(1 - Math.exp(-2.6 * dt)); orbit.target.add(by); camera.position.add(by) }
      else if (mode === 'beat' && spin.current) camera.position.sub(orbit.target).applyAxisAngle(UP, dt * .12).add(orbit.target)
    }
    const x = (room.x - .5) * size.width, y = (room.y - .5) * size.height, now = shift.current ??= { x, y }
    now.x = T.MathUtils.damp(now.x, x, 3.5, delta); now.y = T.MathUtils.damp(now.y, y, 3.5, delta); camera.setViewOffset(size.width, size.height, -now.x, -now.y, size.width, size.height)
    film({ camera, orbit, trip: trip.current, delta })
  })
  return <OrbitControls ref={controls} makeDefault enablePan={false} enableDamping dampingFactor={.07} minDistance={90} maxDistance={1100} minPolarAngle={.1} maxPolarAngle={3.04} onStart={() => { flight.current = null; spin.current = false }} />
}

/** Lamps that stay with the visitor, so no side of the heart goes dark. */
function Lamps() {
  const { scene, gl } = useThree()
  const sun = useMemo(() => { const l = new T.DirectionalLight('#fff1e2', 2.6), c = l.shadow.camera; l.castShadow = true; l.shadow.mapSize.set(2048, 2048); l.shadow.radius = 6; l.shadow.bias = -.0006; l.shadow.normalBias = .5; c.left = c.bottom = -95; c.right = c.top = 95; c.near = 100; c.far = 620; return l }, [])
  const rim = useMemo(() => new T.DirectionalLight('#9fc4ff', 1.5), [])
  useEffect(() => { const maker = new T.PMREMGenerator(gl), room = new RoomEnvironment(), map = maker.fromScene(room, .05).texture; scene.environment = map; scene.environmentIntensity = .55; return () => { scene.environment = null; map.dispose(); maker.dispose() } }, [scene, gl])
  const kit = useMemo(() => ({ x: new T.Vector3(), y: new T.Vector3(), z: new T.Vector3() }), [])
  useFrame(({ camera }) => {
    camera.matrixWorld.extractBasis(kit.x, kit.y, kit.z)
    sun.position.copy(kit.z).multiplyScalar(.85).addScaledVector(kit.x, -.62).addScaledVector(kit.y, .85).setLength(330); rim.position.copy(kit.z).multiplyScalar(-.55).addScaledVector(kit.x, .9).addScaledVector(kit.y, .35).setLength(300)
  })
  return <><primitive object={sun} /><primitive object={rim} /></>
}
/** Dots that stay on the moving heart. */
function Pins({ ids, name, picked, onPick }: { ids: readonly PinId[]; name: (id: PinId) => string; picked: PinId | null; onPick: (id: PinId) => void }) { return <>{ids.map(id => <Follow key={id} id={id}><Pin label={name(id)} always={picked ? picked === id : PINS[id].always} onClick={() => onPick(id)} /></Follow>)}</> }
function Follow({ id, children }: { id: PinId; children: React.ReactNode }) {
  const group = useRef<T.Group>(null), { at, down } = PINS[id]
  // Close enough: the middle of the heart comes down by about a centimetre as it squeezes.
  useFrame(() => { const s = beat.squeeze.value; group.current?.position.set(at[0] + 5 * s * down, at[1] - 9 * s * down, at[2] + 5 * s * down) })
  return <group ref={group}><Html center zIndexRange={[1, 0]}>{children}</Html></group>
}
function Clock({ onTick }: { onTick: (dt: number) => void }) { useFrame((_, delta) => { onTick(!document.hidden && !isWorldPaused() ? Math.min(delta, .05) : 0) }, -1); return null }

/** A soft studio wall, lighter behind the heart. */
function backdrop() {
  const n = 256, canvas = document.createElement('canvas'); canvas.width = canvas.height = n; const c = canvas.getContext('2d')!, image = c.createImageData(n, n)
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const d = Math.hypot((x / n - .64) * 1.2, y / n - .46), g = Math.exp(-d * d * 6), k = (y * n + x) * 4, grain = (Math.random() - .5) * 1.8; image.data[k] = 40 + g * 78 + grain; image.data[k + 1] = 62 + g * 82 + grain; image.data[k + 2] = 74 + g * 82 + grain; image.data[k + 3] = 255 }
  c.putImageData(image, 0, 0); const t = new T.CanvasTexture(canvas); t.colorSpace = T.SRGBColorSpace; return t
}

export function Scene({ view, trip, mode, shot, shotKey, reset, spin, pins, picked, pinName, onPick, onTick }: {
  view: MutableRefObject<View>; trip: MutableRefObject<Trip>; mode: Mode; shot: Shot; shotKey: string; reset: number; spin: MutableRefObject<boolean>
  pins: readonly PinId[]; picked: PinId | null; pinName: (id: PinId) => string; onPick: (id: PinId) => void; onTick: (dt: number) => void
}) {
  const simple = useMemo(() => typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches, []), [sharp, setSharp] = useState(2), [wall, setWall] = useState<T.Texture | null>(null)
  useEffect(() => { const t = backdrop(); setWall(t); return () => t.dispose() }, [])
  const [dpr, watching] = useFine([1, sharp], 0.5)
  return (
    <Canvas shadows={{ type: T.PCFShadowMap }} dpr={dpr} camera={{ fov: 24, near: 10, far: 2400 }} gl={{ antialias: false, stencil: true, powerPreference: 'high-performance' }}>
      {watching}
      <PerformanceMonitor flipflops={2} onDecline={() => setSharp(d => Math.max(1, d - .35))} />
      {wall ? <primitive attach="background" object={wall} /> : <color attach="background" args={['#4a6a78']} />}
      <Clock onTick={onTick} />
      <Lamps />
      <Suspense fallback={null}>
        <Heart view={view} />
        <Blood view={view} />
        <Wires view={view} />
        {mode === 'follow' && <Tour view={view} trip={trip} />}
        <Pins ids={pins} name={pinName} picked={picked} onPick={onPick} />
      </Suspense>
      <Rig mode={mode} shot={shot} shotKey={shotKey} reset={reset} trip={trip} spin={spin} />
      <EffectComposer stencilBuffer multisampling={simple ? 0 : 4}>
        <N8AO aoRadius={9} distanceFalloff={.6} intensity={2.4} color="#2a0d10" halfRes quality={simple ? 'performance' : 'medium'} />
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
        <Vignette offset={.25} darkness={.3} />
        {simple ? <SMAA /> : <></>}
      </EffectComposer>
    </Canvas>
  )
}
