/** Sound follows the same clocks as the spacecraft. No timeouts or wall-clock cue queue. */
import { CORRECTION, DOCK, DROGUE, ENTRY, JETTISON, LUNAR_START, LUNAR_STOP, MAINS, REEF, SM_DROP, SPLASH, TEI, UPRIGHT } from './arrival'
import { entryState, UNCOVER } from './reentry'
import type { ReturnHit } from './return-sound'
import { firstSplit, ignition, outerStop, release, ringDrop, secondBurn, secondCentreStop, secondSplit, secondStop, thirdBurn, thirdStop, thrustAt, towerDrop } from './ascent'
import type { Flight } from './lander'
import { clamp, ease, mix, read } from './math'
import { chapterAt, chapters, clockAt, LANDED, lunarBurn, recordings, rideSeconds, tliBurn, type ChapterId } from './mission'

/** Offsets and lengths in hardware.mp3, in seconds. Leave the short tails intact. */
export const hardware = {
  bolt: [0, 1.30], valve: [1.30, 0.50], latch: [1.80, 0.70], switch: [2.50, 0.25],
  contact: [2.75, 1.22], jet: [3.97, 0.57], puff: [4.54, 0.20],
  radio: [4.74, 0.66], close: [5.40, 0.56], light: [5.96, 1.62],
} as const
export type Cue = readonly [sound: keyof typeof hardware | ReturnHit, volume: number, rate?: number, pan?: number]
export type Voice = { id: 'launch' | 'landing'; at: number }
export type Mix = {
  scene: 'open' | 'ride' | 'apart' | 'fly'
  time: number
  cabin: number
  ascent: number
  engine: number
  rpm: number
  pressure?: number
  wind?: number
  ocean?: number
  voice?: Voice
  contact?: Flight['state']
  firing?: boolean
  steering?: number
  accelerated?: boolean
  joint?: number
}

/** Invert each chapter clock just once. The montage jumps over minutes of
 * flight between cuts, so testing only the real mission time can fire stale cues. */
function inChapter(id: ChapterId) {
  const i = chapters.findIndex(c => c.id === id)
  const start = chapters.slice(0, i).reduce((sum, c) => sum + c.seconds, 0)
  const table = chapters[i].clock.map(([screen, mission]) => [mission, screen])
  return { at: (seconds: number) => start + seconds, get: (mission: number) => start + read(table, mission) }
}
const pad = inChapter('pad'), climb = inChapter('climb'), stage = inChapter('stage'), orbit = inChapter('orbit')
const burn = inChapter('tli'), coast = inChapter('coast'), moon = inChapter('moon'), land = inChapter('land')

