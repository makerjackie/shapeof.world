import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Bloom, EffectComposer, N8AO, SMAA } from '@react-three/postprocessing'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentRef, type RefObject } from 'react'
import { Vector2, type PerspectiveCamera } from 'three'
import { film } from '~/components/experiences/world-kit/film'
import { isWorldPaused } from '~/lib/world-playback'
import { Finish } from './Finish'
import { smooth } from './math'
import type { Control, Place, PlaceId, Reading, Size } from './places'
import { createMachine } from './machine'
import { createPreparation } from './prepare'
import { createPrintPlace } from './print'
import { createRig } from './rig'
import { createSizePlace } from './size'
import { createTin } from './tin'

type Props = { control: RefObject<Control>; onRead: (reading: Reading) => void }
/** Seconds to go dark and to come back, from one place to the next. */
const veil = { out: 0.3, in: 0.7 }

function Room({ control, onRead, onSlow, simple }: Props & { onSlow: (dpr: number) => void; simple: boolean }) {
  const { scene, camera, size, viewport, gl } = useThree(), eye = camera as PerspectiveCamera, detail = simple ? 0.6 : 1
  const world = useMemo(() => {
    const made: Partial<Record<PlaceId, Place>> = {}
    const machine = createPreparation(createMachine(gl, scene, detail), gl, scene, detail)
    const makers: Record<PlaceId, () => Place> = {
      tin: () => control.current.tin = createTin(detail),
      light: () => control.current.light = machine.finish(),
      print: () => control.current.print = createPrintPlace(detail),
      size: () => control.current.size = createSizePlace(detail, gl),
    }
    const get = (id: PlaceId) => { const found = made[id]; if (found) return found; const place = makers[id](); made[id] = place; place.group.visible = false; scene.add(place.group); return place }
    return { made, get, machine, rig: createRig(), finish: new Finish() }
  }, [control, detail, scene, gl])
  const state = useRef({ place: null as PlaceId | null, out: 0, risen: 0, read: 0, frames: 0, waited: -3, bare: false })
  const corners = useRef<ComponentRef<typeof N8AO>>(null)
  useLayoutEffect(() => {
    const now = control.current, { rig } = world
    now.turn = (dx, dy) => rig.turn(dx, dy); now.zoom = by => { const place = state.current.place && world.made[state.current.place]; if (place?.zoom) place.zoom(by); else rig.zoom(by) }; now.still = () => rig.still()
    return () => { for (const place of Object.values(world.made)) { scene.remove(place.group); place.dispose() } world.machine.dispose(); world.finish.dispose(); now.tin = now.light = now.print = now.size = null }
  }, [scene, world, control])
  // The machine takes a while to build, so that is done in spare moments while the first picture is on.
  useEffect(() => world.machine.quietly(), [world])
  useEffect(() => {
    const now = control.current, at = new Vector2(), here = () => state.current.place && world.made[state.current.place]
    now.tap = (x, y) => { const place = here(); if (place) place.tap?.(at.set(x, y), eye) }
    now.draw = (x, y, step) => { const place = here(); return place ? place.draw?.(at.set(x, y), eye, step) ?? false : false }
  }, [control, world, eye])

  useFrame((_, raw) => {
    const delta = isWorldPaused() ? 0 : Math.min(raw, 0.05), now = state.current, { rig } = world, wanted = control.current.place
    // Smooth motion matters more than the last bit of sharpness: a machine that cannot keep up draws fewer pixels.
    if (raw < 0.2) { now.frames++; now.waited += raw }
    if (now.waited > 1.5) { const least = size.width <= 720 ? 1.1 : 0.85; if (now.frames / now.waited < 47 && viewport.dpr > least) onSlow(Math.max(least, viewport.dpr * 0.84)); now.frames = now.waited = 0 }
    const waiting = wanted === 'light' && now.place !== wanted && !world.machine.ready(now.place && now.out < veil.out ? 6 : 28)
    if (waiting && !now.place) { world.finish.veil = 1; return }
    if (now.place !== wanted || control.current.later) {
      if (!now.place || (now.out += raw) >= veil.out && !waiting) {
        const next = world.get(wanted); if (now.place) world.made[now.place]?.leave?.(); next.enter?.(); for (const place of Object.values(world.made)) place.group.visible = place === next
        control.current.later?.(); control.current.later = null
        world.finish.calm = wanted === 'light' || wanted === 'size' ? 1 : 0; world.finish.deep = wanted === 'tin' ? 0.2 : 0.5; eye.near = next.near; eye.far = next.far; rig.cut(); now.place = wanted; now.risen = now.out = 0; now.waited = -1.5; now.frames = 0
        const pass = corners.current; if (pass) { pass.enabled = Boolean(next.corners); if (next.corners) pass.configuration.aoRadius = next.corners }
      }
    } else now.out = 0
    now.risen += raw
    const place = world.get(now.place!), room: Size = { width: size.width, height: size.height, upright: size.width <= 720 || size.width / size.height < 0.9, low: size.height <= 510 && size.width > size.height }
    place.update(control.current.paused ? 0 : delta, eye, room)
    const shot = place.shot(room)
    film({ camera: eye, rig, place, shot, control: control.current, delta })
    rig.update(delta, shot, eye, size.width, size.height)
    world.finish.veil = Math.max(smooth(0, veil.out, now.out), 1 - smooth(0, veil.in, now.risen))
    const bare = now.bare ? 0 : 1, soft = 1 - Math.exp(-raw * 6), quiet = world.finish.quiet, wide = !room.upright; quiet.x += ((wide ? bare : 0) - quiet.x) * soft; quiet.y = control.current.place === 'tin' ? 0.64 : 0.52; quiet.z += ((wide ? 0 : bare) - quiet.z) * soft; quiet.w += (bare * 0.85 - quiet.w) * soft
    now.read -= raw
    if (now.read <= 0) { now.read = 0.1; now.bare = Boolean(gl.domElement.closest("[data-overlays-hidden='true']")); const c = control.current, seen = now.place; onRead({ place: seen!, ...(seen === 'tin' && c.tin ? { tin: c.tin.read() } : {}), ...(seen === 'light' && c.light ? { light: c.light.read() } : {}), ...(seen === 'print' && c.print ? { print: c.print.read() } : {}), ...(seen === 'size' && c.size ? { size: c.size.read() } : {}) }) }
  })
  return (
    <EffectComposer multisampling={simple ? 0 : 4}>
      <N8AO ref={corners} aoRadius={0.4} distanceFalloff={0.7} intensity={2.6} color="#03040a" halfRes quality={simple ? 'performance' : 'medium'} />
      <Bloom mipmapBlur luminanceThreshold={0.7} luminanceSmoothing={0.35} intensity={0.7} radius={0.74} />
      <primitive object={world.finish} />
      <SMAA />
    </EffectComposer>
  )
}

export function Stage(props: Props) {
  const [dpr, setDpr] = useState(1.75), [simple] = useState(() => typeof window !== 'undefined' && window.innerWidth * window.innerHeight < 420_000)
  return <Canvas dpr={[Math.min(1, dpr), dpr]} camera={{ fov: 36, near: 1, far: 1e5 }} gl={{ antialias: false, powerPreference: 'high-performance' }}><Room {...props} onSlow={setDpr} simple={simple} /></Canvas>
}
