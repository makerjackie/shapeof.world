import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { Vector3, type PerspectiveCamera } from 'three'
import { film } from '~/components/experiences/world-kit/film'
import { isWorldPaused } from '~/lib/world-playback'
import { strain } from '~/lib/frame-pace'
import { createBlind } from './blind'
import { createInside } from './inside'
import { createIris } from './iris'
import { createLens } from './lens'
import { createMacro } from './macro'
import { smooth } from './math'
import { places, type Control, type PinSpot, type Place, type PlaceId, type Size } from './places'
import { createRig } from './rig'
import { createSection } from './section'
import { createStreet } from './street'

type Props = { book: { heading: string; lines: string[] }; control: RefObject<Control>; onRead: (reading: { place: PlaceId; pins: PinSpot[]; size: Size }) => void }
/** Seconds to shut the eye and to open it again. */
const blink = { shut: 0.17, open: 0.3 }

function Lab({ control, book, onRead, onSlow }: Props & { onSlow: (dpr: number) => void }) {
  const { gl, scene, camera, size, viewport } = useThree(), eye = camera as PerspectiveCamera
  const detail = size.width * size.height < 420_000 ? 0.62 : 1
  const world = useMemo(() => {
    const iris = createIris(detail), street = createStreet(gl), made: Partial<Record<PlaceId, Place>> = {}
    const makers: Record<PlaceId, () => Place> = { pupil: () => createMacro(control.current, iris, detail), retina: () => createInside(control.current, street, detail), myopia: () => createSection(control.current, gl, scene, street, iris, detail, book), blind: () => createBlind(control.current) }
    const get = (id: PlaceId) => { const found = made[id]; if (found) return found; const place = makers[id](); made[id] = place; scene.add(place.group); place.group.visible = false; return place }
    return { iris, street, made, get, rig: createRig() }
  }, [control, detail, gl, scene, book])
  const lens = useMemo(() => createLens(gl, scene, eye, detail), [gl, scene, eye, detail])
  useLayoutEffect(() => {
    const { rig } = world, now = control.current
    now.turn = rig.turn; now.zoom = rig.zoom; now.still = rig.still
    return () => { for (const place of Object.values(world.made)) { scene.remove(place.group); place.dispose() } world.iris.dispose(); world.street.dispose(); lens.dispose() }
  }, [scene, world, lens, control])
  useEffect(() => { lens.resize(size.width, size.height, viewport.dpr) }, [lens, size, viewport.dpr])
  const state = useRef({ place: null as PlaceId | null, shutting: 0, risen: 0, read: 0, frames: 0, waited: -3, flown: false })

  useFrame((_, raw) => {
    const delta = isWorldPaused() ? 0 : Math.min(raw, 0.05), now = state.current, c = control.current, { rig } = world
    // Smooth motion matters more than the last bit of sharpness: a machine that cannot keep up draws fewer pixels.
    if (raw < 0.2) { now.frames++; now.waited += strain(raw) }
    if (now.waited > 1.5) { const least = size.width <= 720 ? 1.2 : 0.9; if (now.frames / now.waited < 46 && viewport.dpr > least) onSlow(Math.max(least, viewport.dpr * 0.84)); now.frames = now.waited = 0 }
    if (c.flight > 0) { c.flight -= delta; if (c.flight <= 0) { c.flight = 0; c.set.place = 'retina'; now.flown = true } }
    if (now.place !== c.set.place) {
      if (!now.place || now.flown || (now.shutting += raw) >= blink.shut) {
        for (const place of Object.values(world.made)) place.group.visible = false
        world.get(c.set.place).group.visible = true; rig.cut(now.flown ? { at: new Vector3(0, 0, -2.4), distance: 7.5, yaw: 0, pitch: 0, x: 0.5, y: 0.5, fov: 26 } : undefined); now.flown = false; now.place = c.set.place; now.shutting = 0; now.risen = 0; now.waited = -1.2; now.frames = 0
      }
    }
    now.risen += raw
    // The places not yet seen are made ready one by one while the eye rests on this one.
    if (now.risen > 1.6 && c.flight <= 0) { const next = places.find(id => !world.made[id]); if (next) { gl.compileAsync(world.get(next).group, eye, scene); now.risen = 0.8; now.waited = -2.5; now.frames = 0 } }
    const place = world.get(now.place!), room: Size = { width: size.width, height: size.height, upright: (size.width <= 720 && size.height > 510) || size.width / size.height < 0.9, low: size.height <= 510 && size.width > size.height }
    const shot = place.shot(room)
    film({ camera: eye, rig, place, control: c, delta, lens, set: c.set })
    lens.focus = rig.update(delta, shot, eye, size.width, size.height); lens.open = rig.now.open
    place.update(c.paused ? 0 : delta, eye, room)
    const mood = place.mood?.() ?? {}; lens.rods = mood.rods ?? 0; lens.gain = mood.gain ?? 1; lens.glow = mood.glow ?? 0.5
    lens.shut = Math.max(smooth(0, blink.shut, now.shutting), 1 - smooth(0, blink.open, now.risen))
    lens.render(delta); place.over?.(room, viewport.dpr, eye)
    now.read -= raw
    if (now.read <= 0) { now.read = 0.05; onRead({ place: now.place!, pins: place.pins?.(eye, room) ?? [], size: room }) }
  }, 1)
  return null
}

export function Scene(props: Props) {
  const [dpr, setDpr] = useState(() => typeof window !== 'undefined' && window.innerWidth <= 720 ? 2 : 1.75)
  // An ordinary screen gets half as many pixels again, so that thin outlines stay smooth.
  return <Canvas dpr={[Math.min(1.5, dpr), dpr]} camera={{ fov: 32, near: 0.2, far: 400 }} gl={{ antialias: false, powerPreference: 'high-performance' }}><Lab {...props} onSlow={setDpr} /></Canvas>
}
