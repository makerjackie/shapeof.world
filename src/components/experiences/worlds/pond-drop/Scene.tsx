/**
 * One picture from the whole drop to a single cilium. The lens never cuts: the
 * world is scaled around the point in focus, so the picture stays exact however
 * far in it goes, and time slows as things get smaller.
 */
import { Html } from '@react-three/drei'
import { Canvas, createPortal, useFrame, useThree } from '@react-three/fiber'
import { BloomEffect, Effect, EffectComposer, EffectPass, RenderPass } from 'postprocessing'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { Color, Group, HalfFloatType, LinearMipmapLinearFilter, MathUtils, Matrix3, Matrix4, PerspectiveCamera, Quaternion, Uniform, Vector3, WebGLRenderTarget, type WebGLRenderer } from 'three'
import { freeRoom } from '~/components/experiences/world-kit/FitView'
import { Pin } from '~/components/experiences/world-kit'
import { bodyFrame, bodyPoint, grooveTurn } from './body'
import { createCell, partPlace, parts, type PartId } from './Cell'
import { createBackdrop, createDrop } from './Drop'
import { between, clamp, halfHeights, lastStation, magnification, mix, paramecium, slowdown, smooth } from './model'
import { createOptics } from './optics'
import { createWater, onPath, portraitHalf } from './Water'

/** What the controls ask of the lens, and what it reports back. */
export type Lens = {
  zoom: number
  /** How much one step of zoom enlarges here, as a natural logarithm. */
  reach: number
  trip: { from: number; to: number; seconds: number; spent: number } | null
  yaw: number
  pitch: number
  aimYaw: number
  aimPitch: number
  paused: boolean
}
export const createLens = (zoom: number): Lens => ({ zoom, reach: 3, trip: null, yaw: 0, pitch: 0, aimYaw: 0, aimPitch: 0, paused: false })

/** Travels to a station; longer trips take longer, but never drag. */
export function travel(lens: Lens, to: number, seconds?: number) {
  const distance = Math.abs(to - lens.zoom)
  lens.trip = { from: lens.zoom, to, seconds: seconds ?? 1.2 + 3.2 * distance ** 0.7, spent: 0 }
  lens.aimYaw = 0
  lens.aimPitch = 0
}
export function zoomBy(lens: Lens, amount: number) {
  lens.trip = null
  lens.zoom = clamp(lens.zoom + amount, 0, lastStation)
}

export type Reading = { zoom: number; pixelsPerMicrometre: number; slow: number; times: number }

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
  pins: readonly { id: PartId; label: string }[]
  picked: PartId | null
  onPick: (id: PartId) => void
}

