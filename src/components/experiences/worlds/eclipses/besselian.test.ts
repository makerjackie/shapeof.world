import { describe, expect, it } from 'vitest'
import { ECLIPSES, contactsAt, coveredShare, runAt, shadowAt, trackOf, viewFrom, type EclipseId } from './besselian'
import { ECLIPSE_LIST, PLACES } from './places'
import { moonShade, sunGoesAt, sunGone } from './ephemeris'
import { lunar2028, lunarStory, solarStory, storyOf } from './story'

const minute = 60_000

/** https://eclipse.gsfc.nasa.gov/SEpath/SEpath2001/SE2027Aug02Tpath.html */
const NASA_2027 = [
  { at: '08:46', lat: 35 + 39.6 / 60, lon: -(6 + 43.3 / 60), altitude: 37, azimuth: 94, width: 236, lasts: 288.3 },
  { at: '09:20', lat: 33 + 37.1 / 60, lon: 15 + 4.8 / 60, altitude: null, azimuth: null, width: 250, lasts: 356.8 },
  { at: '10:06', lat: 25 + 38.3 / 60, lon: 32 + 58.8 / 60, altitude: 82, azimuth: null, width: 258, lasts: 382.7 },
  { at: '11:00', lat: 11 + 51.1 / 60, lon: 49 + 46.1 / 60, altitude: null, azimuth: null, width: 257, lasts: 334 },
  { at: '11:40', lat: -(3 + 54.4 / 60), lon: 70 + 51.6 / 60, altitude: null, azimuth: null, width: 233, lasts: 241.1 },
]

describe('the shadow of 2 August 2027', () => {
  it.each(NASA_2027)('runs along NASA’s central line at $at', row => {
    const run = runAt(ECLIPSES['2027'], Date.parse(`2027-08-02T${row.at}:00Z`))!
    expect(Math.abs(run.lat - row.lat)).toBeLessThan(0.03)
    expect(Math.abs(run.lon - row.lon)).toBeLessThan(0.05)
    expect(Math.abs(run.width - row.width)).toBeLessThan(1.5)
    expect(Math.abs(run.lasts - row.lasts)).toBeLessThan(1)
    if (row.altitude) expect(Math.abs(run.altitude - row.altitude)).toBeLessThan(1)
    if (row.azimuth) expect(Math.abs(run.azimuth - row.azimuth)).toBeLessThan(1)
  })

  it('covers Tarifa for four and a half minutes and Luxor for over six', () => {
    const tarifa = contactsAt(ECLIPSES['2027'], 36.013, -5.606)!, luxor = contactsAt(ECLIPSES['2027'], 25.687, 32.64)!
    expect((tarifa.inEnd! - tarifa.inStart!) / 1000).toBeGreaterThan(270)
    expect((tarifa.inEnd! - tarifa.inStart!) / 1000).toBeLessThan(290)
    expect((luxor.inEnd! - luxor.inStart!) / 1000).toBeGreaterThan(370)
    expect(new Date(tarifa.inStart!).toISOString().slice(0, 16)).toBe('2027-08-02T08:45')
  })

  it('leaves Madrid and Cairo partial and Beijing untouched', () => {
    for (const [lat, lon] of [[40.417, -3.704], [30.044, 31.236]] as const) { const c = contactsAt(ECLIPSES['2027'], lat, lon)!; expect(c.inStart).toBeNull(); expect(c.best.covered).toBeGreaterThan(0.8) }
    expect(contactsAt(ECLIPSES['2027'], 39.904, 116.407)).toBeNull()
  })
})

