/**
 * Draws whatever the current mode asks for. The camera itself never moves: every
 * body is worked out as seen from it, which keeps a planet 4.5 billion km away as
 * steady as one next door, and lets one mode melt into any other.
 */
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useFine } from '~/components/experiences/world-kit/fine'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react'
import * as T from 'three'
import { isWorldPaused } from '~/lib/world-playback'
import { BODIES, BODY_IDS, ORBITS, PLANET_IDS, type BodyId } from './bodies'
import { Globe } from './globe'
import { arrange, FOV, keyOf, lookFrom, makeSlots, shapeOf, type Live, type Slots, type View } from './layout'
import { LIGHT, SAMPLES, type Watch } from './model'
import { orbitPathPoints } from './orbital-model'
import { Sky } from './Sky'
import { Pictures } from './textures'
import { film } from '~/components/experiences/world-kit/film'

export type Flight = { throttle: number; target: BodyId | null; /** Times the speed of light. */ speed: number }
export type Names = Map<BodyId, { holder: HTMLElement; note: HTMLElement | null }>
type Props = {
  view: View; live: RefObject<Live>; flight: RefObject<Flight>; names: RefObject<Names>; reset: number; still: boolean; watch: Watch | null
  onTick: (dt: number) => void; onPick: (id: BodyId) => void; onDistance: (id: BodyId, units: number) => void; pickable: (id: BodyId) => boolean
}
const FAR = 3200
const q = new T.Quaternion(), inverse = new T.Quaternion(), look = new T.Quaternion(), eye = new T.Vector3(), a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), forward = new T.Vector3()

