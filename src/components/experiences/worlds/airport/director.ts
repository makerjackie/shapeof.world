import { readBoolean, readNumber, readOption } from '~/lib/share-state'
import { SCAN_AT } from './connections'
import { BOARD_READ, TRANSIT_READ } from './concourse'
import { STATIONS, type Station } from './stations'
import { clamp, comparisonAt, DEFAULTS, duration, plan, releaseAt, SHOTS, TASKS, TOUCH_AT, type Scenario, type Shot } from './model'
import { DEFAULT_ORBIT, type Orbit } from './shots'
import type { AirportCue, createAirportSound } from './sound'

export function sectionFor(s: Shot) { return s === 'cabin' || s === 'board' || s === 'together' }
export function sectionName(s: Shot) {
  if (s === 'transfer' || s === 'sort' || s === 'dispatch') return '剖开航站楼'
  if (s === 'dock' || s === 'board') return '剖开廊桥'
  if (s === 'load') return '剖开货舱'
  return '剖开客舱'
}

export function initialView(incoming: Record<string, string>, reduced: boolean) {
  const step = readOption(incoming, 'step', SHOTS, 'approach')
  const note = readBoolean(incoming, 'note', false)
  const station = note && step === 'service' ? readOption(incoming, 'station', ['none', ...STATIONS] as const, 'none') : 'none'
  const item: Scenario = {
    task: readOption(incoming, 'task', TASKS, 'bags'),
    delay: Math.round(readNumber(incoming, 'delay', 0, { min: 0, max: 20 })),
    occupied: readBoolean(incoming, 'occupied', false),
  }
  let u = readNumber(incoming, 'u', reduced ? .47 : 0, { min: 0, max: 1 })
  if (step === 'delay') {
    // The shared URL rounds u to five decimals. Restore this exact milestone
    // within half a step, so reopening it never reads 17:45:59.
    const at = comparisonAt(plan(item))
    if (Math.abs(u - at) <= .000005) u = at
  }
  return {
    ...item, step, u,
    cut: readBoolean(incoming, 'cut', sectionFor(step)),
    night: readBoolean(incoming, 'night', false),
    paused: reduced || readBoolean(incoming, 'paused', false),
    tried: readBoolean(incoming, 'tried', !!item.delay), note, station: station as Station | 'none',
    turn: readNumber(incoming, 'turn', 0, { min: -Math.PI, max: Math.PI }),
    lift: readNumber(incoming, 'lift', 0, { min: -1.56, max: 1.56 }),
    zoom: readNumber(incoming, 'zoom', 1, { min: .16, max: 3.6 }),
  }
}
export type View = ReturnType<typeof initialView>

const CUES: Partial<Record<Shot, [number, AirportCue]>> = {
  touchdown: [TOUCH_AT, 'touch'], dock: [.642, 'dock'], sort: [SCAN_AT, 'scan'],
  transfer: [TRANSIT_READ, 'scan'], board: [BOARD_READ, 'scan'], load: [.94, 'dock'], push: [.015, 'ready'],
}

/** One clock. React subscribes to short intervals and every edit. All parts of
 * the render, including audio, sample the precise time between those intervals. */
export function createDirector(incoming: Record<string, string>, reduced: boolean) {
  const view = initialView(incoming, reduced)
  const subscribers = new Set<() => void>()
  let published = { ...view }, schedule = plan(view)
  let sound: ReturnType<typeof createAirportSound> | null = null
  let hold = 0, age = 0, epoch = 0, revision = 0, wasReduced = reduced
  function publish() {
    age = 0
    published = { ...view }
    for (const fn of subscribers) fn()
  }
  function edit(diff: Partial<View>, cue?: AirportCue) {
    Object.assign(view, diff)
    if (!view.note) view.station = 'none'
    if ('task' in diff || 'occupied' in diff || 'delay' in diff) schedule = plan(view)
    if (cue) sound?.cue(cue)
    revision++
    publish()
  }
  function enter(step: Shot, reset = false) {
    epoch++
    hold = 0
    edit({
      ...DEFAULT_ORBIT, ...(reset ? { ...DEFAULTS, night: false, tried: false } : {}),
      step, u: wasReduced ? .47 : 0, paused: wasReduced, note: false, cut: sectionFor(step),
    }, 'click')
  }
  function playing() { return !view.paused && !view.note }
  function toggle() {
    if (view.u >= 1) {
      hold = 0; epoch++
      edit({ u: 0, paused: false, note: false }, 'click')
    } else edit({ paused: !view.paused, note: false }, 'click')
  }
  function skip(u: number) {
    hold = 0
    edit({ paused: true, u: clamp(u), note: false })
  }
  function change(diff: Partial<Scenario>, demo = false) {
    const delay = Math.round(clamp(diff.delay ?? view.delay, 0, 20))
    const after = plan({ ...view, ...diff, delay })
    // Compare jobs at the original planned departure. Scrubbing back shows
    // which teams were still out on the apron at any given minute.
    const timing = view.step === 'delay' ? {
      tried: view.tried || !!delay, u: demo && !wasReduced ? .565 : comparisonAt(after),
      paused: !demo || wasReduced,
    } : view.step === 'queue' ? { u: 0, paused: wasReduced } : {}
    hold = 0
    edit({ ...diff, delay, ...timing, note: false }, delay > 0 || diff.occupied ? 'delay' : 'click')
  }
  function tick(dt: number) {
    if (!playing()) return
    age += dt
    const u = view.u
    const next = u + dt / duration(view.step)
    if (u === 1) {
      hold += dt
      if (hold > 1.65) {
        hold = 0
        if (view.step === 'climb' || view.step === 'delay') edit({ paused: true })
        else { epoch++; edit({ u: 0 }) }
      }
      return
    }
    view.u = Math.min(1, next)
    const cue = view.step === 'queue' ? [releaseAt(schedule), 'ready'] as const : CUES[view.step]
    if (cue && u < cue[0] && view.u >= cue[0]) sound?.cue(cue[1])
    if (age >= .11 || view.u === 1) publish()
  }
  return {
    subscribe(fn: () => void) { subscribers.add(fn); return () => { subscribers.delete(fn) } },
    snapshot: () => published, view, schedule: () => schedule, epoch: () => epoch, revision: () => revision,
    setSound: (next: typeof sound) => { sound = next },
    reduce(next: boolean) {
      if (next && !wasReduced) edit({ paused: true })
      wasReduced = next
    },
    reduced: () => wasReduced,
    enter, change, tick, toggle, playing, skip,
    inspect: () => edit({ note: !view.note }, 'click'),
    inspectStation: (station: Station) => {
      if (view.step === 'service') edit({ note: true, station }, 'click')
    },
    toggleNight: () => edit({ night: !view.night }, 'click'),
    section: () => edit({ ...DEFAULT_ORBIT, cut: !view.cut, note: false }, 'click'),
    reset: () => enter(view.step, true),
    track: () => edit({ ...DEFAULT_ORBIT, paused: wasReduced, note: false }, 'click'),
    steer: (o: Orbit) => {
      const inside = (view.step === 'transfer' || view.step === 'sort') && !view.cut
      edit({
        turn: Math.abs(o.turn) <= Math.PI ? o.turn : Math.atan2(Math.sin(o.turn), Math.cos(o.turn)),
        lift: clamp(o.lift, -1.56, 1.56), zoom: clamp(o.zoom, inside ? .42 : .16, inside ? 1.75 : 3.6),
        paused: true, note: false,
      })
    },
  }
}
export type Director = ReturnType<typeof createDirector>
