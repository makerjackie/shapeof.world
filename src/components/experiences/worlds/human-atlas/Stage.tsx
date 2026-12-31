import { OrbitControls, PerformanceMonitor } from '@react-three/drei'
import { useFine } from '~/components/experiences/world-kit/fine'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { EffectComposer, N8AO, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import { memo, useEffect, useMemo, useRef, useState, type ComponentRef, type MutableRefObject } from 'react'
import * as T from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { isWorldPaused } from '~/lib/world-playback'
import type { Atlas } from './atlas-file'
import { Body, onStage, pieceAt, type Key, type Lives, type Mode, type View } from './Body'
import { bandOf, isUpright, NameMover, type Band, type Tag, type TagRefs } from './Names'
import { film } from '~/components/experiences/world-kit/film'
import { unhurried } from '~/lib/frame-pace'

export type Shot = { at: [number, number, number]; from: [number, number, number]; radius: number; wide: number }
const UP = new T.Vector3(0, 1, 0), THIGHEST = 1.7
/** The part of the picture the words and controls leave free. On a phone that depends on how long the words are, so there it is measured. */
function roomFor(mode: Mode, upright: boolean, { width, height }: { width: number; height: number }, card: boolean, names: boolean, band: Band | null, above: boolean) {
  // Seen from above, the legs hang below what the knife shows, so that goes higher up.
  const free = band && !card ? { y: T.MathUtils.lerp(band.top, band.bottom, upright && above ? .36 : .5), height: Math.max(upright ? .26 : .4, band.bottom - band.top - .04) } : null
  if (upright) return card ? { x: .5, y: .3, width: .9, height: .3 } : { x: .5, y: .585, height: .4, ...free, width: mode === 'whole' ? .94 : mode === 'close' ? names ? .62 : .84 : names ? .8 : .92 }
  if (height <= 510 && free && mode !== 'whole') return { x: mode === 'layers' || mode === 'cut' ? .64 : .68, width: names ? .38 : .56, ...free }
  if (height <= 510) return { x: card ? .5 : mode === 'layers' || mode === 'cut' ? .64 : .68, y: mode === 'layers' ? .49 : mode === 'apart' ? .43 : mode === 'close' ? .54 : .47, width: card ? .34 : names ? .38 : .56, height: mode === 'layers' || mode === 'cut' ? .52 : mode === 'apart' ? .58 : mode === 'close' ? .56 : .76 }
  return card ? { x: .53, y: .47, width: .4, height: .72 } : mode === 'whole' ? { x: .69, y: .455, width: .6, height: .82 } : mode === 'apart' ? { x: .675, y: .435, width: .61, height: .7 } : mode === 'close' ? { x: .665, y: .47, width: names ? .4 : .56, height: .6 } : { x: Math.min(.7, Math.max(.66, .5 + 235 / width)), y: .455, width: (names ? .46 : .58) * Math.min(1, (width / 1300) ** 1.5), height: .69 } /* beside the tabs; on a tablet the names need their share too */
}
/** Flies to each view, then leaves the camera to the visitor. */
function Rig({ mode, shot, shotKey, reset, lives, view, spin, card, names }: { mode: Mode; shot: Shot; shotKey: string; reset: number; lives: Lives; view: MutableRefObject<View>; spin: MutableRefObject<boolean>; card: boolean; names: boolean }) {
  const { camera, size, gl } = useThree(), controls = useRef<ComponentRef<typeof OrbitControls>>(null), upright = isUpright(size), covered = card && (mode !== 'apart' || shotKey.startsWith('lone')), [band, setBand] = useState<Band | null>(null), [again, setAgain] = useState(0), above = shot.from[1] > 1, room = roomFor(mode, upright, size, covered, names, band, above)
  const flight = useRef<{ t: number; from: T.Vector3; to: T.Vector3; a: T.Vector3; b: T.Vector3 } | null>(null), shift = useRef<{ x: number; y: number } | null>(null), first = useRef(true), hold = useRef(false), sway = useRef(0), last = useRef(-1), was = useRef(''), level = useRef<number | null>(null), look = useRef(0)
  const fit = (radius: number, wide: number, room_ = room) => { const half = Math.tan(T.MathUtils.degToRad((camera as T.PerspectiveCamera).fov / 2)); return Math.max(radius / (half * room_.height), wide / (half * size.width / size.height * room_.width)) }
  useEffect(() => {
    const left = bandOf(gl.domElement, size); setBand(left)
    const to = new T.Vector3(...shot.from).normalize().multiplyScalar(fit(shot.radius, shot.wide, roomFor(mode, upright, size, covered, names, left, above))), orbit = controls.current, target = new T.Vector3(...shot.at); hold.current = false; level.current = null
    // The laid-out pieces keep their place when one of them is picked.
    if (mode === 'apart' && !shotKey.startsWith('lone') && !first.current && was.current === `${shotKey}${reset}`) { hold.current = true; return }
    // A close-up still on its way: stay here until it is ready.
    if (shotKey === 'waiting') return
    const before = was.current, close = shotKey.startsWith('organ-'); was.current = `${shotKey}${reset}`
    // A close-up and a body never stand here together: one replaces the other at once. Flying across would pass through a leg or empty air, so start near the goal. The same after one piece was looked at alone.
    if (before !== was.current && (close || /^(organ|lone)-/.test(before)) && orbit && !first.current) { shift.current = null; flight.current = { t: 0, from: to.clone().multiplyScalar(close ? 1.7 : 1.14).applyAxisAngle(UP, close ? -.5 : -.3), to, a: target, b: target }; return }
    if (first.current || !orbit) { camera.position.copy(target).add(to); orbit?.target.copy(target); camera.lookAt(target); orbit?.update(); first.current = false }
    else flight.current = { t: 0, from: camera.position.clone().sub(orbit.target), to, a: orbit.target.clone(), b: target }
    // Changing the size of the window keeps the picture; turning the phone sets it up again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shotKey, upright, reset, camera, card, again])
  useFrame((_, delta) => {
    const orbit = controls.current, f = flight.current, dt = Math.min(delta, .05), v = view.current, l = lives.current[onStage(v)[0]]; if (!(camera instanceof T.PerspectiveCamera) || !orbit) return
    v.flying = !!f
    // A line of words more or less under the picture changes how much room it has.
    if ((look.current += delta) > .3) { look.current = 0; const now = bandOf(gl.domElement, size); if (now && band && !card && !hold.current && Math.abs(now.bottom - band.bottom) > .012) { if (mode === 'apart') setBand(now); else setAgain(n => n + 1) } }
    if (f) {
      f.t = v.still ? 1 : Math.min(1, f.t + dt / 1.6); const e = f.t * f.t * f.t * (f.t * (f.t * 6 - 15) + 10), a = new T.Spherical().setFromVector3(f.from), b = new T.Spherical().setFromVector3(f.to), swing = Math.atan2(Math.sin(b.theta - a.theta), Math.cos(b.theta - a.theta))
      // The aim moves in step with the distance, so what it flies to stays in the picture.
      const r = Math.exp(T.MathUtils.lerp(Math.log(a.radius), Math.log(b.radius), e)), way = Math.abs(b.radius / a.radius - 1) < .15 ? e : (r - a.radius) / (b.radius - a.radius)
      orbit.target.lerpVectors(f.a, f.b, way); camera.position.copy(orbit.target).add(new T.Vector3().setFromSpherical(new T.Spherical(r, T.MathUtils.lerp(a.phi, b.phi, e), a.theta + swing * e))); camera.lookAt(orbit.target)
      if (f.t === 1) { flight.current = null; sway.current = 0; orbit.update() }
    } else if (mode === 'apart' && l && !v.alone) {
      // The more the body comes apart, the further back the camera goes, until someone takes over.
      if (v.explode !== last.current) { last.current = v.explode; hold.current = false }
      if (!hold.current) {
        const far = T.MathUtils.smoothstep(l.explode, .42, 1), near = T.MathUtils.smoothstep(l.explode, 0, .5), want = T.MathUtils.lerp(fit(.95 + near * .3, .5 + near * .62), fit(l.sheet.height / 2 * 1.02, l.sheet.width / 2 * 1.02), far), way = camera.position.clone().sub(orbit.target), s = new T.Spherical().setFromVector3(way), k = 1 - Math.exp(-4 * dt)
        s.radius += (want - s.radius) * k; s.theta += (T.MathUtils.lerp(.3, 0, far) - s.theta) * k; s.phi += (T.MathUtils.lerp(1.5, Math.PI / 2, far) - s.phi) * k; orbit.target.lerp(new T.Vector3(0, .86, 0), k); camera.position.copy(orbit.target).add(way.setFromSpherical(s))
      }
    } else if (spin.current && !v.still && !isWorldPaused() && (mode === 'whole' && !v.alone || mode === 'close' || v.alone)) {
      const was = sway.current; sway.current += dt
      const turn = (mode === 'close' || v.alone ? .5 : .26) * (Math.sin(sway.current * .32) - Math.sin(was * .32)); camera.position.sub(orbit.target).applyAxisAngle(UP, turn).add(orbit.target)
    }
    // The eye goes down with the knife.
    if (mode === 'cut' && v.way === 'y' && !v.alone && !f) { const y = THIGHEST * (1 - v.cut) * .97, by = level.current === null ? 0 : (y - level.current) * (1 - Math.exp(-9 * dt)); level.current = level.current === null ? orbit.target.y : level.current + by; orbit.target.y += by; camera.position.y += by } else level.current = null
    const flat = mode === 'apart' && (l?.explode ?? 0) > .8; orbit.enableRotate = !flat; orbit.mouseButtons.LEFT = flat ? T.MOUSE.PAN : T.MOUSE.ROTATE; orbit.touches.ONE = flat ? T.TOUCH.PAN : T.TOUCH.ROTATE
    const x = (room.x - .5) * size.width, y = (room.y - .5) * size.height, now = shift.current ??= { x, y }; now.x = T.MathUtils.damp(now.x, x, 3.5, delta); now.y = T.MathUtils.damp(now.y, y, 3.5, delta)
    camera.setViewOffset(size.width, size.height, -now.x, -now.y, size.width, size.height)
    film({ camera, orbit, view: v, lives: lives.current, delta })
  })
  return <OrbitControls ref={controls} makeDefault enableDamping zoomToCursor dampingFactor={.07} minDistance={.03} maxDistance={60} minPolarAngle={.1} maxPolarAngle={3} onStart={() => { flight.current = null; spin.current = false; hold.current = true }} />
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
/** A pool of light under the feet. */
function Floor({ who, lives, view }: { who: Key; lives: Lives; view: MutableRefObject<View> }) {
  const mesh = useRef<T.Mesh>(null), show = useRef(0)
  const material = useMemo(() => new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uShow: { value: 1 } }, vertexShader: 'varying vec2 vAt; void main() { vAt = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec2 vAt; uniform float uShow; void main() { float r = length(vAt), pool = pow(smoothstep(1.15, 0., r), 1.7), foot = exp(-dot(vAt - vec2(0., .02), vAt - vec2(0., .02)) * 34.), ring = smoothstep(.006, .001, abs(r - .34)); gl_FragColor = vec4(mix(vec3(.62, .66, .72), vec3(.03, .04, .06), min(1., foot * 1.25)), (pool * .22 + foot * .5 + ring * .26) * uShow); }' }), [])
  useEffect(() => () => material.dispose(), [material])
  useFrame((_, dt) => { const v = view.current, l = lives.current[who], on = !!l?.on && !v.alone && l.explode < .12 && v.mode !== 'close'; show.current = T.MathUtils.damp(show.current, on ? 1 : 0, 6, dt); (material.uniforms.uShow as { value: number }).value = show.current; if (mesh.current) { mesh.current.visible = show.current > .01; if (l) { mesh.current.position.x = l.root.position.x; mesh.current.position.z = l.root.position.z } } })
  return <mesh ref={mesh} rotation={[-Math.PI / 2, 0, 0]} position={[0, -.004, 0]} material={material}><circleGeometry args={[1.2, 72]} /></mesh>
}
function Tap({ lives, view, onPick }: { lives: Lives; view: MutableRefObject<View>; onPick: (key: Key, i: number) => void }) {
  const { gl, camera, size } = useThree()
  useEffect(() => {
    const el = gl.domElement, down = { x: 0, y: 0, id: -1, many: false }
    const start = (e: PointerEvent) => { if (down.id >= 0) { down.many = true; return } Object.assign(down, { x: e.clientX, y: e.clientY, id: e.pointerId, many: false }) }
    const stop = (e: PointerEvent) => {
      if (e.pointerId !== down.id) return; down.id = -1; const touch = e.pointerType === 'touch'
      if (down.many || Math.hypot(e.clientX - down.x, e.clientY - down.y) > (touch ? 12 : 5)) return
      const r = el.getBoundingClientRect(), at = new T.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2); let best: { key: Key; index: number; distance: number } | null = null
      for (const l of Object.values(lives.current)) { if (!l?.on) continue; const found = pieceAt(l, view.current, at, camera, l.explode > .5 ? camera.position.length() * (touch ? .008 : .004) : 0); if (found && (!best || found.distance < best.distance)) best = { key: l.key, ...found } }
      if (best) onPick(best.key, best.index)
    }
    const drop = () => { down.id = -1 }
    el.addEventListener('pointerdown', start); el.addEventListener('pointerup', stop); el.addEventListener('pointercancel', drop); return () => { el.removeEventListener('pointerdown', start); el.removeEventListener('pointerup', stop); el.removeEventListener('pointercancel', drop) }
  }, [gl, camera, size, lives, view, onPick])
  return null
}
/** A warm studio wall. */
function backdrop() {
  const n = 256, canvas = document.createElement('canvas'); canvas.width = canvas.height = n; const c = canvas.getContext('2d')!, image = c.createImageData(n, n)
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const d = Math.hypot((x / n - .66) * 1.15, y / n - .42), g = Math.exp(-d * d * 5.5), k = (y * n + x) * 4, grain = (Math.random() - .5) * 1.8; image.data[k] = 50 + g * 92 + grain; image.data[k + 1] = 57 + g * 88 + grain; image.data[k + 2] = 70 + g * 84 + grain; image.data[k + 3] = 255 }
  c.putImageData(image, 0, 0); const t = new T.CanvasTexture(canvas); t.colorSpace = T.SRGBColorSpace; return t
}
/**
 * The finishing touches. Drawing this again rebuilds every pass and its buffers, and the scene is drawn again
 * at each step of a slider, so it stands apart and the reach of the shade is changed in place.
 */
