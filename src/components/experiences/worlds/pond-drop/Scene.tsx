/**
 * One picture from the whole drop to a single molecular motor. The lens never cuts: the
 * world is scaled around the point in focus, so the picture stays exact however
 * far in it goes, and time slows as things get smaller.
 */
import { Html } from '@react-three/drei'
import { useFine } from '~/components/experiences/world-kit/fine'
import { Canvas, createPortal, useFrame, useThree } from '@react-three/fiber'
import { BloomEffect, Effect, EffectComposer, EffectPass, RenderPass } from 'postprocessing'
import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { Color, Frustum, Group, HalfFloatType, LinearMipmapLinearFilter, MathUtils, Matrix3, Matrix4, PerspectiveCamera, Quaternion, Sphere, Uniform, Vector3, WebGLRenderTarget, type Object3D, type WebGLRenderer } from 'three'
import { freeRoom } from '~/components/experiences/world-kit/FitView'
import { Pin } from '~/components/experiences/world-kit'
import { bodyFrame, bodyPoint, grooveTurn } from './body'
import { createCell, partPlace, parts, type PartId } from './Cell'
import { createBackdrop, createDrop } from './Drop'
import { bacterium, besideWords, between, clamp, guestHalfHeight, guestSlow, halfHeights, innerSlow, lastStation, magnification, mix, paramecium, slowdown, smooth, tripSeconds, virusShare, type Subject } from './model'
import { createOptics } from './optics'
import { createWater, portraitHalf } from './Water'
import { createBacterium, motorSeat, roots } from './Bacterium'
import { createMotor, layers } from './Motor'
import { createResidents } from './Residents'
import type { Resident } from './resident'
import { film } from '~/components/experiences/world-kit/film'
import { strain } from '~/lib/frame-pace'

/** What the controls ask of the lens, and what it reports back. */
export type Lens = {
  zoom: number
  /** How much one step of zoom enlarges here, as a natural logarithm. */
  reach: number
  trip: { from: number; to: number; seconds: number; spent: number } | null
  /** Who the lens looks at one step into the drop, and how much closer than the whole of it, 0 to 1. */
  visit: Subject
  near: number
  /** True while the lens goes right into a part of the one it visits. */
  inside: boolean
  /** Set to touch the one being visited. */
  poke: boolean
  yaw: number
  pitch: number
  aimYaw: number
  aimPitch: number
  paused: boolean
  /** True while the motors turn back and the bacterium tumbles. */
  back: boolean
}
/** Those with a part the lens can enter. */
const deeper = new Set<Subject>(['euglena'])
export const createLens = (zoom: number, back = false, visit: Subject = 'paramecium', inside = false): Lens => ({ zoom, visit: zoom > 1 ? 'paramecium' : visit, inside: inside && zoom === 1 && deeper.has(visit), poke: false, near: 0, reach: 3, trip: null, yaw: 0, pitch: 0, aimYaw: 0, aimPitch: 0, paused: false, back })

/** Travels to a station. */
export function travel(lens: Lens, to: number, seconds?: number) {
  lens.near = 0
  lens.inside = false
  // The way down starts at the Paramecium, so a visitor elsewhere flies back to it first.
  const wait = to > 1 && lens.visit !== 'paramecium' ? flight * 0.8 : 0
  if (wait) lens.visit = 'paramecium'
  lens.trip = { from: lens.zoom, to, seconds: seconds ?? tripSeconds(lens.zoom, to), spent: -wait }
  lens.aimYaw = 0
  lens.aimPitch = 0
}
/** Wheel and pinch. At a neighbour they go closer to it instead of further down. */
export function zoomBy(lens: Lens, amount: number) {
  lens.trip = null
  if (lens.inside) { if (amount < 0) lens.inside = false; return }
  if (lens.near >= 1 && amount > 0 && deeper.has(lens.visit)) { enter(lens, true); return }
  if (lens.visit === 'paramecium') lens.zoom = clamp(lens.zoom + amount, 0, lastStation)
  else if (lens.zoom >= 1 && (amount > 0 || lens.near > 0)) lens.near = clamp(lens.near + amount * 2)
  else lens.zoom = clamp(lens.zoom + amount, 0, 1)
}
/** Goes into a part of the one being visited, or back out. */
export function enter(lens: Lens, inside: boolean) {
  lens.inside = inside
  lens.near = 0
  lens.aimYaw = 0
  lens.aimPitch = 0
}
/** The slider always means the way down. */
export function zoomTo(lens: Lens, zoom: number) {
  lens.trip = null
  lens.near = 0
  lens.inside = false
  if (zoom > 1.02) lens.visit = 'paramecium'
  lens.zoom = clamp(zoom, 0, lastStation)
}
/** Flies to someone else in the drop. */
export function visit(lens: Lens, who: Subject) {
  lens.visit = who
  lens.near = 0
  lens.inside = false
  lens.aimYaw = 0
  lens.aimPitch = 0
  if (Math.abs(lens.zoom - 1) > 0.02) travel(lens, 1)
}
const frustum = new Frustum(), sight = new Matrix4(), ball = new Sphere()
/** Seconds a flight from one to another takes. */
const flight = 3

