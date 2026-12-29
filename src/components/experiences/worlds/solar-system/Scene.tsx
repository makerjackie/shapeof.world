/**
 * Draws whatever the current mode asks for. The camera itself never moves: every
 * body is worked out as seen from it, which keeps a planet 4.5 billion km away as
 * steady as one next door, and lets one mode melt into any other.
 */
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from 'react'
import * as T from 'three'
import { isWorldPaused } from '~/lib/world-playback'
import { BODIES, BODY_IDS, type BodyId } from './bodies'
import { advance, type Flight } from './flight'
import { useFrameRoom } from './frame'
import { gestures, makeDrag } from './gestures'
import { Globe } from './globe'
import { labelBodies, type Names } from './labels'
import { arrange, HALF, inRow, keyOf, lookFrom, makeSlots, sizeOf, type Live, type View } from './layout'
import type { Watch } from './model'
import { MARKER_SCALE } from './signal'
import { makePaths } from './paths'
import { Render } from './Render'
import { hasMoons, moonPoint, occultation, revolution } from './satellites'
import { Sky } from './Sky'
import { Pictures } from './textures'
import { film } from '~/components/experiences/world-kit/film'

type Props = {
  view: View; live: RefObject<Live>; flight: RefObject<Flight>; names: RefObject<Names>; reset: number; still: boolean; blocked: boolean; watch: Watch | null; reviewAt?: number
  onEstimate?: (seconds: number) => void; onInteract: () => void; onTick: (dt: number) => void; onPick: (id: BodyId) => void; onDistance: (id: BodyId, units: number) => void; pickable: (id: BodyId) => boolean
}
const FAR = 3200
const q = new T.Quaternion(), inverse = new T.Quaternion(), look = new T.Quaternion(), eye = new T.Vector3(), a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), forward = new T.Vector3()

