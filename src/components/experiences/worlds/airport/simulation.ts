import * as T from 'three'
import { atmosphere } from './atmosphere'
import { apron } from './apron'
import { LOBBY } from './bridge'
import { dispose, shadowMap, vec } from './craft'
import { onTimeOutline } from './ghost'
import { type Plan, type Shot, clamp, fade, isLab, minuteAt, smooth } from './model'
import { airfield } from './pavement'
import { frameNote, framing, setLens, type NoteSpace, type Orbit } from './shots'
import { airportShadows } from './shadows'
import { terminal } from './terminal'
import { flightDeck } from './traffic'
import { travellers } from './travellers'
import type { AirportSoundState } from './sound'
import { mirrored, wetGround } from './wet'

export interface SceneState {
  shot: Shot
  u: number
  cut: number
  night: number
  schedule: Plan
  orbit: Orbit
  time: number
  immersive: boolean
  playing: boolean
  reading?: NoteSpace
}

const areas: Record<Shot, AirportSoundState['zone']> = {
  counter: 'terminal', sort: 'belt', delay: 'gate', fuel: 'gate', load: 'belt', push: 'gate', climb: 'takeoff',
}
export type Subject = 'aircraft' | 'bridge' | 'bag' | 'cart' | 'fuel' | 'tug'

/** All cameras, passengers, sounds, vehicle lifts and doors sample the same
 * editable instant. No animations or timers survive a jump to another shot. */
export function createAirport(canvas: HTMLCanvasElement, width: number, height: number, dpr: number) {
  const compact = Math.min(width, height) < 620
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' })
  renderer.toneMapping = T.ACESFilmicToneMapping
  const camera = new T.PerspectiveCamera(37, width / height, .08, 7500)
  const scene = new T.Scene()
  const map = shadowMap()
  const sky = atmosphere(scene, renderer, compact)
  const wet = wetGround(renderer, scene)
  const lamps = airfield(scene, wet.soak)
  const building = terminal(scene, wet.polish)
  const flights = flightDeck(scene, map)
  const ramp = apron(scene, map)
  const people = travellers(scene)
  const onTime = onTimeOutline(scene)
  mirrored(sky.sky, building.root, flights.hero.root, ...flights.neighbours, ramp.root, ramp.hero)
  wet.ready()
  airportShadows(renderer, scene)
  const target = vec()
  const sensors: Record<Subject, T.Vector3> = {
    aircraft: vec(), bridge: vec(21, 7.6, -11.8), bag: vec(), cart: vec(), fuel: vec(), tug: vec(),
  }
  let density = dpr
  function resize(w: number, h: number, ratio: number) {
    width = Math.max(1, w); height = Math.max(1, h)
    density = ratio
    renderer.setPixelRatio(ratio); renderer.setSize(width, height, false)
  }
  resize(width, height, dpr)

  function render(state: SceneState) {
    const { shot, u, cut, schedule, time, orbit } = state
    const m = minuteAt(shot, u, schedule)
    // The lamps come up by themselves as the evening goes on.
    const night = Math.max(state.night, .62 * fade(m, 50, 82))
    const plane = flights.update(shot, u, schedule, m, time, cut, night)
    const bag = ramp.update(shot, u, schedule, m, time, night, plane)
    people(shot, m, schedule, time)
    onTime(isLab(shot), m, schedule)
    const bridge = smooth((m - .25) / 1.7) * (1 - smooth((m - schedule.closed + .95) / .95))
    const nearPier = shot !== 'climb'
    building.update(shot, u, time, bridge, cut > .06, night, height * density, nearPier)
    lamps(night, height * density)
    const frame = framing(shot, u, plane, bag, cut, width / height, state.immersive)
    if (state.reading) frameNote(frame, state.reading, width, height, shot)
    const radius = setLens(camera, frame, orbit, width, height, shot, cut)
    const hall = shot === 'counter', inside = hall || (shot === 'sort' && radius < 10)
    const size = radius < 8 ? 12 : radius < 33 ? 29 : radius > 95 ? 104 : 54
    target.copy(frame.center)
    sky.update(time, m, night, target, size, inside)
    sensors.aircraft.set(plane.x, plane.y + 4.6, plane.z)
    sensors.tug.copy(ramp.tug.position).setY(1.32)
    sensors.bag.copy(bag); sensors.cart.copy(ramp.cart.position).setY(1.5)
    sensors.fuel.copy(ramp.tanker.position).setY(1.9)
    wet.render(camera, width * density * .5, height * density * .5, +!inside, hall ? LOBBY : null)
    renderer.render(scene, camera)
    const sound: AirportSoundState = { zone: areas[shot], power: plane.power, proximity: clamp(1 - radius / 141, .22, 1), motion: state.playing ? 1 : 0 }
    return sound
  }

  function project(subject: Subject) {
    const p = sensors[subject].clone().project(camera)
    return { x: (1 + p.x) * width / 2, y: (1 - p.y) * height / 2, visible: p.z > -1 && p.z < 1 }
  }
  function picture() {
    renderer.render(scene, camera)
    try { return canvas.toDataURL('image/jpeg', .92) } catch { return null }
  }
  return {
    render, project, resize, picture,
    finish: (fine: import('~/lib/fine-screen').Fine) => fine.show(renderer),
    stats: () => ({ ...renderer.info.render, ...renderer.info.memory }),
    close() {
      dispose(scene)
      sky.destroy(); wet.dispose()
      renderer.dispose()
    },
  }
}
