import { useEffect, useRef, useState, type MutableRefObject } from 'react'
import { useWorldReducedMotion } from '~/lib/world-motion'
import { advance, CROWN_TURNS, crossing, DEFAULT_SETTINGS, initialState, wind, type WatchState } from './model'
import { freshTrial, inspect, retryTrial, type Trial, type TrialEntry } from './challenge'
import { jammed, referenceTooth, release, repeatAtWheel, stepLock, type Press, type Probe } from './repair'
import { realSeconds, seekReplay } from './slowmo'
import type { Ticker } from './sound'
import type { View } from './Watch'

type Movie =
  | { kind: 'open' | 'wind'; t: number; from: number; to: number; seconds: number }
  | { kind: 'show' | 'result'; t: number }
const ease = (t: number) => t * t * (3 - 2 * t)

/** One movement and one frame clock, including the guided demonstration.
 * A new action replaces the previous motion synchronously. No timeout can
 * restart the watch after a jump, an undo, a hidden tab or a route change. */
export function useWorkshop(entry: TrialEntry | null, state: MutableRefObject<WatchState>, view: MutableRefObject<View>, ticker: Ticker) {
  const reduced = useWorldReducedMotion()
  const live = useRef(entry?.trial ?? null)
  const [trial, render] = useState(live.current)
  const movie = useRef<Movie | null>(null), since = useRef(0)
  const update = (t: Trial | null) => { live.current = t; render(t) }
  const stop = () => { movie.current = null; ticker.quiet() }
  const leave = () => {
    if (!live.current) return
    stop()
    state.current = initialState()
    update(null)
  }
  const start = () => {
    stop()
    state.current = jammed()
    update(freshTrial())
  }
  const open = (amount: number) => {
    const t = live.current
    if (!t || t.outcome || t.view !== 'train') return
    if (movie.current) stop()
    const value = Math.max(0, Math.min(1, amount))
    if (Math.floor(t.open * 14) !== Math.floor(value * 14)) ticker.handle('set', value > t.open)
    update({ ...t, open: value, selected: null })
  }
  const uncover = () => {
    const t = live.current
    if (!t || t.outcome || t.view !== 'train') return
    const to = t.open < .8 ? 1 : 0
    if (reduced) return open(to)
    if (movie.current?.kind === 'open') { stop(); update({ ...t }); return }
    movie.current = { kind: 'open', t: 0, from: t.open, to, seconds: 1.8 * Math.max(.2, Math.abs(to - t.open)) }
    update({ ...t, selected: null })
  }
  const find = () => {
    stop()
    const t = live.current
    const next = retryTrial(t ?? freshTrial())
    state.current = next.state
    const play = t?.view === 'dial' && !reduced
    if (play) movie.current = { kind: 'open', t: 0, from: 0, to: 1, seconds: 2.05 }
    update({ ...next.trial, open: play ? 0 : 1 })
  }
  const retry = () => {
    const t = live.current
    if (!t) return
    stop()
    const next = retryTrial(t, true)
    state.current = next.state
    update(next.trial)
  }
  const windCrown = (amount?: number) => {
    const t = live.current
    if (t?.view !== 'dial' || !state.current.jammed) return
    const before = state.current, after = wind(before, amount === undefined ? 1 : amount * CROWN_TURNS)
    if (after.reserve <= before.reserve) return
    if (movie.current) stop()
    if (amount === undefined && !reduced) {
      movie.current = { kind: 'wind', t: 0, from: before.reserve, to: after.reserve, seconds: .74 }
      update({ ...t, wound: true })
    } else {
      ticker.handle('ratchet', true)
      state.current = after
      update({ ...t, charge: after.reserve, wound: true })
    }
  }

  const unblocked = (t: Trial) => {
    const s = release(state.current)
    ticker.quiet()
    ticker.handle('seat', true)
    // A static before/after pair still demonstrates the same two beats.
    state.current = reduced ? advance(s, .25, DEFAULT_SETTINGS) : s
    movie.current = reduced ? null : { kind: 'result', t: 0 }
    update({ ...t, view: reduced ? 'proof' : 'train', selected: reduced ? null : 'fourth', playing: !reduced })
  }
  const wheelPress = useRef<Press | undefined>(undefined)
  const pick = (hit: Probe, point?: Press) => {
    const t = live.current
    if (!t || t.outcome) return
    if (hit === 'stop' && repeatAtWheel(wheelPress.current, point)) {
      wheelPress.current = point
      return
    }
    wheelPress.current = hit === 'fourth' ? point : undefined
    const next = inspect(t, state.current, hit)
    if (next.trial === t) return
    if (movie.current) stop()
    if (next.trial.outcome === 'hand') {
      state.current = next.state
      unblocked(next.trial)
    } else {
      ticker.handle('set', true)
      update(next.trial)
    }
  }
  const demonstrate = () => {
    const t = live.current
    if (t?.view !== 'train' || t.outcome) return
    stop()
    const demo: Trial = { ...t, selected: 'fourth', open: 1, outcome: 'demo' }
    if (reduced) return unblocked(demo)
    movie.current = { kind: 'show', t: 0 }
    update(demo)
  }
  const clearPick = () => {
    const t = live.current
    if (t && !t.outcome) { stop(); update({ ...t, selected: null }) }
  }
  const look = (where: 'face' | 'proof' | 'train') => {
    const t = live.current
    if (!t?.outcome || state.current.jammed) return
    stop()
    update({ ...t, view: where, selected: where === 'train' ? 'fourth' : null, locked: false, open: 1 })
  }
  const contact = () => {
    stop()
    const t = live.current ?? freshTrial()
    const moving = live.current && !state.current.jammed
    const before = moving ? state.current : release({ ...jammed(), reserve: t.charge })
    // Direct chapter jumps have no running history. Supply two full pitches
    // for the example and preserve a hand repair's own beat, however early.
    const s = !moving ? advance(before, .5, DEFAULT_SETTINGS) : before
    state.current = stepLock(s, 0)
    update({ ...t, open: 1, selected: null, outcome: t.outcome ?? 'demo', view: 'contact', tooth: referenceTooth(state.current), locked: true, playing: false })
  }
  const step = (by: -2 | -1 | 0 | 1 | 2) => {
    const t = live.current
    if (t?.view !== 'contact') return
    const before = state.current
    const s = stepLock(before, by)
    if (s === before) return
    stop()
    if (by > 0 && s !== before) ticker.land(crossing(s, DEFAULT_SETTINGS).side === 'entry')
    state.current = s
    update({ ...t, playing: false, locked: true, stepped: true })
  }
  const scrub = (v: number) => {
    const t = live.current
    if (t?.view !== 'contact') return
    stop()
    state.current = seekReplay(state.current, v)
    update({ ...t, playing: false, locked: false, stepped: true })
  }
  const play = () => {
    const t = live.current
    if (!t?.outcome || state.current.jammed) return
    stop()
    update({ ...t, playing: !t.playing, locked: false, stepped: t.stepped || t.view === 'contact' })
  }

  const tick = (dt: number) => {
    const t = live.current
    if (!t) return
    const a = movie.current
    if (a?.kind === 'wind' || a?.kind === 'open') {
      const before = a.from + (a.to - a.from) * ease(a.t)
      a.t = reduced ? 1 : Math.min(1, a.t + dt / a.seconds)
      const at = a.from + (a.to - a.from) * ease(a.t)
      ticker.demo(a, before, at, dt)
      if (a.t === 1) movie.current = null
      if (a.kind === 'wind') state.current = wind(state.current, (at - state.current.reserve) * CROWN_TURNS)
      update(a.kind === 'wind' ? { ...t, charge: state.current.reserve } : { ...t, open: at })
      return
    }
    if (a?.kind === 'show') {
      if (!view.current.traveling) a.t += dt
      if (reduced || a.t > .82) unblocked(t)
      return
    }
    if (!t.playing) return
    const s = state.current
    const elapsed = t.view === 'contact' ? realSeconds(s, dt) : dt
    state.current = advance(s, elapsed, DEFAULT_SETTINGS)
    ticker.beat(s, state.current, DEFAULT_SETTINGS, dt)
    if (a?.kind === 'result' && (a.t += dt) > 1.1) {
      movie.current = null
      update({ ...t, view: 'proof', selected: null })
    } else if ((since.current += dt) >= .09) {
      since.current = 0
      update({ ...t })
    }
  }
  useEffect(() => {
    if (!reduced || !live.current?.playing) return
    ticker.quiet()
    if (movie.current?.kind === 'result') movie.current = null
    const next = { ...live.current, playing: false }
    live.current = next
    render(next)
  }, [reduced, ticker])
  return { trial, reduced, opening: movie.current?.kind === 'open', start, leave, find, open, uncover,
    windCrown, pick, clearPick, demonstrate, look, retry, contact, step, play, scrub, tick }
}
export type Workshop = ReturnType<typeof useWorkshop>
