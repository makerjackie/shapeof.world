import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useFine } from '~/components/experiences/world-kit/fine'
import { Html, OrbitControls, PerformanceMonitor } from '@react-three/drei'
import { DepthOfField, EffectComposer, N8AO, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing'
import { ToneMappingMode, type DepthOfFieldEffect } from 'postprocessing'
import { Suspense, useEffect, useMemo, useRef, useState, type ComponentRef, type MutableRefObject, type RefObject } from 'react'
import * as T from 'three'
import { Pin } from '~/components/experiences/world-kit'
import { isWorldPaused } from '~/lib/world-playback'
import { MARKS, TALL_MARKS, type Mark, type PieceId } from './content'
import { BALANCE, FORK, handSeconds, LINE, smallSeconds, wheel, type Point, type WatchState } from './model'
import type { Step } from './slowmo'
import { FACING, partsOf, placeOf, type Stage } from './stages'
import { extent, follow, Watch, type Parts, type View } from './Watch'
import { film } from '~/components/experiences/world-kit/film'

export type Focus = { step: Step; exit: boolean } | null
const line = -LINE * Math.PI / 180, X = new T.Vector3(1, 0, 0), UP = new T.Vector3(0, 1, 0), FORWARD = new T.Vector3(0, 0, 1)
/** Along the line from escape wheel to balance, and to its left; the close-up squares up to it. */
const local = (d: number, left = 0): Point => [FORK[0] + Math.cos(line) * d + Math.sin(line) * left, FORK[1] - Math.sin(line) * d + Math.cos(line) * left]
/** Where to look for one step: the pin in the fork, or the stone at work (entry stone on one beat, exit on the next). */
const detail = ({ step, exit }: { step: Step; exit: boolean }): Point => step === 'push' ? local(3.6) : local(-.45, (step === 'kick') === exit ? -1.15 : 1.15)

/** Dial up, bridges up, standing with the dial to the visitor, or lying on its side to come apart along the screen. */
const turned = (angle: number) => new T.Quaternion().setFromAxisAngle(X, angle)
const FACE_UP = turned(Math.PI / 2), BACK_UP = turned(-Math.PI / 2), STANDING = turned(Math.PI)
const SIDEWAYS = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(new T.Vector3(0, 0, 1), new T.Vector3(0, -1, 0), new T.Vector3(1, 0, 0)))
/** The four stops about the hands, seen from the dial. */
const DIAL_SIDE = new Set<Stage>(['worn', 'seconds', 'minutes', 'hours', 'hands'])
const poseOf = (stage: Stage, upright: boolean, piece: PieceId | null) => DIAL_SIDE.has(stage) || (stage === 'part' && piece && FACING.has(piece)) ? FACE_UP : stage === 'held' ? STANDING : stage === 'apart' ? upright ? FACE_UP : SIDEWAYS : BACK_UP

