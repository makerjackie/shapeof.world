import { describe, expect, it } from 'vitest'
import { encodeShareState, decodeShareState } from '~/lib/share-state'
import { BODIES } from './bodies'
import { advance, arrive, insideObstacle, LIGHT_MARK, startAtEarth } from './flight'
import { keyOf } from './layout'
import { CENTRES_LIST, guided, headline, onRoute, publish, readTour, SCALES, SEGMENTS, startIndex, stepId, visits, voyage } from './tour'

const at = Date.UTC(2026, 11, 26, 17)
type State = ReturnType<typeof readTour>
const start = (raw: Record<string, string>, still = true) => readTour(raw, false, still, at)
const pack = (state: State) => encodeShareState(publish(state.page, state.live, state.flight, state.shown, state.metric, state.guess))
const restore = (state: State) => readTour(decodeShareState(pack(state)), false, true, at + 85000000)

describe('the same route for buttons, playback and incoming links', () => {
  it('gives every laboratory, moon, planet and Voyager segment a unique step', () => {
    const ids = ['family', ...visits.map(keyOf), ...CENTRES_LIST.map(id => 'near-' + id), ...SCALES]
    for (const mission of [1, 2] as const) for (const [i, segment] of SEGMENTS[mission].entries()) {
      const trip = { mode: 'voyager', mission, position: segment.at + .001, camera: 'cinema', play: true } as const
      expect(startIndex(trip)).toBe(i)
      ids.push(stepId(trip, i))
    }
    expect(new Set(ids).size).toBe(ids.length)
    expect(visits.filter(v => !v.orbit).map(v => v.body).sort()).toEqual(Object.keys(BODIES).sort())
  })
  it('restores an experiment on a different UTC day with the chosen metric and guess intact', () => {
    const first = start({ mode: 'time', centre: 'earth', metric: 'share', guess: 'venus', at: '.731' })
    const copy = restore(first)
    expect(copy.page).toEqual(first.page)
    expect(copy.live.today).toBe(first.live.today)
    expect(copy.live.today % 1).toBe(.5)
    expect(copy.live.at).toBe(.731)
    expect(copy.guess).toBe('venus')
    expect(copy.metric).toBe('share')
    expect(copy.shown).toBe(true)
    expect(start({ mode: 'time', centre: 'mars', told: '1' }).live.at).toBe(1)
  })
  it('keeps a close look and an exact orbit sample, excluding impossible combinations', () => {
    const visit = start({ mode: 'visit', body: 'jupiter', orbit: '1', orbitAt: '.56', more: '1', yaw: '1.03', pitch: '-.12', zoom: '.4' })
    const copy = restore(visit)
    expect(copy.page).toMatchObject({ mode: 'visit', orbit: true, more: false, body: 'jupiter' })
    expect(copy.live.pose).toEqual({ yaw: 1.03, pitch: -.12, zoom: .4 })
    expect(copy.live.orbit).toBe(.56)
    expect(start({ mode: 'visit', body: 'io', orbit: '1' }).page).toMatchObject({ body: 'io', orbit: false })
  })
  it('freezes in-flight links at their shared positions and sanitizes collisions', () => {
    const state = start({ mode: 'real', step: 'fly' }, false)
    state.flight.throttle = LIGHT_MARK
    advance(state.flight, state.live.eye, state.live.eye, .1)
    const copy = restore(state)
    expect(copy.flight.target).toBe('jupiter')
    expect(copy.flight.speed).toBe(0)
    expect(copy.flight.travelled).toBeCloseTo(state.flight.travelled, 4)
    expect(copy.flight.throttle).toBe(0)
    expect(copy.live.eye.distanceTo(state.live.eye)).toBeLessThan(1e-5)
    const inside = start({ mode: 'real', step: 'fly', target: 'free', x: '0', y: '0', z: '0' })
    expect(insideObstacle(inside.flight, inside.live.eye)).toBe(false)
    expect(inside.flight.target).toBe('jupiter')
  })
  it('offers a motionless arrival and a clean return to Earth', () => {
    const { live, flight } = start({ mode: 'real', step: 'fly' })
    const initial = live.eye.clone()
    arrive(flight, live.eye, 1.7)
    expect(flight.arrived).toBe(true)
    expect(flight.speed).toBe(0)
    expect(flight.travelled).toBeCloseTo(initial.distanceTo(live.eye))
    expect(insideObstacle(flight, live.eye)).toBe(false)
    startAtEarth(flight, live.eye, false)
    expect(live.eye.toArray()).toEqual(initial.toArray())
    expect(flight.travelled).toBe(0)
  })
  it('keeps a spacecraft detail, a manually positioned camera and the mission time', () => {
    const state = start({ mode: 'voyager', craft: '2', camera: 'ship', detail: '3', position: '212', yaw: '-1.13', pitch: '.57', zoom: '.28' })
    expect(restore(state).page).toMatchObject({ mission: 2, camera: 'ship', play: false, detail: 3, position: 212, pose: { yaw: -1.13, pitch: .57, zoom: .28 } })
    expect(start({ mode: 'voyager', camera: 'ship', detail: '91', position: '-10' }).page).toMatchObject({ detail: 4, position: 0 })
    expect(start({ mode: 'voyager', craft: '1' }, false).page).toMatchObject({ mission: 1, play: true })
    expect(start({ mode: 'voyager', craft: '1' }).page).toMatchObject({ play: false })
  })
  it('rejects corrupt coordinates, names and impossible controls from the URL', () => {
    const state = start({ mode: 'visit', body: 'toString', zoom: 'NaN', t: 'Infinity', orbitAt: '-3' })
    expect(state.page).toMatchObject({ body: 'sun' })
    expect(state.live.pose.zoom).toBe(1)
    expect(state.live.orbit).toBe(0)
    expect(state.live.elapsed).toBe(0)
    expect(start({ mode: 'unknown' }).page).toEqual({ mode: 'family' })
  })
})