describe('the other eclipses', () => {
  // Greatest eclipse on NASA's pages: time, magnitude, width in km, height of the Sun.
  it.each([['2024', '2024-04-08T18:17:18.3Z', 1.0566, 197.5, 69.8], ['2026', '2026-08-12T17:45:53.8Z', 1.0386, 294, 25.8], ['2027', '2027-08-02T10:06:37.7Z', 1.079, 257.7, 81.7]] as const)('%s peaks when and as NASA says', (id, iso, magnitude, width, altitude) => {
    const e = ECLIPSES[id], most = Date.parse(iso), off = (t: number) => { const s = shadowAt(e, t); return Math.hypot(s.x, s.y) }
    expect(off(most)).toBeLessThan(off(most - 5000)); expect(off(most)).toBeLessThan(off(most + 5000))
    const run = runAt(e, most)!, view = viewFrom(shadowAt(e, most), run.lat, run.lon)
    expect(Math.abs(view.magnitude - magnitude)).toBeLessThan(0.0002)
    expect(Math.abs(run.width - width)).toBeLessThan(0.5)
    expect(Math.abs(run.altitude - altitude)).toBeLessThan(0.2)
  })

  // Greatest duration on each eclipse's NASA page, seconds.
  it.each([['2009', 399.5], ['2024', 268.2], ['2026', 138.2], ['2027', 383.2], ['2028', 309.9], ['2030', 320.8], ['2035', 174.4]] as const)('%s lasts as long as NASA says', (id, seconds) => {
    const e = ECLIPSES[id as EclipseId], [from, to] = trackOf(e)
    let longest = 0
    for (let t = from; t < to; t += minute) longest = Math.max(longest, runAt(e, t)?.lasts ?? 0)
    if (e.kind === 'total') expect(Math.abs(longest - seconds)).toBeLessThan(2)
    // A ring lasts longest away from the middle; NASA lists the one at greatest eclipse.
    else expect(Math.abs((runAt(e, Date.parse('2030-06-01T06:27:56Z'))?.lasts ?? 0) - seconds)).toBeLessThan(2)
  })

  it('opens every eclipse at a place that sees it', () => {
    for (const { id } of ECLIPSE_LIST) expect(contactsAt(ECLIPSES[id], PLACES[id][0].lat, PLACES[id][0].lon)?.inStart, id).not.toBeNull()
  })

  it('knows how much of one disc hides behind another', () => {
    expect(coveredShare(3, 1)).toBe(0)
    expect(coveredShare(0, 1.05)).toBe(1)
    expect(coveredShare(0, 0.9)).toBeCloseTo(0.81, 6)
    expect(coveredShare(1, 1)).toBeCloseTo(0.391, 3)
  })
})

describe('the show', () => {
  const c = contactsAt(ECLIPSES['2027'], 36.013, -5.606)!, story = solarStory(c)

  it('never runs backwards and lands where the slider points', () => {
    let last = -Infinity
    for (let i = 0; i <= 200; i++) { const t = story.timeAt(i / 200); expect(t).toBeGreaterThan(last); expect(story.progressOf(t)).toBeCloseTo(i / 200, 6); last = t }
    expect(story.timeAt(0)).toBe(c.first)
    expect(story.timeAt(1)).toBeCloseTo(c.last, 0)
  })

  it('plays both diamond rings at their true speed', () => {
    expect(story.paceAt(story.progressOf(c.inStart!))).toBeCloseTo(1, 5)
    expect(story.paceAt(story.progressOf(c.inEnd!))).toBeCloseTo(1, 5)
  })

  it('holds for places that see only a bite, and for the shortest darkness', () => {
    const partial = solarStory(contactsAt(ECLIPSES['2027'], 40.417, -3.704)!)
    expect(partial.timeAt(0.5)).toBeGreaterThan(partial.timeAt(0.4))
    const s = storyOf([{ time: 0, takes: 2 }, { time: 10, takes: 0 }])
    expect(s.timeAt(0.5)).toBe(5)
  })

  it('keeps NASA’s times for the red Moon of 31 December 2028', () => {
    expect((lunar2028.total[1] - lunar2028.total[0]) / minute).toBe(71)
    expect((lunar2028.partial[1] - lunar2028.partial[0]) / minute).toBe(209)
    expect(lunarStory.timeAt(lunarStory.progressOf(lunar2028.most))).toBeCloseTo(lunar2028.most, -1)
    // From the middle of the Moon the Sun goes after the first bite and before the whole Moon is red.
    const gone = sunGoesAt(lunar2028.partial[0], lunar2028.most)
    expect(gone).toBeGreaterThan(lunar2028.partial[0]); expect(gone).toBeLessThan(lunar2028.total[0])
    expect(moonShade(lunar2028.most)).toEqual({ dark: 1, hidden: 1 }); expect(moonShade(lunar2028.partial[0] - minute).dark).toBe(0)
    expect(moonShade(lunar2028.total[0] - minute).dark).toBeLessThan(1); expect(moonShade(lunar2028.total[0] + minute).dark).toBe(1)
    expect(sunGone(lunar2028.most)).toBe(true); expect(sunGone(lunar2028.partial[1])).toBe(false)
  })

  it('sees the Sun up and fully covered from Tarifa at mid eclipse', () => {
    const v = viewFrom(shadowAt(ECLIPSES['2027'], c.most), 36.013, -5.606)
    expect(v.covered).toBe(1)
    expect(v.altitude).toBeCloseTo(38.1, 0)
  })
})
