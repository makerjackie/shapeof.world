/**
 * One heartbeat in numbers. Time is in milliseconds from the moment the sinus
 * node fires; volumes are in millilitres. Sources are in SOURCE.md.
 */
export const REST = 70
export const [SLOWEST, FASTEST] = [40, 180]
/** Left ventricle of this heart, full and after the beat. */
export const FULL = 98, STROKE = 60
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v))
const ease = (v: number) => { const x = clamp(v); return x * x * (3 - 2 * x) }

export type Times = {
  /** The whole beat. */
  beat: number
  /** Electricity reaches the ventricles. */
  qrs: number
  kick: number; kickEnd: number
  /** Inlet valves shut, outlet valves open, outlet valves shut, inlet valves open. */
  shut: number; eject: number; stop: number; fill: number
}
/**
 * Systolic intervals after Weissler et al. 1968 (men): pre-ejection 131 − 0.4·rate,
 * ejection 413 − 1.7·rate. The study's subjects were at rest, so above 110 a minute
 * the lines are bent to stay near what exercise studies find.
 */
export function timesAt(rate: number): Times {
  const slow = Math.min(rate, 110), fast = Math.max(0, rate - 110), beat = 60000 / rate
  const qrs = 160 - .25 * Math.max(0, rate - REST) - .1 * fast, pre = 131 - .4 * slow - .3 * fast, out = 413 - 1.7 * slow - .6 * fast
  const shut = qrs + pre * .48, eject = qrs + pre, stop = eject + out, fill = stop + 80 - .25 * Math.max(0, rate - REST)
  return { beat, qrs, kick: 62, kickEnd: qrs + 12, shut, eject, stop, fill }
}
/**
 * Retiming at a slider change. Keep the position between successive valve
 * events, including when the second sound is in the next electrical beat.
 * A linear scaling of the whole beat skips or repeats a knock at high rates.
 */
export function retime(ms: number, from: Times, to: Times): number {
  const x = since(ms, from)
  const edges = (t: Times) => [t.shut, t.eject, t.stop, t.fill, t.shut + t.beat]
  const before = edges(from), after = edges(to)
  let i = 0
  while (i < 3 && x >= before[i + 1]) i++
  const progress = (x - before[i]) / (before[i + 1] - before[i])
  return after[i] + progress * (after[i + 1] - after[i])
}

/** A crossed event on a circular clock; seeking never queues the skipped knocks. */
export function crossed(from: number, to: number, event: number, beat: number): boolean {
  return Math.floor((to - event) / beat) > Math.floor((from - event) / beat)
}

/** Seconds the ventricles work and rest in one beat. */
export function workAndRest(rate: number) { const t = timesAt(rate); return { work: (t.stop - t.shut) / 1000, rest: (t.beat - t.stop + t.shut) / 1000 } }

