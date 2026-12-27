import { encodeShareState, type ShareState } from '~/lib/share-state'
import { worldPath, type WorldUrlLocale } from '~/lib/world-urls'
import { STORM_SECONDS } from './rain'

export const worlds = {
  city: 'city-cutaway',
  garage: 'inside-a-neighborhood',
  eye: 'typhoon-eye',
} as const
export type Stop = keyof typeof worlds
type Incoming = Record<string, string>

/** Ordinary world links and old snapshots win over the experimental route. */
export function entryFor(stop: Stop, incoming: Incoming, path: string | null): Incoming {
  if (path !== 'storm-to-garage' || Object.keys(incoming).length) return incoming
  if (stop === 'city') return { step: 'storm' }
  if (stop === 'garage') return { step: 'storm', t: '480', spot: 'ramp', hold: '1' }
  return { mode: 'wind', r: '10', yard: '480_0_ramp' }
}

// Keep one small bookmark per other stop, never a nested URL or a history of visits.
// A return to a catchment is paused at its own time, even if the other clock moved.
function bookmark(stop: Stop, state: ShareState): string {
  switch (stop) {
    case 'city':
      return [state.step, state.t, state.act ? 1 : 0,
        state.gate ? 'gate' : state.away ? 'away' : 'here', state.c ?? '-', state.l ?? '-'].join('_')
    case 'garage':
      return [state.t, state.soil ?? 0, state.spot ?? 'ramp'].join('_')
    case 'eye':
      switch (state.mode) {
        case 'wind': return ['wind', state.r, state.a ?? 0].join('_')
        case 'fly': return 'fly_' + state.at + (state.up ? '_1' : '')
        case 'cut': return 'cut_' + state.air
        case 'tune': return ['tune', state.sea, state.wind].join('_')
        default: return state.close ? 'look_1' : 'look_0'
      }
  }
}

function second(value: string): boolean {
  return /^\d{1,3}$/.test(value) && Number(value) <= STORM_SECONDS
}

// Only a deliberately moved city camera adds a field. Four decimal places
// preserve the orbit more precisely than a screen pixel. Seven bounded
// integers fit in a single share value even when all are negative.
function roadCamera(state: ShareState) {
  const pose = Array.from({ length: 7 }, (_, i) => state['v' + i])
  if (!pose.every(v => typeof v === 'number' && Math.abs(v) <= 500)) return
  return pose.map(v => Math.round(Number(v) * 10000)).join('_')
}

function readCity(value: string, cam?: string): ShareState | undefined {
  const match = /^(storm|tide)_(\d{1,3})_([01])_(here|gate|away)_(-|\d{1,3})_(-|\d{1,3})$/.exec(value)
  if (!match) return
  const [, step, t, act, view, c, l] = match
  if (!second(t) || (c !== '-' && !second(c)) || (l !== '-' && !second(l))) return
  const pose: ShareState = {}
  if (cam && /^-?\d{1,7}(?:_-?\d{1,7}){6}$/.test(cam)) {
    const values = cam.split('_').map(v => Number(v) / 10000)
    if (values.every(v => Math.abs(v) <= 500)) {
      values.forEach((v, i) => { pose['v' + i] = v })
    }
  }
  return {
    ...pose, step, t: Number(t), ...(act === '1' && { act: true }),
    ...(view !== 'here' && { [view]: true }),
    ...(c !== '-' && { c: Number(c) }), ...(l !== '-' && { l: Number(l) }),
  }
}

function readGarage(value: string): ShareState | undefined {
  const match = /^(\d{1,3})_([01])_(site|ramp|sump)$/.exec(value)
  if (!match || !second(match[1])) return
  return { step: 'storm', t: Number(match[1]), soil: Number(match[2]), spot: match[3], hold: 1 }
}

function readEye(value: string): ShareState | undefined {
  // Only simulation parameters. The destination bounds them to its own domain.
  const match = /^(look|fly|cut|wind|tune)_(-?\d+(?:\.\d+)?)(?:_(-?\d+(?:\.\d+)?))?$/.exec(value)
  if (!match) return
  const [, mode, first, second] = match
  if (mode === 'fly' && second && second !== '1') return
  if (mode !== 'fly' && (mode === 'wind' || mode === 'tune') !== !!second) return
  const x = Number(first), y = Number(second ?? 0)
  if (Math.abs(x) > 1000 || Math.abs(y) > 1000) return
  switch (mode) {
    case 'wind': return { mode, r: x, a: y }
    case 'fly': return { mode, at: x, ...(y && { up: 1 }) }
    case 'cut': return { mode, air: x }
    case 'tune': return { mode, sea: x, wind: y }
    case 'look': return { mode, close: x }
  }
}

const slot = { city: 'road', garage: 'yard', eye: 'sky' } as const
const neighbors: Record<Stop, Stop[]> = {
  city: ['garage'], garage: ['city', 'eye'], eye: ['garage'],
}

export function journeyAt(stop: Stop, current: ShareState | null, incoming: Incoming) {
  if (!current) return null
  const saved: Partial<Record<Stop, ShareState>> = {
    city: readCity(incoming.road ?? '', incoming.cam),
    garage: readGarage(incoming.yard ?? ''),
    eye: readEye(incoming.sky ?? ''),
  }
  if (stop === 'eye' && !saved.garage) return null
  saved[stop] = current

  function visit(place: Stop): ShareState {
    const state = { ...saved[place] }
    for (const other of ['city', 'garage', 'eye'] as const) {
      const memory = saved[other]
      if (other === place || !memory) continue
      state[slot[other]] = bookmark(other, memory)
      if (other === 'city') {
        const cam = roadCamera(memory)
        if (cam) state.cam = cam
      }
    }
    return state
  }

  const state = visit(stop)
  // Only the first transfer sets the other clock. Do not carry a street water
  // level into the garage or turn the simulated storm into a satellite record.
  const links = neighbors[stop].map(to => {
    const initial: ShareState = to === 'eye' ? { mode: 'wind', r: 10 }
      : to === 'city' ? { step: 'storm', t: current.t }
        : { step: 'storm', t: current.t, spot: 'ramp', hold: 1 }
    const previous = saved[to]?.t
    const time = typeof previous === 'number' && previous !== current.t
      ? [Math.floor(previous / 60), previous % 60].map(n => String(n).padStart(2, '0')).join(':')
      : undefined
    const revisit = !!saved[to]
    return { to, revisit, time, packed: encodeShareState({ ...(revisit ? {} : initial), ...visit(to) }) }
  })
  return { state, links }
}

export function stopHref(to: Stop, locale: WorldUrlLocale, packed: string, qa: boolean) {
  return worldPath(worlds[to], locale) + '?s=' + packed + (qa ? '&qa=1' : '')
}