/** Where the lens is and what it sees. */
type View = { focus: Vector3; turn: Quaternion; half: number; slow: number }

export type Reading = { zoom: number; visit: Subject; inside: boolean; /** False while the lens is on its way somewhere. */ still: boolean; /** True while the one being visited reacts to a touch. */ busy: boolean; pixelsPerMicrometre: number; slow: number; times: number }

class Grade extends Effect {
  constructor() {
    super('Grade', /* glsl */ `
      uniform float uClock;
      float speck(vec2 p) { return fract(sin(dot(mod(p, 1024.), vec2(12.9898, 78.233))) * 43758.5453); }
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
        vec3 c = max(inputColor.rgb, 0.);
        // Bright light saturates towards white instead of clipping one channel at a time.
        float peak = max(c.r, max(c.g, c.b)) + 1e-5;
        float held = 1. - exp(-peak * 1.55);
        vec3 tone = c / peak * held;
        tone = mix(tone, vec3(held), smoothstep(.7, 1.6, peak) * .55);
        float fall = smoothstep(1.25, .35, length((uv - .5) * vec2(1.25, 1.05)));
        tone *= mix(.72, 1., fall);
        tone += (speck(floor(uv * resolution) + floor(uClock * 24.) * 7.) - .5) * .011 * (.35 + tone);
        outputColor = vec4(max(tone, 0.), 1.);
      }`, { uniforms: new Map([['uClock', new Uniform(0)]]) })
  }

  override update(_renderer: unknown, _input: unknown, delta = 0) {
    const clock = this.uniforms.get('uClock')!
    clock.value = (clock.value + delta) % 100
  }
}

const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1)
const turned = (axis: Vector3, angle: number) => new Quaternion().setFromAxisAngle(axis, angle)
const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle))
const anchorT = 0.33
/** Takes a picture of the cell from the side, for the others to wear. */
function createPortrait({ shared, cell, root, water }: { shared: ReturnType<typeof createOptics>; cell: ReturnType<typeof createCell>; root: Group; water: ReturnType<typeof createWater> }) {
  const width = 896, height = Math.round(width * portraitHalf.across / portraitHalf.along)
  const target = new WebGLRenderTarget(width, height, { type: HalfFloatType, samples: 4, generateMipmaps: true, minFilter: LinearMipmapLinearFilter })
  water.portrait.value = target.texture
  const distance = 24, half = portraitHalf.across / portraitHalf.along / distance
  const eye = new PerspectiveCamera(MathUtils.radToDeg(Math.atan(half)) * 2, width / height, 1, 60)
  eye.position.z = distance
  const small = new Matrix4().makeScale(1 / portraitHalf.along, 1 / portraitHalf.along, 1 / portraitHalf.along)
  const clear = new Color()
  return {
    take(gl: WebGLRenderer) {
      const kept = { place: cell.group.matrix.clone(), world: root.matrixWorld.clone(), seen: cell.group.visible, viewport: shared.uViewport.value.clone(), alpha: gl.getClearAlpha(), values: [shared.uPixels, shared.uScale, shared.uFocus, shared.uAperture, shared.uClose].map(uniform => uniform.value) }
      gl.getClearColor(clear)
      shared.uViewport.value.set(width, height)
      shared.uPixels.value = height / 2 / half
      shared.uScale.value = 1 / portraitHalf.along
      shared.uFocus.value = distance
      shared.uAperture.value = 0
      shared.uClose.value = 0
      cell.group.visible = true
      cell.group.matrix.copy(small).multiply(new Matrix4().makeRotationX(0.5))
      cell.group.matrixWorldNeedsUpdate = true
      root.matrixWorld.identity()
      gl.setRenderTarget(target)
      gl.setClearColor(0x000000, 0)
      gl.clear()
      gl.render(cell.group, eye)
      gl.setRenderTarget(null)
      gl.setClearColor(clear, kept.alpha)
      cell.group.matrix.copy(kept.place)
      cell.group.matrixWorldNeedsUpdate = true
      cell.group.visible = kept.seen
      root.matrixWorld.copy(kept.world)
      shared.uViewport.value.copy(kept.viewport)
      ;[shared.uPixels, shared.uScale, shared.uFocus, shared.uAperture, shared.uClose].forEach((uniform, i) => { uniform.value = kept.values[i]! })
    },
    dispose() { target.dispose() },
  }
}

/** The eye rests a little above the widest part, so the leaf is in the picture too. */
const dropMiddle = new Vector3(0, 480, 0)

type Props = {
  lens: RefObject<Lens>
  opening: boolean
  onRead: (reading: Reading) => void
  pins: readonly { id: string; label: string }[]
  picked: string | null
  onPick: (id: string) => void
}