export type Pose = {
  /** 0 full … 1 squeezed. */
  squeeze: number
  /** 0 … 1, the atria's own push. */
  kick: number
  /** 0 shut … 1 open. */
  inlet: number; outlet: number
  /** Flow through veins, inlet valves and outlet valves, as shares of a beat's volume per millisecond. */
  veins: number; through: number; out: number
}
/** Share of the stroke still missing when the atria start to push. */
export const TOP_UP = .22
/** Time counted from the inlet valves shutting, so one beat has no seam in it. */
const since = (ms: number, t: Times) => { const x = (ms - t.shut) % t.beat; return (x < 0 ? x + t.beat : x) + t.shut }
function squeezeAt(ms: number, t: Times): number {
  const x = since(ms, t)
  if (x < t.eject) return 0
  // Blood leaves fast at first and tails off.
  if (x < t.stop) { const u = (x - t.eject) / (t.stop - t.eject); return 1 - (1 - u) ** 2.1 * (1 + .9 * u) }
  if (x < t.fill) return 1
  const kick = t.beat + t.kick, end = t.beat + t.shut, room = Math.max(40, Math.min(kick, end - 30) - t.fill), u = (x - t.fill) / Math.min(room, 210)
  const passive = 1 - (1 - TOP_UP) * ease(u) ** .85, from = Math.max(t.fill, Math.min(kick, end - 40)), push = ease((x - from) / Math.max(40, Math.min(end, t.beat + t.kickEnd) - from))
  return passive * (1 - push)
}
function kickAt(ms: number, t: Times): number { const x = ((ms % t.beat) + t.beat) % t.beat; return ease((x - t.kick) / (t.kickEnd - t.kick)) * (1 - ease((x - t.kickEnd) / 170)) }
export function poseAt(ms: number, t: Times): Pose {
  const x = since(ms, t), squeeze = squeezeAt(ms, t), d = 4, slope = (squeezeAt(ms + d, t) - squeezeAt(ms - d, t)) / (2 * d), kick = kickAt(ms, t)
  const inlet = x >= t.fill ? ease((x - t.fill) / 45) * (1 - .45 * ease((x - t.fill - 170) / 120) * (1 - Math.min(1, kick * 1.6))) * ease((t.beat + t.shut - x) / 45) : 0
  const outlet = x >= t.eject && x < t.stop ? ease((x - t.eject) / 32) * ease((t.stop - x) / 40) : 0
  return { squeeze, kick, inlet, outlet, veins: (.35 + .65 * (x < t.fill ? 1.25 : .8) - kick * .5) / t.beat, through: inlet > 0 ? Math.max(0, -slope) : 0, out: outlet > 0 ? Math.max(0, slope) : 0 }
}
export const volumeAt = (ms: number, t: Times) => FULL - STROKE * squeezeAt(ms, t)

/** A qualitative pressure gradient, not reconstructed pressure readings. In
 * this ideal one-way model a reversal closes the valve, without regurgitation.
 * The short stretch with the inlet open but almost no flow is intentional. */
export function leftHeartAt(ms: number, t: Times) {
  const x = since(ms, t), pose = poseAt(ms, t)
  const stage = x < t.eject ? 'compress' : x < t.stop ? 'eject' : x < t.fill ? 'relax' : 'fill'
  const flow = pose.out > 0 ? 'out' : pose.through > 0 ? 'in' : 'still'
  return { stage, flow, volume: FULL - STROKE * pose.squeeze, inlet: pose.inlet, outlet: pose.outlet } as const
}

/** Lead II as a sum of bell curves, in millivolts. Drawn to match the clock above, not recorded from a person. */
export function ecgAt(ms: number, t: Times): number {
  let v = 0
  for (const turn of [-1, 0, 1]) {
    const x = ms - turn * t.beat, bell = (at: number, wide: number, high: number) => { const u = (x - at) / wide; return Math.abs(u) > 5 ? 0 : high * Math.exp(-u * u / 2) }, end = t.stop - 40
    v += bell(48, 20, .14) + bell(t.qrs + 12, 6, -.09) + bell(t.qrs + 33, 8, 1.15) + bell(t.qrs + 53, 7, -.24) + bell(end - 48, (end - t.qrs) * .1, .27)
  }
  return v
}

export type Route = { p: Float32Array; s: Float32Array; k: Float32Array; r: Float32Array; at: Float32Array; length: number; inlet: number; outlet: number }
/** How far a cell moves along its route in one beat: through the upper chamber, the lower one, and the vessel after it. */
const REACH = [70, 96, 118]
/** Speed at a place on the route, in millimetres per millisecond. Next to a shut valve it is zero. */
export function speedAt(at: number, route: Pick<Route, 'length' | 'inlet' | 'outlet'>, pose: Pose): number {
  if (at < route.inlet) { const f = clamp(at / route.inlet) ** 2; return REACH[0] * (pose.veins * (1 - f) + pose.through * f) }
  if (at < route.outlet) { const f = (at - route.inlet) / (route.outlet - route.inlet); return REACH[1] * (pose.through * (1 - f) + pose.out * f) }
  const f = clamp((at - route.outlet) / Math.max(1, route.length - route.outlet)); return REACH[2] * (pose.out * (1 - f * .35) + f * .35 * pose.veins)
}
