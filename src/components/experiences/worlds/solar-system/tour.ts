import { Vector3 } from 'three'
import { readBoolean, readNumber, readOption, type ShareState } from '~/lib/share-state'
import { BODIES, BODY_IDS, moonsOf, STOPS, type BodyId, type PlanetId } from './bodies'
import { DESTINATIONS, insideObstacle, makeFlight, startAtEarth, type Flight } from './flight'
import { EMPTY } from './gap'
import { keyOf, type Live, type View } from './layout'
import { CENTRES, daysSince2000, METRICS, type Centre, type Metric } from './model'
import { freshSignal, guessSeconds } from './signal'
import { hasMoons } from './satellites'
import { segmentsFor } from './voyager/journey'
import type { CameraMode, OrbitPose } from './voyager/framing'

export type Chapter = 'inner' | 'outer' | 'real' | 'time' | 'voyager'
export type Trip = { mode: 'voyager'; mission: 1 | 2; position: number; date?: number; stopAt?: number; camera: CameraMode; play: boolean; detail?: number; pose?: OrbitPose }
export type Page = View | Trip
export const CENTRES_LIST = Object.keys(CENTRES) as Centre[]
export const GUESSES = ['venus', 'mars', 'mercury'] as const
const MODES = ['family', 'visit', 'real', 'time', 'voyager'] as const
export const SCALES = ['apart', 'signal', 'row', 'fly'] as const
export const SEGMENTS = { 1: segmentsFor(1), 2: segmentsFor(2) }
export const visit = (body: BodyId, orbit = false): Extract<View, { mode: 'visit' }> => ({ mode: 'visit', body, orbit: orbit && hasMoons(body), more: false })
export const visits = STOPS.flatMap(id => [visit(id), ...(hasMoons(id) ? [visit(id, true)] : []), ...moonsOf(id).map(moon => visit(moon))])
export const voyageId = (mission: 1 | 2, index: number) => 'v' + mission + '-' + SEGMENTS[mission][index].id
export const startIndex = (trip: Trip) => SEGMENTS[trip.mission].reduce((n, segment, i) => trip.position > segment.at ? i : n, 0)
export const visitChapter = (body: BodyId): Chapter => ['sun', 'mercury', 'venus', 'earth', 'moon', 'mars'].includes(body) ? 'inner' : 'outer'
// The old adjustable distance experiment is a second view of the same stop.
export const stepId = (page: Page, chapter: number) => page.mode === 'voyager' ? voyageId(page.mission, chapter)
  : page.mode === 'real' && page.step === 'row' ? 'orbit-earth' : keyOf(page)

const TITLES: Record<string, string> = {
  family: '太阳系全家福', earth: '这颗蓝点是地球', 'orbit-earth': '到月球，能排下几颗行星？',
  jupiter: '木星有 {n} 个地球宽', saturn: '土星的环更宽', apart: '把距离还给它们',
  signal: '光到月球要多久？', fly: '坐着光去木星', 'near-earth': '谁平均离地球最近？',
  'v1-launch': '旅行者 1 号从地球出发', 'v1-jupiter': '一年半后，它掠过木星', 'v1-present': '它现在离我们多远？',
}
export const guided = (id: string) => Object.hasOwn(TITLES, id)
export const onRoute = (id: string, now: string) => guided(id) || id === now
export function headline(id: string, tx: (s: string) => string) {
  const title = tx(TITLES[id])
  return id === 'jupiter' ? title.replace('{n}', String(Math.round(BODIES.jupiter.km / BODIES.earth.km))) : title
}
// A guided flight pauses before a side trip. Scrubbing or pressing Play frees the full timeline.
export function voyage(mission: 1 | 2, index: number, still: boolean, now = Date.now()): Trip {
  const { at, id, duration } = SEGMENTS[mission][index]
  const present = mission === 1 && id === 'present', flyby = mission === 1 && id === 'jupiter'
  const position = present ? at + duration : flyby ? at + duration * (still ? .5 : .34) : at ? at + .001 : 0
  return { mode: 'voyager', mission, position, camera: flyby ? 'observer' : 'cinema', play: !still && !present,
    stopAt: guided(voyageId(mission, index)) ? at + duration * (flyby ? .7 : 1) : undefined,
    date: present ? Math.floor(now / 1000) : undefined }
}

