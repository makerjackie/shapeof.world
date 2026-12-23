/**
 * Which moment of the real eclipse each second of the show is spent on. Hours of slow
 * nibbling pass quickly; the seconds when the light goes out run at their true speed.
 */
import type { Contacts } from './besselian'

export type Knot = { time: number; /** Seconds on screen until the next knot. */ takes: number }
export type Story = { seconds: number; timeAt: (at: number) => number; progressOf: (time: number) => number; paceAt: (at: number) => number }

export function storyOf(knots: readonly Knot[]): Story {
  const starts: number[] = []
  let seconds = 0
  for (const k of knots) { starts.push(seconds); seconds += k.takes }
  seconds = starts[starts.length - 1]
  const piece = (s: number) => { let i = knots.length - 2; while (i > 0 && s < starts[i]) i--; return i }
  return {
    seconds,
    timeAt(at) { const s = Math.min(Math.max(at, 0), 1) * seconds, i = piece(s); return knots[i].time + (knots[i + 1].time - knots[i].time) * (s - starts[i]) / knots[i].takes },
    progressOf(time) {
      let i = knots.length - 2
      while (i > 0 && time < knots[i].time) i--
      const share = (time - knots[i].time) / (knots[i + 1].time - knots[i].time)
      return Math.min(1, Math.max(0, (starts[i] + share * knots[i].takes) / seconds))
    },
    /** Real seconds that pass in one second on screen. */
    paceAt(at) { const i = piece(Math.min(Math.max(at, 0), 1) * seconds); return (knots[i + 1].time - knots[i].time) / 1000 / knots[i].takes },
  }
}

/** One place's whole eclipse, from the first bite to the last. */
export function solarStory(c: Contacts): Story {
  if (c.inStart === null || c.inEnd === null) return storyOf([{ time: c.first, takes: 13 }, { time: c.most, takes: 13 }, { time: c.last, takes: 0 }])
  const a = c.inStart, b = c.inEnd, s = 1000, long = b - a
  // A very short totality is shown in real time from end to end.
  const middle = long < 34 * s ? [{ time: a - 5 * s, takes: long / s + 12 }] : [{ time: a - 5 * s, takes: 12 }, { time: a + 7 * s, takes: Math.min(22, (long - 14 * s) / s) }, { time: b - 7 * s, takes: 14 }]
  return storyOf([
    { time: c.first, takes: 9 }, { time: a - 300 * s, takes: 9 }, { time: a - 32 * s, takes: 9 },
    ...middle,
    { time: b + 7 * s, takes: 6 }, { time: b + 60 * s, takes: 8 }, { time: c.last, takes: 0 },
  ])
}

/** The eclipse of the Moon of 31 December 2028: NASA's times, turned from TD into UT. */
export const lunar2028 = (() => {
  const most = Date.parse('2028-12-31T16:52:03Z'), minute = 60_000
  return { most, partial: [most - 104.5 * minute, most + 104.5 * minute] as const, total: [most - 35.5 * minute, most + 35.5 * minute] as const }
})()
export const lunarStory = (() => {
  const { most, partial, total } = lunar2028, m = 60_000
  return storyOf([
    { time: partial[0] - 6 * m, takes: 9 }, { time: total[0] - 5 * m, takes: 9 }, { time: total[0] + 3 * m, takes: 9 }, { time: most, takes: 9 },
    { time: total[1] - 3 * m, takes: 9 }, { time: total[1] + 5 * m, takes: 9 }, { time: partial[1] + 6 * m, takes: 0 },
  ])
})()