/** `at` in the watch's own frame; `from` is the way to the camera; radius and wide must fit in the free part of the screen. */
type Shot = { at: T.Vector3Tuple; from: T.Vector3Tuple; radius: number; wide: number }
function shotFor(stage: Stage, upright: boolean, focus: Focus, back: boolean, box: T.Box3 | null): Shot {
  const side: T.Vector3Tuple = [-Math.sin(line) * .4, .92, Math.cos(line) * .4], tall: T.Vector3Tuple = [-Math.cos(line) * .36, .93, -Math.sin(line) * .36]
  switch (stage) {
    case 'worn': return upright ? { at: [0, 0, 0], from: [-.62, .92, .62], radius: 30, wide: 27 } : { at: [0, 1, 0], from: [-.36, .92, .56], radius: 27, wide: 34 }
    case 'held': return upright ? { at: [0, 0, 0], from: [-.42, .16, back ? -.9 : .9], radius: 27, wide: 24 } : { at: [0, 0, 0], from: [-.42, .16, back ? -.9 : .9], radius: 25, wide: 30 }
    case 'apart': return upright ? { at: [0, 0, 0], from: [-.36, .46, .82], radius: 43, wide: 23 } : { at: [0, 0, -2], from: [-.62, .3, .78], radius: 24, wide: 60 }
    case 'spring': return upright ? { at: [9.4, 3, 4], from: [-.25, .72, .72], radius: 12, wide: 15.6 } : { at: [9.4, 3.4, 4.2], from: [-.34, .74, .72], radius: 10.6, wide: 14.5 }
    case 'train': return upright ? { at: [-.6, 0, 1.2], from: [-.15, 1, .32], radius: 11, wide: 12.4 } : { at: [-.4, .6, 1.2], from: [-.24, .94, .42], radius: 9.8, wide: 11.6 }
    case 'escape':
      if (focus) { const [x, y] = detail(focus), r = focus.step === 'push' ? 1.85 : 1.6; return { at: [x, y, 1.9], from: upright ? [-Math.cos(line) * .3, .95, -Math.sin(line) * .3] : [-Math.sin(line) * .36, .93, Math.cos(line) * .36], radius: r, wide: r } }
      return upright ? { at: [...local(1.5), 1.9], from: tall, radius: 5.4, wide: 3.1 } : { at: [...local(1.35), 1.9], from: side, radius: 2.9, wide: 5 }
    case 'balance': return { at: [BALANCE[0], BALANCE[1], 2.8], from: upright ? [-.3, .86, .5] : [-.4, .78, .6], radius: 6, wide: 6.4 }
    case 'seconds': return { at: [-3.7, -4.2, -1], from: upright ? [.03, 1, .16] : [.05, 1, .2], radius: 6.4, wide: 7 }
    case 'minutes': return { at: [0, 0, -2], from: upright ? [.04, 1, .18] : [.08, 1, .26], radius: 13.6, wide: 14 }
    case 'hours': return { at: [0, 0, -2.4], from: upright ? [-.16, .9, .44] : [-.26, .86, .5], radius: 12.6, wide: 13.6 }
    case 'hands': return { at: [0, 0, -2.4], from: upright ? [-.1, 1, .3] : [-.2, .95, .4], radius: 19.5, wide: 21 }
    case 'part': {
      const c = new T.Vector3(), d = new T.Vector3(10, 10, 10); if (box && !box.isEmpty()) { box.getCenter(c); box.getSize(d) }
      const half = Math.max(d.x, d.y, 3.4) / 2
      return { at: [c.x, c.y, c.z], from: upright ? [-.24, .8, .6] : [-.36, .72, .6], radius: Math.hypot(half * .86, d.z / 2) * 1.06, wide: half * 1.1 }
    }
  }
}
const isUpright = ({ width, height }: { width: number; height: number }) => width <= 720 || width / height < .9
/** The part of the picture the controls leave free. */
function roomFor(stage: Stage, upright: boolean, height: number, focus: Focus) {
  if (stage === 'part') return upright ? { x: .5, y: .64, width: .84, height: .46 } : height <= 510 ? { x: .71, y: .48, width: .5, height: .72 } : { x: .65, y: .47, width: .56, height: .72 }
  if (upright) return stage === 'worn' ? { x: .5, y: .6, width: .94, height: .42 } : stage === 'held' ? { x: .5, y: .58, width: .94, height: .42 } : stage === 'apart' ? { x: .5, y: .565, width: .8, height: .46 } : { x: .5, y: .615, width: .94, height: .38 }
  if (height <= 510) return stage === 'apart' ? { x: .64, y: .5, width: .68, height: .7 } : stage === 'worn' || stage === 'held' ? { x: .68, y: .5, width: .6, height: .7 } : { x: .7, y: .56, width: .58, height: .58 }
  if (stage === 'apart') return { x: .58, y: .5, width: .8, height: .5 }
  if (stage === 'hours' || stage === 'hands') return { x: .66, y: .45, width: .62, height: .6 }
  if (stage === 'escape') return { x: focus ? .67 : .62, y: focus ? .52 : .5, width: focus ? .7 : .72, height: .64 }
  return { x: .66, y: stage === 'worn' ? .5 : .48, width: .62, height: .68 }
}