function Lab({ lens, opening, onRead, pins, picked, onPick }: Props) {
  const { gl, scene, camera, size, viewport, setDpr } = useThree()
  const detail = size.width * size.height < 420_000 ? 0.62 : 1
  const world = useMemo(() => {
    const shared = createOptics()
    const cell = createCell(shared, detail), water = createWater(shared, detail), root = new Group()
    return { shared, cell, water, root, portrait: createPortrait({ shared, cell, water, root }), drop: createDrop(shared), backdrop: createBackdrop(shared), near: new Group() }
  }, [detail])
  useLayoutEffect(() => {
    const { root, near, cell, drop, water, backdrop, portrait } = world
    root.add(drop.group, water.swimmers, cell.group)
    near.add(water.group)
    root.matrixAutoUpdate = near.matrixAutoUpdate = cell.group.matrixAutoUpdate = false
    return () => { cell.dispose(); drop.dispose(); water.dispose(); backdrop.dispose(); portrait.dispose() }
  }, [world])

  const composer = useMemo(() => {
    const made = new EffectComposer(gl, { frameBufferType: HalfFloatType, multisampling: 4 })
    made.addPass(new RenderPass(scene, camera))
    made.addPass(new EffectPass(camera, new BloomEffect({ mipmapBlur: true, luminanceThreshold: 0.32, luminanceSmoothing: 0.5, intensity: 0.85, radius: 0.72 }), new Grade()))
    return made
  }, [gl, scene, camera])
  useEffect(() => () => composer.dispose(), [composer])
  useEffect(() => { composer.setSize(size.width, size.height) }, [composer, size, viewport.dpr])

  const state = useRef({ open: 0, frames: 0, waited: -2.5, beat: 0, roll: 0.25, ride: 0, anchor: 0, yaw: 0, lastYaw: 0, room: null as null | { x: number; y: number; heights: number[] }, focus: new Vector3(), read: 0, sorted: 0, posed: 0 })

  useFrame((_, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05)
    const view = lens.current, now = state.current, eye = camera as PerspectiveCamera
    // Smooth motion matters more than the last bit of sharpness: a machine that cannot keep up draws fewer pixels.
    // The count starts below zero because the first seconds are spent loading.
    if (rawDelta < 0.2) { now.frames++; now.waited += rawDelta }
    if (now.waited > 1.5) {
      if (now.frames / now.waited < 50 && viewport.dpr > 0.9) setDpr(Math.max(0.9, viewport.dpr * 0.84))
      now.frames = now.waited = 0
    }
    const { shared, cell, drop, backdrop, water, root, near } = world

    if (view.trip) {
      const trip = view.trip
      trip.spent = Math.min(trip.seconds, trip.spent + delta)
      const x = trip.spent / trip.seconds
      view.zoom = mix(trip.from, trip.to, x * x * x * (x * (x * 6 - 15) + 10))
      if (x >= 1) view.trip = null
    }
    view.yaw = MathUtils.damp(view.yaw, view.aimYaw, 7, delta)
    view.pitch = MathUtils.damp(view.pitch, view.aimPitch, 7, delta)
    const zoom = view.zoom

    // Room left by the controls; the cell lies flatter on a wide screen and climbs on a tall one.
    const aspect = size.width / size.height, upright = aspect < 0.9
    // A card takes the right side, or the lower half on an upright phone. The cell moves into what is left.
    now.open = MathUtils.damp(now.open, picked ? 1 : 0, 5, delta)
    const tilt = upright ? mix(1.06, 0.36, now.open) : 0.31
    const outside = freeRoom(size.width, size.height, opening), inside = freeRoom(size.width, size.height, false)
    // A phone on its side has little height: the cell sits beside the words, the cilia below them.
    const low = !upright && size.height < 510, deep = smooth(1.1, 1.9, zoom)
    const wide = upright ? { width: 0.98, height: mix(0.6, 0.3, now.open) } : low ? { width: mix(0.7, 0.58, now.open), height: 0.62 } : { width: mix(0.76, 0.62, now.open), height: 0.86 }
    const wanted = {
      x: mix(outside.x, upright ? 0.5 : mix(mix(low ? 0.57 : 0.5, 0.34, now.open), 0.5, deep), smooth(0, 0.6, zoom)),
      y: mix(outside.y, low ? mix(mix(0.4, 0.45, now.open), 0.52, deep) : mix(inside.y, 0.36, upright ? now.open : 0), smooth(0, 0.6, zoom)),
      heights: halfHeights(aspect, outside, tilt).map((height, i) => i === 0 ? height : halfHeights(aspect, wide, tilt)[i]!),
    }
    now.room ??= wanted
    now.room.x = MathUtils.damp(now.room.x, wanted.x, 5, delta)
    now.room.y = MathUtils.damp(now.room.y, wanted.y, 5, delta)
    now.room.heights = wanted.heights
    const halfHeight = between(now.room.heights, zoom), leg = Math.min(lastStation - 1, Math.floor(zoom))
    view.reach = Math.log(wanted.heights[leg]! / wanted.heights[leg + 1]!)

    // Time: the closer the lens, the slower the clock.
    const slow = slowdown(zoom)
    const seconds = view.paused ? 0 : delta / slow
    now.beat = (now.beat + seconds * paramecium.beat) % 1024
    const rolled = -seconds * paramecium.roll * Math.PI * 2
    now.roll = wrap(now.roll + rolled)

    water.update(seconds, now.focus, halfHeight, 1 - smooth(1500, 620, halfHeight))
    const hero = onPath(water.hero, water.hero.at, new Vector3())
    const ahead = onPath(water.hero, water.hero.at + 0.004, new Vector3()).sub(hero).normalize()
    const heading = Math.atan2(-ahead.z, ahead.x), climb = Math.asin(clamp(ahead.y, -1, 1))

    // The lens turns with the swimmer as it closes in, always by the short way round.
    const follow = smooth(0.32, 0.95, zoom), land = smooth(1.12, 1.9, zoom)
    now.yaw += wrap(heading - now.lastYaw)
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
    const lensTurn = turned(Y, now.yaw * follow).multiply(turned(Z, climb * follow))
      .multiply(turned(X, now.ride * land))
      .multiply(turned(Z, -mix(tilt, upright ? 0.35 : low ? 0.2 : 0.16, land) * follow))
      .multiply(turned(X, -0.2 * land))

    // The point in focus slides from the middle of the drop to the swimmer, then to its skin.
    const ratio = halfHeight / now.room.heights[0]!
    const close = 1 - ratio ** 1.5 * (1 - smooth(0.7, 1, zoom))
    const focus = now.focus.copy(dropMiddle).lerp(hero, zoom <= 0 ? 0 : close)
    if (land > 0) {
      const normal = new Vector3(), back = new Vector3()
      bodyFrame(anchorT, now.anchor, normal, back)
      focus.addScaledVector(bodyPoint(anchorT, now.anchor).addScaledVector(normal, 4).applyQuaternion(spin).applyQuaternion(heads), land)
    }

    const back = lensTurn.clone().invert(), scale = 1 / halfHeight
    near.matrix.compose(new Vector3(), back, new Vector3(scale, scale, scale))
    root.matrix.copy(near.matrix).multiply(new Matrix4().makeTranslation(-focus.x, -focus.y, -focus.z))
    root.matrixWorldNeedsUpdate = near.matrixWorldNeedsUpdate = true
    cell.group.matrix.compose(hero, heads.clone().multiply(spin), new Vector3(1, 1, 1))
    cell.group.visible = halfHeight < 1500
    // Cilia are plainest where they stand out against the dark, so their dot stays on the upper edge as the cell rolls.
    bodyPoint(parts.cilia.t, -now.roll, parts.cilia.depth, edge)
    water.fromCell.compose(hero.clone().sub(focus), heads, new Vector3(1, 1, 1))
    water.toCell.copy(water.fromCell).invert()

    const half = Math.tan(MathUtils.degToRad(eye.fov / 2)), distance = 1 / half
    const orbit = turned(Y, view.yaw).multiply(turned(X, view.pitch))
    eye.position.copy(Z).multiplyScalar(distance).applyQuaternion(orbit)
    eye.quaternion.copy(orbit)
    eye.setViewOffset(size.width, size.height, -(now.room.x - 0.5) * size.width, -(now.room.y - 0.5) * size.height, size.width, size.height)
    eye.updateMatrixWorld()

    shared.uViewport.value.set(size.width * viewport.dpr, size.height * viewport.dpr)
    shared.uPixels.value = size.height * viewport.dpr / 2 / half
    shared.uScale.value = scale
    shared.uBeat.value = now.beat
    shared.uClose.value = smooth(1.15, 1.85, zoom)
    shared.uInside.value = smooth(0.12, 0.6, zoom)
    shared.uFocus.value = distance - mix(0.0, 0.1, smooth(0.6, 1, zoom)) * (1 - land)
    shared.uAperture.value = mix(mix(0.012, 0.022, smooth(0.3, 1, zoom)), 0.05, land)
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
    backdrop.uniforms.uSpread.value.set(half * aspect, half)

    if (--now.posed < 0 && zoom < 1.3) {
      now.posed = detail < 1 ? 40 : 8
      world.portrait.take(gl)
    }
    composer.render(delta)

    now.read -= delta
    if (now.read <= 0) {
      now.read = 0.08
      const pixelsPerMicrometre = size.height / 2 / halfHeight
      onRead({ zoom, pixelsPerMicrometre, slow, times: magnification(pixelsPerMicrometre) })
    }
  }, 1)

  return (
    <>
      <primitive object={world.backdrop.mesh} />
      <primitive object={world.near} />
      <primitive object={world.root} />
      {createPortal(<Pins pins={pins} picked={picked} onPick={onPick} />, world.cell.group)}
    </>
  )
}

