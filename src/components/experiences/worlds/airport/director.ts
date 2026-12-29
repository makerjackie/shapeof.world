import { readBoolean, readNumber, readOption } from '~/lib/share-state'
import { SCAN_AT } from './connections'
import {
  clamp, DEFAULTS, duration, isLab, LABS, minuteAt, momentAt, MOST, onRoad, over, pace, plan, SHOTS, TARGET, TASKS,
  type Lab, type Scenario, type Shot,
} from './model'
import { DEFAULT_ORBIT, type Orbit } from './shots'
import type { AirportCue, createAirportSound } from './sound'

/** Which steps open with the building or the jet already cut away. */
export function sectionFor(s: Shot) { return s === 'load' || isLab(s) }
export function sectionName(s: Shot) {
  if (s === 'sort') return '剖开航站楼'
  if (s === 'load') return '剖开货舱'
  return '剖开客舱'
}

/** Steps of the first version, sent to the nearest one that is left. */
export const MOVED: Record<string, Shot> = {
  approach: 'counter', touchdown: 'counter', taxi: 'counter', transfer: 'counter',
  dock: 'delay', dispatch: 'delay', service: 'fuel', cabin: 'fuel', board: 'fuel', together: 'load', queue: 'climb',
}
const VERSION = 2

function forward(incoming: Record<string, string>) {
  const asked = readOption(incoming, 'step', [...SHOTS, ...Object.keys(MOVED)], '')
  if (Object.hasOwn(incoming, 'v') || !asked) return incoming
  const old: Record<string, string> = { ...incoming, step: MOVED[asked] ?? asked }
  // Cleaning used to be a third thing to delay. It holds up boarding as fuel does.
  if (old.task === 'clean') old.task = 'fuel'
  if (old.step === 'delay' && old.task === 'fuel') old.step = 'fuel'
  if (old.step !== asked || old.step === 'climb') for (const key of ['u', 'turn', 'lift', 'zoom', 'cut', 'note']) delete old[key]
  // The old comparison always looked at the stand at the planned time.
  if (asked === 'delay') {
    delete old.u; delete old.cut
    if (Number(old.delay) > 0) old.u = String(momentAt(old.step as Lab, TARGET))
  }
  return old
}

export function initialView(link: Record<string, string>, reduced: boolean) {
  const incoming = forward(link)
  const step = readOption(incoming, 'step', SHOTS, 'counter')
  const item: Scenario = {
    task: isLab(step) ? LABS[step].task : readOption(incoming, 'task', TASKS, 'bags'),
    delay: readNumber(incoming, 'delay', 0, { min: 0, max: MOST }),
  }
  return {
    ...item, step, u: readNumber(incoming, 'u', reduced ? stillAt(step) : 0, { min: 0, max: 1 }),
    cut: readBoolean(incoming, 'cut', sectionFor(step) || (reduced && step === 'sort')),
    night: readBoolean(incoming, 'night', false),
    paused: reduced || readBoolean(incoming, 'paused', false),
    tried: readBoolean(incoming, 'tried', !!item.delay), note: readBoolean(incoming, 'note', false),
    held: false,
    turn: readNumber(incoming, 'turn', 0, { min: -Math.PI, max: Math.PI }),
    lift: readNumber(incoming, 'lift', 0, { min: -1.56, max: 1.56 }),
    zoom: readNumber(incoming, 'zoom', 1, { min: .16, max: 3.6 }),
  }
}
export type View = ReturnType<typeof initialView>
/** What a shared link carries. Holding is something a person does, not a place. */
export function shared({ held, ...view }: View) { void held; return { v: VERSION, ...view } }

/** The frame that stands for a step when nothing may move by itself. */
function stillAt(step: Shot) {
  if (isLab(step)) return momentAt(step, grip(step))
  return step === 'counter' ? .3 : step === 'climb' ? .68 : .56
}
/** Where on the road a vehicle is taken hold of when the story has moved past it. */
const grip = (step: Lab) => LABS[step].from + (LABS[step].arrive - LABS[step].from) * .62

const CUES: Partial<Record<Shot, [number, AirportCue]>> = {
  sort: [SCAN_AT, 'scan'], counter: [.17, 'scan'], load: [.94, 'dock'], push: [.015, 'ready'],
}
/** The sorting hall opens up by itself once the case has been read. */
const OPENS = .42

/** One clock. React subscribes to short intervals and every edit. All parts of
 * the render, including audio, sample the precise time between those intervals. */
