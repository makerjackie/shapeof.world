/** What happens when: how torn, how bright with new stars and how dusty the galaxies are at any time. */
import { END, type Dance } from './dance'

const smooth = (a: number, b: number, x: number) => { const k = Math.max(0, Math.min(1, (x - a) / (b - a))); return k * k * (3 - 2 * k) }
const bump = (x: number) => Math.exp(-x * x)

/** True when the two come close enough to pull each other apart. */
export const torn = (d: Dance) => d.passes[0].apart < 150
/** From discs to one round heap. */
export const meltAt = (d: Dance, t: number) => d.merged === null ? 0 : smooth((d.passes[1]?.time ?? d.merged) - 0.05, d.merged + 0.15, t)
/** New stars: more after each pass, a burst when the gas of both runs together, then hardly any. Drawn to follow simulations such as Cox & Loeb (2008), not computed here. */
export function youngAt(d: Dance, t: number) {
  if (!torn(d)) return 1
  const first = d.passes[0].time, end = d.merged ?? 99, last = d.merged === null ? 0 : 0.8 * bump((t - end) / 0.22)
  return (1 + 0.55 * smooth(first, first + 0.06, t) * Math.exp(-Math.max(0, t - first) / 0.6) + last) * (t > end ? Math.max(0.035, Math.exp(-(t - end) / 0.42)) : 1)
}
/** New stars use up the gas and blow the rest away: half is gone when the two become one, nearly all a billion years later. */
export const dustAt = (d: Dance, t: number) => d.merged === null ? 1 : (1 - 0.55 * meltAt(d, t)) * (t < d.merged ? 1 : Math.max(0.05, Math.exp(-(t - d.merged) / 0.4)))
/** 1 while a disc is still drawn as one piece. */
export const wholeAt = (d: Dance, t: number) => torn(d) ? 1 - smooth(d.passes[0].time - 0.03, d.passes[0].time + 0.012, t) : 1
/** 1 while the band overhead is the one we know. */
export const bandAt = (d: Dance, t: number) => torn(d) ? 1 - smooth(d.passes[0].time - 0.005, d.passes[0].time + 0.035, t) : 1

/** The slider gives most of its length to the time when much happens. Pairs of slider place and time. */
export function beats(d: Dance, end = END): [number, number][] {
  // A few seconds under tonight's sky, a few more while the seas dry up, then faster.
  const tonight: [number, number][] = [[0, 0], [0.05, 0.11], [0.14, 1.7]]
  const p = d.passes[0].time, last = (list: [number, number][]): [number, number][] => [...list.filter(b => b[1] < end - 0.25), [1, end]]
  if (!torn(d)) return last([...tonight, [0.8, Math.min(9.4, p)]])
  if (d.merged === null) return last([...tonight, [0.27, p - 0.5], [0.44, p - 0.06], [0.6, p + 0.1], [0.8, Math.min(9, p + 1)]])
  return last([...tonight, [0.24, p - 0.5], [0.39, p - 0.06], [0.54, p + 0.1], [0.70, Math.min(d.passes[1]?.time ?? d.merged, d.merged) - 0.12], [0.85, d.merged + 0.1]])
}
const across = (list: [number, number][], x: number, from: 0 | 1) => {
  // A curve through the beats without corners or overshoot.
  const to = 1 - from, n = list.length, k = Math.max(0, Math.min(n - 2, list.findIndex(q => q[from] > x) - 1)), i = x >= list[n - 1][from] ? n - 2 : k
  const slope = (j: number) => { const d = (a: number) => (list[a + 1][1] - list[a][1]) / (list[a + 1][0] - list[a][0]); if (j === 0) return d(0); if (j === n - 1) return d(n - 2); const a = d(j - 1), b = d(j); return a * b <= 0 ? 0 : 2 * a * b / (a + b) }
  const [x0, y0] = list[i], [x1, y1] = list[i + 1], w = x1 - x0, at = (s: number) => { const q = s * s, c = q * s; return (2 * c - 3 * q + 1) * y0 + (c - 2 * q + s) * w * slope(i) + (-2 * c + 3 * q) * y1 + (c - q) * w * slope(i + 1) }
  if (to === 1) return at(Math.max(0, Math.min(1, (x - x0) / w)))
  let a = 0, b = 1; for (let s = 0; s < 30; s++) { const m = (a + b) / 2; if (at(m) < x) a = m; else b = m } return x0 + (a + b) / 2 * w
}
export const timeAt = (d: Dance, slide: number, end = END) => across(beats(d, end), slide, 0)
export const slideAt = (d: Dance, time: number, end = END) => across(beats(d, end), time, 1)
/** The Sun swells and takes the Earth with it 7.59 billion years from now (Schröder & Smith 2008). The view from the ground stops a little earlier. */
export const LAST_NIGHT = 7.5
/** The night on the first screen. */
export const greatNight = (d: Dance) => d.passes[0].time - 0.034
