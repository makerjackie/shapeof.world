import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Bloom, EffectComposer, SMAA } from '@react-three/postprocessing'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { Vector2, type PerspectiveCamera } from 'three'
import { film } from '~/components/experiences/world-kit/film'
import { useWorldReducedMotion } from '~/lib/world-motion'
import { isWorldPaused } from '~/lib/world-playback'
import { strain } from '~/lib/frame-pace'
import { Finish } from './Finish'
import { smooth } from './math'
import type { Control, Place, PlaceId, Reading, Size } from './places'
import { createMachine } from './machine'
import { createOpening, openingShot, travelSeconds } from './opening'
import { createPreparation } from './prepare'
import { createPrintPlace } from './print'
import { createRig } from './rig'
import { createSizePlace } from './size'
import { createTin } from './tin'

export type Intro = 'start' | 'pull' | 'hold' | null
type Props = { intro: Intro; arrive: () => void; control: RefObject<Control>; onRead: (reading: Reading) => void }
/** Seconds to go dark and to come back, from one place to the next. */
const veil = { out: 0.3, in: 0.7 }

function Room({ control, onRead, onSlow, simple, intro, arrive }: Props & { onSlow: (dpr: number) => void; simple: boolean }) {
  const { scene, camera, size, viewport, gl } = useThree(), eye = camera as PerspectiveCamera, detail = simple ? 0.6 : 1
  const reduced = useWorldReducedMotion(), withHair = useRef(Boolean(intro))
  const world = useMemo(() => {
    const made: Partial<Record<PlaceId, Place>> = {}
    const machine = createPreparation(createMachine(gl, scene, detail), gl, scene)
    const makers: Record<PlaceId, () => Place> = {
      tin: () => control.current.tin = createTin(detail),
      light: () => control.current.light = machine.finish(),
      print: () => control.current.print = createPrintPlace(detail),
      size: () => control.current.size = createSizePlace(detail, gl),
    }
    const get = (id: PlaceId) => { const found = made[id]; if (found) return found; const place = makers[id](); made[id] = place; place.group.visible = false; scene.add(place.group); return place }
    return { made, get, machine, opening: withHair.current ? createOpening(detail) : null, rig: createRig(), finish: new Finish() }
  }, [control, detail, scene, gl])
  const state = useRef({ travel: 0, place: null as PlaceId | null, out: 0, risen: 0, read: 0, frames: 0, waited: -3, bare: false })
  useLayoutEffect(() => {
    const now = control.current, { rig } = world
    if (world.opening) scene.add(world.opening.group)
    now.turn = (dx, dy) => rig.turn(dx, dy); now.zoom = by => { const place = state.current.place && world.made[state.current.place]; if (place?.zoom) place.zoom(by); else rig.zoom(by) }; now.still = () => rig.still()
    return () => {
      if (world.opening) { scene.remove(world.opening.group); world.opening.dispose() }
      for (const place of Object.values(world.made)) { scene.remove(place.group); place.dispose() }
      world.machine.dispose()
      world.finish.dispose()
      now.tin = now.light = now.print = now.size = null
    }
  }, [scene, world, control])
  // The machine takes a while to build, so that is done in spare moments while the first picture is on.
  useEffect(() => world.machine.quietly(withHair.current), [world])
  useEffect(() => {
    const now = control.current, at = new Vector2(), here = () => state.current.place && world.made[state.current.place]
    now.tap = (x, y) => { const place = here(); if (place) place.tap?.(at.set(x, y), eye) }
    now.draw = (x, y, step) => { const place = here(); return place ? place.draw?.(at.set(x, y), eye, step) ?? false : false }
  }, [control, world, eye])

  useFrame(({ invalidate }, raw) => {
    const delta = isWorldPaused() ? 0 : Math.min(raw, 0.05), now = state.current, { rig } = world, wanted = control.current.place
    const room: Size = { width: size.width, height: size.height, upright: size.width / size.height < (size.width <= 720 ? 1.3 : 0.9), low: size.height <= 510 && size.width > size.height }
    if (intro && world.opening) {
      // The die and the machine occupy the same coordinates. Do not reset the
      // camera, change places or lower the lights during this move.
      // Let the shell sample two successive painted WebGL frames before going idle.
      if (intro === 'start' && now.frames++ < 20) invalidate()
      const ready = intro === 'pull' && world.machine.ready(5)
      if (intro === 'pull') {
        if (reduced) now.travel = ready ? 1 : 0
        else now.travel = Math.min(ready ? 1 : 0.32, now.travel + delta / travelSeconds)
      }
      const shot = openingShot(room, now.travel)
      if (ready && now.travel >= 0.32 && !now.place) {
        const light = world.get('light')
        light.enter?.()
        light.group.visible = true
        now.place = 'light'
        now.risen = veil.in
      }
      world.made.light?.update(0, eye, room)
      world.opening.update(shot.tall)
      const bare = Boolean(gl.domElement.closest("[data-overlays-hidden='true']"))
      const end = smooth(0.77, 1, now.travel), show = bare ? 0 : 1 - smooth(0, 0.18, now.travel) + end
      world.finish.quiet.set(room.upright ? 0 : show, 0.535, room.upright ? show : 0, show * 0.85)
      world.finish.calm = 1
      world.finish.deep = 0.19 - end * 0.10
      world.finish.veil = 0
      eye.near = Math.min(0.05, shot.tall * 0.25)
      eye.far = Math.min(60, shot.tall * 16)
      film({ camera: eye, rig, shot, control: control.current, travel: now.travel, delta })
      rig.update(delta, shot, eye, size.width, size.height, true)
      if (now.travel === 1 && control.current.light) {
        now.frames = 0
        onRead({ place: 'light', light: control.current.light.read() })
        arrive()
      }
      return
    }
    if (world.opening) world.opening.group.visible = false
    // Smooth motion matters more than the last bit of sharpness: a machine that cannot keep up draws fewer pixels.
    if (raw < 0.2) { now.frames++; now.waited += strain(raw) }
    if (now.waited > 1.5) { const least = size.width <= 720 ? 1.1 : 0.85; if (now.frames / now.waited < 47 && viewport.dpr > least) onSlow(Math.max(least, viewport.dpr * 0.84)); now.frames = now.waited = 0 }
    const waiting = wanted === 'light' && now.place !== wanted && !world.machine.ready(now.place && now.out < veil.out ? 6 : 28)
    if (waiting && !now.place) { world.finish.veil = 1; return }
    if (now.place !== wanted || control.current.later) {
      if (!now.place || (now.out += raw) >= veil.out && !waiting) {
        const next = world.get(wanted); if (now.place) world.made[now.place]?.leave?.(); next.enter?.(); for (const place of Object.values(world.made)) place.group.visible = place === next
        control.current.later?.(); control.current.later = null
        world.finish.calm = wanted === 'light' || wanted === 'size' ? 1 : 0; world.finish.deep = wanted === 'light' ? 0.09 : 0.105; eye.near = next.near; eye.far = next.far; rig.cut(); now.place = wanted; now.risen = now.out = 0; now.waited = -1.5; now.frames = 0
      }
    } else now.out = 0
    now.risen += raw
    const place = world.get(now.place!)
    place.update(delta, eye, room)
    const shot = place.shot(room)
    film({ camera: eye, rig, place, shot, control: control.current, delta })
    rig.update(delta, shot, eye, size.width, size.height)
    world.finish.veil = Math.max(smooth(0, veil.out, now.out), 1 - smooth(0, veil.in, now.risen))
    const bare = now.bare ? 0 : 1, soft = 1 - Math.exp(-raw * 6), quiet = world.finish.quiet, wide = !room.upright; quiet.x += ((wide ? bare : 0) - quiet.x) * soft; quiet.y = control.current.place === 'tin' ? 0.58 : 0.535; quiet.z += ((wide ? 0 : bare) - quiet.z) * soft; quiet.w += (bare * 0.85 - quiet.w) * soft
    now.read -= raw
    if (now.read <= 0) { now.read = 0.1; now.bare = Boolean(gl.domElement.closest("[data-overlays-hidden='true']")); const c = control.current, seen = now.place; onRead({ place: seen!, ...(seen === 'tin' && c.tin ? { tin: c.tin.read() } : {}), ...(seen === 'light' && c.light ? { light: c.light.read() } : {}), ...(seen === 'print' && c.print ? { print: c.print.read() } : {}), ...(seen === 'size' && c.size ? { size: c.size.read() } : {}) }) }
  })
  return (
    <EffectComposer multisampling={0}>
      <Bloom mipmapBlur levels={5} luminanceThreshold={0.7} luminanceSmoothing={0.35} intensity={0.7} radius={0.74} />
      <primitive object={world.finish} />
      <SMAA />
    </EffectComposer>
  )
}

export function Stage(props: Props) {
  const [dpr, setDpr] = useState(() => typeof window !== 'undefined' && window.innerWidth <= 720 ? 2 : 1.75), [simple] = useState(() => typeof window !== 'undefined' && window.innerWidth * window.innerHeight < 420_000)
  return <Canvas frameloop={props.intro === 'start' || props.intro === 'hold' ? 'demand' : 'always'} dpr={[Math.min(1, dpr), dpr]} camera={{ fov: 36, near: 1, far: 1e5 }} gl={{ antialias: false, powerPreference: 'high-performance' }}><Room {...props} onSlow={setDpr} simple={simple} /></Canvas>
}
