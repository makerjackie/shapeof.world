import { AIR_ROWS, clamp, smooth, type Air, type Flash, type Mark } from './model'

/** One illustrated second, with four return strokes including the first.
 * Event times are in seconds. Only the light envelopes are broadened. */
export const BEATS = [0.053, 0.205, 0.408, 0.636] as const
export const slower = (calm: boolean) => (calm ? 24 : 7)
export const countAt = (t: number) => BEATS.filter((b) => t >= b).length
export function pulseAt(t: number, calm: boolean) {
  const count = countAt(t),
    elapsed = (t - BEATS[Math.max(0, count - 1)]) * slower(calm)
  const age = elapsed / (calm ? 3.5 : 1)
  const level = count ? smooth(age / 0.36) * (1 - smooth((age - 0.4) / 0.55)) : 0
  return { count, detour: count === 3, level, front: count ? clamp(age / 0.29) : 0 }
}

/** A later leader may reuse a channel before forging a new lower path.
 * Keep the first half exactly, then register an independently grown DBM
 * path to the fork. Gradually remove the shift to preserve its own tip. */
export function forkAir(first: Air, other: Air): Air {
  const level = Math.round(AIR_ROWS * 0.48)
  const spine = (air: Air) => air.edges.filter((e) => e.main)
  const joint = spine(first)[level - 1].b
  const start = spine(other)[level - 1].b
  const marks = new Map<Mark, Mark>([[start, joint]])
  const move = (p: Mark) => {
    const f = clamp((p.y - other.end.y) / (start.y - other.end.y))
    return { x: p.x + (joint.x - start.x) * f, y: p.y, us: p.us - start.us + joint.us }
  }
  const edges = first.edges.filter((e) => e.main && e.b.y >= joint.y)
  for (const e of other.edges) {
    const a = marks.get(e.a)
    if (!a) continue
    const b = move(e.b)
    marks.set(e.b, b)
    edges.push({ a, b, main: e.main })
  }
  const end = marks.get(other.end)!
  return { edges, end, duration: end.us }
}
export function shownFlash(phase: string, progress: number, first: Flash | null, fork: Flash | null) {
  return phase === 'repeat' && countAt(progress) === 3 && fork ? fork : first
}
