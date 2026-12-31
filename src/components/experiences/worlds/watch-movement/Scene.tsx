import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useFine } from '~/components/experiences/world-kit/fine'
import { OrbitControls, PerformanceMonitor } from '@react-three/drei'
import { DepthOfField, EffectComposer, N8AO, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing'
import { ToneMappingMode, type DepthOfFieldEffect, type EffectComposer as Composer } from 'postprocessing'
import { Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentRef, type MutableRefObject, type RefObject } from 'react'
import * as T from 'three'
import type { Adjust, Turn } from './drag'
import { ENTRY_STONE, EXIT_STONE, HEEL_R, PALLET, PIN_R } from './escapement'
import { Labels, ProjectLabels, useLabels, type Margins } from './Labels'
import { clamp, upright as isUpright } from './layout'
import { isWorldPaused, subscribeWorldPlayback } from '~/lib/world-playback'
import { useWorldReducedMotion } from '~/lib/world-motion'
import { useExperienceI18n } from '~/i18n/experience'
import { trialLens, type Trial } from './challenge'
import { STOP, type Press } from './repair'
import { makeStudio } from './finish'
import { frameSeconds, MotionResolution, RenderBudget } from './renderBudget'
import { MARKS, TALL_MARKS, type Mark, type PieceId } from './content'
import { BALANCE, FORK, handSeconds, LINE, smallSeconds, wheel, type Point, type WatchState } from './model'
import { useShareCapture, type ShareCapture } from '~/components/experiences/useShareableState'
import type { Bearing, Focus } from './share'
import { FACING, partsOf, placeOf, type Stage } from './stages'
import { extent, Watch, type Parts, type View } from './Watch'
import arrival from './art/arrival.webp'
import portrait from './art/arrival-tall.webp'
import landscape from './art/arrival-wide.webp'
import { film } from '~/components/experiences/world-kit/film'
import { unhurried } from '~/lib/frame-pace'

const line = -LINE * Math.PI / 180, X = new T.Vector3(1, 0, 0), UP = new T.Vector3(0, 1, 0), FORWARD = new T.Vector3(0, 0, 1)
/** Along the line from escape wheel to balance, and to its left; the close-up squares up to it. */
const local = (d: number, left = 0): Point => [FORK[0] + Math.cos(line) * d + Math.sin(line) * left, FORK[1] - Math.sin(line) * d + Math.cos(line) * left]
/** Where to look for one step: the pin in the fork, or the stone at work (entry stone on one beat, exit on the next). */
const detail = ({ step, exit }: NonNullable<Focus>): Point => step === 'push' ? local(3.6) : local(-.45, (step === 'kick') === exit ? -1.15 : 1.15)

/** Dial up, bridges up, standing with the dial to the visitor, or lying on its side to come apart along the screen. */
const turned = (angle: number) => new T.Quaternion().setFromAxisAngle(X, angle)
const FACE_UP = turned(Math.PI / 2), BACK_UP = turned(-Math.PI / 2), STANDING = turned(Math.PI)
const SIDEWAYS = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(new T.Vector3(0, 0, 1), new T.Vector3(0, -1, 0), new T.Vector3(1, 0, 0)))
/** The four stops about the hands, seen from the dial. */
const DIAL_SIDE = new Set<Stage>(['worn', 'seconds', 'minutes', 'hours', 'hands'])
const poseOf = (stage: Stage, upright: boolean, piece: PieceId | null) => DIAL_SIDE.has(stage) || (stage === 'part' && piece && FACING.has(piece)) ? FACE_UP : stage === 'held' ? STANDING : stage === 'apart' ? upright ? FACE_UP : SIDEWAYS : BACK_UP

