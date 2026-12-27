import { REST, timesAt } from './model'

/** The two closure groups in one reference cycle. Keep fractional milliseconds
 * in the clock and in shared links: rounding S1 down would reopen the valve. */
export const CYCLE = timesAt(REST)
export const LAST_MS = Math.floor(CYCLE.beat)
export const INTERVAL = Math.round(CYCLE.stop - CYCLE.shut)
export const SLOW_MO = 14
export const SOUNDS = ['s1', 's2'] as const
export type SoundId = typeof SOUNDS[number]
export const SOUNDMARKS = ['none', ...SOUNDS, 'both', 'demo'] as const
export type SoundMarks = typeof SOUNDMARKS[number]

export const SOUND = {
  s1: {
    at: CYCLE.shut, pin: 'mitral', call: '咚', title: '咚 · 入口合上',
    lead: '看左心室的入口，二尖瓣的两片瓣叶正在靠拢。',
    text: '心电图尖峰刚过，心室压力超过心房。二尖瓣和三尖瓣关闭，伴随第一声心音。',
    prompt: '看左室入口处的两片二尖瓣瓣叶。',
    result: 'R 峰后，二尖瓣和三尖瓣关闭。',
  },
  s2: {
    at: CYCLE.stop, pin: 'aortic', call: '哒', title: '哒 · 出口合上',
    lead: '看左心室的出口，主动脉瓣的三个小口袋正在合拢。',
    text: 'T 波峰后，心室压力低于动脉。主动脉瓣和肺动脉瓣关闭，伴随第二声心音。',
    prompt: '看左室出口处的三片主动脉瓣瓣叶。',
    result: 'T 波峰后，主动脉瓣和肺动脉瓣关闭。',
  },
} as const

/** A little lead-in exposes the open gate before the slow close. Stopping
 * exactly at the crossing prevents another knock on resume. */
export function soundWindow(id: SoundId): [number, number] {
  const end = SOUND[id].at
  return [end - 65, end]
}

export function addMark(marked: SoundMarks, id: SoundId): SoundMarks {
  if (marked === 'none' || marked === 'demo' || marked === id) return id
  return 'both'
}

export function valveSound(pin: string | null) {
  return pin === 'mitral' ? 's1' : pin === 'aortic' ? 's2' : null
}

/** A paused frame is a claim about a *specific* closure. Do not round, or
 * show a selected valve on a different frame from a malformed link. */
export function closureAt(ms: number): SoundId | null {
  return SOUNDS.find(id => Math.abs(SOUND[id].at - ms) < .0001) ?? null
}

/** A brief visual cue after an onset, independent of which valve is being
 * followed. This uses model time and never schedules another sound. */
export function onsetAt(ms: number): SoundId | null {
  return SOUNDS.find(id => ms >= SOUND[id].at && ms < SOUND[id].at + 55) ?? null
}

/** The range and visible labels have millisecond ticks. Locate the event
 * inside its displayed tick, so dragging to “209 ms” matches tapping S1. */
export function onTick(ms: number) {
  const near = closureAt(ms)
  if (near) return SOUND[near].at
  return ms === Math.round(CYCLE.shut) ? CYCLE.shut : ms
}
