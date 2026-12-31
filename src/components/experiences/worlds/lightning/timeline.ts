import { advanceCloud } from './charge'
import { clamp, exposure, mix, realDuration, SLOW, smooth, strokeLight, reachLimit } from './model'
import { pulseAt, slower } from './sequence'
import type { Moment } from './channel'
import type { SceneId } from './view'

export const projection = (phase: SceneId) => ({
  wide: +['air', 'reach', 'return', 'repeat', 'thunder'].includes(phase),
  zoom: +(phase === 'reach'),
  inside: +(phase === 'charge'),
  map: +(phase === 'thunder'),
  shelter: +(phase === 'shelter'),
  clear: +(phase === 'clear'),
})
export function frame(m: Moment, from: ReturnType<typeof projection>, elapsed: number) {
  const next = projection(m.phase)
  const f = smooth(elapsed)
  m.inside = mix(from.inside, next.inside, f)
  m.map = mix(from.map, next.map, f)
  m.shelter = mix(from.shelter, next.shelter, f)
  m.clear = mix(from.clear, next.clear, f)
  return { wide: mix(from.wide, next.wide, f), zoom: mix(from.zoom, next.zoom, f) }
}

export function stageLimit(m: Moment) {
  return m.phase === 'reach' && m.flash ? reachLimit(m.flash.reach) : 1
}

export function advance(m: Moment, dt: number) {
  if (m.phase === 'repeat') m.progress = clamp(m.progress + dt / slower(m.calm))
  else if (m.flash && (m.phase === 'air' || m.phase === 'reach' || m.phase === 'return')) {
    const duration = SLOW[m.phase] * realDuration(m.flash, m.phase) * 1e-6
    m.progress = clamp(m.progress + dt / duration, 0, stageLimit(m))
  }
}
const apart = (p: number, q: number) => Math.abs(p - q) > 0.00005
/** Large-area intensity is independent of individual sub-millisecond events.
 * Even an abrupt seek has to go through the same exposure limiter. */
export function light(m: Moment, dt: number, hold: number, paused = false) {
  const rest = m.phase === 'return' && m.progress === 1
  const risk = !m.flash || m.flash.reach.joined === 'person'
  let desired = 0.192 + 0.07 * Math.sin(m.time),
    power = 0,
    flare = 0
  // The shelter illustration covers the sky completely. Settle the
  // hidden exposure without scheduling invisible frames on a calm visit.
  if (m.phase === 'shelter' && m.shelter === 1) {
    m.cloudLight = desired
    m.power = m.flare = m.adaptation = 0
    return false
  }
  if (m.phase === 'cloud' || m.phase === 'clear') {
    const pulse = Math.exp(-Math.pow((((m.time + 1) % 8.4) - 2.92) / 1.31, 2))
    desired = m.calm ? 0.85 : 0.53 + 0.45 * pulse
    if (m.phase === 'clear') desired = 0.36 + 0.42 * pulse
  } else if (m.phase === 'charge') {
    desired = 0.37 + 0.35 * m.charged + (m.calm ? 0 : 0.21 * (0.5 + 0.5 * Math.cos(m.time * 2.3)) * m.charged)
  } else if (!risk && m.phase === 'return') {
    power = strokeLight(m.progress, hold, m.calm)
    flare = m.progress
  } else if (!risk && m.phase === 'repeat') {
    const pulse = pulseAt(m.progress, m.calm)
    power = pulse.level
    flare = pulse.front * smooth(power / 0.27)
  } else if (m.phase === 'thunder' && m.elapsed >= 0) {
    const t = m.elapsed / (m.calm ? 3.3 : 1)
    power = smooth(t / 0.3) * (1 - smooth((t - 0.33) / 0.53))
  }
  m.adaptation = rest && !m.calm ? smooth((hold - 0.38) / 0.65) * (1 - smooth((hold - 1.12) / 1.73)) : 0
  m.power = exposure(m.power, power, dt, m.calm)
  m.flare = exposure(m.flare, flare, dt, m.calm)
  m.cloudLight = exposure(m.cloudLight, desired, dt, m.calm)
  return (
    (rest && !paused && hold < (m.calm ? 1.94 : 2.94)) ||
    apart(m.power, power) ||
    apart(m.flare, flare) ||
    apart(m.cloudLight, desired)
  )
}
export function lift(m: Moment, dt: number, opened: number, seconds: number) {
  m.opening = m.calm ? opened : mix(m.opening, opened, 1 - Math.exp(-dt * 12))
  if (!apart(m.opening, opened)) m.opening = opened
  m.charged = advanceCloud(m.charged, m.updraft, dt)
  if (!m.calm) m.current += dt * (0.72 + 1.11 * m.updraft)
  m.updraft = Math.max(0, m.updraft - dt * 0.41)
  return m.opening !== opened || m.updraft > 0 || (!m.calm && seconds < 11)
}
