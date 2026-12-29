import { readBoolean, readNumber, readOption, type ShareState } from '~/lib/share-state'
import { still, type Room, type Shot, type View } from './engine'
import { changes, clock, CLOSES, runNight, sum, ZHOU, type Change, type Night } from './model'

export const nightStops = ['hospital', 'triage', 'exam', 'board', 'morning', 'change', 'rooms'] as const
export type NightStop = typeof nightStops[number]
/** How each part of the night is played: share of the way through → minute after 18:00. */
type Leg = { seconds: number; keys: readonly (readonly [number, number])[] }
export const legs: Record<NightStop, Leg> = {
  hospital: { seconds: 110, keys: [[0, 76], [1, 330]] },
  triage: { seconds: 16, keys: [[0, 75], [.12, 80], [.55, 112], [1, 141]] },
  exam: { seconds: 15, keys: [[0, 138], [.2, 166], [.66, 200], [1, 284]] },
  board: { seconds: 17, keys: [[0, 279], [.2, 330], [1, 800]] },
  morning: { seconds: 14, keys: [[0, 955], [.3, 1012], [.66, 1036], [1, 1085]] },
  change: { seconds: 16, keys: [[0, 115], [1, 1195]] },
  rooms: { seconds: 150, keys: [[0, 330], [1, 620]] },
}
/** In order of arrival the level-2 patient sits on long after the usual leg ends. This one stops a minute before he is called. */
const queue: Leg = { seconds: 17, keys: [[0, 75], [.1, 80], [.42, 112], [1, 203]] }
export const legOf = (stop: NightStop, change: Change = 'none') => stop === 'triage' && change === 'fifo' ? queue : legs[stop]
const span = (stop: NightStop, change?: Change) => { const { keys } = legOf(stop, change); return [keys[0][1], keys[keys.length - 1][1]] as const }
export const startOf = (stop: NightStop) => span(stop)[0]
export const endOf = (stop: NightStop, change?: Change) => span(stop, change)[1]
/** The two steps where the night can be played another way: who goes first, and where one more of something helps. */
export const choices: Partial<Record<NightStop, readonly Change[]>> = { triage: ['none', 'fifo'], change: ['none', 'bay', 'bed', 'early'] }
/** With motion off: where each part of the night ends up. The opening keeps its evening sky, with Zhou already in his chair. */
export const restOf = (stop: NightStop) => stop === 'hospital' ? 112 : endOf(stop)
/** Share of the leg gone by, whichever way the reader got to this minute. */
export function shareOf(stop: NightStop, minute: number, change?: Change) {
  const { keys } = legOf(stop, change)
  if (minute <= keys[0][1]) return 0
  for (let i = 1; i < keys.length; i++) if (minute <= keys[i][1]) {
    const [a, from] = keys[i - 1], [b, to] = keys[i]
    return a + (b - a) * (minute - from) / (to - from)
  }
  return 1
}
/** Minutes of the night in one second on screen. Past the end of a leg the night simply goes on. */
export function paceAt(stop: NightStop, minute: number, change?: Change) {
  const { keys, seconds } = legOf(stop, change)
  for (let i = 1; i < keys.length; i++) if (minute < keys[i][1]) return Math.max(.5, (keys[i][1] - keys[i - 1][1]) / ((keys[i][0] - keys[i - 1][0]) * seconds))
  return 45
}
export function advance(s: NightState, dt: number): NightState {
  if (!s.running || dt <= 0) return s
  const last = endOf(s.stop, s.change), end = s.minute < last ? last : CLOSES, minute = Math.min(end, s.minute + paceAt(s.stop, s.minute, s.change) * dt)
  return { ...s, minute, running: minute < end }
}

const nights = new Map<Change, Night>(), sums = new Map<Change, ReturnType<typeof sum>>()
export function nightOf(change: Change) { let n = nights.get(change); if (!n) nights.set(change, n = runNight(change)); return n }
export function sumOf(change: Change) { let s = sums.get(change); if (!s) sums.set(change, s = sum(nightOf(change))); return s }

export type NightState = {
  stop: NightStop
  minute: number
  running: boolean
  change: Change
  /** Which changes the reader, or the button, has played. */
  tried: Change[]
  view: View
}
export function enterNight(stop: NightStop, keep?: NightState): NightState {
  // The night is replayed at the button's press, so this step waits at the hour the rush begins.
  return { stop, minute: startOf(stop), running: stop !== 'change', change: 'none', tried: stop === 'change' ? keep?.tried ?? [] : [], view: still }
}
export const redo = (s: NightState, change: Change): NightState =>
  ({ ...s, change, minute: startOf(s.stop), running: true, tried: change !== 'none' && !s.tried.includes(change) ? [...s.tried, change] : s.tried })

export function publishNight(s: NightState): ShareState {
  const out: ShareState = { step: s.stop, t: Math.round(s.minute), play: s.running }
  if (s.change !== 'none') out.change = s.change
  const { yaw, pitch, zoom, x, y } = s.view
  if (yaw || pitch || zoom !== 1 || x || y) Object.assign(out, { yaw, pitch, zoom, x, y })
  return out
}
export function restoreNight(stop: NightStop, link: Record<string, string>): NightState {
  const s = enterNight(stop), number = (key: string, or: number, min: number, max: number) => readNumber(link, key, or, { min, max })
  s.change = readOption(link, 'change', choices[stop] ?? ['none'], 'none')
  s.minute = number('t', s.minute, 0, CLOSES)
  s.running = readBoolean(link, 'play', s.running) && s.minute < CLOSES
  if (s.change !== 'none') s.tried = [s.change]
  s.view = { yaw: number('yaw', 0, -.9, .9), pitch: number('pitch', 0, -.16, .7), zoom: number('zoom', 1, .7, 8), x: number('x', 0, -30, 30), y: number('y', 0, -20, 20) }
  return s
}