function Director({ view, live, flight, names, reset, still, watch, onTick, onPick, onDistance, pickable }: Props) {
  const { gl, camera: anyCamera, size, scene } = useThree(), camera = anyCamera as T.PerspectiveCamera
  const pictures = useMemo(() => new Pictures(gl), [gl])
  const globes = useMemo(() => Object.fromEntries(BODY_IDS.map(id => [id, new Globe(id)])) as Record<BodyId, Globe>, [])
  const world = useMemo(makeSlots, []), now = useMemo(makeSlots, []), before = useMemo(makeSlots, [])
  const sky = useRef<T.Group>(null), orbits = useRef<T.Group>(null), link = useRef<T.Mesh>(null)
  const drag = useRef({ yaw: 0, pitch: 0, zoom: 1, toYaw: 0, toPitch: 0, toZoom: 1, base: [0, 0] as [number, number], baseNow: [0, 0] as [number, number], fresh: true })
  const mix = useRef({ t: 1, key: keyOf(view), skyFrom: new T.Quaternion(), skyNow: new T.Quaternion(), orbitFrom: 0, orbitNow: 0, room: { x: 0, y: 0 } })
  const spins = useMemo(() => Object.fromEntries(BODY_IDS.map(id => [id, { at: BODIES[id].face ?? 0, from: 0 }])) as Record<BodyId, { at: number; from: number }>, [])
  const clock = useRef(0), props = useRef({ view, pickable, onPick }); props.current = { view, pickable, onPick }

  useEffect(() => () => { pictures.dispose(); Object.values(globes).forEach(g => g.dispose()) }, [pictures, globes])
  // Building every shader now, while the first pictures are still on their way, avoids a stutter at the first stop.
  useEffect(() => { void gl.compileAsync(scene, camera).catch(() => {}) }, [gl, scene, camera])

  const lines = useMemo(() => PLANET_IDS.map(id => {
    const points = orbitPathPoints(ORBITS[id], 360); for (let i = 0; i < points.length; i++) points[i] *= 10
    const geometry = new T.BufferGeometry(); geometry.setAttribute('position', new T.BufferAttribute(points, 3))
    return { id, line: new T.LineLoop(geometry, new T.LineBasicMaterial({ color: new T.Color(BODIES[id].tone).lerp(new T.Color('#cfe0f5'), .35), transparent: true, opacity: 0, depthWrite: false })) }
  }), [])
  useEffect(() => () => lines.forEach(({ line }) => { line.geometry.dispose(); line.material.dispose() }), [lines])

  useLayoutEffect(() => {
    const key = keyOf(view), d = drag.current
    if (key !== mix.current.key) {
      for (const id of BODY_IDS) { const f = before[id], n = now[id]; f.on = n.on; f.p.copy(n.p); f.r = n.r; f.q.copy(n.q); f.sun.copy(n.sun); spins[id].from = spins[id].at }
      mix.current.t = still ? 1 : 0; mix.current.key = key; mix.current.skyFrom.copy(mix.current.skyNow); mix.current.orbitFrom = mix.current.orbitNow
      d.fresh = true
    }
    d.toYaw = d.toPitch = 0; d.toZoom = 1
    if (d.fresh) { d.yaw = d.pitch = 0; d.zoom = 1 }
  }, [view, reset, still, before, now, spins])

  // Turning, pinching, scrolling and tapping.
  useEffect(() => {
    const el = gl.domElement, down = new Map<number, { x: number; y: number }>()
    let moved = 0, spread = 0
    const press = (e: PointerEvent) => { if (down.size === 0) moved = 0; down.set(e.pointerId, { x: e.clientX, y: e.clientY }); el.setPointerCapture(e.pointerId); spread = 0 }
    const move = (e: PointerEvent) => {
      const last = down.get(e.pointerId); if (!last) return
      const dx = e.clientX - last.x, dy = e.clientY - last.y, d = drag.current
      last.x = e.clientX; last.y = e.clientY; moved += Math.hypot(dx, dy)
      if (down.size === 2) {
        const [p, r] = [...down.values()], wide = Math.hypot(p.x - r.x, p.y - r.y)
        if (spread) d.toZoom *= spread / wide
        spread = wide; return
      }
      const v = props.current.view, inside = v.mode === 'real' && v.step !== 'row', k = inside ? 1.1 / el.clientHeight : 3.4 / el.clientHeight
      d.toYaw += dx * k * (inside ? 1 : -1); d.toPitch += dy * k
      if (v.mode === 'real' && v.step === 'fly' && moved > 6) flight.current.target = null
    }
    const lift = (e: PointerEvent) => {
      const tap = down.size === 1 && moved < 7 && e.type === 'pointerup'; down.delete(e.pointerId); spread = 0
      if (!tap) return
      const box = el.getBoundingClientRect(), x = e.clientX - box.left, y = e.clientY - box.top
      let best: BodyId | null = null, depth = Infinity
      for (const id of BODY_IDS) {
        const n = now[id]; if (!n.on || n.p.z > -.01 || !props.current.pickable(id)) continue
        a.copy(n.p).applyMatrix4(camera.projectionMatrix)
        const px = (a.x + 1) / 2 * box.width, py = (1 - a.y) / 2 * box.height, r = Math.max(n.r / -n.p.z / Math.tan(FOV * Math.PI / 360) * box.height / 2, 15)
        if (Math.hypot(px - x, py - y) < r && n.p.length() - n.r < depth) { best = id; depth = n.p.length() - n.r }
      }
      if (best) props.current.onPick(best)
    }
    const wheel = (e: WheelEvent) => { e.preventDefault(); drag.current.toZoom *= Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * (e.ctrlKey ? .012 : .0022)) }
    const keys = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest?.('input,textarea,[role=slider]')) return
      const d = drag.current, k = { ArrowLeft: [.16, 0], ArrowRight: [-.16, 0], ArrowUp: [0, .12], ArrowDown: [0, -.12] }[e.key]
      if (k) { d.toYaw += k[0]; d.toPitch += k[1]; e.preventDefault() } else if (e.key === '+' || e.key === '=') d.toZoom *= .86; else if (e.key === '-') d.toZoom *= 1.16
    }
    el.addEventListener('pointerdown', press); el.addEventListener('pointermove', move); el.addEventListener('pointerup', lift); el.addEventListener('pointercancel', lift)
    el.addEventListener('wheel', wheel, { passive: false }); window.addEventListener('keydown', keys)
    return () => {
      el.removeEventListener('pointerdown', press); el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', lift); el.removeEventListener('pointercancel', lift)
      el.removeEventListener('wheel', wheel); window.removeEventListener('keydown', keys)
    }
  }, [gl, camera, now, flight])

  useFrame((_, raw) => {
    const dt = Math.min(raw, .05), awake = !isWorldPaused(), d = drag.current, x = mix.current
    pictures.step()
    if (awake) { clock.current += dt; onTick(dt) }
    const shape = shapeOf(size.width, size.height), home = arrange(world, view, live.current, shape, size.width / size.height)
    // Turning stays smooth; a second look swings the camera round the same planet.
    const { limits } = home
    d.toYaw = Math.max(-limits.yaw, Math.min(limits.yaw, d.toYaw)); d.toZoom = Math.max(limits.zoom[0], Math.min(limits.zoom[1], d.toZoom))
    d.toPitch = Math.max(limits.pitch[0] - home.pitch, Math.min(limits.pitch[1] - home.pitch, d.toPitch))
    d.base = [home.yaw, home.pitch]
    if (d.fresh) { d.baseNow = [home.yaw, home.pitch]; d.fresh = false }
    const soft = (rate: number) => still ? 1 : 1 - Math.exp(-dt * rate)
    d.yaw += (d.toYaw - d.yaw) * soft(9); d.pitch += (d.toPitch - d.pitch) * soft(9); d.zoom *= (d.toZoom / d.zoom) ** soft(8)
    d.baseNow[0] += (d.base[0] - d.baseNow[0]) * soft(1.9); d.baseNow[1] += (d.base[1] - d.baseNow[1]) * soft(1.9)
    const sway = still || view.mode !== 'family' ? 0 : Math.sin(clock.current * .11) * .035
    lookFrom(look, d.baseNow[0] + d.yaw + sway, d.baseNow[1] + d.pitch)
    if (view.mode === 'real' && view.step === 'fly') fly(dt, awake)
    eye.set(0, 0, home.away * d.zoom).applyQuaternion(look).add(home.target)
    film({ camera, eye, look, home, bodies: world, view, live: live.current, drag: d, delta: dt })
    inverse.copy(look).invert()

    // From the scene to the eye, blending from wherever the last mode left things.
    x.t = Math.min(1, x.t + dt / 1.9)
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
      const n = now[id], g = globes[id], far = n.p.length(), shrink = far > FAR ? FAR / far : 1, pixels = n.on ? n.r / far * size.height / (2 * Math.tan(FOV * Math.PI / 360)) : 0
      g.group.visible = n.on && (pixels > .22 || id === 'sun'); if (!g.group.visible) continue
      g.group.position.copy(n.p).multiplyScalar(shrink); g.group.scale.setScalar(n.r * shrink); g.group.quaternion.copy(n.q)
      nearest = Math.min(nearest, Math.max((far - n.r * 1.06) * shrink, .004))
      g.near = view.mode === 'visit' ? view.body === id || (!!BODIES[id].parent && pixels > 4) || (BODIES[view.body].parent === id && pixels > 60) : pixels * gl.getPixelRatio() > 230 * (id === 'saturn' ? .5 : 1)
      g.pixels = pixels
      if (id === 'venus') g.open = Math.max(0, Math.min(1, g.open + dt * (view.mode === 'visit' && view.body === id && view.more ? .55 : -.8)))
      // Arriving turns the best side to the visitor; after that the body turns by itself, several hundred times too fast.
      const spin = spins[id], face = BODIES[id].face
      if (blending && view.mode === 'visit' && face !== undefined) spin.at = spin.from + ((face - spin.from) % 1 + 1.5) % 1 * t - .5 * t
      else if (!still && awake) spin.at += dt * 400 / 3600 / BODIES[id].hours
      g.update(camera, pictures, n.sun, spin.at + 1, dt, clock.current)
    }
    const wanted = { x: (home.room.x - .5) * size.width, y: (home.room.y - .5) * size.height }, r = x.room
    r.x += (wanted.x - r.x) * soft(3.2); r.y += (wanted.y - r.y) * soft(3.2)
    camera.near = Math.max(nearest * .5, .002); camera.far = FAR * 1.6
    camera.setViewOffset(size.width, size.height, -r.x, -r.y, size.width, size.height)
    camera.updateProjectionMatrix()

    x.orbitNow = x.orbitFrom + ((view.mode === 'time' ? 1 : 0) - x.orbitFrom) * t
    const o = orbits.current
    if (o) {
      o.visible = x.orbitNow > .01 && view.mode === 'time'
      if (o.visible) {
        o.quaternion.copy(inverse); o.position.copy(eye).negate().applyQuaternion(inverse)
        const only = view.mode === 'time' && (view.centre === 'earth' || view.centre === 'mars')
        lines.forEach(({ line }, i) => { line.visible = !only || i < 4; line.material.opacity = .46 * Math.max(0, x.orbitNow * 2 - 1) })
      }
    }
    if (link.current) {
      const show = view.mode === 'time' && watch && watch.centre === view.centre && (view.centre === 'earth' || view.centre === 'mars') && !blending
      link.current.visible = !!show
      if (show) {
        const from = now[watch.centre].p, to = now[watch.others[watch.nearest[Math.round(live.current.at * SAMPLES)]]].p
        a.copy(to).sub(from); const long = a.length()
        link.current.position.copy(from).addScaledVector(a, .5); link.current.quaternion.setFromUnitVectors(c.set(0, 1, 0), a.divideScalar(long))
        const thin = home.away * d.zoom * .0011; link.current.scale.set(thin, long, thin)
      }
    }
    for (const [id, { holder, note }] of names.current) {
      const n = now[id], far = n.p.length()
      let ahead = n.on && n.p.z < 0
      if (ahead) for (const other of BODY_IDS) {
        const o = now[other], near = o.p.length()
        if (other !== id && o.on && near < far && o.p.dot(n.p) / near / far > Math.cos(Math.asin(Math.min(1, o.r / near)))) { ahead = false; break }
      }
      a.copy(n.p).applyMatrix4(camera.projectionMatrix)
      const px = (a.x + 1) / 2 * size.width, py = (1 - a.y) / 2 * size.height, show = ahead && px > 4 && px < size.width - 4 && py > 40 && py < size.height - 60
      holder.style.visibility = show ? 'visible' : 'hidden'
      if (!show) continue
      const lift = n.r / n.p.length() * size.height / (2 * Math.tan(FOV * Math.PI / 360)) * (id === 'saturn' && view.mode !== 'real' ? .92 : 1)
      holder.style.transform = `translate(${px.toFixed(1)}px, ${py.toFixed(1)}px)`; holder.style.setProperty('--lift', `${lift.toFixed(1)}px`)
      holder.style.opacity = blending ? String(Math.max(0, t * 2 - 1)) : '1'
      if (note) onDistance(id, n.p.length())
    }
  })

  function fly(dt: number, awake: boolean) {
    const f = flight.current, e = live.current.eye, d = drag.current
    if (f.target) {
      // Turn to face the chosen body, then hold it in the middle.
      a.copy(world[f.target].p).sub(e).normalize()
      const yaw = Math.atan2(-a.x, -a.z), pitch = -Math.asin(Math.max(-1, Math.min(1, a.y)))
      const gapYaw = Math.atan2(Math.sin(yaw - d.toYaw), Math.cos(yaw - d.toYaw)), k = still ? 1 : 1 - Math.exp(-dt * 3)
      d.toYaw += gapYaw * k; d.toPitch += (pitch - d.toPitch) * k
      d.yaw = d.toYaw; d.pitch = d.toPitch; lookFrom(look, d.yaw, d.pitch)
    }
    f.speed = f.throttle > 0 ? 10 ** (f.throttle * 4) : 0
    if (!awake || !f.speed) return
    forward.set(0, 0, -1).applyQuaternion(look)
    let step = f.speed * LIGHT * dt
    for (const id of BODY_IDS) {
      const s = world[id]; if (!s.on) continue
      a.copy(s.p).sub(e); const along = a.dot(forward), clear = s.r * (id !== f.target ? 1.1 : id === 'saturn' ? 5 : 3.6), off = b.copy(forward).multiplyScalar(along).sub(a).length()
      if (along > 0 && off < clear * 1.05) step = Math.min(step, Math.max(0, a.length() - clear) * Math.min(1, dt * 2.2))
    }
    e.addScaledVector(forward, step)
  }

  return (
    <>
      <color attach="background" args={['#010204']} />
      <Sky group={sky} pictures={pictures} />
      <group ref={orbits} visible={false}>{lines.map(({ id, line }) => <primitive key={id} object={line} />)}</group>
      <mesh ref={link} visible={false}><cylinderGeometry args={[1, 1, 1, 8, 1, true]} /><meshBasicMaterial color="#ffd166" transparent opacity={.85} toneMapped={false} depthWrite={false} /></mesh>
      {BODY_IDS.map(id => <primitive key={id} object={globes[id].group} />)}
    </>
  )
}

export function Scene(props: Props) {
  const [ratio] = useState(() => Math.min(window.devicePixelRatio || 1, window.innerWidth <= 720 ? 2 : 1.75)), [dpr, watching] = useFine(ratio)
  return (
    <Canvas dpr={dpr} camera={{ position: [0, 0, 0], fov: FOV, near: .01, far: FAR * 1.6 }} gl={{ antialias: true, alpha: false, powerPreference: 'high-performance' }}
      onCreated={({ gl }) => { gl.toneMapping = T.ACESFilmicToneMapping; gl.toneMappingExposure = 1 }}>
      {watching}
      <Director {...props} />
    </Canvas>
  )
}
