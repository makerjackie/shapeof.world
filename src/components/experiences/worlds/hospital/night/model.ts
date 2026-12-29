/** One night in a scaled-down hospital: 6 emergency bays, 12 ward beds, and everyone in it drawn on screen.
 * All times are minutes after 18:00. The people, their needs and their timings are invented (see SOURCE.md).
 * What each change does to the night is not written anywhere: it is worked out here, minute by minute. */
export const OPENS = 0, CLOSES = 20 * 60
export const BAYS = 6, BEDS = 12, SEATS = 12
export const DESK = 6, TURNOVER = 10, HANDOVER = 15, CLEANING = 40

export const changes = ['none', 'bay', 'early', 'bed', 'fifo'] as const
export type Change = typeof changes[number]

type Case = {
  at: number
  level: 1 | 2 | 3 | 4
  /** From entering a bay until tests are ordered, waiting for results, and from results to a decision. */
  see: number; tests: number; decide: number
  admit?: boolean
  scan?: boolean
}
const visit = (at: number, level: Case['level'], see: number, tests: number, decide: number, rest: Partial<Case> = {}): Case =>
  ({ at, level, see, tests, decide, ...rest })
const bed = { admit: true }

/** The man in the red coat. */
export const ZHOU = 12
/** Everybody who comes to the door between late afternoon and two the next day, in order. */
export const cases: readonly Case[] = [
  visit(-115, 3, 20, 80, 30, bed), visit(-62, 3, 20, 75, 25), visit(-48, 3, 20, 80, 25), visit(-31, 4, 15, 50, 20),
  visit(-14, 3, 20, 75, 25), visit(3, 3, 20, 80, 20), visit(17, 3, 20, 75, 25), visit(28, 4, 15, 45, 15), visit(37, 3, 20, 75, 25),
  visit(49, 3, 20, 70, 25), visit(58, 3, 20, 80, 25), visit(67, 4, 15, 50, 15), visit(80, 3, 25, 85, 30, { admit: true, scan: true }),
  visit(94, 4, 15, 45, 15), visit(106, 2, 15, 75, 30, { scan: true }), visit(131, 3, 20, 75, 25), visit(149, 3, 20, 70, 20),
  visit(176, 4, 15, 40, 15), visit(207, 3, 20, 80, 30, bed), visit(243, 4, 15, 45, 15),
  visit(284, 3, 20, 75, 25), visit(337, 3, 20, 80, 30, bed), visit(395, 2, 15, 80, 30, bed), visit(458, 4, 15, 45, 15),
  visit(541, 3, 20, 80, 30, bed), visit(617, 3, 20, 75, 25), visit(694, 4, 15, 45, 15),
  visit(748, 3, 20, 75, 25, { scan: true }), visit(786, 4, 15, 45, 15), visit(812, 3, 20, 70, 20), visit(841, 4, 15, 40, 15),
  visit(867, 3, 20, 75, 25), visit(894, 4, 15, 45, 15), visit(926, 3, 20, 80, 25), visit(957, 4, 15, 40, 15),
  visit(992, 3, 20, 70, 20), visit(1031, 4, 15, 45, 15), visit(1074, 3, 20, 75, 25), visit(1126, 4, 15, 40, 15),
]
/** Ward bed → the minute its patient goes home. The others stay past the end of the story. */
export const leaving: Readonly<Record<number, number>> = { 8: 975, 2: 1000, 10: 1045, 5: 1090, 0: 1140 }
/** The one ward bed that is empty when the evening begins. */
export const EMPTY = 4

export type Path = {
  id: number
  level: Case['level']
  admit: boolean
  arrive: number
  /** Leaves the triage desk and sits down. */
  sit: number
  seat: number
  bay: number
  enter: number
  scan: readonly [number, number] | null
  /** The doctor decides: home, or a bed upstairs. */
  decided: number
  /** Leaves the bay. */
  left: number
  ward: number
}
export type Night = {
  change: Change
  paths: Path[]
  /** Each ward patient who was there at the start: the bed, and when they go home. */
  residents: { id: number; ward: number; until: number }[]
}
const never = Infinity