function Director({ view, onEstimate, live, flight, names, reset, still, blocked, watch, reviewAt, onTick, onPick, onDistance, pickable, onInteract }: Props) {
  const { gl, camera: anyCamera, size, scene } = useThree(), camera = anyCamera as T.PerspectiveCamera
  const frame = useFrameRoom(gl.domElement, size.width, size.height, keyOf(view))
  const pictures = useMemo(() => new Pictures(gl), [gl])
  const globes = useMemo(() => Object.fromEntries(BODY_IDS.map(id => [id, new Globe(id)])) as Record<BodyId, Globe>, [])
  const world = useMemo(makeSlots, []), now = useMemo(makeSlots, []), before = useMemo(makeSlots, [])
  const sky = useRef<T.Group>(null), link = useRef<T.Mesh>(null)
  const drag = useRef(makeDrag())
  const scale = useRef(1), measuring = view.mode === 'real' && view.step === 'signal'
  const mix = useRef({ t: 1, key: keyOf(view), skyFrom: new T.Quaternion(), skyNow: new T.Quaternion(), room: { x: 0, y: 0 }, first: true })
  const spins = useMemo(() => Object.fromEntries(BODY_IDS.map(id => [id, { at: BODIES[id].face ?? 0, from: 0 }])) as Record<BodyId, { at: number; from: number }>, [])
  const clock = useRef(0), props = useRef({ view, pickable, onPick, onInteract, onEstimate }); props.current = { view, pickable, onPick, onInteract, onEstimate }

  useEffect(() => () => { pictures.dispose(); Object.values(globes).forEach(g => g.dispose()) }, [pictures, globes])
  // Building every shader now, while the first pictures are still on their way, avoids a stutter at the first stop.
  useEffect(() => { void gl.compileAsync(scene, camera).catch(() => {}) }, [gl, scene, camera])

  const paths = useMemo(makePaths, [])
  useEffect(() => () => paths.dispose(), [paths])
  const previousReset = useRef(reset)
  const previousMore = useRef(view.mode === 'visit' && view.more)
  useLayoutEffect(() => {
    const key = keyOf(view), d = drag.current
    if (key !== mix.current.key) {
      for (const id of BODY_IDS) { const f = before[id], n = now[id]; f.on = n.on; f.p.copy(n.p); f.r = n.r; f.q.copy(n.q); f.sun.copy(n.sun); spins[id].from = spins[id].at }
      mix.current.t = still ? 1 : 0; mix.current.key = key; mix.current.skyFrom.copy(mix.current.skyNow)
      d.fresh = true
    }
    const more = view.mode === 'visit' && view.more
    if (previousReset.current !== reset || previousMore.current !== more || d.fresh) {
      const pose = live.current.restore
      d.toYaw = pose?.yaw ?? 0; d.toPitch = pose?.pitch ?? 0; d.toZoom = pose?.zoom ?? 1
      if (pose && view.mode === 'visit' && !view.orbit) {
        const body = BODIES[view.body]
        spins[body.id].at = (body.face ?? 0) + live.current.elapsed * 400 / 3600 / body.hours
      }
      if (d.fresh || pose) { d.yaw = d.toYaw; d.pitch = d.toPitch; d.zoom = d.toZoom }
      live.current.restore = null
    }
    if (still) mix.current.t = 1
    previousReset.current = reset; previousMore.current = more
  }, [view, reset, still, before, now, spins, live])

  const gestureStep = keyOf(view)
  useEffect(() => gestures(gl.domElement, camera, now, drag.current, props, flight), [gl, camera, now, flight, gestureStep, reset])

  const review = useMemo(() => reviewAt == null ? null : { ...live.current, at: reviewAt }, [reviewAt, live])
  useFrame((_, raw) => {
    const dt = Math.min(raw, .085), awake = !blocked && !document.hidden && !isWorldPaused(), d = drag.current, x = mix.current
    pictures.step()
    if (awake) { if (!still) clock.current += dt; onTick(dt) }
    const shown = review ?? live.current
    const space = frame.current, home = arrange(world, view, shown, space, size.height, flight.current)
    if (measuring) {
      // Resize only the two globes. The ruler, target, and camera never follow
      // their radii, including during rapid reversals of the scale switch.
      const goal = world.earth.r, step = MARKER_SCALE * dt / .32
      scale.current = still || d.fresh ? goal : T.MathUtils.clamp(goal, scale.current - step, scale.current + step)
      world.earth.r = scale.current
      world.moon.r = scale.current * sizeOf('moon')
    }
    // Turning stays smooth; a second look swings the camera round the same planet.
    const { limits } = home
    d.toYaw = Math.max(-limits.yaw, Math.min(limits.yaw, d.toYaw)); d.toZoom = Math.max(limits.zoom[0], Math.min(limits.zoom[1], d.toZoom))
    d.toPitch = Math.max(limits.pitch[0] - home.pitch, Math.min(limits.pitch[1] - home.pitch, d.toPitch))
    if (d.fresh) {
      // Apply the clamped zoom from a shared view before projecting even the first frame.
      d.zoom = d.toZoom
      d.baseNow = [home.yaw, home.pitch]; d.distance = home.away; d.fresh = false
      if (view.mode === 'real' && view.step === 'fly') {
        d.yaw = d.toYaw = flight.current.yaw; d.pitch = d.toPitch = flight.current.pitch
      }
    }
    const soft = (rate: number) => still ? 1 : 1 - Math.exp(-dt * rate)
    d.yaw += (d.toYaw - d.yaw) * soft(9); d.pitch += (d.toPitch - d.pitch) * soft(9); d.zoom *= (d.toZoom / d.zoom) ** soft(8)
    d.baseNow[0] += (home.yaw - d.baseNow[0]) * soft(1.9); d.baseNow[1] += (home.pitch - d.baseNow[1]) * soft(1.9)
    d.distance += (home.away - d.distance) * (measuring ? 1 : soft(4.3))
    const sway = still || view.mode !== 'family' ? 0 : Math.sin(clock.current * .11) * .035
    lookFrom(look, d.baseNow[0] + d.yaw + sway, d.baseNow[1] + d.pitch)
    if (view.mode === 'real' && view.step === 'fly') fly(dt, awake)
    eye.set(0, 0, d.distance * d.zoom).applyQuaternion(look).add(home.target)
    camera.zoom = home.away ? 1 : 1 / d.zoom
    const pose = live.current.pose
    pose.yaw = d.toYaw; pose.pitch = d.toPitch; pose.zoom = d.toZoom
    film({ camera, eye, look, home, bodies: world, view, live: live.current, drag: d, delta: dt, flight: flight.current, slots: now, globes, frame: space })
    inverse.copy(look).invert()

    // From the scene to the eye, blending from wherever the last mode left things.
    x.t = Math.min(1, x.t + dt / (measuring ? .55 : 1.4))
    const t = x.t * x.t * (3 - 2 * x.t), blending = x.t < 1
    for (const id of BODY_IDS) {
      const s = world[id], n = now[id], f = before[id]
      if (!s.on && !(blending && f.on)) { n.on = false; continue }
      n.on = true
      if (s.on) { n.p.copy(s.p).sub(eye).applyQuaternion(inverse); n.r = s.r; n.q.copy(inverse).multiply(s.q); n.sun.copy(s.sun).applyQuaternion(inverse) }
      if (!blending) continue
      if (!s.on) { n.p.copy(f.p).multiplyScalar(400 ** t); n.r = f.r; n.q.copy(f.q); n.sun.copy(f.sun); continue }
      if (!f.on) { n.p.multiplyScalar(400 ** (1 - t)); continue }
      const from = Math.max(f.p.length(), 1e-6), to = Math.max(n.p.length(), 1e-6)
      n.p.divideScalar(to); a.copy(f.p).divideScalar(from).lerp(n.p, t)
      if (a.lengthSq() < 1e-4) a.set(0, .2, -1)
      n.p.copy(a.normalize()).multiplyScalar(from * (to / from) ** t)
      n.r = f.r * (n.r / f.r) ** t; q.copy(f.q).slerp(n.q, t); n.q.copy(q); a.copy(f.sun).lerp(n.sun, t); if (a.lengthSq() > 1e-4) n.sun.copy(a.normalize())
    }
    x.skyNow.copy(inverse); if (blending) x.skyNow.copy(x.skyFrom).slerp(inverse, t)
    sky.current?.quaternion.copy(x.skyNow)

    let nearest = 40
    for (const id of BODY_IDS) {
      const n = now[id], g = globes[id], far = n.p.length(), shrink = far > FAR ? FAR / far : 1, pixels = n.on ? n.r / far * size.height * camera.zoom / (2 * HALF) : 0
      g.group.visible = n.on && (pixels > .22 || id === 'sun'); if (!g.group.visible) continue
      g.group.position.copy(n.p).multiplyScalar(shrink); g.group.scale.setScalar(n.r * shrink); g.group.quaternion.copy(n.q)
      nearest = Math.min(nearest, Math.max((far - n.r * 1.06) * shrink, .004))
      const close = view.mode === 'visit' && !view.orbit && view.body === id
      // Do not request a close-up during the opening portrait just because the
      // screen has a high pixel ratio. The sharper map starts when selected or zoomed.
      g.near = close || (view.mode !== 'family' || d.zoom < .95) && pixels * gl.getPixelRatio() > 220
      g.pixelRatio = gl.getPixelRatio()
      g.showRings = !(id === 'uranus' && inRow(view))
      g.glarePower = view.mode === 'time' ? .095 : view.mode === 'real' && view.step === 'apart' ? .25 : 1
      g.light = 1; g.shadow.set(0, 0, 0, 0)
      if (id === 'jupiter' && close) {
        // The moon may be out of shot; its shadow is still visible on the cloud deck.
        const p = moonPoint(b, 'io', live.current.elapsed * 400 / 86400)
        p.applyQuaternion(q.copy(world.jupiter.q).invert()).divideScalar(sizeOf('jupiter'))
        g.shadow.set(p.x, p.y, p.z, sizeOf('io') / sizeOf('jupiter'))
      }
      const parent = BODIES[id].parent
      if (parent && view.mode === 'visit' && view.orbit && world[id].on) {
        const { depth, offset } = occultation(world[id].p, world[id].sun, sizeOf(parent))
        if (depth < 0) g.light = .03 + .97 * T.MathUtils.smoothstep(offset, .96, 1.04)
      }
      g.pixels = pixels
      if (id === 'venus') g.open = Math.max(0, Math.min(1, g.open + (still ? 2 : dt) * (view.mode === 'visit' && view.body === id && view.more ? .55 : -.8)))
      // Arriving turns the best side to the visitor; after that the body turns by itself, several hundred times too fast.
      const spin = spins[id], face = BODIES[id].face
      if (view.mode === 'visit' && view.orbit && hasMoons(view.body) && view.body !== 'earth') spin.at = (face ?? 0) + live.current.orbit * revolution(view.body) * 24 / BODIES[id].hours
      else if (close && still && face !== undefined) spin.at = face + live.current.elapsed * 400 / 3600 / BODIES[id].hours
      else if (blending && view.mode === 'visit' && face !== undefined) spin.at = spin.from + ((face - spin.from) % 1 + 1.5) % 1 * t - .5 * t
      else if (!still && awake) spin.at += dt * 400 / 3600 / BODIES[id].hours
      g.update(camera, pictures, n.sun, spin.at + 1, dt, clock.current)
    }
    const wanted = { x: (home.room.x - .5) * size.width, y: (home.room.y - .5) * size.height }, r = x.room
    if (x.first) { r.x = wanted.x; r.y = wanted.y; x.first = false }
    r.x += (wanted.x - r.x) * soft(3.2); r.y += (wanted.y - r.y) * soft(3.2)
    camera.near = Math.max(nearest * .5, .002); camera.far = FAR * 1.6
    camera.setViewOffset(size.width, size.height, -r.x, -r.y, size.width, size.height)
    camera.updateProjectionMatrix()

    paths.group.quaternion.copy(inverse)
    paths.group.position.copy(eye).negate().applyQuaternion(inverse)
    paths.update(view, shown, world, Math.max(0, t * 2 - 1), size.width, size.height, gl.getPixelRatio())
    const near = view.mode === 'time' && watch && watch.centre === view.centre
      ? watch.current(shown.at).id : null
    if (link.current) {
      link.current.visible = !!near && !blending
      if (near && view.mode === 'time' && !blending) {
        const from = now[view.centre].p, to = now[near].p
        a.copy(to).sub(from)
        const long = Math.max(a.length(), 1e-5)
        link.current.position.copy(from).addScaledVector(a, .5)
        link.current.quaternion.setFromUnitVectors(c.set(0, 1, 0), a.divideScalar(long))
        const thin = home.away * d.zoom * Math.max(.00082, .45 / size.height)
        link.current.scale.set(thin, long, thin)
      }
    }
    const focus = measuring ? 'moon' : view.mode === 'real' && view.step === 'fly' ? flight.current.target : near
    labelBodies(names.current, now, view, space, camera, size.width, size.height, Math.max(0, t * 2 - 1), focus, onDistance)
  })

  function fly(dt: number, awake: boolean) {
    const f = flight.current, e = live.current.eye, d = drag.current
    if (f.target) {
      a.copy(f.at[f.target]).sub(e).normalize()
      const yaw = Math.atan2(-a.x, -a.z), pitch = -Math.asin(T.MathUtils.clamp(a.y, -1, 1))
      const gap = Math.atan2(Math.sin(yaw - d.toYaw), Math.cos(yaw - d.toYaw)), k = still ? 1 : 1 - Math.exp(-dt * 5)
      d.toYaw += gap * k; d.toPitch += (pitch - d.toPitch) * k
      d.yaw = d.toYaw; d.pitch = d.toPitch; lookFrom(look, d.yaw, d.pitch)
    }
    f.yaw = d.yaw; f.pitch = d.pitch
    if (!awake) return
    forward.set(0, 0, -1).applyQuaternion(look)
    const space = frame.current
    const narrow = Math.max(1, size.height * .7 / Math.min(space.w, space.h))
    advance(f, e, forward, dt, narrow)
  }

  return (
    <>
      <color attach="background" args={['#010204']} />
      <Sky group={sky} pictures={pictures} cruising={view.mode === 'real' && view.step === 'fly'} />
      <primitive object={paths.group} />
      <mesh ref={link} visible={false}><cylinderGeometry args={[1, 1, 1, 8, 1, true]} /><meshBasicMaterial color="#ffd166" transparent opacity={.85} toneMapped={false} depthWrite={false} /></mesh>
      {BODY_IDS.map(id => <primitive key={id} object={globes[id].group} />)}
    </>
  )
}

export function Scene(props: Props) {
  return <Render><Director {...props} /></Render>
}