/** `at` in the watch's own frame; `from` is the way to the camera; radius and wide must fit in the free part of the screen. */
type Shot = { at: T.Vector3Tuple; from: T.Vector3Tuple; radius: number; wide: number }
type LensId = ReturnType<typeof trialLens> | null
function shotFor(stage: Stage, upright: boolean, focus: Focus, back: boolean, box: T.Box3 | null, lens: LensId): Shot {
  if (lens === 'dial' || lens === 'face') return { at: [0, .5, 0], from: [-.28, .17, 1], radius: upright ? 24 : 23.8, wide: 23.5 }
  if (lens === 'tooth') {
    const hub = wheel('fourth')
    return { at: [STOP[0] * .68 + hub.x * .32, STOP[1] * .68 + hub.y * .32, 1.36],
      from: [-.18, 1, .43], radius: 2.34, wide: 3.12 }
  }
  if (lens === 'proof') return { at: [-.55, -5.85, .2], from: upright ? [.16, 1, .13] : [.02, 1, .13], radius: upright ? 7.45 : 7.25, wide: upright ? 9.65 : 10.1 }
  // Keep both pallets in the inspection window. When the opposite stone
  // locks, the fork changes side but the marked tooth stays in the picture.
  // The original tour retains its individual close-ups below.
  if (lens === 'contact' && focus?.step === 'lock') {
    const from: T.Vector3Tuple = upright ? [-Math.cos(line) * .3, .95, -Math.sin(line) * .3] : [-Math.sin(line) * .36, .93, Math.cos(line) * .36]
    return { at: [...local(-.82), 1.9], from, radius: 1.82, wide: 2.35 }
  }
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
/**
 * The real space between the translated copy and the controls. In landscape
 * the words live beside the movement, even when the screen is only 568 px wide.
 */
function roomFor(stage: Stage, tall: boolean, height: number, focus: Focus, margins: Margins) {
  const { top, bottom } = margins
  if (tall) {
    // The portrait first frame and the live wrist use this same anchor.
    // A second line of translated copy must not shift the dial on arrival.
    if (stage === 'worn') return { x: .5, y: .615, width: .85, height: .53 }
    const h = clamp(bottom - top - .03, .2, .61)
    const whole = stage === 'held'
    return { x: .5, y: clamp((top + bottom) * .5, .44, .74), width: stage === 'apart' ? .91 : .95, height: Math.min(h, whole ? .53 : .47) }
  }
  const small = height <= 510
  const y = clamp((top + bottom) / 2, .38, .51)
  const h = clamp(bottom - top - (small ? .02 : .04), .36, .74)
  if (small) return stage === 'apart'
    ? { x: .717, y, width: .525, height: h * .76 }
    : { x: .72, y, width: .54, height: h * .96 }
  if (stage === 'apart') return { x: .58, y, width: .8, height: Math.min(.5, h * .76) }
  if (stage === 'hours' || stage === 'hands') return { x: .66, y, width: .62, height: Math.min(.64, h) }
  if (stage === 'escape') return { x: focus ? .67 : .64, y, width: .66, height: Math.min(.66, h) }
  return { x: .66, y, width: .62, height: Math.min(stage === 'part' ? .72 : .68, h * .94) }
}

/** How the lamps stand: turned about the vertical, for which camera bearing, and tipped from overhead towards the visitor. */
const LAMPS: Record<Stage, { turn: number; bearing: number; tip: number }> = {
  worn: { turn: .1, bearing: -.57, tip: 0 }, held: { turn: 0, bearing: 0, tip: 1.2 }, apart: { turn: 0, bearing: 0, tip: 0 },
  spring: { turn: 0, bearing: -.46, tip: 0 }, train: { turn: 0, bearing: -.46, tip: 0 }, escape: { turn: -.3, bearing: -line, tip: 0 }, balance: { turn: -.2, bearing: -.5, tip: 0 },
  seconds: { turn: 0, bearing: .5, tip: 0 }, minutes: { turn: 0, bearing: .46, tip: 0 }, hours: { turn: 0, bearing: -.46, tip: 0 }, hands: { turn: 0, bearing: -.46, tip: 0 }, part: { turn: 0, bearing: -.54, tip: 0 },
}
/** The lamps walk round with the visitor, a little slower, so no side goes dark and the finishes still move. */
function Lamps({ stage, sun, reduced }: { stage: Stage; sun: T.DirectionalLight; reduced: boolean }) {
  // Build the reflection map while the model is in flight, independently
  // of the movement's first render. Cancel an interrupted mount cleanly.
  const gl = useThree(s => s.gl), scene = useThree(s => s.scene)
  useEffect(() => {
    let live = true, environment: T.WebGLRenderTarget | undefined
    queueMicrotask(() => {
      if (!live) return
      environment = makeStudio(gl)
      scene.environment = environment.texture
    })
    return () => { live = false; scene.environment = null; environment?.dispose() }
  }, [gl, scene])
  const at = useRef<number | null>(null), bearing = useRef<number | null>(null), tip = useRef(LAMPS[stage].tip), roll = useRef(0)
  const upright = isUpright(useThree(s => s.size)), sideways = stage === 'apart' && !upright
  const kit = useMemo(() => ({ spin: new T.Quaternion(), part: new T.Quaternion(), euler: new T.Euler(), way: new T.Vector3() }), [])
  useEffect(() => {
    const reach = stage === 'apart' ? 84 : stage === 'worn' || stage === 'held' ? 40 : stage === 'part' || stage === 'hands' ? 27 : 19, c = sun.shadow.camera
    c.left = c.bottom = -reach; c.right = c.top = reach; c.near = 20; c.far = 260; c.updateProjectionMatrix(); sun.shadow.normalBias = reach / 900
    // Taken apart, the layers would only stand in each other's light.
    sun.shadow.intensity = stage === 'apart' ? .12 : 1
  }, [stage, sun])
  useFrame(({ scene, camera, controls }, delta) => {
    // N8AO renders the transparent parts again for its masks. Only the
    // first (complete) scene of this frame should update the lamp's map.
    sun.shadow.needsUpdate = true
    const target = (controls as unknown as { target?: T.Vector3 } | null)?.target
    if (!target) return
    const way = kit.way.copy(camera.position).sub(target).normalize(), now = Math.atan2(way.x, way.z), last = bearing.current ?? now
    bearing.current = last + Math.atan2(Math.sin(now - last), Math.cos(now - last))
    // Laid out sideways, the faces look left and right, so the overhead lamp goes to whichever side is seen.
    const lamp = LAMPS[stage], to = sideways ? .2 * T.MathUtils.clamp(way.x * 2.6, -1, 1) : lamp.turn + (bearing.current - lamp.bearing) * (stage === 'held' ? 1 : .88), over = sideways ? -1.1 * T.MathUtils.clamp(way.x * 2.6, -1, 1) : 0
    if (reduced) delta = 10
    at.current = T.MathUtils.damp(at.current ?? to, to, 2.4, delta); tip.current = T.MathUtils.damp(tip.current, lamp.tip + (stage === 'part' ? Math.max(0, Math.acos(way.y) - .8) : 0), 2.4, delta); roll.current = T.MathUtils.damp(roll.current, over, 2.4, delta)
    kit.spin.setFromAxisAngle(UP, at.current).multiply(kit.part.setFromAxisAngle(FORWARD, roll.current)).multiply(kit.part.setFromAxisAngle(X, tip.current))
    sun.position.set(-13, 22, -12).multiplyScalar(4.4).applyQuaternion(kit.spin)
    // three negates each angle to undo the turn, so hand it the angles of the inverse, negated.
    const e = kit.euler.setFromQuaternion(kit.spin.invert(), 'XYZ'); scene.environmentRotation.set(-e.x, -e.y, -e.z, 'XYZ')
  })
  return null
}

function Clock({ onTick, onSlow, onDensity, animated, reduced, pose, movement, trial }: {
  animated: boolean; reduced: boolean; pose: string; movement: RefObject<WatchState>; trial: Trial | null
  onTick: (dt: number) => void; onSlow?: () => void; onDensity?: (dpr: number) => void
}) {
  const skip = useRef(true), budget = useMemo(() => new RenderBudget(), [])
  const density = useMemo(() => new MotionResolution(), [])
  const invalidate = useThree(s => s.invalidate), tail = useRef(0)
  const orbit = useThree(s => s.controls) as ComponentRef<typeof OrbitControls> | null
  // Allow a flight and its moving hardware to settle. A shell update alone
  // (such as hiding the controls) must not restart a stopped movement.
  const wake = useCallback(() => {
    tail.current = reduced ? .08 : 1.9
    invalidate()
  }, [invalidate, reduced])
  useLayoutEffect(wake, [pose, trial, animated, wake])
  // Distinguish a scrub from the last tick before pausing. Restoring the
  // full canvas can be the first React commit to see that tick.
  const drawn = useRef(movement.current)
  useLayoutEffect(() => {
    if (drawn.current !== movement.current) wake()
  })
  useEffect(() => {
    if (!orbit) return
    // OrbitControls also moves the camera directly, including by keyboard.
    // Give the lamps and the shareable camera pose time to follow it.
    const follow = () => { tail.current = Math.max(tail.current, reduced ? .13 : .65) }
    orbit.addEventListener('change', follow)
    return () => { orbit.removeEventListener('change', follow) }
  }, [orbit, reduced])
  useEffect(() => {
    const reset = () => { skip.current = true; budget.reset(); invalidate() }
    const off = subscribeWorldPlayback({ onResume: reset, onPause: reset })
    document.addEventListener('visibilitychange', reset)
    return () => { off(); document.removeEventListener('visibilitychange', reset) }
  }, [budget, invalidate])
  useFrame(({ viewport }, delta) => {
    if (document.hidden || isWorldPaused()) return
    if (skip.current) { skip.current = false; density.reset(); invalidate(); return }
    if (animated || tail.current > 0) {
      tail.current -= Math.min(delta, .1)
      if (onDensity) {
        const limit = density.sample(delta, viewport.dpr, document.timeline?.currentTime)
        if (limit !== undefined) onDensity(limit)
      }
      invalidate()
    } else {
      // Restoring the canvas size invalidates one last full-detail frame.
      onDensity?.(2)
      skip.current = true
    }
    // Preserve real cadence on a slow GPU, without replaying an idle tab.
    if (onSlow && budget.over(delta)) {
      if (onDensity && viewport.dpr > 1.5) {
        onDensity(1.5)
        budget.reset()
        density.reset()
      } else onSlow()
    }
    onTick(frameSeconds(delta))
    drawn.current = movement.current
  }, -2)
  return null
}

function marksFor(stage: Stage, focus: Focus, upright: boolean): Mark[] {
  if (stage === 'apart' && upright) return TALL_MARKS
  if (stage !== 'escape') return MARKS[stage] ?? []
  const lower = focus && focus.step !== 'push' && (focus.step === 'kick') === focus.exit
  // Follow the moving parts in their own coordinates. Keep the contact face
  // uncovered by attaching the caption to the back of the pallet stone.
  const [, , a, b] = lower ? EXIT_STONE : ENTRY_STONE
  const stone: Mark = { piece: 'stone', part: 'fork', at: [(a[0] + b[0]) / 2 - PALLET[0], (a[1] + b[1]) / 2 - PALLET[1], 2.03], turns: true, always: true }
  const fork: Mark = { piece: 'fork', part: 'fork', at: [0, 2, 2.05], turns: true, always: !focus }
  const pin: Mark = { piece: 'pin', part: 'balance', at: [-Math.cos(line) * PIN_R, Math.sin(line) * PIN_R, 2.3], turns: true, always: true }
  if (focus) return focus.step === 'push' ? [pin, fork] : [stone]
  return [{ piece: 'escape', part: 'escape', at: [...local(-3.6, 1.15), 2], always: true }, stone, fork, { ...pin, always: false }, { piece: 'balance', part: 'balance', at: [...local(2.5, 3.12), 3.05], always: true }]
}

/** Flies the camera and turns the watch together, then leaves both to the visitor. */
function Rig({ stage, focus, back, reset, watch, spin, parts, piece, margins, bearing, capture, composer, view, lens, reduced, keyboardLabel }: {
  lens: LensId; reduced: boolean; keyboardLabel: string
  view: MutableRefObject<View>
  bearing: RefObject<Bearing | null>; capture: RefObject<ShareCapture | null>; composer: RefObject<Composer | null>
  margins: Margins; parts: MutableRefObject<Parts>; piece: PieceId | null; stage: Stage; focus: Focus; back: boolean; reset: number; watch: RefObject<T.Group | null>; spin: MutableRefObject<boolean> }) {
  const { camera, size, gl } = useThree(), controls = useRef<ComponentRef<typeof OrbitControls>>(null)
  const flight = useRef<{ t: number; from: T.Vector3; to: T.Vector3; a: T.Vector3; b: T.Vector3; p: T.Quaternion; q: T.Quaternion; seconds: number } | null>(null)
  const upright = isUpright(size), room = roomFor(stage, upright, size.height, focus, margins), shift = useRef<{ x: number; y: number } | null>(null), first = useRef(true), was = useRef(stage)
  const stone = lens === 'contact' && focus?.step === 'lock' ? null : focus?.exit
  const subject = [stage, lens, focus?.step, stone, back, stage === 'part' ? piece : null].join()
  const shotKey = [subject, upright, reset, reduced].join()
  const previous = useRef<{ subject: string; reset: number; lens: LensId } | null>(null)
  const saved = useRef(new Map<string, Bearing | null>())
  const framed = useRef('')
  const narrow = size.width / size.height, base = useRef(0)
  const framing = useRef<Shot | null>(null)
  const angles = useMemo(() => ({ home: new T.Spherical(), now: new T.Spherical(), offset: new T.Vector3() }), [])
  useEffect(() => {
    if (!(camera instanceof T.PerspectiveCamera) || !watch.current || framed.current === shotKey) return
    // Mount effects can re-run. A second pass must not fly away from a shared bearing.
    framed.current = shotKey
    const box = stage === 'part' && piece ? extent(parts.current, partsOf(piece), name => placeOf('part', name, 1, false, 1, piece), piece === 'hands') : null
    const shot = shotFor(stage, upright, focus, back, box, lens), half = Math.tan(T.MathUtils.degToRad(camera.fov / 2)), pose = poseOf(stage, upright, piece)
    const distance = Math.max(shot.radius / (half * room.height), shot.wide / (half * narrow * room.width))
    const target = new T.Vector3(...shot.at).applyQuaternion(pose), to = new T.Vector3(...shot.from).normalize().multiplyScalar(distance), orbit = controls.current
    framing.current = shot
    base.current = distance
    angles.home.setFromVector3(to)
    // Cache offsets per subject. A phone can turn sideways during inspection
    // without losing the chosen bearing or the distance relative to the shot.
    const last = previous.current
    const resetChanged = last && last.reset !== reset
    if (!lens || resetChanged) saved.current.clear()
    if (!resetChanged && last?.lens && lens && !flight.current) saved.current.set(last.subject, bearing.current)
    const resume = resetChanged ? null : first.current || subject === last?.subject ? bearing.current : saved.current.get(subject)
    previous.current = { subject, reset, lens }
    if (resume) {
      const { turn, tilt, range } = resume
      const at = angles.now.copy(angles.home)
      at.theta += turn
      at.phi = clamp(at.phi + tilt, .05, 3.05)
      at.radius *= range
      to.setFromSpherical(at)
    } else bearing.current = null
    if (first.current || !orbit || reduced) {
      flight.current = null
      camera.position.copy(target).add(to); orbit?.target.copy(target); camera.lookAt(target); orbit?.update(); watch.current.quaternion.copy(pose); first.current = false
    } else flight.current = {
      t: 0, from: camera.position.clone().sub(orbit.target), to, a: orbit.target.clone(), b: target, p: watch.current.quaternion.clone(), q: pose.clone(),
      seconds: lens ? lens === 'tooth' || lens === 'contact' ? .85 : 1.15 : stage === 'escape' && focus ? 1.1 : was.current === stage ? 1.1 : 1.4,
    }
    view.current.stopReady = false
    view.current.traveling = !!flight.current
    was.current = stage
    // A new shot or a change of orientation sets the initial camera. Resizing the free
    // area within one shot preserves the visitor's zoom and point of view.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shotKey, camera, watch])
  useEffect(() => {
    const shot = framing.current
    if (!(camera instanceof T.PerspectiveCamera) || !shot || !base.current || !controls.current) return
    const half = Math.tan(T.MathUtils.degToRad(camera.fov / 2))
    const distance = Math.max(shot.radius / (half * room.height), shot.wide / (half * narrow * room.width))
    const scale = distance / base.current, pivot = controls.current.target
    if (flight.current) flight.current.to.multiplyScalar(scale)
    else camera.position.sub(pivot).multiplyScalar(scale).add(pivot)
    base.current = distance
  }, [room.width, room.height, narrow, camera])
  const interrupt = useCallback(() => {
    const f = flight.current, orbit = controls.current
    if (f && orbit) {
      orbit.target.copy(f.b); camera.position.copy(f.b).add(f.to); orbit.update()
      watch.current?.quaternion.copy(f.q)
    }
    flight.current = null; view.current.traveling = false; spin.current = false
  }, [camera, watch, view, spin])
  useEffect(() => {
    const canvas = gl.domElement
    canvas.tabIndex = 0
    canvas.setAttribute('aria-label', keyboardLabel)
    const key = (e: KeyboardEvent) => {
      const orbit = controls.current
      if (!orbit || e.altKey || e.ctrlKey || e.metaKey ||
          !['ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp', '+', '=', '-', '0'].includes(e.key)) return
      e.preventDefault()
      interrupt()
      const at = angles.now.setFromVector3(angles.offset.subVectors(camera.position, orbit.target))
      if (e.key === '0') { at.copy(angles.home); at.radius = base.current }
      if (e.key === 'ArrowLeft') at.theta -= .12
      if (e.key === 'ArrowRight') at.theta += .12
      if (e.key === 'ArrowUp') at.phi -= .10
      if (e.key === 'ArrowDown') at.phi += .10
      if (e.key === '-' || e.key === '+' || e.key === '=') at.radius *= e.key === '-' ? 1.12 : 1 / 1.12
      at.phi = clamp(at.phi, orbit.minPolarAngle, orbit.maxPolarAngle)
      camera.position.setFromSpherical(at).add(orbit.target)
      orbit.update()
    }
    canvas.addEventListener('keydown', key)
    return () => { canvas.removeEventListener('keydown', key) }
  }, [gl, camera, angles, interrupt, keyboardLabel])
  // A share card has a different crop and no copy over the watch. Reframe
  // the very same pose, render once through the lens and restore the live view.
  useEffect(() => {
    if (!(camera instanceof T.PerspectiveCamera)) return
    capture.current = () => {
      const shot = framing.current, fx = composer.current
      if (!fx || !shot) return null
      const image = document.createElement('canvas')
      image.width = 1080; image.height = 918
      const brush = image.getContext('2d')
      if (!brush) return null
      const source = gl.domElement, { width: w, height: h } = source
      const cw = Math.min(w, h * image.width / image.height), ch = cw * image.height / image.width
      const view = camera.view ? { ...camera.view } : null, zoom = camera.zoom
      try {
        camera.clearViewOffset()
        camera.zoom = .86 * Math.tan(T.MathUtils.degToRad(camera.fov / 2)) * base.current / h * Math.min(cw / shot.wide, ch / shot.radius)
        camera.updateProjectionMatrix()
        fx.render(0)
        brush.drawImage(source, (w - cw) / 2, (h - ch) / 2, cw, ch, 0, 0, image.width, image.height)
        return image.toDataURL('image/jpeg', .94)
      } finally {
        camera.view = view; camera.zoom = zoom; camera.updateProjectionMatrix()
        fx.render(0)
      }
    }
    return () => { capture.current = null }
  }, [gl, camera, capture, composer])
  useFrame((_, delta) => {
    if (!(camera instanceof T.PerspectiveCamera)) return
    const orbit = controls.current, f = flight.current, dt = frameSeconds(delta)
    if (f && orbit) {
      f.t = Math.min(1, f.t + dt / f.seconds)
      const e = f.t * f.t * f.t * (f.t * (f.t * 6 - 15) + 10), a = new T.Spherical().setFromVector3(f.from), b = new T.Spherical().setFromVector3(f.to)
      let swing = b.theta - a.theta; swing = Math.atan2(Math.sin(swing), Math.cos(swing))
      const way = new T.Spherical(Math.exp(T.MathUtils.lerp(Math.log(a.radius), Math.log(b.radius), e)), T.MathUtils.lerp(a.phi, b.phi, e), a.theta + swing * e)
      orbit.target.lerpVectors(f.a, f.b, e); camera.position.copy(orbit.target).add(new T.Vector3().setFromSpherical(way)); camera.lookAt(orbit.target)
      watch.current?.quaternion.slerpQuaternions(f.p, f.q, e)
      if (f.t === 1) { flight.current = null; view.current.traveling = false; orbit.update() }
    } else if (orbit && !reduced && spin.current && (stage === 'held' || stage === 'part')) {
      // It turns by itself until someone takes hold of it.
      camera.position.sub(orbit.target).applyAxisAngle(UP, dt * (stage === 'held' ? .24 : .16)).add(orbit.target)
    }
    const x = (room.x - .5) * size.width, y = (room.y - .5) * size.height, now = shift.current ??= { x, y }
    now.x = reduced ? x : T.MathUtils.damp(now.x, x, 3.5, delta)
    now.y = reduced ? y : T.MathUtils.damp(now.y, y, 3.5, delta)
    camera.zoom = lens === 'train' ? .58 + .42 * T.MathUtils.smoothstep(view.current.repair?.open ?? 1, 0, .88) : 1
    camera.setViewOffset(size.width, size.height, -now.x, -now.y, size.width, size.height)
    if (orbit && !flight.current && base.current) {
      const { home, now: direction, offset } = angles
      direction.setFromVector3(offset.subVectors(camera.position, orbit.target))
      const theta = direction.theta - home.theta, turn = Math.atan2(Math.sin(theta), Math.cos(theta))
      const tilt = direction.phi - home.phi, range = direction.radius / base.current
      bearing.current = Math.abs(turn) + Math.abs(tilt) + Math.abs(range - 1) > .0001 ? { turn, tilt, range } : null
    }
    // OrbitControls can finish a flight on pointerdown. Only the last
    // rendered close-up can arm a pull, never a second tap on the wide view.
    view.current.stopReady = lens === 'tooth' && !flight.current
    film({ camera, orbit, watch: watch.current, delta, stage, focus, shot: framing.current, flight: flight.current?.t })
  })
  // On the wrist the view stays on this side of the arm; off it, the watch can be turned all the way round.
  const limits = stage === 'worn' ? { minAzimuthAngle: -1.5, maxAzimuthAngle: .7, minPolarAngle: .12, maxPolarAngle: 1.12, maxDistance: 210 } : { minAzimuthAngle: -Infinity, maxAzimuthAngle: Infinity, minPolarAngle: .05, maxPolarAngle: stage === 'held' || stage === 'apart' || stage === 'part' ? 3.05 : 1.45, maxDistance: 620 }
  return <OrbitControls ref={controls} makeDefault enablePan={false} enableDamping={!reduced} dampingFactor={.09}
    minDistance={6} {...limits} onStart={interrupt} />
}

/** A shallow lens in the close-up, nearly everything sharp in the wider views. */
const DEPTH: Record<Stage, [range: number, blur: number]> = { worn: [30, 2.6], held: [60, 1.2], apart: [170, 1], spring: [22, 1.6], train: [26, 1.2], escape: [3.9, 2.35], balance: [12, 2], seconds: [30, 1], minutes: [40, 1], hours: [40, 1], hands: [50, 1], part: [60, .8] }
function Lens({ view }: { view: RefObject<View> }) {
  const lens = useRef<DepthOfFieldEffect>(null)
  const [initial] = useState(() => DEPTH[view.current.stage])
  useFrame(({ camera, controls }, delta) => {
    const effect = lens.current, orbit = controls as unknown as { target?: T.Vector3 } | null
    if (!effect || !orbit?.target) return
    const { stage, traveling, reduced } = view.current, [range, blur] = DEPTH[stage]
    const coc = effect.cocMaterial
    coc.focusDistance = camera.position.distanceTo(orbit.target)
    const glide = traveling && !reduced
    coc.focusRange = glide ? T.MathUtils.damp(coc.focusRange, range, 2.5, delta) : range
    effect.bokehScale = glide ? T.MathUtils.damp(effect.bokehScale, blur, 2.5, delta) : blur
  })
  return <DepthOfField ref={lens} focusDistance={60} focusRange={initial[0]} bokehScale={initial[1]} />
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
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vAt; uniform float uAlpha;').replace('#include <opaque_fragment>', 'diffuseColor.a = uAlpha * pow((1. - smoothstep(12., 44., length(vAt))), 1.6);\n#include <opaque_fragment>')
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
type TrackView = { stage: Stage; state: MutableRefObject<WatchState>; proof: boolean; reduced: boolean }
function Tracks(props: TrackView) { return <>{TRACKS.map(t => <TrackRing key={t.radius} track={t} {...props} />)}</> }
function TrackRing({ track, stage, state, proof, reduced }: TrackView & { track: Track }) {
  const mesh = useRef<T.Mesh>(null), wide = track.radius * .045 + .14
  const material = useMemo(() => new T.ShaderMaterial({
    transparent: true, side: T.DoubleSide, uniforms: {
      uAt: { value: 0 }, uArc: { value: 0 }, uShow: { value: 0 }, uIn: { value: track.radius - wide }, uWide: { value: wide * 2 }, uTicks: { value: track.ticks },
      uWheel: { value: new T.Vector3(wheel('escape').x - track.x, wheel('escape').y - track.y, 1.9 - track.z) },
      uFork: { value: new T.Vector3(FORK[0] - track.x, FORK[1] - track.y, 1.9 - track.z) }, uHeel: { value: HEEL_R },
    },
    vertexShader: `varying vec2 vAt; varying vec3 vEye, vWheel, vFork; uniform vec3 uWheel, uFork;
      void main() {
        vAt = position.xy;
        vEye = (modelViewMatrix * vec4(position, 1.)).xyz;
        vWheel = (modelViewMatrix * vec4(uWheel, 1.)).xyz;
        vFork = (modelViewMatrix * vec4(uFork, 1.)).xyz;
        gl_Position = projectionMatrix * vec4(vEye, 1.);
      }`,
    fragmentShader: `varying vec2 vAt; varying vec3 vEye, vWheel, vFork; uniform float uAt, uArc, uShow, uIn, uWide, uTicks, uHeel;
      void main() {
        float r = length(vAt), t = (r - uIn) / uWide, turn = fract(atan(vAt.x, -vAt.y) / 6.2831853 + 1.);
        float edge = fwidth(r) / uWide, body = smoothstep(.3 - edge, .3 + edge, t) * (1. - smoothstep(.7 - edge, .7 + edge, t));
        float cell = turn * uTicks, off = abs(cell - floor(cell + .5)) / uTicks * 6.2831853 * r, five = uTicks > 12. ? step(.5, 1. - mod(floor(cell + .5), 5.)) : 1.;
        float px = fwidth(r), tick = (1. - smoothstep(.035, .035 + px, off - five * .025)) * smoothstep(mix(.3, 0., five) - edge, mix(.3, 0., five) + edge, t) * (1. - smoothstep(1. - edge, 1. + edge, t));
        float past = step(turn, uAt), head = exp(-max(0., uAt - turn) * 9.) * past;
        vec3 gold = vec3(1.5, .82, .24), pale = vec3(.62, .72, .86);
        float a = max(body * mix(.16, .72 + head * .28, past), tick * mix(.6, 1., past));
        // Leave the escape teeth and both stones in view. Only the short
        // graduation beside the seconds hand is needed on the open train.
        if (uArc > .5) {
          float distanceToHand = abs(fract(turn - uAt + .5) - .5);
          float byHand = 1. - smoothstep(.065, .106, distanceToHand);
          // Fade graduations along rays passing through the escapement.
          // Unlike a missing sector on the scale, this follows the camera.
          vec3 ray = normalize(vEye);
          float rim = length(cross(ray, vWheel)) - uHeel;
          float staff = length(cross(ray, vFork)) - 1.35;
          a *= byHand * smoothstep(.0, .42, min(rim, staff));
          past = step(.0, fract(uAt - turn + .5) - .5);
          head = exp(-distanceToHand * 35.);
        }
        // The opaque parts write depth to stay sharp.
        if (a * uShow < .02) discard;
        gl_FragColor = vec4(mix(pale, gold * (.8 + head * .7), past), a * uShow); }`,
  }), [track, wide])
  useEffect(() => () => material.dispose(), [material])
  useFrame((_, dt) => {
    const u = material.uniforms, there = track.on.includes(stage)
    u.uArc.value = proof ? 1 : 0
    u.uShow.value = reduced ? Number(there) : T.MathUtils.damp(u.uShow.value as number, there ? 1 : 0, there ? 2.4 : 7, dt)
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

// A resolved loader still has to attach the watch, rig and postprocessing
// passes. Keep the wrist visible through the first committed 3D frame.
function FirstFrame({ ready }: { ready: () => void }) {
  useEffect(() => {
    let next = 0
    const first = requestAnimationFrame(() => { next = requestAnimationFrame(ready) })
    return () => { cancelAnimationFrame(first); cancelAnimationFrame(next) }
  }, [ready])
  return null
}

export function Scene({ state, view, bearing, stage, animated, open, quiet, focus, back, reset, spin, picked, hover, onTick, names, onPick, onHover, onTurn, onAdjust, trial, pins }: {
  animated: boolean; trial: Trial | null; pins?: Mark[]
  bearing: RefObject<Bearing | null>; state: MutableRefObject<WatchState>; view: MutableRefObject<View>; stage: Stage; open: number; focus: Focus; back: boolean; reset: number; spin: MutableRefObject<boolean>
  /** Hides the names while the parts they point at are flying past. */
  quiet: boolean
  picked: PieceId | null; hover: PieceId | null; onHover: (p: PieceId | null) => void; onTurn: Turn; onAdjust: Adjust; onTick: (dt: number) => void; names: (mark: Mark) => string; onPick: (p: PieceId, mark?: Mark, point?: Press) => void
}) {
  const [onWrist] = useState(stage === 'worn')
  const [loaded, setLoaded] = useState(false)
  const ready = useCallback(() => setLoaded(true), [])
  const lens = trial && trialLens(trial), reduced = useWorldReducedMotion(), tx = useExperienceI18n()
  // A device reporting only one or two hardware threads cannot afford a
  // full pass followed by shader recompilation just to see its first gear.
  const cores = useMemo(() => typeof navigator === 'undefined' ? 0 : navigator.hardwareConcurrency, [])
  const modest = cores > 0 && cores <= 4
  const [lean, setLean] = useState(cores > 0 && cores <= 2)
  const light = useMemo(() => {
    const l = new T.DirectionalLight('#fff2e0', 1.5), side = modest ? 1024 : 2048
    l.shadow.mapSize.set(side, side); l.shadow.radius = 5; l.shadow.bias = -.0004
    l.shadow.autoUpdate = false
    return l
  }, [modest])
  useEffect(() => () => light.dispose(), [light])
  const watch = useRef<T.Group>(null), arm = useRef<T.Group>(null), parts = useRef<Parts>(new Map())
  // Touch devices get the lighter lens; every device drops resolution before it drops frames.
  const touch = useMemo(() => typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches, [])
  const simple = touch || modest
  const [sharp, setSharp] = useState(2), [glow, setGlow] = useState<T.Texture | null>(null)
  const [motionDpr, setMotionDpr] = useState(2)
  useEffect(() => { const t = backdrop(); setGlow(t); return () => t.dispose() }, [])
  // Fine already measures supersampling on low-density displays. Only
  // budget native pixels here, and keep the thin hands and coils resolved.
  const dense = !simple && typeof window !== 'undefined' && window.devicePixelRatio >= 1.5
  const ceiling = dense ? (lean ? 1.5 : 2) : lean ? 1 : Math.min(sharp, modest ? 1.55 : 2)
  const [dpr, watching] = useFine([touch ? 1.35 : 1, ceiling], .5, true)
  const adaptive = dense && !lean && !reduced && dpr > 1.5 && !('__film' in globalThis)
  const composer = useRef<Composer>(null), capture = useRef<ShareCapture>(null)
  const setup = useCallback((fx: Composer | null) => {
    composer.current = fx
    if (!fx || simple || lean) return
    // Scene → AO → lens and colour on screen. Only the scene rasterizes
    // edges. Its resolved depth stays intact until both readers are done.
    const { inputBuffer, outputBuffer, passes } = fx
    const depth = inputBuffer.depthTexture
    if (passes.length !== 3 || !passes[2].renderToScreen || !depth) return
    outputBuffer.samples = 0
    outputBuffer.depthBuffer = false
    outputBuffer.depthTexture = null
    passes[0].needsDepthBlit = false
    passes[1].setDepthTexture(depth)
    passes[2].setDepthTexture(depth)
  }, [simple, lean])
  // New children make the composer register another EffectPass on each
  // shared effect. Keep the passes for the lifetime of the quality setting.
  // Changing shots only updates focus uniforms in Lens.
  const effects = useMemo(() => (
    <EffectComposer key={lean ? 'lean' : 'full'} ref={setup} multisampling={simple || lean ? 0 : 4}>
      {lean ? <></> : <N8AO aoRadius={1.1} distanceFalloff={.6} intensity={3.2} color="#05060a" halfRes quality={simple ? 'performance' : 'medium'} />}
      {simple || lean ? <></> : <Lens view={view} />}
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      <Vignette offset={.28} darkness={.26} />
      {simple && !lean ? <SMAA /> : <></>}
    </EffectComposer>
  ), [lean, simple, view, setup])
  useShareCapture(useCallback(() => capture.current?.() ?? null, []))
  const { board, tall, margins, measure } = useLabels()
  const pose = [stage, back, reset, open, picked, hover, focus?.step, focus?.exit, focus?.landing,
    view.current.settings.length, quiet, margins.top, margins.bottom, tall, loaded].join()
  const hide = quiet || (stage === 'apart' && open < .55)
  const marks = useMemo(() => hide ? [] : pins ?? marksFor(stage, focus, tall), [hide, stage, focus, tall, pins])
  return (<>
    <Canvas frameloop="demand" shadows={{ type: T.PCFShadowMap }} dpr={adaptive ? Math.min(dpr, motionDpr) : dpr} camera={{ fov: 26, near: 1, far: 900 }} gl={{ antialias: false, powerPreference: 'high-performance' }}>
      {watching}
      {!dense && <PerformanceMonitor flipflops={2} onDecline={() => { if (!unhurried()) setSharp(d => Math.max(1, d - .35)) }} />}
      {glow ? <primitive attach="background" object={glow} /> : <color attach="background" args={['#424e60']} />}
      <primitive object={light} castShadow={!lean} />
      <Table stage={stage} />
      <group ref={arm} rotation={[Math.PI / 2, 0, 0]} />
      <Suspense fallback={null}>
        <Watch state={state} view={view} parts={parts} watch={watch} arm={arm} onPick={onPick} onHover={onHover} onTurn={onTurn} onAdjust={onAdjust}>
          <Tracks stage={stage} state={state} proof={lens === 'proof'} reduced={reduced} />
        </Watch>
        <Rig view={view} lens={lens} reduced={reduced} keyboardLabel={tx('方向键旋转，加减键缩放，按 0 复位。')} stage={stage} focus={focus} back={back} reset={reset} watch={watch} spin={spin} parts={parts} piece={picked} margins={margins} bearing={bearing} capture={capture} composer={composer} />
        {!loaded && <FirstFrame ready={ready} />}
        <ProjectLabels board={board} watch={watch} parts={parts} view={view} />
      </Suspense>
      <Clock pose={pose} movement={state} trial={trial} animated={animated} reduced={reduced} onTick={onTick}
        onDensity={adaptive && loaded ? setMotionDpr : undefined} onSlow={lean ? undefined : () => setLean(true)} />
      <Lamps stage={stage} sun={light} reduced={reduced} />
      {effects}
    </Canvas>
    {onWrist && <picture className="wm-arrival" aria-hidden="true" data-ready={loaded}>
      <source media="(max-aspect-ratio: 9/10)" srcSet={portrait} />
      <source media="(max-height: 510px)" srcSet={landscape} />
      <img src={arrival} alt="" fetchPriority="high" />
    </picture>}
    <Labels board={board} stage={stage} marks={marks} measure={measure} picked={picked} hover={hover} names={names} onPick={onPick} onAdjust={onAdjust} />
  </>)
}