const lift = inChapter('lift'), meet = inChapter('meet'), home = inChapter('home'), entry = inChapter('entry')
export const launchEnd = pad.at(recordings.pad.from + recordings.pad.long)
export const lunarApproach = moon.at(0)
export const events: readonly (readonly [at: number, cue: Cue])[] = [
  [pad.at(0.16), ['radio', 0.20, 1.18]],
  [pad.get(ignition), ['light', 0.42]],
  [pad.get(release), ['bolt', 0.66, 0.84]],
  [climb.get(66.3), ['valve', 0.19, 0.53]],
  [stage.get(outerStop), ['switch', 0.35, 0.9]],
  [stage.get(firstSplit), ['bolt', 1, 0.69]],
  [stage.get(firstSplit) + 0.12, ['jet', 0.42, 0.48, -0.22]],
  [stage.get(secondBurn), ['valve', 0.63, 0.62]],
  [stage.get(ringDrop), ['bolt', 0.78, 1.01, 0.25]],
  [stage.get(towerDrop), ['jet', 0.66, 0.79, -0.28]],
  [stage.get(secondStop), ['valve', 0.48, 0.94]],
  [stage.get(secondSplit), ['bolt', 0.95, 0.82]],
  [stage.get(thirdBurn), ['valve', 0.58, 0.76]],
  [orbit.get(thirdStop), ['switch', 0.46, 0.84, -0.2]],
  [orbit.at(7.2), ['radio', 0.25, 0.94]],
  [orbit.at(12.8), ['switch', 0.23, 1.2, 0.2]],
  [burn.get(tliBurn.from), ['valve', 0.56, 0.72]],
  [burn.get(tliBurn.to), ['switch', 0.34]],
  // Adapter opens, the command module turns, docks and extracts Eagle.
  [burn.at(12.5), ['bolt', 0.75, 1.11]],
  [burn.at(13.55), ['jet', 0.31, 0.84, -0.3]],
  [burn.at(14.65), ['puff', 0.38, 0.8, 0.4]],
  [burn.at(18.1), ['jet', 0.26, 1, -0.3]],
  [burn.at(21.7), ['latch', 0.69, 0.74]],
  [burn.at(22.01), ['bolt', 0.38, 1.05]],
  [coast.at(1.5), ['close', 0.22]],
  [coast.at(7.1), ['puff', 0.24, 0.7, 0.24]],
  [coast.at(13.6), ['switch', 0.24, 0.86, -0.22]],
  // Lose the radio behind the Moon. It returns on the first Earthrise.
  [moon.at(7.35), ['close', 0.31]],
  [moon.get(lunarBurn.from), ['valve', 0.54, 0.6]],
  [moon.get(lunarBurn.to), ['switch', 0.29, 0.85]],
  [moon.at(17.28), ['radio', 0.38]],
  [moon.at(24), ['latch', 0.56, 1.06]],
  [moon.at(24.55), ['puff', 0.45, 0.72, 0.22]],
  [land.at(0.14), ['valve', 0.49, 0.81]],
  [land.at(8.2), ['switch', 0.30, 0.87]],
  [land.at(15.55), ['radio', 0.26, 1.18]],
  [land.get(LANDED), ['contact', 0.61]],
  [land.get(LANDED) + 0.7, ['switch', 0.26]],
  [land.at(61.3), ['close', 0.19]],
  // In vacuum the crew hears the vehicle through its structure, plus
  // headset clicks. There is no external exhaust or wind bed.
  [lift.at(.6), ['switch', .27]],
  [lift.get(LUNAR_START), ['bolt', .76, 1.08]],
  [lift.get(LUNAR_START) + .08, ['valve', .49, .92]],
  [meet.get(LUNAR_STOP), ['switch', .28, .87]],
  [meet.at(5.3), ['radio', .33, 1.03]],
  [meet.at(7.21), ['puff', .27, .75, .25]],
  [meet.get(DOCK) - .31, ['latch', .43, .91]],
  [meet.get(DOCK), ['contact', .85, .81]],
  [meet.get(DOCK) + .44, ['latch', .57, .86, -.15]],
  [meet.get(JETTISON), ['bolt', .67, 1.13]],
  [meet.get(JETTISON) + .33, ['valve', .29, .93, .24]],
  [home.get(TEI.from), ['valve', .62, .69]],
  [home.get(TEI.to), ['switch', .36]],
  [home.at(7.74), ['radio', .26]],
  [home.get(CORRECTION.from), ['puff', .48, .82, -.16]],
  [home.get(CORRECTION.to), ['puff', .38, .88, .17]],
  [home.at(16.4), ['switch', .32]],
  [home.get(SM_DROP), ['bolt', .77, .84]],
  [home.get(SM_DROP) + .18, ['latch', .65, .64, -.22]],
  [home.at(22.25), ['radio', .36]],
  [entry.get(ENTRY + 27), ['close', .23, 1.04]],
  [entry.get(ENTRY + 237), ['radio', .35, 1.05]],
  [entry.get(UNCOVER), ['bolt', .52, 1.28]],
  [entry.get(DROGUE), ['latch', .41, .75]],
  [entry.get(DROGUE) + .24, ['cloth', .64, 1.12, .12]],
  [entry.get(MAINS), ['valve', .35, .93]],
  [entry.get(MAINS) + .63, ['cloth', .71, 1.22, -.15]],
  [entry.get(MAINS + REEF), ['latch', .38, .8]],
  [entry.get(MAINS + REEF) + .21, ['cloth', .89, .78, .2]],
  [entry.at(24), ['radio', .26, .99]],
  [entry.get(SPLASH), ['water', .97]],
  [entry.get(SPLASH) + .208, ['contact', .48, .65]],
  [entry.get(SPLASH + 28), ['switch', .23]],
  [entry.get(SPLASH + 201), ['valve', .31, .71, .12]],
  [entry.get(UPRIGHT), ['radio', .24, .92]],
]

