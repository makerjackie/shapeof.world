import * as T from 'three'
import { atmosphere } from './atmosphere'
import { apron } from './apron'
import { dispose, shadowMap, vec } from './craft'
import { type Plan, type Shot, clamp, minuteAt, queuePan, smooth } from './model'
import { airfield } from './pavement'
import { frameNote, framing, inspectStation, setLens, type NoteSpace, type Orbit } from './shots'
import { airportShadows } from './shadows'
import type { Station } from './stations'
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
  detail?: { id: Station; amount: number }
  reading?: NoteSpace
}

const areas: Record<Shot, AirportSoundState['zone']> = {
  approach: 'approach', touchdown: 'approach', taxi: 'taxi', dock: 'gate',
  transfer: 'terminal', sort: 'belt', dispatch: 'gate', service: 'gate', cabin: 'cabin',
  board: 'terminal', load: 'belt', together: 'cabin', delay: 'gate', push: 'gate', queue: 'taxi', climb: 'takeoff',
}
export type Subject = 'aircraft' | 'bridge' | 'passenger' | 'bag' | Station | 'runway' | 'tower' | 'tug'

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
  const building = terminal(scene)
  const flights = flightDeck(scene, map)
  const ramp = apron(scene, map)
  const people = travellers(scene)
  mirrored(sky.sky, building.root, flights.hero.root, ...flights.neighbours, ramp.root)
  wet.ready()
  airportShadows(renderer, scene)
  const target = vec()
  const sensors: Record<Subject, T.Vector3> = {
    aircraft: vec(), bridge: vec(14, 5.4, -5.5), passenger: vec(), bag: vec(), fuel: vec(-2, 3.1, 20.6),
    loader: vec(), catering: vec(-10.73, 5, 6.67), runway: vec(-380, 0, -1400), tower: vec(102, 62, 109), tug: vec(),
  }
  let density = dpr
  function resize(w: number, h: number, ratio: number) {
    width = Math.max(1, w); height = Math.max(1, h)
    density = ratio
    renderer.setPixelRatio(ratio); renderer.setSize(width, height, false)
  }
  resize(width, height, dpr)

  function render(state: SceneState) {
    const { shot, u, cut, night, schedule, time, orbit } = state
    const m = minuteAt(shot, u, schedule)
    const plane = flights.update(shot, u, schedule, m, time, cut, night)
    const bag = ramp.update(shot, u, schedule, m, time, night, plane)
    const person = people(shot, u, m, schedule, time, cut)
    const bridge = smooth((m - .25) / 1.7) * (1 - smooth((m - schedule.closed + .95) / .95))
    // Select a complete pier at the edit, never halfway through a taxi turn.
    const nearPier = shot !== 'approach' && shot !== 'touchdown' && shot !== 'queue' && shot !== 'climb'
    building.update(shot, u, time, bridge, cut > .06, night, height * density, nearPier)
    lamps(night, height * density)
    const phase = shot === 'queue' ? queuePan(u, schedule) : u
    const frame = framing(shot, phase, plane, person, bag, cut, width / height, state.immersive)
    if (!state.immersive && width < height && height < 735 && shot === 'delay') {
      frame.y += .097 * (1 - smooth((height - 565) / 170))
    }
    if (shot === 'service') {
      const { fuel, loader, catering } = ramp.stations
      sensors.fuel.copy(fuel.position).setY(3.12)
      sensors.loader.copy(loader.position).setY(2.11)
      sensors.catering.copy(catering.position).setY(5.34)
      const detail = state.detail
      if (detail) inspectStation(frame, sensors[detail.id], detail.id, detail.amount, width, height)
    }
    if (state.reading) frameNote(frame, state.reading, width, height, shot)
    const radius = setLens(camera, frame, orbit, width, height, shot, cut)
    people.cull(camera)
    const inside = (shot === 'transfer' || shot === 'sort' || shot === 'board') && radius < 10
    const size = radius < 8 ? 12 : radius < 33 ? 29 : radius > 95 ? 104 : 54
    target.copy(frame.center)
    sky.update(time, m, night, target, size, inside)
    sensors.aircraft.set(plane.x, plane.y + 4.6, plane.z)
    sensors.tug.copy(ramp.tug.position).setY(1.32)
    sensors.passenger.copy(person); sensors.bag.copy(bag)
    if (shot !== 'queue') sensors.runway.set(plane.x + 9, .18, plane.z + 39)
    else sensors.runway.set(-380, .18, -1290)
    const damp = inside ? 0 : 1
    wet.render(camera, width * density * .5, height * density * .5, damp)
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
    showing: (id: Station) => ramp.working[id] && ramp.stations[id].visible,
    finish: (fine: import('~/lib/fine-screen').Fine) => fine.show(renderer),
    stats: () => ({ ...renderer.info.render, ...renderer.info.memory }),
    close() {
      dispose(scene)
      sky.destroy(); wet.dispose()
      renderer.dispose()
    },
  }
}
