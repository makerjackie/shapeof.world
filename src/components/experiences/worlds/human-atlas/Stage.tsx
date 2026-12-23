import { OrbitControls, PerformanceMonitor } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { EffectComposer, N8AO, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import { useEffect, useMemo, useRef, useState, type ComponentRef, type MutableRefObject } from 'react'
import * as T from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { isWorldPaused } from '~/lib/world-playback'
import type { Atlas } from './atlas-file'
import { Body, pieceAt, type Live, type Mode, type View } from './Body'
import { look } from './paint'

export type Shot = { at: [number, number, number]; from: [number, number, number]; radius: number; wide: number }
const UP = new T.Vector3(0, 1, 0)
export const isUpright = ({ width, height }: { width: number; height: number }) => width <= 720 || width / height < .9
/** The part of the picture the words and controls leave free. */
function roomFor(mode: Mode, upright: boolean, { width, height }: { width: number; height: number }, card: boolean) {
  if (upright) return card ? { x: .5, y: .255, width: .9, height: .27 } : mode === 'whole' ? { x: .6, y: .635, width: .76, height: .46 } : { x: .5, y: .59, width: .94, height: .46 }
  if (height <= 510) return { x: card ? .5 : mode === 'layers' ? .6 : .67, y: mode === 'layers' ? .49 : mode === 'apart' ? .43 : .47, width: card ? .34 : .58, height: mode === 'layers' ? .46 : mode === 'apart' ? .58 : .76 }
  return card ? { x: .53, y: .47, width: .4, height: .72 } : mode === 'whole' ? { x: .68, y: .49, width: .62, height: .9 } : mode === 'apart' ? { x: .675, y: .435, width: .61, height: .7 } : mode === 'close' ? { x: .66, y: .47, width: .6, height: .78 } : { x: Math.min(.76, Math.max(.66, .5 + 235 / width)), y: .445, width: .6, height: .7 } /* beside the tabs */
}
/** Flies to each view, then leaves the camera to the visitor. */
function Rig({ mode, shot, shotKey, reset, live, view, spin, card }: { mode: Mode; shot: Shot; shotKey: string; reset: number; live: MutableRefObject<Live | null>; view: MutableRefObject<View>; spin: MutableRefObject<boolean>; card: boolean }) {
  const { camera, size } = useThree(), controls = useRef<ComponentRef<typeof OrbitControls>>(null), upright = isUpright(size), room = roomFor(mode, upright, size, card && (mode !== 'apart' || shotKey.startsWith('lone')))
  const flight = useRef<{ t: number; from: T.Vector3; to: T.Vector3; a: T.Vector3; b: T.Vector3 } | null>(null), shift = useRef<{ x: number; y: number } | null>(null), first = useRef(true), hold = useRef(false), sway = useRef(0), last = useRef(-1), was = useRef('')
  const fit = (radius: number, wide: number) => { const half = Math.tan(T.MathUtils.degToRad((camera as T.PerspectiveCamera).fov / 2)); return Math.max(radius / (half * room.height), wide / (half * size.width / size.height * room.width)) }
  useEffect(() => {
    const to = new T.Vector3(...shot.from).normalize().multiplyScalar(fit(shot.radius, shot.wide)), orbit = controls.current, target = new T.Vector3(...shot.at); hold.current = false
    // The laid-out pieces keep their place when one of them is picked.
    if (mode === 'apart' && !shotKey.startsWith('lone') && !first.current && was.current === `${shotKey}${reset}`) { hold.current = true; return }
    was.current = `${shotKey}${reset}`
    if (first.current || !orbit) { camera.position.copy(target).add(to); orbit?.target.copy(target); camera.lookAt(target); orbit?.update(); first.current = false }
    else flight.current = { t: 0, from: camera.position.clone().sub(orbit.target), to, a: orbit.target.clone(), b: target }
    // Changing the size of the window keeps the picture; turning the phone sets it up again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shotKey, upright, reset, camera, card])
  useFrame((_, delta) => {
    const orbit = controls.current, f = flight.current, dt = Math.min(delta, .05), l = live.current, v = view.current; if (!(camera instanceof T.PerspectiveCamera) || !orbit) return
    if (f) {
      f.t = v.still ? 1 : Math.min(1, f.t + dt / 1.6); const e = f.t * f.t * f.t * (f.t * (f.t * 6 - 15) + 10), a = new T.Spherical().setFromVector3(f.from), b = new T.Spherical().setFromVector3(f.to), swing = Math.atan2(Math.sin(b.theta - a.theta), Math.cos(b.theta - a.theta))
      orbit.target.lerpVectors(f.a, f.b, e); camera.position.copy(orbit.target).add(new T.Vector3().setFromSpherical(new T.Spherical(Math.exp(T.MathUtils.lerp(Math.log(a.radius), Math.log(b.radius), e)), T.MathUtils.lerp(a.phi, b.phi, e), a.theta + swing * e))); camera.lookAt(orbit.target)
      if (f.t === 1) { flight.current = null; sway.current = 0; orbit.update() }
    } else if (mode === 'apart' && l && !v.only) {
      // The more the body comes apart, the further back the camera goes, until someone takes over.
      if (v.explode !== last.current) { last.current = v.explode; hold.current = false }
      if (!hold.current) {
        const far = T.MathUtils.smoothstep(l.explode, .42, 1), near = T.MathUtils.smoothstep(l.explode, 0, .5), want = T.MathUtils.lerp(fit(.95 + near * .3, .5 + near * .62), fit(l.sheet.height / 2 * 1.02, l.sheet.width / 2 * 1.02), far), way = camera.position.clone().sub(orbit.target), s = new T.Spherical().setFromVector3(way), k = 1 - Math.exp(-4 * dt)
        s.radius += (want - s.radius) * k; s.theta += (T.MathUtils.lerp(.3, 0, far) - s.theta) * k; s.phi += (T.MathUtils.lerp(1.5, Math.PI / 2, far) - s.phi) * k; orbit.target.lerp(new T.Vector3(0, .86, 0), k); camera.position.copy(orbit.target).add(way.setFromSpherical(s))
      }
    } else if (spin.current && !v.still && !isWorldPaused() && (mode === 'whole' || mode === 'close')) {
      const was = sway.current; sway.current += dt
      const turn = (mode === 'close' ? .5 : .3) * (Math.sin(sway.current * .32) - Math.sin(was * .32)); camera.position.sub(orbit.target).applyAxisAngle(UP, turn).add(orbit.target)
    }
    const flat = mode === 'apart' && (l?.explode ?? 0) > .8; orbit.enablePan = flat; orbit.enableRotate = !flat; orbit.mouseButtons.LEFT = flat ? T.MOUSE.PAN : T.MOUSE.ROTATE; orbit.touches.ONE = flat ? T.TOUCH.PAN : T.TOUCH.ROTATE
    const x = (room.x - .5) * size.width, y = (room.y - .5) * size.height, now = shift.current ??= { x, y }; now.x = T.MathUtils.damp(now.x, x, 3.5, delta); now.y = T.MathUtils.damp(now.y, y, 3.5, delta)
    camera.setViewOffset(size.width, size.height, -now.x, -now.y, size.width, size.height)
  })
  return <OrbitControls ref={controls} makeDefault enableDamping dampingFactor={.07} minDistance={.06} maxDistance={60} minPolarAngle={.1} maxPolarAngle={3} onStart={() => { flight.current = null; spin.current = false; hold.current = true }} />
}
function Lamps({ plain, reach }: { plain: boolean; reach: number }) {
  const { scene, gl } = useThree()
  const sun = useMemo(() => { const l = new T.DirectionalLight('#fff0de', 2.5); l.castShadow = !plain; l.shadow.mapSize.set(2048, 2048); l.shadow.radius = 5; return l }, [plain]), rim = useMemo(() => new T.DirectionalLight('#a9c8ff', 1.7), [])
  useEffect(() => { const maker = new T.PMREMGenerator(gl), room = new RoomEnvironment(), map = maker.fromScene(room, .04).texture; scene.environment = map; scene.environmentIntensity = .55; return () => { scene.environment = null; map.dispose(); maker.dispose() } }, [scene, gl])
  useEffect(() => { const c = sun.shadow.camera; c.left = c.bottom = -reach; c.right = c.top = reach; c.near = .5; c.far = 9; c.updateProjectionMatrix(); sun.shadow.bias = -.0004; sun.shadow.normalBias = reach * .0035 }, [sun, reach])
  const kit = useMemo(() => ({ x: new T.Vector3(), y: new T.Vector3(), z: new T.Vector3() }), [])
  useFrame(({ camera, controls }) => {
    const at = (controls as unknown as { target?: T.Vector3 } | null)?.target; if (!at) return
    camera.matrixWorld.extractBasis(kit.x, kit.y, kit.z); sun.target.position.copy(at); sun.target.updateMatrixWorld(); rim.target.position.copy(at); rim.target.updateMatrixWorld()
    sun.position.copy(kit.z).multiplyScalar(.8).addScaledVector(kit.x, -.75).addScaledVector(kit.y, .7).setLength(4.5).add(at); rim.position.copy(kit.z).multiplyScalar(-.6).addScaledVector(kit.x, .9).addScaledVector(kit.y, .35).setLength(4).add(at)
  })
  return <><primitive object={sun} /><primitive object={sun.target} /><primitive object={rim} /><primitive object={rim.target} /></>
}
/** The two borders of the opening view wander to and fro. */
function Slices() { useFrame(({ clock }) => { const t = clock.elapsedTime; look.borders.value.set(-.055 + Math.sin(t * .42) * .075, .085 + Math.sin(t * .42 + .9) * .075) }); return null }
/** A pool of light under the feet. */
function Floor({ live, view }: { live: MutableRefObject<Live | null>; view: MutableRefObject<View> }) {
  const mesh = useRef<T.Mesh>(null), show = useRef(1)
  const material = useMemo(() => new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uShow: { value: 1 } }, vertexShader: 'varying vec2 vAt; void main() { vAt = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec2 vAt; uniform float uShow; void main() { float r = length(vAt), pool = pow(smoothstep(1.15, 0., r), 1.7), foot = exp(-dot(vAt - vec2(0., .02), vAt - vec2(0., .02)) * 34.), ring = smoothstep(.006, .001, abs(r - .52)); gl_FragColor = vec4(mix(vec3(.62, .66, .72), vec3(.03, .04, .06), min(1., foot * 1.25)), (pool * .3 + foot * .5 + ring * .3) * uShow); }' }), [])
  useEffect(() => () => material.dispose(), [material])
  useFrame((_, dt) => { const v = view.current, on = !v.only && (live.current?.explode ?? 0) < .12 && v.mode !== 'close'; show.current = T.MathUtils.damp(show.current, on ? 1 : 0, 6, dt); (material.uniforms.uShow as { value: number }).value = show.current; if (mesh.current) mesh.current.visible = show.current > .01 })
  return <mesh ref={mesh} rotation={[-Math.PI / 2, 0, 0]} position={[0, -.004, 0]} material={material}><circleGeometry args={[1.2, 72]} /></mesh>
}
function Tap({ live, view, onPick }: { live: MutableRefObject<Live | null>; view: MutableRefObject<View>; onPick: (i: number) => void }) {
  const { gl, camera, size } = useThree()
  useEffect(() => {
    const el = gl.domElement, down = { x: 0, y: 0, id: -1, many: false }
    const start = (e: PointerEvent) => { if (down.id >= 0) { down.many = true; return } Object.assign(down, { x: e.clientX, y: e.clientY, id: e.pointerId, many: false }) }
    const stop = (e: PointerEvent) => {
      if (e.pointerId !== down.id) return; down.id = -1; const touch = e.pointerType === 'touch'
      if (down.many || Math.hypot(e.clientX - down.x, e.clientY - down.y) > (touch ? 12 : 5) || !live.current) return
      const r = el.getBoundingClientRect(), at = new T.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), l = live.current
      const found = pieceAt(l, view.current, at, camera, l.explode > .5 ? camera.position.length() * (touch ? .008 : .004) : 0); if (found >= 0) onPick(found)
    }
    const drop = () => { down.id = -1 }
    el.addEventListener('pointerdown', start); el.addEventListener('pointerup', stop); el.addEventListener('pointercancel', drop); return () => { el.removeEventListener('pointerdown', start); el.removeEventListener('pointerup', stop); el.removeEventListener('pointercancel', drop) }
  }, [gl, camera, size, live, view, onPick])
  return null
}
/** A warm studio wall. */
function backdrop() {
  const n = 256, canvas = document.createElement('canvas'); canvas.width = canvas.height = n; const c = canvas.getContext('2d')!, image = c.createImageData(n, n)
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const d = Math.hypot((x / n - .66) * 1.15, y / n - .42), g = Math.exp(-d * d * 5.5), k = (y * n + x) * 4, grain = (Math.random() - .5) * 1.8; image.data[k] = 50 + g * 92 + grain; image.data[k + 1] = 57 + g * 88 + grain; image.data[k + 2] = 70 + g * 84 + grain; image.data[k + 3] = 255 }
  c.putImageData(image, 0, 0); const t = new T.CanvasTexture(canvas); t.colorSpace = T.SRGBColorSpace; return t
}
export function Scene({ atlas, view, live, mode, shot, shotKey, reset, spin, card, label, onPick, onReady, onFine, onTick }: { atlas: Atlas | null; view: MutableRefObject<View>; live: MutableRefObject<Live | null>; mode: Mode; shot: Shot; shotKey: string; reset: number; spin: MutableRefObject<boolean>; card: boolean; label: string; onPick: (i: number) => void; onReady: () => void; onFine: (share: number) => void; onTick: (dt: number) => void }) {
  const plain = useMemo(() => typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches, []), [sharp, setSharp] = useState(2), [wall, setWall] = useState<T.Texture | null>(null)
  useEffect(() => { const t = backdrop(); setWall(t); return () => t.dispose() }, [])
  return (
    <Canvas aria-label={label} shadows={plain ? false : { type: T.PCFShadowMap }} dpr={[1, sharp]} camera={{ fov: 24, near: .02, far: 120 }} gl={{ antialias: false, powerPreference: 'high-performance' }}>
      <PerformanceMonitor flipflops={2} onDecline={() => setSharp(d => Math.max(1, d - .35))} />
      {wall ? <primitive attach="background" object={wall} /> : <color attach="background" args={['#5a616e']} />}
      <Lamps plain={plain} reach={Math.max(.12, Math.min(1.25, shot.radius * 1.4))} />
      <Slices /><Ticker onTick={onTick} /><Floor live={live} view={view} />
      {atlas && <Body atlas={atlas} view={view} live={live} plain={plain} onReady={onReady} onFine={onFine} />}
      <Tap live={live} view={view} onPick={onPick} />
      <Rig mode={mode} shot={shot} shotKey={shotKey} reset={reset} live={live} view={view} spin={spin} card={card} />
      <EffectComposer multisampling={plain ? 0 : window.devicePixelRatio > 1.5 ? 2 : 4}>
        <N8AO aoRadius={Math.max(.004, shot.radius * .06)} distanceFalloff={.6} intensity={2.6} color="#1d0f10" halfRes quality={plain ? 'performance' : 'medium'} />
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
        <Vignette offset={.25} darkness={.3} />
        {plain ? <SMAA /> : <></>}
      </EffectComposer>
    </Canvas>
  )
}
function Ticker({ onTick }: { onTick: (dt: number) => void }) { useFrame((_, delta) => { if (!document.hidden) onTick(Math.min(delta, .05)) }, -1); return null }