/** How the lamps stand: turned about the vertical, for which camera bearing, and tipped from overhead towards the visitor. */
const LAMPS: Record<Stage, { turn: number; bearing: number; tip: number }> = {
  worn: { turn: .1, bearing: -.57, tip: 0 }, held: { turn: 0, bearing: 0, tip: 1.2 }, apart: { turn: 0, bearing: 0, tip: 0 },
  spring: { turn: 0, bearing: -.46, tip: 0 }, train: { turn: 0, bearing: -.46, tip: 0 }, escape: { turn: -.3, bearing: -line, tip: 0 }, balance: { turn: -.2, bearing: -.5, tip: 0 },
  seconds: { turn: 0, bearing: .5, tip: 0 }, minutes: { turn: 0, bearing: .46, tip: 0 }, hours: { turn: 0, bearing: -.46, tip: 0 }, hands: { turn: 0, bearing: -.46, tip: 0 }, part: { turn: 0, bearing: -.54, tip: 0 },
}
/** The lamps walk round with the visitor, a little slower, so no side goes dark and the finishes still move. */
function Lamps({ stage, sun }: { stage: Stage; sun: T.DirectionalLight }) {
  const at = useRef<number | null>(null), clock = useRef(0), bearing = useRef<number | null>(null), tip = useRef(LAMPS[stage].tip), roll = useRef(0)
  const upright = isUpright(useThree(s => s.size)), sideways = stage === 'apart' && !upright
  const kit = useMemo(() => ({ spin: new T.Quaternion(), part: new T.Quaternion(), euler: new T.Euler(), way: new T.Vector3() }), [])
  useEffect(() => {
    const reach = stage === 'apart' ? 84 : stage === 'worn' || stage === 'held' ? 40 : stage === 'part' || stage === 'hands' ? 27 : 19, c = sun.shadow.camera
    c.left = c.bottom = -reach; c.right = c.top = reach; c.near = 20; c.far = 260; c.updateProjectionMatrix(); sun.shadow.normalBias = reach / 900
    // Taken apart, the layers would only stand in each other's light.
    sun.shadow.intensity = stage === 'apart' ? .12 : 1
  }, [stage, sun])
  useFrame(({ scene, camera, controls }, delta) => {
    const target = (controls as unknown as { target?: T.Vector3 } | null)?.target
    if (!target) return
    const way = kit.way.copy(camera.position).sub(target).normalize(), now = Math.atan2(way.x, way.z), last = bearing.current ?? now
    bearing.current = last + Math.atan2(Math.sin(now - last), Math.cos(now - last))
    // Laid out sideways, the faces look left and right, so the overhead lamp goes to whichever side is seen.
    const lamp = LAMPS[stage], to = sideways ? .2 * T.MathUtils.clamp(way.x * 2.6, -1, 1) : lamp.turn + (bearing.current - lamp.bearing) * (stage === 'held' ? 1 : .88), over = sideways ? -1.1 * T.MathUtils.clamp(way.x * 2.6, -1, 1) : 0
    clock.current += Math.min(delta, .05)
    at.current = T.MathUtils.damp(at.current ?? to, to, 2.4, delta); tip.current = T.MathUtils.damp(tip.current, lamp.tip + (stage === 'part' ? Math.max(0, Math.acos(way.y) - .8) : 0), 2.4, delta); roll.current = T.MathUtils.damp(roll.current, over, 2.4, delta)
    kit.spin.setFromAxisAngle(UP, at.current + Math.sin(clock.current * .32) * (stage === 'escape' ? .035 : .1)).multiply(kit.part.setFromAxisAngle(FORWARD, roll.current)).multiply(kit.part.setFromAxisAngle(X, tip.current))
    sun.position.set(-13, 22, -12).multiplyScalar(4.4).applyQuaternion(kit.spin)
    // three negates each angle to undo the turn, so hand it the angles of the inverse, negated.
    const e = kit.euler.setFromQuaternion(kit.spin.invert(), 'XYZ'); scene.environmentRotation.set(-e.x, -e.y, -e.z, 'XYZ')
  })
  return null
}

function Clock({ onTick }: { onTick: (dt: number) => void }) {
  useFrame((_, delta) => { if (!document.hidden && !isWorldPaused()) onTick(Math.min(delta, .05)) })
  return null
}