describe('the short route and all its detours', () => {
  it('keeps the old stops addressable and shows only the current detour', () => {
    const stops = [{ mode: 'family' }, ...visits, ...SCALES.map(step => ({ mode: 'real', step })),
      ...CENTRES_LIST.map(centre => ({ mode: 'time', centre })),
      ...([1, 2] as const).flatMap(mission => SEGMENTS[mission].map(({ at }) => ({ mode: 'voyager', craft: String(mission), position: String(at + .001) })))]
    const ids = stops.map(stop => {
      const state = start(decodeShareState(encodeShareState(stop))), copy = restore(state)
      const id = (p: State['page']) => stepId(p, p.mode === 'voyager' ? startIndex(p) : 0)
      expect(id(copy.page)).toBe(id(state.page))
      return id(state.page)
    })
    expect(ids).toHaveLength(54)
    const unique = [...new Set(ids)]
    expect(unique).toHaveLength(53) // two ways to the Earth–Moon experiment
    expect(unique.filter(guided)).toEqual(['family', 'earth', 'orbit-earth', 'jupiter', 'saturn', 'apart', 'signal', 'fly', 'near-earth', 'v1-launch', 'v1-jupiter', 'v1-present'])
    for (const now of unique) {
      const line = unique.filter(id => onRoute(id, now))
      expect(line).toContain(now)
      expect(line).toHaveLength(guided(now) ? 12 : 13)
      expect(line.filter(id => !guided(id))).toEqual(guided(now) ? [] : [now])
    }
    expect(headline('jupiter', s => s)).toBe('木星有 11 个地球宽')
  })
  it('opens the old adjustable row at the lunar stop without moving the Moon', () => {
    const row = restore(start({ mode: 'real', step: 'row', row: '0' }))
    expect(stepId(row.page, 0)).toBe('orbit-earth')
    expect(row.live.row).toBe(0)
    expect(start({ mode: 'visit', body: 'earth', orbit: '1', orbitAt: '.36' }).shown).toBe(false)
  })
  it('stops each guided film inside its segment and saves the date with the last one', () => {
    for (const [i, segment] of SEGMENTS[1].entries()) {
      const trip = voyage(1, i, false, at)
      if (!guided(stepId(trip, i))) continue
      expect(startIndex(trip)).toBe(i)
      expect(startIndex({ ...trip, position: trip.stopAt! })).toBe(i)
      expect(voyage(1, i, true).play).toBe(false)
      if (segment.id === 'present') {
        expect(trip.play).toBe(false)
        expect(trip.position).toBe(trip.stopAt)
        expect(restore({ ...start({}), page: trip }).page).toMatchObject({ date: at / 1000, position: trip.position, play: false })
      }
    }
  })
})