export function runNight(change: Change = 'none'): Night {
  const bays = Array(BAYS + (change === 'bay' ? 1 : 0)).fill(OPENS - 200)
  const wards = Array.from({ length: BEDS + (change === 'bed' ? 1 : 0) }, (_, i) =>
    i === EMPTY || i === BEDS ? OPENS - 200 : (leaving[i] ?? never) + CLEANING)
  const paths: Path[] = cases.map((c, id) => ({
    id, level: c.level, admit: !!c.admit, arrive: c.at, sit: c.at + DESK, seat: -1,
    bay: -1, enter: never, scan: null, decided: never, left: never, ward: -1,
  }))
  const waiting: Path[] = [], upstairs: Path[] = []
  let scanner = -200
  for (let now = cases[0].at; now <= CLOSES; now++) {
    for (const p of paths) {
      if (p.sit === now) {
        const taken = new Set(waiting.map(w => w.seat))
        p.seat = 0
        while (taken.has(p.seat)) p.seat++
        waiting.push(p)
      }
      if (p.decided === now) {
        if (p.admit) upstairs.push(p)
        else { p.left = now; bays[p.bay] = now + TURNOVER }
      }
    }
    // Upstairs: the first bed made ready goes to whoever has been waiting longest for one.
    for (let w = 0; w < wards.length && upstairs.length; w++) if (wards[w] <= now) {
      const p = upstairs.shift()!
      p.ward = w; p.left = now + HANDOVER; wards[w] = never
      bays[p.bay] = p.left + TURNOVER
    }
    // Downstairs: a free bay goes to the most urgent person, then to the one who came first.
    waiting.sort((a, b) => (change === 'fifo' ? 0 : a.level - b.level) || a.arrive - b.arrive)
    for (let b = 0; b < bays.length && waiting.length; b++) if (bays[b] <= now) {
      const p = waiting.shift()!, c = cases[p.id]
      p.bay = b; p.enter = now; bays[b] = never
      const ordered = change === 'early' ? p.sit : now + c.see
      const results = Math.max(now + c.see, ordered + c.tests)
      p.decided = results + c.decide
      if (c.scan) {
        const start = Math.max(now + c.see + 5, scanner)
        if (start + 25 < p.decided) { p.scan = [start, start + 25]; scanner = start + 28 }
      }
    }
  }
  const residents = Array.from({ length: BEDS }, (_, ward) => ({ id: 100 + ward, ward, until: leaving[ward] ?? never }))
    .filter(r => r.ward !== EMPTY)
  return { change, paths, residents }
}

export type Spot =
  | { at: 'away' } | { at: 'desk' } | { at: 'seat'; n: number } | { at: 'bay'; n: number } | { at: 'scan' } | { at: 'ward'; n: number }
const away: Spot = { at: 'away' }
export function spotOf(p: Path, now: number): Spot {
  if (now < p.arrive) return away
  if (now < p.sit) return { at: 'desk' }
  if (now < p.enter) return { at: 'seat', n: p.seat }
  if (p.scan && now >= p.scan[0] && now < p.scan[1]) return { at: 'scan' }
  if (now < p.left) return { at: 'bay', n: p.bay }
  return p.ward >= 0 ? { at: 'ward', n: p.ward } : away
}
/** Seen, told to stay, and still lying in an emergency bay. */
export const boarding = (p: Path, now: number) => p.admit && now >= p.decided && now < p.left
export const queueing = (p: Path, now: number) => now >= p.sit && now < p.enter

export function count(night: Night, now: number) {
  let queue = 0, stuck = 0, busy = 0
  for (const p of night.paths) {
    if (queueing(p, now)) queue++
    if (boarding(p, now)) stuck++
    if (now >= p.enter && now < p.left) busy++
  }
  return { queue, stuck, busy }
}

/** The first level-2 patient to come after Zhou: chest pain, later than most, and in before them. */
export const URGENT = 14

/** The numbers the story quotes, all in minutes unless they count people. */
export function sum(night: Night) {
  const z = night.paths[ZHOU]
  const seen = night.paths.filter(p => p.enter <= CLOSES)
  let sat = 0, held = 0, peak = 0
  for (let m = OPENS; m < CLOSES; m++) {
    const c = count(night, m)
    sat += c.queue; held += c.stuck; peak = Math.max(peak, c.queue)
  }
  const urgent = night.paths.filter(p => p.level === 2)
  return {
    toBay: z.enter - z.arrive, care: z.decided - z.enter, toBed: z.left - z.decided, whole: z.left - z.arrive,
    enter: z.enter, decided: z.decided, up: z.left,
    seen: seen.length, chairHours: sat / 60, heldHours: held / 60, peak,
    /** Counted from the chair, like every other wait on the picture. */
    urgentWait: Math.max(...urgent.map(p => p.enter - p.sit)),
  }
}

export function clock(minute: number) {
  const m = ((Math.round(minute) + 18 * 60) % 1440 + 1440) % 1440
  return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0')
}