export function rideMix(ride: number, slow: boolean, tracking: boolean): Mix {
  const { chapter: { id }, seconds } = chapterAt(ride), get = clockAt(ride)
  const m: Mix = { scene: 'ride', time: ride * rideSeconds, cabin: 0.27, ascent: 0, engine: 0, rpm: 1 }
  // The roll call crosses the pad/climb cut. Let the original voice finish.
  const tape = id === 'land' ? recordings.land : recordings.pad
  const at = (id === 'land' ? seconds : m.time) - tape.from
  if (!slow && at >= 0 && at < tape.long) m.voice = { id: tape.clip, at }
  if (get < secondBurn) {
    const power = (thrustAt(get, 0) + 2 * thrustAt(get, 1) + 2 * thrustAt(get, 2)) / 5
    // The viewpoint moves from the pad to the pressure vessel during the climb.
    const air = ease(129, 46, get), buffeting = ease(42, 73, get) * ease(119, 83, get)
    m.ascent = power * air * ((tracking ? 0.93 : 0.8) + 0.14 * buffeting)
    m.engine = power * mix(0.20, 0.83, ease(15, 110, get))
    m.rpm = 0.84 + 0.12 * buffeting
  } else if (get < thirdBurn) {
    m.engine = 0.73 * ease(secondBurn, secondBurn + 0.42, get) * ease(secondStop + 0.2, secondStop, get)
    if (get >= secondCentreStop) m.engine *= 0.84
    m.rpm = 1.09
  } else if (get < thirdStop || (get >= tliBurn.from && get < tliBurn.to)) {
    m.engine = 0.57
    m.rpm = 1.21
  } else if (id === 'coast') {
    m.cabin = mix(0.29, 0.21, ease(0, 17, seconds))
  } else if (id === 'moon') {
    m.engine = get >= lunarBurn.from && get < lunarBurn.to ? 0.62 : 0
    m.cabin = seconds < 17 ? 0.19 : 0.29
    m.rpm = 0.92
  } else if (id === 'land') {
    m.engine = get < LANDED ? mix(0.61, 0.34, ease(0, 21, seconds)) : 0
    m.rpm = mix(1.08, 0.89, ease(7, 30, seconds))
    m.cabin = .27
  } else if (id === 'lift' || id === 'meet') {
    const active = ease(LUNAR_START, LUNAR_START + .24, get) * ease(LUNAR_STOP + .03, LUNAR_STOP - 7, get)
    m.engine = .58 * active
    m.rpm = .91 + active * .14
    m.cabin = .31 - active * .05
  } else if (id === 'home') {
    const active = ease(TEI.from, TEI.from + 3, get) * ease(TEI.to, TEI.to - 2.45, get)
    m.engine = .66 * active
    m.rpm = 1.03
    m.cabin = .28 - .05 * ease(6.1, 15.5, seconds)
  } else if (id === 'entry') {
    const e = entryState(get)
    const wet = ease(SPLASH - 1.2, SPLASH + .25, get)
    const end = ease(rideSeconds, rideSeconds - .59, m.time)
    m.cabin = (.28 - .12 * wet) * end
    m.pressure = ease(ENTRY + 19, ENTRY + 77, get) * ease(ENTRY + 446, ENTRY + 304, get) * (.27 + .59 * e.heat)
    m.wind = ease(ENTRY + 124, ENTRY + 351, get) * mix(.61, .21, ease(DROGUE - 26, MAINS + 12, get)) * (1 - wet)
    m.ocean = .59 * ease(308, 0, e.height * 1000) * end
  }
  return m
}

export const partSeconds = 46
export function partsMix(strip: number, count: number): Mix {
  const x = strip * count, phase = x - Math.floor(x)
  const moving = ease(0.4, 0.62, phase) * ease(1, 0.78, phase)
  return { scene: 'apart', time: strip * partSeconds, cabin: 0.21, ascent: 0, engine: 0.16 * moving, rpm: 0.92, joint: x }
}

export const contactLine = 45.4
export function pilotMix(f: Flight, flying: boolean, reply: number, firing: boolean, steering: number, accelerated = false): Mix | null {
  if (reply >= (f.state === 'crashed' ? 3 : 9.6)) return null
  const power = f.state === 'flying' && flying && f.fuel > 0 ? clamp(f.thrust / 0.55) : 0
  const m: Mix = {
    scene: 'fly', accelerated, time: f.time + Math.max(0, reply), cabin: 0.27, ascent: 0,
    engine: 0.82 * Math.sqrt(power), rpm: 0.76 + 0.37 * power, contact: f.state,
    firing: firing && power > 0, steering: power > 0 ? steering : 0,
  }
  if (f.state === 'down' && reply >= 0.5) m.voice = { id: 'landing', at: contactLine - recordings.land.from + reply - 0.5 }
  return m
}

/** A 3× demo may produce up to 36 physics ticks in one painted frame.
 * A real seek is always explicitly paused by the UI, even a small one. */
export const continuous = (before: Mix, next: Mix) => {
  const dt = next.time - before.time
  return before.scene === next.scene && dt >= 0 && dt <= (before.accelerated ? .31 : .11)
}

/** Return only cues crossed in this live step. Rewinding, switching modes
 * and dragging to a new time must never play the intervening events. */
export function cuesBetween(before: Mix | null, m: Mix, play: (cue: Cue) => void) {
  if (!before || !continuous(before, m)) return
  if (m.scene === 'ride') {
    for (const [at, cue] of events) if (before.time < at && at <= m.time) play(cue)
  } else if (m.scene === 'apart') {
    const joint = Math.floor(m.joint!)
    if (before.joint! < joint + 0.4 && m.joint! >= joint + 0.4) play(['latch', 0.43, 0.74 + joint * 0.08])
    if (before.joint! < joint + 0.96 && m.joint! >= joint + 0.96) play(['contact', 0.27, 0.94 + joint * 0.06])
  } else if (m.scene === 'fly' && before.contact === 'flying') {
    if (m.contact === 'down') play(['contact', 0.91])
    else if (m.contact === 'crashed') { play(['contact', 1, 0.58]); play(['bolt', 0.92, 0.75]) }
    else {
      if (m.firing && !before.firing) play(['valve', 0.37, 1.1])
      if (m.steering && m.steering !== before.steering) play(['puff', 0.36, 0.83, m.steering * 0.35])
    }
  }
}
