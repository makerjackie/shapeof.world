/** The half hour a crystal spends falling: the weather it meets, minute by minute, and what that weather makes of it. */
import { Crystal, ringStart } from './grow'
import { air, tall } from './weather'

/** Minutes from the first speck of ice to the ground. */
export const LIFE = 30
/** Cells from the middle to a tip at the end of a fast life; one cell stands for about 6 thousandths of a millimetre. */
export const SPAN = 360, MICRONS = 6
export type Weather = { temp: number; wet: number }
/** One weather for each minute; the last one lasts. */
export type Sky = Weather[]

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a: number, b: number, t: number) => a + (b - a) * t, ease = (t: number) => t * t * (3 - 2 * t)

/** The weather at a moment. It turns to the new value during the first third of each minute. */
export function weatherAt(sky: Sky, age: number): Weather {
  const m = clamp(Math.floor(age), 0, LIFE - 1), now = sky[Math.min(m, sky.length - 1)], was = sky[Math.min(Math.max(0, m - 1), sky.length - 1)], f = ease(clamp((age - m) / 0.35))
  return { temp: mix(was.temp, now.temp, f), wet: mix(was.wet, now.wet, f) }
}

/* Two letters a minute: half degrees from 0 to -31, and how wet in sixtieths. Short enough for a link, and enough to grow the same crystal again. */
const LETTERS = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ-_', TOP = 60
export const SKY_CODE = /^(?:[0-9a-zA-Z_-]{2}){1,30}$/
export const settle = ({ temp, wet }: Weather): Weather => ({ temp: -Math.round(clamp(-temp, 0, 31) * 2) / 2, wet: Math.round(clamp(wet) * TOP) / TOP })
export const encodeSky = (sky: Sky) => sky.slice(0, LIFE).map(w => LETTERS[Math.round(clamp(-w.temp, 0, 31) * 2)] + LETTERS[Math.round(clamp(w.wet) * TOP)]).join('')
export function decodeSky(code: string): Sky {
  const out: Sky = []; for (let k = 0; k + 1 < code.length; k += 2) out.push({ temp: -LETTERS.indexOf(code[k]) / 2, wet: Math.min(1, LETTERS.indexOf(code[k + 1]) / TOP) }); return out
}

export function dice(seed: number) { let s = seed >>> 0 || 1; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }

/** A made-up fall through a cloud. `around` is the temperature it stays near. */
export function chance(seed: number, around = -15, swing = 2.4): Sky {
  const roll = dice(seed), out: Sky = []; let temp = around + (roll() - 0.5) * swing, wet = 0.2 + roll() * 0.5, to = temp, dry = wet
  for (let k = 0; k < LIFE; k++) {
    if (k % 3 === 0 || roll() < 0.2) { to = around + (roll() - 0.5) * 2 * swing; dry = clamp(roll() ** 0.8 * 1.05) }
    temp += (to - temp) * 0.7; wet += (dry - wet) * 0.75; out.push(settle({ temp, wet }))
  }
  return out
}

/** What the rule of flat crystals leaves out, for each moment: the length along the axis and the small columns that form on the tips. All in cells. */
export type Build = {
  /** Half the length of the column in the middle; 0 when it is just a plate. */
  long: number
  /** Its width from the middle to a corner. */
  stout: number
  /** Half the length of the columns standing on the six tips, and where they stand. */
  posts: number
  postAt: number
  /** Thickness of the ice plate. */
  thick: number
  tip: number
}

/** Follows one piece of a crystal through its life. The same sky always gives the same crystal. */
export class Life {
  readonly crystal: Crystal
  age = 0
  /** One entry for every tenth of a minute. */
  readonly builds: Build[] = []
  private ticks = 0
  private due = 0
  private now: Build = { long: 0, stout: 2, posts: 0, postAt: 0, thick: 2.4, tip: 2 }
  constructor(public sky: Sky, readonly radius = SPAN) { this.crystal = new Crystal(radius, Math.max(40, Math.round(radius / 5))); this.builds.push({ ...this.now }) }
  /** One second of the crystal's life. */
  tick() {
    if (this.age >= LIFE) return
    const size = this.radius / SPAN, w = weatherAt(this.sky, this.age), a = air(w.temp, w.wet), c = tall(w.temp), b = this.now, crystal = this.crystal, wet = 0.25 + 0.75 * w.wet; this.ticks++
    const age = this.ticks / 60; this.age = age
    if (c > 0.02 && crystal.tip < 34 * size) {
      // Growing upward: the column gets long fast and wide slowly, and stays a clean six-sided prism.
      b.long += (c * wet * 7.2) / 60; b.stout = Math.max(b.stout, crystal.tip) + (c * (1.1 - 0.45 * w.wet) * 0.75) / 60
      const ring = Math.floor(b.stout * size); if (ring > crystal.tip) for (let k = ringStart(crystal.tip + 1); k < ringStart(ring + 1); k++) crystal.freeze(k, age, 1.15)
    } else if (c > 0.02) { b.posts += (c * wet * 2.6) / 60; b.postAt = Math.max(b.postAt, crystal.tip / size) }
    this.due += (a.pace / 60) * size * (1 - c) ** 1.5
    while (this.due >= 1) { this.due--; if (!crystal.full) crystal.step(a, age) }
    b.thick += ((0.12 + 0.3 * c) * wet) / 6 * 0.1 * 6; b.tip = crystal.tip / size
    if (this.ticks % 6 === 0) this.builds.push({ ...b })
  }
}
export function buildAt(builds: Build[], age: number): Build {
  const x = clamp(age, 0, LIFE) * 10, k = Math.min(Math.floor(x), builds.length - 1), a = builds[Math.max(0, k)], b = builds[Math.min(k + 1, builds.length - 1)], f = x - Math.floor(x)
  return { long: mix(a.long, b.long, f), stout: mix(a.stout, b.stout, f), posts: mix(a.posts, b.posts, f), postAt: b.postAt, thick: mix(a.thick, b.thick, f), tip: mix(a.tip, b.tip, f) }
}