const Finish = memo(function Finish({ plain, reach }: { plain: boolean; reach: MutableRefObject<number> }) {
  const shade = useRef<ComponentRef<typeof N8AO>>(null)
  useFrame(() => { const c = shade.current?.configuration; if (c && c.aoRadius !== reach.current) c.aoRadius = reach.current })
  return (
    <EffectComposer multisampling={plain ? 0 : window.devicePixelRatio > 1.5 ? 2 : 4}>
      <N8AO ref={shade} aoRadius={.05} distanceFalloff={.6} intensity={2.6} color="#1d0f10" halfRes quality={plain ? 'performance' : 'medium'} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      <Vignette offset={.25} darkness={.3} />
      {plain ? <SMAA /> : <></>}
    </EffectComposer>
  )
})
type SceneProps = { bodies: Partial<Record<Key, Atlas>>; view: MutableRefObject<View>; lives: Lives; mode: Mode; shot: Shot; shotKey: string; reset: number; spin: MutableRefObject<boolean>; card: boolean; label: string; tags: readonly Tag[]; tagRefs: TagRefs; frame: Partial<Record<Key, T.Box3>>; onPick: (key: Key, i: number) => void; onReady: (key: Key) => void; onFine: (share: number) => void; onTick: (dt: number) => void }
export function Scene({ bodies, view, lives, mode, shot, shotKey, reset, spin, card, label, tags, tagRefs, frame, onPick, onReady, onFine, onTick }: SceneProps) {
  const plain = useMemo(() => typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches, []), [sharp, setSharp] = useState(2), [wall, setWall] = useState<T.Texture | null>(null)
  const shade = useRef(.05); shade.current = Math.max(.004, shot.radius * .06)
  useEffect(() => { const t = backdrop(); setWall(t); return () => t.dispose() }, [])
  const [dpr, watching] = useFine([1, sharp], 0.5)
  return (
    <Canvas aria-label={label} shadows={plain ? false : { type: T.PCFShadowMap }} dpr={dpr} camera={{ fov: 24, near: .02, far: 120 }} gl={{ antialias: false, powerPreference: 'high-performance' }}>
      {watching}
      <PerformanceMonitor flipflops={2} onDecline={() => { if (!unhurried()) setSharp(d => Math.max(1, d - .35)) }} />
      {wall ? <primitive attach="background" object={wall} /> : <color attach="background" args={['#5a616e']} />}
      <Lamps plain={plain} reach={Math.max(.12, Math.min(1.25, shot.radius * 1.4))} />
      <Ticker onTick={onTick} /><Floor who="her" lives={lives} view={view} /><Floor who="him" lives={lives} view={view} />
      {(['her', 'him', 'part'] as const).map(k => bodies[k] && <Body key={`${k}-${bodies[k].file}`} who={k} atlas={bodies[k]} view={view} lives={lives} plain={plain} onReady={onReady} onFine={onFine} />)}
      <Tap lives={lives} view={view} onPick={onPick} />
      <Rig mode={mode} shot={shot} shotKey={shotKey} reset={reset} lives={lives} view={view} spin={spin} card={card} names={tags.length > 0} />
      <NameMover tags={tags} refs={tagRefs} lives={lives} view={view} frame={frame} />
      <Finish plain={plain} reach={shade} />
    </Canvas>
  )
}
function Ticker({ onTick }: { onTick: (dt: number) => void }) { useFrame((_, delta) => { if (!document.hidden) onTick(Math.min(delta, .05)) }, -1); return null }