export function createDirector(incoming: Record<string, string>, reduced: boolean) {
  const view = initialView(incoming, reduced)
  const subscribers = new Set<() => void>()
  let published = { ...view }, schedule = plan(view)
  let sound: ReturnType<typeof createAirportSound> | null = null
  let hold = 0, age = 0, epoch = 0, revision = 0, wasReduced = reduced, demo = 0, planned = 0, opens = view.u < OPENS && !view.cut
  function publish() {
    age = 0
    published = { ...view }
    for (const fn of subscribers) fn()
  }
  function edit(diff: Partial<View>, cue?: AirportCue) {
    Object.assign(view, diff)
    if ('task' in diff || 'delay' in diff) schedule = plan(view)
    if (cue) sound?.cue(cue)
    revision++
    publish()
  }
  function enter(step: Shot, reset = false) {
    epoch++
    hold = demo = planned = 0
    opens = step === 'sort' && !wasReduced
    edit({
      ...DEFAULT_ORBIT, ...(reset ? { ...DEFAULTS, night: false, tried: false } : {}),
      ...(isLab(step) ? { task: LABS[step].task, delay: 0, tried: false } : {}),
      step, u: wasReduced ? stillAt(step) : 0, paused: wasReduced, note: false, held: false,
      cut: sectionFor(step) || (wasReduced && step === 'sort'),
    }, 'click')
  }
  const playing = () => view.held || (!view.paused && !view.note)
  function toggle() {
    if (view.u >= 1 || finished()) {
      if (isLab(view.step)) { enter(view.step); edit({ paused: false }); return }
      hold = 0; epoch++
      edit({ u: 0, paused: false, note: false }, 'click')
    } else edit({ paused: !view.paused, note: false }, 'click')
  }
  function skip(u: number) {
    hold = 0
    edit({ paused: true, u: clamp(u), note: false, held: false })
  }
  const moment = () => minuteAt(view.step, view.u, schedule)
  const finished = () => isLab(view.step) && moment() >= over(schedule) - 1e-6
  const movable = () => isLab(view.step) && onRoad(view.step, moment(), schedule)

  function rewind(step: Lab) { epoch++; edit({ delay: 0, u: momentAt(step, grip(step)) }) }

  /** Take hold of the vehicle, or let it go. The clock runs on while it stands. */
  function grab(on: boolean) {
    const { step } = view
    if (!isLab(step) || on === view.held) return
    demo = planned = 0
    if (!on) {
      edit({ held: false }, 'click')
      // Without motion there is nothing to watch, so show where it ends.
      if (wasReduced) edit({ u: momentAt(step, over(schedule)), paused: true })
      return
    }
    // Once it has arrived, go back to the road and start from an on-time flight.
    if (!movable()) rewind(step)
    edit({ held: true, paused: false, note: false, tried: true }, 'delay')
  }
  /** A single press, from the guide or from a device that cannot hold. */
  function lean(minutes: number) {
    const { step } = view
    if (!isLab(step)) return
    grab(false)
    if (!movable()) rewind(step)
    if (!wasReduced) {
      // Let it come into view first, then stop it.
      planned = minutes
      edit({ paused: false, note: false, tried: true }, 'click')
      return
    }
    const delay = Math.min(MOST, view.delay + minutes)
    edit({ delay, u: momentAt(step, over(plan({ ...view, delay }))), paused: true, tried: true }, 'delay')
  }
  function run(dt: number) {
    const step = view.step as Lab
    if (planned && !view.held && moment() - view.delay >= grip(step)) {
      demo = Math.min(MOST, view.delay + planned); planned = 0
      edit({ held: true }, 'delay')
    }
    // Leave time to notice the ring and take hold before the vehicle gets there.
    const calm = !view.tried && movable() ? .5 : 1
    let ahead = pace(step, moment(), schedule, view.held) * dt * calm
    if (view.held) {
      const until = demo || MOST
      ahead = Math.min(ahead, until - view.delay)
      const minute = moment() + ahead
      view.delay += ahead
      schedule = plan(view)
      view.u = momentAt(step, minute)
      if (view.delay >= until - 1e-6) { demo = 0; edit({ held: false }, 'click') }
      return
    }
    const minute = Math.min(over(schedule), moment() + ahead)
    if (moment() < schedule.push && minute >= schedule.push) sound?.cue('ready')
    view.u = momentAt(step, minute)
    if (minute >= over(schedule)) edit({ paused: true })
  }
  function tick(dt: number) {
    if (!playing()) return
    age += dt
    if (isLab(view.step)) {
      run(dt)
      if (age >= .11) publish()
      return
    }
    const u = view.u
    if (u === 1) {
      hold += dt
      if (hold > 1.65) {
        hold = 0
        if (view.step === 'climb') edit({ paused: true })
        else { epoch++; opens = view.step === 'sort'; edit({ u: 0, ...(opens ? { cut: false } : {}) }) }
      }
      return
    }
    view.u = Math.min(1, u + dt / duration(view.step))
    if (opens && view.step === 'sort' && u < OPENS && view.u >= OPENS) { opens = false; edit({ cut: true }) }
    const cue = CUES[view.step]
    if (cue && u < cue[0] && view.u >= cue[0]) sound?.cue(cue[1])
    if (age >= .11 || view.u === 1) publish()
  }
  return {
    subscribe(fn: () => void) { subscribers.add(fn); return () => { subscribers.delete(fn) } },
    snapshot: () => published, view, schedule: () => schedule, epoch: () => epoch, revision: () => revision,
    setSound: (next: typeof sound) => { sound = next },
    reduce(next: boolean) {
      if (next && !wasReduced) edit({ paused: true, held: false })
      wasReduced = next
    },
    reduced: () => wasReduced,
    enter, tick, toggle, playing, skip, grab, lean, movable, finished, minute: moment,
    inspect: () => edit({ note: !view.note, held: false }, 'click'),
    toggleNight: () => edit({ night: !view.night }, 'click'),
    section: () => { opens = false; edit({ ...DEFAULT_ORBIT, cut: !view.cut, note: false }, 'click') },
    reset: () => enter(view.step, true),
    track: () => edit({ ...DEFAULT_ORBIT, paused: wasReduced || finished(), note: false }, 'click'),
    steer: (o: Orbit) => {
      const inside = view.step === 'counter' || (view.step === 'sort' && !view.cut)
      opens = false
      edit({
        turn: Math.abs(o.turn) <= Math.PI ? o.turn : Math.atan2(Math.sin(o.turn), Math.cos(o.turn)),
        lift: clamp(o.lift, -1.56, 1.56), zoom: clamp(o.zoom, inside ? .42 : .16, inside ? 1.75 : 3.6),
        // Looking round must not stop the story on the apron.
        ...(isLab(view.step) ? {} : { paused: true }), note: false,
      })
    },
  }
}
export type Director = ReturnType<typeof createDirector>