/** Where the dot for the cilia is now, in the cell's own space. */
const edge = new Vector3()

/** Dots on the parts that can be opened. They ride on the cell. */
function Pins({ pins, picked, onPick }: Pick<Props, 'pins' | 'picked' | 'onPick'>) {
  const cilia = useRef<Group>(null)
  useFrame(() => { cilia.current?.position.copy(edge) })
  return pins.map(({ id, label }) => (
    <group key={id} ref={id === 'cilia' ? cilia : undefined} position={id === 'cilia' ? undefined : partPlace(id)}>
      <Html center zIndexRange={[2, 2]}>
        <Pin label={label} always={picked === id} onClick={() => onPick(id)} />
      </Html>
    </group>
  ))
}

/** Past this many pixels the picture gets slower, not better. */
const mostPixels = 3_400_000

export function Scene(props: Props) {
  const [dpr] = useState(() => Math.min(window.devicePixelRatio, 2, Math.max(1, Math.sqrt(mostPixels / (window.innerWidth * window.innerHeight)))))
  return (
    <Canvas flat dpr={dpr} camera={{ fov: 34, near: 0.05, far: 200 }} gl={{ antialias: false, alpha: false, powerPreference: 'high-performance' }}>
      <Lab {...props} />
    </Canvas>
  )
}