/** The parts of Zhou's night, for the line under the picture. */
export function partsOf(change: Change) {
  const z = nightOf(change).paths[ZHOU]
  return [
    { id: 'chair', from: z.arrive, to: z.enter }, { id: 'care', from: z.enter, to: z.decided },
    { id: 'bed', from: z.decided, to: z.left }, { id: 'ward', from: z.left, to: CLOSES },
  ] as const
}

/** The free part of the screen, away from the words and the controls. */
export type Screen = 'wide' | 'upright' | 'low'
export const screenOf = (w: number, h: number): Screen => h <= 510 && w > h ? 'low' : w / h < .95 || w <= 720 ? 'upright' : 'wide'
export function roomFor(stop: NightStop, w: number, h: number, hidden: boolean, card = false): Room {
  const screen = screenOf(w, h)
  if (hidden) return { x: .5, y: .5, w: .97, h: .94 }
  if (screen === 'upright') {
    // Somebody was tapped: a card comes up from below and the picture moves into what is left.
    if (card) return h < 700 ? { x: .5, y: .4, w: .98, h: .27 } : { x: .5, y: .425, w: .98, h: .4 }
    if (stop === 'hospital') return h < 700 ? { x: .5, y: .575, w: .98, h: .5 } : { x: .5, y: .555, w: .98, h: .56 }
    if (stop === 'rooms') return { x: .5, y: h < 700 ? .56 : .54, w: .98, h: .5 }
    return h < 700 ? { x: .5, y: .535, w: .98, h: .4 } : { x: .5, y: .525, w: .98, h: .47 }
  }
  if (screen === 'low') {
    if (stop === 'hospital') return { x: .645, y: .475, w: .6, h: .79 }
    if (stop === 'rooms') return { x: .645, y: .525, w: .6, h: .7 }
    // Zhou's name above the ward needs to clear the header on a short phone.
    if (stop === 'morning' || stop === 'change') return { x: .645, y: .47, w: .6, h: Math.max(.5, Math.min(.66, 1 - 145 / h)) }
    return { x: .645, y: .455, w: .6, h: .66 }
  }
  // The night line stands on the left, under the words, so the building gets the full height.
  return { x: .655, y: .48, w: .65, h: .8 }
}
const mix = (a: number, b: number, k: number) => a + (b - a) * k
const soft = (a: number, b: number, x: number) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k) }
/** What to look at. `hero` is where Zhou is; on an upright phone the picture stays closer to him. */
export function shotFor(stop: NightStop, minute: number, hero: { x: number; y: number }, screen: Screen, tapped: { x: number; y: number } | null = null, change: Change = 'none'): Shot {
  const p = shareOf(stop, minute, change), upright = screen === 'upright', whole = screen === 'wide' ? { y: 8.3, h: 26 } : screen === 'low' ? { y: 9.1, h: 20.6 } : { y: 8.6, h: 21 }
  if (upright && tapped) return { x: Math.max(-9.4, Math.min(8.6, tapped.x)), y: tapped.y + 1.5, w: 7, h: 4.4, yaw: .04, pitch: .14 }
  switch (stop) {
    case 'hospital': return { x: upright ? 0 : -.4, y: upright ? 7.8 : 8.3, w: upright ? 24.9 : 26, h: 26, yaw: -.13, pitch: .085 }
    case 'triage': {
      if (screen !== 'wide') return upright ? { x: -8.6, y: 1.8, w: 8.2, h: 5.6, yaw: .06, pitch: .15 } : { x: -8, y: 1.8, w: 9, h: 5.4, yaw: .06, pitch: .14 }
      // First the chairs, then far enough back to see who has gone in as well as who is still sitting.
      const out = change === 'none' ? soft(.5, .8, p) : 0
      return { x: mix(-5.5, -2.5, out), y: 1.8, w: mix(15.2, 20.4, out), h: 5.4, yaw: .06, pitch: .14 }
    }
    // Keep the laboratory bench and the far bay at both ends of the sample's route.
    case 'exam': return upright ? { x: .15, y: 1.9, w: 19.6, h: 12.6, yaw: 0, pitch: .12 } : { x: 0, y: 1.9, w: 26, h: 13, yaw: -.05, pitch: .11 }
    case 'board': {
      const out = soft(.1, .34, p)
      return { x: mix(hero.x + (upright ? 0 : .4), 0, out), y: mix(1.6, whole.y, out), w: mix(upright ? 6 : 9.5, 25, out), h: mix(4.6, whole.h, out), yaw: mix(.05, -.07, out), pitch: mix(.16, .09, out) }
    }
    case 'morning': case 'change': return { x: 0, ...whole, w: 25, yaw: -.07, pitch: .09 }
    case 'rooms': return { x: 0, y: 8.1, w: 25.2, h: 26, yaw: .06, pitch: .09 }
  }
}
export { clock }