function Lab({ lens, opening, onRead, pins, picked, onPick, onSlow }: Props & { onSlow: (dpr: number) => void }) {
  const { gl, scene, camera, size, viewport } = useThree()
  const detail = size.width * size.height < 420_000 ? 0.62 : 1
  const world = useMemo(() => {
    const shared = createOptics()
    const cell = createCell(shared, detail), water = createWater(shared, detail), root = new Group()
    const germ = createBacterium(shared, detail), motor = createMotor(shared, detail), guests = createResidents(shared, detail)
    // Where the dots sit, each in the space of the thing it belongs to. The one for the nucleus keeps clear of the mouth.
    const spots: Record<string, Spot> = {}
    for (const id of Object.keys(parts) as PartId[]) spots[id] = { group: cell.group, at: id === 'cilia' ? edge : id === 'food' ? cell.food : id === 'nucleus' ? partPlace(id).add(new Vector3(-13, 0, 0)) : partPlace(id) }
    for (const { group, spots: own } of [germ, motor]) for (const [id, at] of Object.entries(own)) spots[id] = { group, at }
    return { shared, guests, spots, cell, water, root, germ, motor, portrait: createPortrait({ shared, cell, water, root }), drop: createDrop(shared), backdrop: createBackdrop(shared), near: new Group() }
  }, [detail])
  useLayoutEffect(() => {
    const { root, near, cell, drop, water, backdrop, portrait, germ, motor, guests } = world
    root.add(drop.group, water.swimmers, guests.group, cell.group, germ.group, motor.group)
    near.add(water.group, germ.crowd)
    root.matrixAutoUpdate = near.matrixAutoUpdate = cell.group.matrixAutoUpdate = false
    return () => { cell.dispose(); drop.dispose(); water.dispose(); backdrop.dispose(); portrait.dispose(); germ.dispose(); motor.dispose(); guests.dispose() }
  }, [world])

  const composer = useMemo(() => {
    const made = new EffectComposer(gl, { frameBufferType: HalfFloatType, multisampling: 4 })
    made.addPass(new RenderPass(scene, camera))
    made.addPass(new EffectPass(camera, new BloomEffect({ mipmapBlur: true, luminanceThreshold: 0.32, luminanceSmoothing: 0.5, intensity: 0.85, radius: 0.72 }), new Grade()))
    return made
  }, [gl, scene, camera])
  useEffect(() => () => composer.dispose(), [composer])
  useEffect(() => { composer.setSize(size.width, size.height); state.current.rested = 0 }, [composer, size, viewport.dpr])
  /** Gets the graphics chip ready to draw something before it comes into view, so the way down never stalls. */
  const prepare = useCallback((thing: Object3D) => {
    const before = gl.getRenderTarget()
    gl.setRenderTarget(composer.inputBuffer)
    const ready = gl.compileAsync(thing, camera, scene)
    gl.setRenderTarget(before)
    return ready.catch(() => {})
  }, [gl, scene, camera, composer])
  useEffect(() => {
    // First what is there already, then the rest of the residents one at a time.
    let wait = setTimeout(() => { void prepare(world.root); void prepare(world.near); wait = setTimeout(next, 200) }, 700)
    const next = () => {
      const made = world.guests.more()
      if (!made) return
      void prepare(made)
      wait = setTimeout(next, 120)
    }
    return () => clearTimeout(wait)
  }, [prepare, world])

  const state = useRef({ flight: { from: lens.current.visit as Subject | View, to: lens.current.visit, t: 1 }, seen: null as View | null, near: 0, inside: lens.current.inside ? 1 : 0, tumble: 0, peek: 0, peekRide: 0,
    open: 0, rested: 0, lastZoom: 0, frames: 0, waited: -2.5, back: 0, sway: 0, round: 0, germRoll: 0, germRide: 0, drift: new Vector3(), slip: new Vector3(), swing: 0, lastHero: null as null | Vector3, lastFocus: null as null | Vector3, beat: 0, roll: 0.25, ride: 0, anchor: 0, yaw: 0, lastYaw: 0, room: null as null | { x: number; y: number; heights: number[] }, focus: new Vector3(), read: 0, sorted: 0, posed: 0 })

  useFrame((_, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05)
    const view = lens.current, now = state.current, eye = camera as PerspectiveCamera
    film({ view, now, world, camera: eye, delta })
    // Smooth motion matters more than the last bit of sharpness: a machine that cannot keep up draws fewer pixels.
    // The count starts below zero because the first seconds are spent loading.
    if (rawDelta < 0.2) { now.frames++; now.waited += strain(rawDelta) }
    if (now.waited > 1.5) {
      if (now.frames / now.waited < 50 && viewport.dpr > 0.9) onSlow(Math.max(0.9, viewport.dpr * 0.84))
      now.frames = now.waited = 0
    }
    const { shared, cell, drop, backdrop, water, root, near, germ, motor, guests } = world

    if (view.trip) {
      const trip = view.trip
      trip.spent = Math.min(trip.seconds, trip.spent + delta)
      const x = Math.max(0, trip.spent) / trip.seconds
      view.zoom = mix(trip.from, trip.to, x * x * x * (x * (x * 6 - 15) + 10))
      if (x >= 1) view.trip = null
    }
    view.yaw = MathUtils.damp(view.yaw, view.aimYaw, 7, delta)
    view.pitch = MathUtils.damp(view.pitch, view.aimPitch, 7, delta)
    const zoom = view.zoom
    // From the whole drop every way in starts afresh.
    if (zoom <= 0 && view.visit !== 'paramecium') { view.visit = 'paramecium'; now.flight = { from: view.visit, to: view.visit, t: 1 } }
    if (view.visit !== now.flight.to) now.flight = { from: now.flight.t < 1 && now.seen ? now.seen : now.flight.to, to: view.visit, t: 0 }
    now.flight.t = Math.min(1, now.flight.t + delta / flight)
    now.near = MathUtils.damp(now.near, view.near, 6, delta)
    now.inside = clamp(now.inside + (view.inside ? delta / 3.4 : -delta / 2.6))
    const within = now.inside ** 3 * (now.inside * (now.inside * 6 - 15) + 10)
    const { from, to, t } = now.flight, arrived = t * t * t * (t * (t * 6 - 15) + 10)

    // Room left by the controls; the cell lies flatter on a wide screen and climbs on a tall one.
    const aspect = size.width / size.height, upright = aspect < 0.9
    // A card takes the right side, or the lower half on an upright phone. The cell moves into what is left.
    now.open = MathUtils.damp(now.open, picked ? 1 : 0, 5, delta)
    const tilt = upright ? mix(1.06, 0.36, now.open) : 0.31
    const outside = freeRoom(size.width, size.height, opening), inside = freeRoom(size.width, size.height, false)
    // A phone on its side has little height: the cell sits beside the words, the cilia below them.
    const low = !upright && size.height < 510, deep = smooth(1.1, 1.9, zoom), beside = low ? smooth(3.3, 3.95, zoom) * (1 - now.open) : 0
    const wide = upright ? { width: 0.98, height: mix(0.6, 0.3, now.open) } : low ? { width: mix(0.7, 0.58, now.open), height: 0.62 } : { width: mix(0.76, 0.62, now.open), height: mix(0.76, 0.86, smooth(560, 760, size.height)) }
    // There the tabs sit on top of anything round, so a neighbour moves out to the side of them.
    const aside = low ? (to === 'paramecium' ? 0 : arrived) + (from === 'paramecium' ? 0 : 1 - arrived) : 0
    // The water bear is the long one: on the smallest phones it stops short of the edge, nose and all.
    const side = to === 'tardigrade' ? Math.min(0.79, 0.98 - 61 / (guestHalfHeight(to, aspect, wide, tilt, 0) * aspect)) : 0.79
    const wanted = {
      x: mix(outside.x, upright ? 0.5 : mix(mix(mix(low ? mix(0.57, side, aside * (1 - within * 0.72)) : 0.5, to === 'volvox' ? 0.51 : to === 'diatom' ? 0.43 : 0.34, now.open), 0.5, deep), besideWords.x, beside), smooth(0, 0.6, zoom)),
      y: mix(outside.y, low ? mix(mix(mix(0.4, 0.45, now.open), 0.52, deep), besideWords.y, beside) : mix(inside.y, 0.36, upright ? now.open : 0), smooth(0, 0.6, zoom)),
      heights: halfHeights(aspect, outside, tilt).map((height, i) => i === 0 ? height : halfHeights(aspect, low && i === lastStation ? besideWords : wide, tilt)[i]!),
    }
    now.room ??= wanted
    now.room.x = MathUtils.damp(now.room.x, wanted.x, 5, delta)
    now.room.y = MathUtils.damp(now.room.y, wanted.y, 5, delta)
    now.room.heights = wanted.heights
    const half = between(now.room.heights, zoom), leg = Math.min(lastStation - 1, Math.floor(zoom))
    view.reach = Math.log(wanted.heights[leg]! / wanted.heights[leg + 1]!)

    // Time: the closer the lens, the slower the clock.
    const slowFor = (who: Subject | View) => typeof who !== 'string' ? who.slow : who === 'paramecium' ? slowdown(zoom)
      // One that runs faster than life does so alone; the water around it keeps its pace.
      : between([1, Math.max(1, guests.find(who).slow?.() ?? between(guestSlow[who], now.near))], zoom)
    const slow = Math.exp(mix(mix(Math.log(slowFor(from)), Math.log(slowFor(to)), arrived), Math.log(innerSlow), within))
    const seconds = view.paused ? 0 : delta / slow
    now.beat = (now.beat + seconds * paramecium.beat) % 1024
    const rolled = -seconds * paramecium.roll * Math.PI * 2
    now.roll = wrap(now.roll + rolled)

    if (view.poke) { view.poke = false; if (to === 'paramecium') water.hero.startle(); else guests.find(to as Exclude<Subject, 'paramecium'>).poke?.() }
    const ahead = new Vector3(), hero = water.hero.pose(new Vector3(), ahead)
    const passed = view.paused ? 0 : delta
    cell.live(passed)
    cell.reverse.value = water.hero.reverse
    const heading = Math.atan2(-ahead.z, ahead.x), climb = Math.asin(clamp(ahead.y, -1, 1))

    // The lens turns with the swimmer as it closes in, always by the short way round.
    const follow = smooth(0.32, 0.95, zoom), land = smooth(1.12, 1.9, zoom)
    const swung = wrap(heading - now.lastYaw)
    now.yaw += swung
    // When it darts back and turns, the lens needs a moment to follow, so the move shows.
    const calm = Math.exp(-delta * (water.hero.busy ? 0.45 : 1.15))
    now.slip.multiplyScalar(calm)
    now.swing *= calm
    if (water.hero.busy && now.lastHero) { now.slip.add(now.lastHero).sub(hero); now.swing += swung }
    now.lastHero = hero.clone()
    now.lastYaw = heading
    if (follow <= 0 || follow >= 1) now.yaw = wrap(now.yaw)
    if (land <= 0) {
      // Land on the upper edge as it is now, but not in the groove.
      const top = -now.roll, groove = grooveTurn(anchorT), off = wrap(top - groove)
      now.anchor = Math.abs(off) < 0.75 ? groove + 0.75 * (off < 0 ? -1 : 1) : top
      now.ride = wrap(now.anchor + now.roll)
    } else {
      now.ride += rolled
      if (land >= 1) now.ride = wrap(now.ride)
    }
    const heads = turned(Y, heading).multiply(turned(Z, climb))
    const spin = turned(X, now.roll)
    const lensTurn = turned(Y, (now.yaw - now.swing * (1 - land)) * follow).multiply(turned(Z, climb * follow))
      .multiply(turned(X, now.ride * land))
      .multiply(turned(Z, -mix(tilt, upright ? 0.35 : low ? 0.2 : 0.16, land) * follow))
      .multiply(turned(X, -0.2 * land))

    // Beside the cilia swims a bacterium. It keeps its place next to the big cell while the lens comes over.
    const reachGerm = smooth(2.06, 2.72, zoom), reachMotor = smooth(3.03, 3.62, zoom)
    now.back += clamp((view.back ? 1 : 0) - now.back, -seconds * slow / 1.5, seconds * slow / 1.5)
    const way = 1 - 2 * smooth(0.3, 0.9, now.back), loose = smooth(0.45, 1, now.back)
    now.round = (now.round + seconds * bacterium.motor * Math.PI * 2 * way) % (Math.PI * 10)
    const germRolled = seconds * bacterium.roll * Math.PI * 2 * way
    now.germRoll = wrap(now.germRoll + germRolled)
    if (reachMotor <= 0) now.germRide = wrap(now.germRoll + roots[0]!.turn)
    else now.germRide += germRolled
    // While the bundle is apart the cell turns on the spot: about 68 degrees in a tenth of a second.
    now.tumble = loose > 0.01 ? wrap(now.tumble + seconds * 11.9 * loose) : MathUtils.damp(now.tumble, 0, 1.5, delta)
    const landed = heads.clone().multiply(turned(X, now.ride)), lean = (upright ? 1.02 : 0.2) + now.tumble
    const cellSide = landed.clone().multiply(turned(Z, -(upright ? 0.35 : low ? 0.2 : 0.16))).multiply(turned(X, -0.2))
    const germFace = cellSide.clone().multiply(turned(Z, lean))
    if (!view.paused) now.sway += delta
    const germAt = new Vector3(upright ? 3 : 10.5, upright ? 13.5 : 10.6, 1.5).add(new Vector3(Math.sin(now.sway * 0.7) * 0.5, Math.sin(now.sway * 0.9 + 1) * 0.35, 0).multiplyScalar(1 - reachGerm)).applyQuaternion(cellSide)
    // Down at the motor the shaft stands upright in the picture, seen from a little above.
    const motorTurn = germFace.clone().multiply(turned(X, now.germRide)).multiply(turned(X, -0.24))
    if (reachMotor > 0) lensTurn.slerp(motorTurn, reachMotor)
    // Asked about the virus, the lens goes down to one and turns with the skin it stands on.
    const wantsPhage = picked === 'phage' && Math.abs(zoom - 3) < 0.22
    if (now.peek <= 0) now.peekRide = wrap(now.germRoll + germ.phages.turn)
    else now.peekRide += germRolled
    now.peek = clamp(now.peek + (wantsPhage ? delta / 2.6 : -delta / 1.8))
    const peek = smooth(0, 1, now.peek)
    if (peek > 0) lensTurn.slerp(germFace.clone().multiply(turned(X, now.peekRide * peek)).multiply(turned(X, -0.2 * peek)), peek)

    // The point in focus slides from the middle of the drop to the swimmer, then to its skin.
    const ratio = half / now.room.heights[0]!
    const close = 1 - ratio ** 1.5 * (1 - smooth(0.7, 1, zoom))
    const focus = now.focus.copy(dropMiddle).lerp(hero.clone().addScaledVector(now.slip, 1 - land), zoom <= 0 ? 0 : close)
    const germPlace = new Vector3(), seatAt = new Vector3(), seatFace = new Quaternion()
    if (land > 0) {
      const normal = new Vector3(), back = new Vector3()
      bodyFrame(anchorT, now.anchor, normal, back)
      focus.addScaledVector(bodyPoint(anchorT, now.anchor).addScaledVector(normal, 4).applyQuaternion(spin).applyQuaternion(heads), land)
      // From here on the way is measured from the skin, so it stays exact however small things get.
      germPlace.copy(focus).add(germAt)
      motorSeat(now.germRoll, seatAt, seatFace)
      const out = new Vector3(0, 1, 0).applyQuaternion(seatFace)
      seatAt.addScaledVector(out, -layers.outer / 1000)
      const toGerm = 1 - (half / now.room.heights[2]!) ** 1.4 * (1 - smooth(2.55, 2.95, zoom))
      const toMotor = 1 - (half / now.room.heights[3]!) ** 1.2 * (1 - smooth(3.6, 3.95, zoom))
      if (reachGerm > 0) focus.lerp(germPlace.clone().add(new Vector3(-0.9 * (1 - reachMotor) * (1 - loose), 0, 0).applyQuaternion(germFace)), clamp(toGerm) * smooth(2, 2.1, zoom))
      if (reachMotor > 0) focus.lerp(seatAt.clone().addScaledVector(out, -0.004).applyQuaternion(germFace).add(germPlace), clamp(toMotor))
      if (peek > 0) focus.lerp(germ.phages.place(now.germRoll, 0.108, new Vector3()).applyQuaternion(germFace).add(germPlace), 1 - (1 - peek) ** 2.2)
    }

    // The same way in ends at whichever neighbour is being visited, and flights go from one to the other.
    const tall = upright ? 1 - now.open : 0
    guests.all.forEach(guest => { guest.update(seconds, tall, passed); guest.inner?.open(guest.id === to || guest.id === from ? within : 0) })
    const main: View = { focus: focus.clone(), turn: lensTurn.clone(), half: peek > 0 ? Math.exp(mix(Math.log(half), Math.log(Math.max(0.2 / (wide.width * aspect), 0.215 / wide.height)), peek)) : half, slow }
    const look = (who: Subject | View): View => {
      if (typeof who !== 'string') return who
      if (who === 'paramecium') return main
      const guest = guests.find(who), lie = turned(Z, who === 'euglena' ? -tilt : 0), face = guest.face.clone().multiply(lie)
      const whole = guestHalfHeight(who, aspect, wide, tilt, tall) * (who === 'volvox' ? 1 + 0.16 * now.open : 1), start = now.room!.heights[0]!
      const size = between([start, whole], Math.min(1, zoom)) * Math.exp(-now.near * (who === 'volvox' ? 1.75 : 1.2))
      const share = zoom <= 0 ? 0 : 1 - (size / start) ** 1.5 * (1 - smooth(0.7, 1, zoom)), turn = new Quaternion().slerp(face, follow)
      const seen: View = { focus: dropMiddle.clone().lerp(guest.at, share).addScaledVector(new Vector3(0, 0, 1).applyQuaternion(turn), guest.front * now.near), turn, half: size, slow }
      if (!guest.inner || within <= 0) return seen
      // Into a part of it: closer and closer to that one place, while the lens comes round to face it.
      const { at, turn: facing, half: need } = guest.inner, close = Math.max(need[0] / (wide.width * aspect * (low ? 0.9 : 1)), need[1] / wide.height)
      const place = at.clone().applyQuaternion(guest.group.quaternion).add(guest.at), nearer = Math.exp(mix(Math.log(size), Math.log(close), within))
      return { focus: seen.focus.lerp(place, 1 - (nearer / size) ** 1.4 * (1 - smooth(0.72, 1, within))), turn: turn.slerp(guest.group.quaternion.clone().multiply(facing), smooth(0.05, 0.95, within)), half: nearer, slow }
    }
    const here = look(from), there = look(to), apart = here.focus.distanceTo(there.focus)
    const middle = (Math.log(here.half) + Math.log(there.half)) / 2
    focus.copy(here.focus).lerp(there.focus, arrived)
    lensTurn.copy(here.turn).slerp(there.turn, arrived)
    // On the way the lens backs off far enough to see where it is going.
    const halfHeight = Math.exp(mix(Math.log(here.half), Math.log(there.half), arrived) + Math.max(0, Math.log(apart * 0.42 + 1e-6) - middle) * 4 * arrived * (1 - arrived))
    now.seen = { focus: focus.clone(), turn: lensTurn.clone(), half: halfHeight, slow }
    const at = (who: Subject) => (to === who ? arrived : 0) + (from === who ? 1 - arrived : 0)
    const roller = at('volvox') * follow, visiting = (1 - at('paramecium')) * follow

    // Water slides by as fast as whoever the lens travels with.
    now.lastFocus ??= focus.clone()
    now.drift.addScaledVector(focus.clone().sub(now.lastFocus), 1 - reachGerm)
    if (reachGerm > 0) now.drift.addScaledVector(new Vector3(1, 0, 0).applyQuaternion(germFace), bacterium.speed * seconds * reachGerm * Math.max(0, way))
    now.lastFocus.copy(focus)
    water.update(seconds, now.drift, focus, halfHeight, 1 - smooth(1500, 620, halfHeight))

    const back = lensTurn.clone().invert(), scale = 1 / halfHeight
    near.matrix.compose(new Vector3(), back, new Vector3(scale, scale, scale))
    root.matrix.copy(near.matrix).multiply(new Matrix4().makeTranslation(-focus.x, -focus.y, -focus.z))
    root.matrixWorldNeedsUpdate = near.matrixWorldNeedsUpdate = true
    cell.group.matrix.compose(hero, heads.clone().multiply(spin), new Vector3(1, 1, 1))
    cell.group.visible = halfHeight < 1500 && halfHeight > 1.2 && (visiting < 0.99 || hero.distanceTo(focus) < halfHeight * 4)
    // Cilia are plainest where they stand out against the dark, so their dot stays on the upper edge as the cell rolls.
    bodyPoint(parts.cilia.t, -now.roll, parts.cilia.depth, edge)
    water.fromCell.compose(hero.clone().sub(focus), heads, new Vector3(1, 1, 1))
    water.toCell.copy(water.fromCell).invert()

    const micro = halfHeight < 40, open = peek > 0 ? 0 : smooth(0.62, 0.17, halfHeight)
    germ.group.visible = germ.crowd.visible = micro && land > 0
    motor.group.visible = halfHeight < 0.7 && peek <= 0
    if (zoom > 2.3) motor.fetch(prepare)
    if (germ.group.visible) {
      germ.group.matrix.compose(germPlace, germFace, new Vector3(1, 1, 1))
      germ.group.matrixWorldNeedsUpdate = true
      germ.twist.value = now.germRoll
      germ.open.value = open
      germ.gain.value = 1 - open
      germ.turned.value = now.round
      germ.motor.value = motor.group.visible && motor.status.ready ? 1 : 0
      germ.show.value = smooth(40, 26, halfHeight) * smooth(0.5, 1.4, halfHeight)
      germ.bend(now.germRoll, now.round, loose)
      germ.carry(now.drift, seconds)
      germ.phages.act(passed, peek)
      germ.phages.show.value = Math.max(peek, virusShare(zoom))
      germ.phages.mesh.visible = germ.phages.show.value > 0
    }
    if (motor.group.visible) {
      motor.group.matrix.compose(seatAt.clone().applyQuaternion(germFace).add(germPlace), germFace.clone().multiply(seatFace), new Vector3(0.001, 0.001, 0.001))
      motor.group.matrixWorldNeedsUpdate = true
      motor.show.value = smooth(0.34, 0.15, halfHeight)
      motor.flow.value = (motor.flow.value + seconds * slow * 0.11) % 1
      motor.pose({ unit: scale / 1000, roll: now.germRoll, turned: now.round, loose, round: now.round, back: now.back })
    }

    const cone = Math.tan(MathUtils.degToRad(eye.fov / 2)), distance = 1 / cone
    const orbit = turned(Y, view.yaw).multiply(turned(X, view.pitch))
    eye.position.copy(Z).multiplyScalar(distance).applyQuaternion(orbit)
    eye.quaternion.copy(orbit)
    eye.setViewOffset(size.width, size.height, -(now.room.x - 0.5) * size.width, -(now.room.y - 0.5) * size.height, size.width, size.height)
    eye.updateMatrixWorld()
    motor.toEye.value.copy(eye.position).applyQuaternion(lensTurn).applyQuaternion(germFace.clone().multiply(seatFace).invert()).setY(0).normalize()

    shared.uViewport.value.set(size.width * viewport.dpr, size.height * viewport.dpr)
    shared.uPixels.value = size.height * viewport.dpr / 2 / cone
    shared.uScale.value = scale
    shared.uBeat.value = now.beat
    shared.uClose.value = smooth(1.15, 1.85, zoom)
    shared.uInside.value = smooth(0.12, 0.6, zoom)
    shared.uFocus.value = distance - mix(0.0, 0.1, smooth(0.6, 1, zoom)) * (1 - land) * (1 - visiting) - guests.find('volvox').front * scale * 0.22 * (1 - now.near) * roller
    shared.uAperture.value = mix(mix(mix(mix(0.012, 0.022, smooth(0.3, 1, zoom)), 0.05, land), 0.034, reachGerm), 0.02, reachMotor) * mix(1, mix(0.7, 1.15, roller), visiting)
    // Neighbours are drawn only where the lens can see them, and their thinnest parts only near the plane in focus.
    frustum.setFromProjectionMatrix(sight.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse))
    for (const guest of guests.all) {
      ball.center.copy(guest.at).applyMatrix4(root.matrix); ball.radius = guest.size * scale
      guest.group.visible = zoom < 1.5 && (!guest.late || shared.uInside.value > 0.1) && guest.at.distanceTo(focus) < halfHeight * 14 + 250 && frustum.intersectsSphere(ball)
      if (!guest.fine) continue
      const depth = -ball.center.applyMatrix4(eye.matrixWorldInverse).z, off = Math.max(1e-4, Math.abs(depth - shared.uFocus.value) - ball.radius)
      for (const mesh of guest.fine.meshes) mesh.visible = guest.fine.wide * scale > off * shared.uAperture.value * 0.02
    }
    for (const { group, middle, reach, veil } of guests.threads) {
      if (veil) veil.depthWrite = visiting < 0.02
      ball.center.copy(middle).applyMatrix4(root.matrix); ball.radius = reach * scale
      group.visible = zoom < 1.5 && shared.uInside.value > 0.1 && frustum.intersectsSphere(ball)
    }
    cell.fineCilia(shared.uClose.value > 0)
    // Down among the cilia the near skin hides everything inside, so none of it needs drawing.
    cell.showInside(shared.uClose.value < 0.999)
    cell.gain.value = mix(1, 0.75, land)
    cell.ciliaGain.value = mix(1.05, 1.0, land)
    root.matrixWorld.copy(root.matrix)
    drop.eye.value.copy(eye.position).applyMatrix4(root.matrix.clone().invert())
    drop.group.visible = zoom < 0.95
    if (land > 0 && --now.sorted < 0) {
      now.sorted = 14
      cell.sortCilia(new Vector3(0, 0, 1).applyQuaternion(orbit).applyQuaternion(lensTurn).applyQuaternion(heads.clone().multiply(spin).invert()))
    }
    backdrop.uniforms.uTurn.value = new Matrix3().setFromMatrix4(new Matrix4().makeRotationFromQuaternion(lensTurn.clone().multiply(orbit)))
    backdrop.uniforms.uSpread.value.set(cone * aspect, cone)

    if (--now.posed < 0 && zoom < 1.3) {
      now.posed = detail < 1 ? 40 : 8
      world.portrait.take(gl)
    }
    // A frozen picture that nobody turns needs drawing only once more, not sixty times a second.
    const resting = view.paused && !view.trip && t >= 1 && (now.back === 0 || now.back === 1) && (zoom <= 2.3 || motor.status.ready || motor.status.failed)
      && now.inside === (view.inside ? 1 : 0) && now.peek === (wantsPhage ? 1 : 0) && Math.abs(view.yaw - view.aimYaw) + Math.abs(view.pitch - view.aimPitch) + Math.abs(now.near - view.near) + Math.abs(now.open - (picked ? 1 : 0)) < 1e-4
    now.rested = resting && zoom === now.lastZoom ? now.rested + 1 : 0
    now.lastZoom = zoom
    if (now.rested < 60) composer.render(delta)

    now.read -= delta
    if (now.read <= 0) {
      now.read = 0.08
      const pixelsPerMicrometre = size.height / 2 / halfHeight, guest = view.visit === 'paramecium' ? undefined : guests.find(view.visit), own = guest?.slow?.() ?? 1
      onRead({ zoom, busy: view.visit === 'paramecium' ? water.hero.busy : guest?.busy?.() ?? false, visit: view.visit, inside: view.inside, still: now.flight.t > 0.92 && !view.trip && (view.inside ? now.inside > 0.93 : now.inside < 0.2), pixelsPerMicrometre, slow: own < 0.9 ? own : slow, times: magnification(pixelsPerMicrometre) })
    }
  }, 1)

  return (
    <>
      <primitive object={world.backdrop.mesh} />
      <primitive object={world.near} />
      <primitive object={world.root} />
      {pins.map(({ id, label }) => {
        const spot = world.spots[id] ?? spotOn(world.guests.all, id)
        return spot && <Fragment key={id}>{createPortal(<Dot at={spot.at} label={label} always={picked === id} onClick={() => onPick(id)} />, spot.group)}</Fragment>
      })}
    </>
  )
}