/** Dots that stay on their part while it moves. */
function Marks({ stage, focus, open, quiet, parts, names, onPick, picked, hover }: { stage: Stage; quiet: boolean; focus: Focus; open: number; parts: MutableRefObject<Parts>; names: (mark: Mark) => string; onPick: (p: PieceId) => void; picked: PieceId | null; hover: PieceId | null }) {
  const upright = isUpright(useThree(s => s.size))
  const marks = useMemo<Mark[]>(() => {
    if (stage === 'apart' && upright) return TALL_MARKS
    if (stage !== 'escape') return MARKS[stage] ?? []
    const lower = focus && focus.step !== 'push' && (focus.step === 'kick') === focus.exit
    const stone: Mark = { piece: 'stone', part: 'fork', at: [...local(.35, lower ? -1.62 : 1.62), 2.05], always: true }
    const fork: Mark = { piece: 'fork', part: 'fork', at: [...local(2), 2.05], always: !focus }, pin: Mark = { piece: 'pin', part: 'balance', at: [...local(4.35, .62), 2.1], always: true }
    if (focus) return focus.step === 'push' ? [pin, fork] : [stone]
    return [{ piece: 'escape', part: 'escape', at: [...local(-3.6, 1.15), 2], always: true }, stone, fork, { ...pin, always: false }, { piece: 'balance', part: 'balance', at: [...local(2.5, 3.12), 3.05], always: true }]
  }, [stage, focus, upright])
  if ((stage === 'apart' && open < .55) || quiet) return null
  // The hands are there to be caught, so their names must not be in the way.
  const still = stage === 'hours' || stage === 'hands'
  return <>{marks.map(m => <Follow key={`${stage}-${m.part}-${m.piece}`} mark={m} parts={parts} still={still && m.piece === 'hands'}><Pin label={names(m)} always={picked ? picked === m.piece : m.always || hover === m.piece} onClick={() => onPick(m.piece)} /></Follow>)}</>
}
function Follow({ mark, parts, still, children }: { mark: Mark; still: boolean; parts: MutableRefObject<Parts>; children: React.ReactNode }) {
  const group = useRef<T.Group>(null)
  useFrame(() => { if (group.current) follow(parts.current, mark.part, mark.at, !!mark.turns, group.current.position) })
  return <group ref={group}><Html center zIndexRange={[1, 0]} pointerEvents={still ? 'none' : 'auto'} className={still ? 'wm-still' : undefined}>{children}</Html></group>
}

