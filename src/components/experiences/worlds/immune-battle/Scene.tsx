import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { Vector2, Vector3, type PerspectiveCamera } from 'three'
import { film } from '~/components/experiences/world-kit/film'
import { isWorldPaused } from '~/lib/world-playback'
import { strain } from '~/lib/frame-pace'
import { createAirway } from './airway'
import { createBackdrop, createLight } from './light'
import { createLens } from './lens'
import { smooth } from './math'
import { createNode } from './node'
import type { Control, Place, PlaceId, Reading, Size } from './places'
import { createRig } from './rig'
import { createShapes, type ShapeView } from './shapes'
import { createVessel } from './vessel'

type Props = { control: RefObject<Control>; opening: boolean; onRead: (reading: Reading) => void }
const fov = 32
/** Seconds to sink into the glow and to rise out of it again, from one place to the next. */
const veil = { out: 0.38, in: 0.75 }

function Lab({ control, opening, onRead, onSlow }: Props & { onSlow: (dpr: number) => void }) {
  const { gl, scene, camera, size, viewport } = useThree(), eye = camera as PerspectiveCamera
  const detail = size.width * size.height < 420_000 ? 0.62 : 1
  const world = useMemo(() => {
    const light = createLight(), back = createBackdrop(light), made: Partial<Record<PlaceId, Place>> = {}
    const makers: Record<PlaceId, () => Place> = {
      node: () => control.current.node = createNode(light, detail),
      vessel: () => control.current.vessel = createVessel(light, detail),
      airway: () => control.current.airway = createAirway(light, detail),
      days: () => control.current.airway ??= createAirway(light, detail),
      shapes: () => control.current.shapes = createShapes(light, detail),
    }
    // The airway and the calendar are the same place, seen from near and from far.
    const get = (id: PlaceId) => { const found = made[id]; if (found) return found; const place = makers[id](); made[id] = place; if (id === 'airway') made.days = place; if (id === 'days') made.airway = place; scene.add(place.group); place.group.visible = false; return place }
    return { light, back, made, get, rig: createRig() }
  }, [control, detail, scene])
  const lens = useMemo(() => createLens(gl, scene, eye, world.light, detail), [gl, scene, eye, world, detail])
  useLayoutEffect(() => {
    scene.add(world.back.mesh)
    const { rig } = world, now = control.current
    now.turn = (dx, dy) => rig.turn(dx, dy); now.zoom = by => rig.zoom(by); now.still = () => rig.still()
    return () => { scene.remove(world.back.mesh); world.back.dispose(); for (const place of new Set(Object.values(world.made))) { scene.remove(place.group); place.dispose() } lens.dispose(); now.node = now.vessel = now.airway = now.shapes = null }
  }, [scene, world, lens, control])
  useEffect(() => { lens.resize(size.width, size.height, viewport.dpr) }, [lens, size, viewport.dpr])
  const state = useRef({ place: null as PlaceId | null, view: 'virus' as ShapeView, out: 0, risen: 0, read: 0, frames: 0, waited: -3 }), aim = useMemo(() => ({ ray: new Vector3(), at: new Vector3(), ahead: new Vector3() }), [])

  useEffect(() => {
    const now = control.current
    now.tap = (x, y) => { const place = state.current.place && world.made[state.current.place]; place?.tap?.(new Vector2(x, y), eye) }
  }, [control, world, eye])

  useFrame((_, raw) => {
    const delta = isWorldPaused() ? 0 : Math.min(raw, 0.05), now = state.current, { light, rig } = world, wanted = control.current.place, view = control.current.view
    // Smooth motion matters more than the last bit of sharpness: a machine that cannot keep up draws fewer pixels.
    if (raw < 0.2) { now.frames++; now.waited += strain(raw) }
    if (now.waited > 1.5) { const least = size.width <= 720 ? 1.2 : 0.9; if (now.frames / now.waited < 48 && viewport.dpr > least) onSlow(Math.max(least, viewport.dpr * 0.84)); now.frames = now.waited = 0 }
    if (now.place !== wanted || (wanted === 'shapes' && now.view !== view) || control.current.later) {
      const same = !control.current.later && now.place !== wanted && now.place && world.made[now.place] === world.made[wanted] && world.made[wanted]
      if (!now.place || same || (now.out += raw) >= veil.out) {
        if (!same) { for (const place of Object.values(world.made)) place.group.visible = false; const next = world.get(wanted); next.group.visible = true; next.tint(light); if (wanted === 'shapes') control.current.shapes!.show(view); control.current.later?.(); control.current.later = null; rig.cut(); now.risen = 0 } else rig.still()
        now.place = wanted; now.view = view; now.out = 0; now.waited = -1.5; now.frames = 0
      }
    } else now.out = 0
    now.risen += raw
    const place = world.get(now.place!), room: Size = { width: size.width, height: size.height, upright: size.width <= 720 || size.width / size.height < 0.9, low: size.height <= 510 && size.width > size.height }
    if (now.place === 'airway' || now.place === 'days') control.current.airway!.state.wide = now.place === 'days'
    const seconds = control.current.paused ? 0 : delta
    light.uSeconds.value = (light.uSeconds.value + seconds) % 4096
    // The scout goes where the pointer is, on a plane through the scout.
    const node = control.current.node
    if (node) {
      const { pointer } = control.current; node.state.aim = null
      if (pointer && now.place === 'node' && node.state.phase === 'search') {
        aim.ray.set(pointer.x, pointer.y, 0.5).unproject(eye).sub(eye.position).normalize(); eye.getWorldDirection(aim.ahead)
        node.state.aim = aim.at.copy(eye.position).addScaledVector(aim.ray, aim.ahead.dot(aim.at.subVectors(node.state.place, eye.position)) / Math.max(0.1, aim.ray.dot(aim.ahead)))
      }
    }
    const shot = place.shot(room)
    film({ camera: eye, rig, place, control: control.current, delta, light })
    lens.focus = rig.update(delta, shot, eye, size.width, size.height); lens.open = rig.now.open
    // Things fade with distance in step with how far away the subject is.
    light.uHaze.value.set(lens.focus * 0.72, 1.1 / lens.focus)
    if (seconds > 0) place.update(seconds, eye); else place.update(0, eye)
    lens.veil = Math.max(smooth(0, veil.out, now.out), 1 - smooth(0, veil.in, now.risen))
    lens.render(delta)
    now.read -= raw
    if (now.read <= 0) {
      now.read = 0.12
      const c = control.current
      onRead({
        place: now.place!, opening, scale: size.height / 2 / Math.tan(fov * Math.PI / 360) / (rig.now.distance * Math.exp(-rig.hand.near)),
        node: c.node?.read() ?? { phase: 'look', touched: 0, day: 0, run: 'first', army: 1, end: false }, vessel: c.vessel?.read() ?? { step: 'roll', through: 0 }, airway: c.airway?.read() ?? { sick: 0, killed: 0, killers: 1, day: 0, run: 'first', busy: false }, shapes: c.shapes?.read() ?? { view: 'virus', ready: false, bound: 0, released: false, receptor: 'tax', fit: 0 },
      })
    }
  }, 1)
  return null
}

export function Scene(props: Props) {
  const [dpr, setDpr] = useState(() => typeof window !== 'undefined' && window.innerWidth <= 720 ? 2 : 1.75)
  return <Canvas dpr={[Math.min(1, dpr), dpr]} camera={{ fov, near: 2, far: 520 }} gl={{ antialias: false, powerPreference: 'high-performance' }}><Lab {...props} onSlow={setDpr} /></Canvas>
}
