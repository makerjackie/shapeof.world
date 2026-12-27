import { LAB } from './lab/path'
import type { Lane } from './model'

export const waits = ['line', 'review'] as const
export type Wait = typeof waits[number]
export type PickedWait = Wait | 'demo' | ''

// Seconds from the fictional 08:30 departure. The arrival period starts at
// 08:00. A17 joins at a fixed time, so we can compare the same case twice.
const departure = 30 * 60
const delivery = 180
const reception = 30
export const handoff = delivery - reception
const processing = 360
const cadence = 300
const checking = 60
const sending = 30
const span = (start: number, seconds: number) => ({ start, seconds, end: start + seconds })

/** Sample the existing single, FIFO intake line at a fixed time. Later arrivals
 * cannot change when A17 could enter. Its hypothetical insertion doesn't change
 * the original cohort's size, means or peaks, which are reported separately.
 * One dispatch interval is NOT the time to obtain an individual result. */
export function buildClock(lane: Lane) {
  const atLab = (departure + delivery) / 60
  let free = atLab
  for (const v of lane.visits) {
    if (v.ready > atLab) break
    free = Math.max(free, v.end)
  }
  const transit = span(0, delivery)
  const line = span(transit.end, Math.round((free - atLab) * 60))
  const process = span(line.end, processing)
  // In this example a new review group starts on each five-minute tick.
  // A result ready exactly at the tick is eligible immediately.
  const reviewAt = Math.ceil((departure + process.end) / cadence) * cadence - departure
  const review = span(process.end, reviewAt - process.end)
  const check = span(review.end, checking)
  const send = span(check.end, sending)
  return {
    transit, line, process, review, check, send, total: send.end,
    interval: Math.round(3600 / lane.capacity),
  }
}
export type CaseClock = ReturnType<typeof buildClock>

export function longestWait(clock: CaseClock) {
  const max = Math.max(clock.line.seconds, clock.review.seconds)
  return waits.filter(key => max > 0 && clock[key].seconds === max)
}

export function chosenWait(clock: CaseClock, pick: PickedWait) {
  return pick === 'demo' ? longestWait(clock)[0] ?? '' : pick
}

export function locationOf(clock: CaseClock, pick: PickedWait) {
  const wait = chosenWait(clock, pick)
  return wait ? clock[wait].start / clock.total : 1
}

const two = (n: number) => String(n).padStart(2, '0')
export const minuteSecond = (seconds: number) => Math.floor(seconds / 60) + ':' + two(seconds % 60)
export function wallClock(elapsed: number) {
  const t = departure + elapsed
  return two(8 + Math.floor(t / 3600)) + ':' + two(Math.floor(t / 60) % 60) + ':' + two(t % 60)
}

/** Project the scrubber into the existing 3D story. During both waits the clock
 * moves but the tagged tube stays put. Only the record travels to the clinic. */
export function caseFrame(clock: CaseClock, position: number, receipt: number) {
  const t = Math.min(clock.total, Math.max(0, Math.round(position * clock.total)))
  const scene = (phase: 'transit' | 'line' | 'process' | 'review' | 'check' | 'send' | 'visible',
    step: 'fork' | 'lab' | 'report', p: number, ahead = 0) => ({ t, phase, step, p, ahead })
  const { transit, line, process, review, check, send } = clock
  if (t < transit.end) {
    // The final 30 seconds include handoff and receipt at the reader.
    return t < handoff ? scene('transit', 'fork', t / handoff)
      : scene('transit', 'lab', (t - handoff) / reception * LAB.depart)
  }
  if (t < line.end) {
    // Exclude the slot already in use. Each other sealed tube is one waiting order ahead.
    const ahead = Math.max(0, Math.ceil((line.end - t) / clock.interval) - 1)
    return scene('line', 'lab', LAB.depart, ahead)
  }
  if (t < process.end) return scene('process', 'lab',
    LAB.depart + (LAB.parked - LAB.depart) * (t - process.start) / process.seconds)
  if (t < review.end) return scene('review', 'lab', LAB.parked)
  if (t < check.end) return scene('check', 'lab',
    LAB.parked + (LAB.checked - LAB.parked) * (t - check.start) / check.seconds)
  if (t < send.end) return scene('send', 'report', receipt * (t - send.start) / send.seconds)
  return scene('visible', 'report', receipt)
}