/** Flies the camera and turns the watch together, then leaves both to the visitor. */
function Rig({ stage, focus, back, reset, watch, spin, parts, piece }: { parts: MutableRefObject<Parts>; piece: PieceId | null; stage: Stage; focus: Focus; back: boolean; reset: number; watch: RefObject<T.Group | null>; spin: MutableRefObject<boolean> }) {
  const { camera, size } = useThree(), controls = useRef<ComponentRef<typeof OrbitControls>>(null)
  const flight = useRef<{ t: number; from: T.Vector3; to: T.Vector3; a: T.Vector3; b: T.Vector3; p: T.Quaternion; q: T.Quaternion; seconds: number; bend: number } | null>(null)
  const upright = isUpright(size), room = roomFor(stage, upright, size.height, focus), shift = useRef<{ x: number; y: number } | null>(null), first = useRef(true), was = useRef(stage)
  const narrow = size.width / size.height
  useEffect(() => {
    if (!(camera instanceof T.PerspectiveCamera) || !watch.current) return
    const box = stage === 'part' && piece ? extent(parts.current, partsOf(piece), name => placeOf('part', name, 1, false, 1, piece), piece === 'hands') : null
    const shot = shotFor(stage, upright, focus, back, box), half = Math.tan(T.MathUtils.degToRad(camera.fov / 2)), pose = poseOf(stage, upright, piece)
    const distance = Math.max(shot.radius / (half * room.height), shot.wide / (half * narrow * room.width))
    const target = new T.Vector3(...shot.at).applyQuaternion(pose), to = new T.Vector3(...shot.from).normalize().multiplyScalar(distance), orbit = controls.current
    if (first.current || !orbit) {
      camera.position.copy(target).add(to); orbit?.target.copy(target); camera.lookAt(target); orbit?.update(); watch.current.quaternion.copy(pose); first.current = false
    } else flight.current = {
      t: 0, from: camera.position.clone().sub(orbit.target), to, a: orbit.target.clone(), b: target, p: watch.current.quaternion.clone(), q: pose.clone(),
      seconds: stage === 'escape' && focus ? 1.1 : was.current === stage ? 1.6 : 2.2, bend: 0,
    }
    was.current = stage
    // Changing the size of the window keeps the picture; turning the phone sets it up again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, upright, reset, focus, back, camera, watch, stage === 'part' ? piece : null])
  useFrame((_, delta) => {
    if (!(camera instanceof T.PerspectiveCamera)) return
    const orbit = controls.current, f = flight.current, dt = Math.min(delta, .05)
    if (f && orbit) {
      f.t = Math.min(1, f.t + dt / f.seconds)
      const e = f.t * f.t * f.t * (f.t * (f.t * 6 - 15) + 10), a = new T.Spherical().setFromVector3(f.from), b = new T.Spherical().setFromVector3(f.to)
      let swing = b.theta - a.theta; swing = Math.atan2(Math.sin(swing), Math.cos(swing))
      const way = new T.Spherical(Math.exp(T.MathUtils.lerp(Math.log(a.radius), Math.log(b.radius), e)), T.MathUtils.lerp(a.phi, b.phi, e), a.theta + swing * e)
      orbit.target.lerpVectors(f.a, f.b, e); camera.position.copy(orbit.target).add(new T.Vector3().setFromSpherical(way)); camera.lookAt(orbit.target)
      watch.current?.quaternion.slerpQuaternions(f.p, f.q, e)
      if (f.t === 1) { flight.current = null; orbit.update() }
    } else if (orbit && spin.current && (stage === 'held' || stage === 'part')) {
      // It turns by itself until someone takes hold of it.
      camera.position.sub(orbit.target).applyAxisAngle(UP, dt * (stage === 'held' ? .24 : .16)).add(orbit.target)
    }
    const x = (room.x - .5) * size.width, y = (room.y - .5) * size.height, now = shift.current ??= { x, y }
    now.x = T.MathUtils.damp(now.x, x, 3.5, delta); now.y = T.MathUtils.damp(now.y, y, 3.5, delta)
    camera.setViewOffset(size.width, size.height, -now.x, -now.y, size.width, size.height)
    film({ camera, orbit, watch: watch.current, delta })
  })
  // On the wrist the view stays on this side of the arm; off it, the watch can be turned all the way round.
  const limits = stage === 'worn' ? { minAzimuthAngle: -1.5, maxAzimuthAngle: .7, minPolarAngle: .12, maxPolarAngle: 1.12, maxDistance: 210 } : { minAzimuthAngle: -Infinity, maxAzimuthAngle: Infinity, minPolarAngle: .05, maxPolarAngle: stage === 'held' || stage === 'apart' || stage === 'part' ? 3.05 : 1.45, maxDistance: 620 }
  return <OrbitControls ref={controls} makeDefault enablePan={false} enableDamping dampingFactor={.07} minDistance={6} {...limits} onStart={() => { flight.current = null; spin.current = false; if (watch.current) watch.current.quaternion.copy(poseOf(stage, upright, piece)) }} />
}

/** A shallow lens in the close-up, nearly everything sharp in the wider views. */
const DEPTH: Record<Stage, [range: number, blur: number]> = { worn: [30, 2.6], held: [60, 1.2], apart: [170, 1], spring: [22, 1.6], train: [26, 1.2], escape: [3.4, 3.2], balance: [12, 2], seconds: [30, 1], minutes: [40, 1], hours: [40, 1], hands: [50, 1], part: [60, .8] }
function Lens({ stage }: { stage: Stage }) {
  const { camera, controls } = useThree(), lens = useRef<DepthOfFieldEffect>(null)
  useFrame((_, delta) => {
    const effect = lens.current, orbit = controls as unknown as { target?: T.Vector3 } | null
    if (!effect || !orbit?.target) return
    const coc = effect.cocMaterial as unknown as { worldFocusDistance: number; worldFocusRange: number }, [range, blur] = DEPTH[stage]
    coc.worldFocusDistance = camera.position.distanceTo(orbit.target)
    coc.worldFocusRange = T.MathUtils.damp(coc.worldFocusRange, range, 2.5, delta); effect.bokehScale = T.MathUtils.damp(effect.bokehScale, blur, 2.5, delta)
  })
  return <DepthOfField ref={lens} worldFocusDistance={60} worldFocusRange={DEPTH[stage][0]} bokehScale={DEPTH[stage][1]} />
}

/** The dark surface the movement lies on; it fades into the background, and away when the watch is in the air. */
function Table({ stage }: { stage: Stage }) {
  const there = stage === 'spring' || stage === 'train' || stage === 'escape' || stage === 'balance'
  const alpha = useMemo(() => ({ value: there ? 1 : 0 }), []) // eslint-disable-line react-hooks/exhaustive-deps
  const mesh = useRef<T.Mesh>(null)
  const material = useMemo(() => {
    const m = new T.MeshStandardMaterial({ color: '#4a515d', roughness: .46, metalness: .55, transparent: true })
    m.onBeforeCompile = s => {
      s.uniforms.uAlpha = alpha
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position.xy;')
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vAt; uniform float uAlpha;').replace('#include <opaque_fragment>', 'diffuseColor.a = uAlpha * pow(smoothstep(44., 12., length(vAt)), 1.6);\n#include <opaque_fragment>')
    }
    return m
  }, [alpha])
  useFrame((_, dt) => { alpha.value = T.MathUtils.damp(alpha.value, there ? 1 : 0, there ? 2.2 : 6, dt); if (mesh.current) mesh.current.visible = alpha.value > .01 })
  return <mesh ref={mesh} rotation={[-Math.PI / 2, 0, 0]} position={[0, -1.45, 0]} receiveShadow material={material}><circleGeometry args={[46, 96]} /></mesh>
}

/** A track round a hand that fills up as the hand goes round: what it has counted so far. */
type Track = { x: number; y: number; z: number; radius: number; ticks: number; on: Stage[]; turns: (s: WatchState) => number }
const TRACKS: Track[] = [
  { x: wheel('fourth').x, y: wheel('fourth').y, z: -2.7, radius: 4.1, ticks: 60, on: ['seconds', 'minutes'], turns: s => smallSeconds(s) / 60 },
  { x: 0, y: 0, z: -3.3, radius: 12.6, ticks: 60, on: ['minutes', 'hours'], turns: s => handSeconds(s) / 3600 },
  { x: 0, y: 0, z: -3, radius: 8.7, ticks: 12, on: ['hours'], turns: s => handSeconds(s) / 43200 },
]
function Tracks({ stage, state }: { stage: Stage; state: MutableRefObject<WatchState> }) { return <>{TRACKS.map(t => <TrackRing key={t.radius} track={t} stage={stage} state={state} />)}</> }
function TrackRing({ track, stage, state }: { track: Track; stage: Stage; state: MutableRefObject<WatchState> }) {
  const mesh = useRef<T.Mesh>(null), wide = track.radius * .045 + .14
  const material = useMemo(() => new T.ShaderMaterial({
    transparent: true, side: T.DoubleSide, uniforms: { uAt: { value: 0 }, uShow: { value: 0 }, uIn: { value: track.radius - wide }, uWide: { value: wide * 2 }, uTicks: { value: track.ticks } },
    vertexShader: 'varying vec2 vAt; void main() { vAt = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec2 vAt; uniform float uAt, uShow, uIn, uWide, uTicks;
      void main() {
        float r = length(vAt), t = (r - uIn) / uWide, turn = fract(atan(vAt.x, -vAt.y) / 6.2831853 + 1.);
        float edge = fwidth(r) / uWide, body = smoothstep(.3 - edge, .3 + edge, t) * smoothstep(.7 + edge, .7 - edge, t);
        float cell = turn * uTicks, off = abs(cell - floor(cell + .5)) / uTicks * 6.2831853 * r, five = uTicks > 12. ? step(.5, 1. - mod(floor(cell + .5), 5.)) : 1.;
        float px = fwidth(r), tick = smoothstep(.035 + px, .035, off - five * .025) * smoothstep(mix(.3, 0., five) - edge, mix(.3, 0., five) + edge, t) * smoothstep(1. + edge, 1. - edge, t);
        float past = step(turn, uAt), head = exp(-max(0., uAt - turn) * 9.) * past;
        vec3 gold = vec3(1.5, .82, .24), pale = vec3(.62, .72, .86);
        float a = max(body * mix(.16, .72 + head * .28, past), tick * mix(.6, 1., past));
        // It writes depth so that the lens keeps it sharp; the empty parts must not.
        if (a * uShow < .02) discard;
        gl_FragColor = vec4(mix(pale, gold * (.8 + head * .7), past), a * uShow); }`,
  }), [track, wide])
  useEffect(() => () => material.dispose(), [material])
  useFrame((_, dt) => {
    const u = material.uniforms, there = track.on.includes(stage); u.uShow.value = T.MathUtils.damp(u.uShow.value as number, there ? 1 : 0, there ? 2.4 : 7, dt)
    u.uAt.value = T.MathUtils.euclideanModulo(track.turns(state.current), 1); if (mesh.current) mesh.current.visible = (u.uShow.value as number) > .01
  })
  return <mesh ref={mesh} position={[track.x, track.y, track.z]} material={material} renderOrder={3}><ringGeometry args={[track.radius - wide, track.radius + wide, 160]} /></mesh>
}

/** A soft studio wall behind the subject instead of plain black. */
function backdrop() {
  const n = 256, canvas = document.createElement('canvas'); canvas.width = canvas.height = n
  const c = canvas.getContext('2d')!, image = c.createImageData(n, n)
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const d = Math.hypot((x / n - .64) * 1.25, y / n - .46), g = Math.exp(-d * d * 7), k = (y * n + x) * 4, grain = Math.random() - .5
    image.data[k] = 47 + g * 66 + grain * 1.6; image.data[k + 1] = 56 + g * 73 + grain * 1.6; image.data[k + 2] = 70 + g * 80 + grain * 1.6; image.data[k + 3] = 255
  }
  c.putImageData(image, 0, 0); const t = new T.CanvasTexture(canvas); t.colorSpace = T.SRGBColorSpace; return t
}

export function Scene({ state, view, stage, open, quiet, focus, back, reset, spin, picked, hover, onTick, names, onPick, onHover, onTurn }: {
  state: MutableRefObject<WatchState>; view: MutableRefObject<View>; stage: Stage; open: number; focus: Focus; back: boolean; reset: number; spin: MutableRefObject<boolean>
  /** Hides the names while the parts they point at are flying past. */
  quiet: boolean
  picked: PieceId | null; hover: PieceId | null; onHover: (p: PieceId | null) => void; onTurn: (seconds: number) => void; onTick: (dt: number) => void; names: (mark: Mark) => string; onPick: (p: PieceId) => void
}) {
  const light = useMemo(() => { const l = new T.DirectionalLight('#fff2e0', 1.5); l.castShadow = true; l.shadow.mapSize.set(2048, 2048); l.shadow.radius = 5; l.shadow.bias = -.0004; return l }, [])
  const watch = useRef<T.Group>(null), arm = useRef<T.Group>(null), parts = useRef<Parts>(new Map())
  // Touch devices get the lighter lens; every device drops resolution before it drops frames.
  const simple = useMemo(() => typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches, [])
  const [sharp, setSharp] = useState(2), [glow, setGlow] = useState<T.Texture | null>(null)
  useEffect(() => { const t = backdrop(); setGlow(t); return () => t.dispose() }, [])
  const [dpr, watching] = useFine([1, sharp], 0.5)
  return (
    <Canvas shadows={{ type: T.PCFShadowMap }} dpr={dpr} camera={{ fov: 26, near: 1, far: 900 }} gl={{ antialias: false, powerPreference: 'high-performance' }}>
      {watching}
      <PerformanceMonitor flipflops={2} onDecline={() => setSharp(d => Math.max(1, d - .35))} />
      {glow ? <primitive attach="background" object={glow} /> : <color attach="background" args={['#424e60']} />}
      <primitive object={light} />
      <Table stage={stage} />
      <group ref={arm} rotation={[Math.PI / 2, 0, 0]} />
      <Suspense fallback={null}>
        <Watch state={state} view={view} parts={parts} watch={watch} arm={arm} onPick={onPick} onHover={onHover} onTurn={onTurn}>
          <Tracks stage={stage} state={state} />
          <Marks stage={stage} focus={focus} open={open} quiet={quiet} parts={parts} names={names} onPick={onPick} picked={picked} hover={hover} />
        </Watch>
        <Rig stage={stage} focus={focus} back={back} reset={reset} watch={watch} spin={spin} parts={parts} piece={picked} />
      </Suspense>
      <Clock onTick={onTick} />
      <Lamps stage={stage} sun={light} />
      <EffectComposer multisampling={simple ? 0 : 4}>
        <N8AO aoRadius={1.1} distanceFalloff={.6} intensity={3.2} color="#05060a" halfRes quality={simple ? 'performance' : 'medium'} />
        {simple ? <></> : <Lens stage={stage} />}
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
        <Vignette offset={.28} darkness={.26} />
        {simple ? <SMAA /> : <></>}
      </EffectComposer>
    </Canvas>
  )
}