export const freshPose = () => ({ yaw: 0, pitch: 0, zoom: 1 })
const bounded = (raw: Record<string, string>, key: string, fallback = 0, min = 0, max = 1) => readNumber(raw, key, fallback, { min, max })
export function readTour(raw: Record<string, string>, tall: boolean, still: boolean, now = Date.now()) {
  const today = bounded(raw, 'day', Math.floor(daysSince2000(now) + .5) - .5, -73000, 178000)
  const flight = makeFlight(today)
  const pose = { yaw: bounded(raw, 'yaw', 0, -100, 100), pitch: bounded(raw, 'pitch', 0, -3.15, 3.15), zoom: bounded(raw, 'zoom', 1, .14, 3.2) }
  const live: Live = {
    signal: freshSignal(),
    spread: bounded(raw, 'spread'), row: bounded(raw, 'row', .5), at: bounded(raw, 'at', readBoolean(raw, 'told', false) ? 1 : 0),
    orbit: bounded(raw, 'orbitAt'), elapsed: bounded(raw, 't', 0, 0, 86400), today,
    eye: new Vector3(), pose, restore: { ...pose },
  }
  const mode = readOption(raw, 'mode', MODES, 'family')
  let page: Page
  if (mode === 'voyager') {
    const mission = readOption(raw, 'craft', ['1', '2'] as const, '1') === '2' ? 2 : 1
    const last = SEGMENTS[mission].at(-1)!
    page = {
      mode, mission, date: mission === 1 && 'date' in raw ? bounded(raw, 'date', 0, 0, Math.floor(now / 1000)) : undefined,
      position: bounded(raw, 'position', 0, 0, last.at + last.duration),
      camera: readOption(raw, 'camera', ['cinema', 'ship', 'observer', 'free'] as const, 'cinema'),
      detail: Math.round(bounded(raw, 'detail', 0, 0, 4)),
      pose: 'zoom' in raw ? { ...pose, pitch: bounded(raw, 'pitch', 0, -1.569, 1.569), zoom: bounded(raw, 'zoom', 1, .03, 38) } : undefined,
      play: !still && !('position' in raw),
    }
  } else if (mode === 'visit') {
    const body = readOption(raw, 'body', BODY_IDS, 'sun')
    const orbit = hasMoons(body) && readBoolean(raw, 'orbit', false)
    page = { mode, body, orbit, more: !orbit && readBoolean(raw, 'more', false) }
  } else if (mode === 'real') {
    const step = readOption(raw, 'step', SCALES, 'apart')
    page = { mode, step }
    if (step === 'signal') {
      live.signal.estimate = guessSeconds(readNumber(raw, 'estimate', 1))
      live.signal.progress = bounded(raw, 'pulse')
      live.signal.demo = live.signal.progress > 0 && readBoolean(raw, 'demo', false)
      live.signal.large = readBoolean(raw, 'large', true)
      // The measuring camera is fixed. A stray zoom must never lose the Moon.
      live.pose = freshPose(); live.restore = null
    }
    if (step === 'fly') {
      startAtEarth(flight, live.eye, tall)
      if (['x', 'y', 'z'].every(key => Number.isFinite(readNumber(raw, key, NaN)))) {
        const read = (key: string) => bounded(raw, key, 0, -1e8, 1e8)
        live.eye.set(read('x'), read('y'), read('z'))
        flight.yaw = pose.yaw; flight.pitch = pose.pitch
        const target = readOption(raw, 'target', [...DESTINATIONS, 'free'] as const, 'jupiter')
        flight.target = target === 'free' ? null : target
        flight.arrived = readBoolean(raw, 'arrived', false) && !!flight.target
        flight.travelled = bounded(raw, 'travelled', 0, 0, 1e9)
        if (insideObstacle(flight, live.eye)) startAtEarth(flight, live.eye, tall)
      }
    }
  } else if (mode === 'time') page = { mode, centre: readOption(raw, 'centre', CENTRES_LIST, 'earth') }
  else page = { mode }
  const guess: PlanetId | null = readOption(raw, 'guess', [...GUESSES, ''] as const, '') || null
  const metric = readOption(raw, 'metric', METRICS, 'mean')
  return { page, live, flight, metric, guess, shown: readBoolean(raw, 'seen', false) || live.signal.progress > 0 || live.at > 0 || live.spread > 0 || live.row !== .5 || live.orbit > (page.mode === 'visit' && page.body === 'earth' ? EMPTY : 0) || (page.mode === 'visit' && page.more) }
}

export function publish(view: Page, live: Live, f: Flight, seen: boolean, metric: Metric, guess: PlanetId | null): ShareState {
  const { mode } = view
  if (mode === 'voyager') return { mode, craft: view.mission, position: view.position, camera: view.camera, detail: view.detail ?? 0, ...(view.date ? { date: view.date } : {}), ...view.pose }
  const pose = { ...live.pose, yaw: live.pose.yaw % (2 * Math.PI) }
  const base = { mode, ...pose, seen }
  if (view.mode === 'family') return base
  if (view.mode === 'visit') return { ...base, body: view.body, more: view.more, orbit: view.orbit, orbitAt: live.orbit, t: live.elapsed }
  if (view.mode === 'time') return { ...base, day: live.today, centre: view.centre, at: live.at, told: live.at >= 1, metric, ...(guess ? { guess } : {}) }
  if (view.step === 'signal') {
    const { estimate, large, progress, demo } = live.signal
    return { mode, step: view.step, estimate, large, pulse: progress, demo, seen }
  }
  const scale = { ...base, day: live.today, step: view.step }
  if (view.step === 'apart') return { ...scale, spread: live.spread }
  if (view.step === 'row') return { ...scale, row: live.row }
  // A link freezes the camera even when shared at high speed.
  const { x, y, z } = live.eye
  return { ...scale, target: f.target ?? 'free', x, y, z, arrived: f.arrived, travelled: f.travelled }
}