type Spot = { group: Group; at: Vector3 }
function spotOn(guests: readonly Resident[], id: string): Spot | undefined {
  for (const { group, spots } of guests) if (spots[id]) return { group, at: spots[id] }
}
/** Where the dot for the cilia is now, in the cell's own space. */
const edge = new Vector3()

/** A dot on a part that can be opened. It rides on the thing it belongs to. */
function Dot({ at, ...pin }: { at: Vector3; label: string; always: boolean; onClick: () => void }) {
  const place = useRef<Group>(null)
  useFrame(() => { place.current?.position.copy(at) })
  return <group ref={place}><Html center zIndexRange={[2, 2]}><Pin {...pin} /></Html></group>
}

/** Past this many pixels the picture gets slower, not better. */
const mostPixels = 3_400_000

export function Scene(props: Props) {
  const [usual, setUsual] = useState(() => Math.min(window.devicePixelRatio, 2, Math.max(1, Math.sqrt(mostPixels / (window.innerWidth * window.innerHeight))))), [dpr, watching, finer] = useFine(usual)
  return (
    <Canvas flat dpr={dpr} camera={{ fov: 34, near: 0.05, far: 200 }} gl={{ antialias: false, alpha: false, powerPreference: 'high-performance' }}>
      {watching}
      <Lab {...props} onSlow={now => { if (!finer) setUsual(now) }} />
    </Canvas>
  )
}
