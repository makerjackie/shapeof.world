import { useCallback, useEffect, useRef, useState } from 'react'
import { GUIDE_AUTOPLAY_EVENT, GUIDE_AUTOPLAY_STATE_EVENT } from '~/components/experiences/guide-events'
import { useArrivedFromShare, useIncomingShareState } from '~/components/experiences/useShareableState'
import { useWorldReducedMotion, worldPrefersReducedMotion } from '~/lib/world-motion'
import { clamp, demonstrate, duration, jump, mix, ramp, readPhone, refit, settleFocus, still, testFocus, where, type Live, type OpticPart, type Stop } from './model'

const WORLD = 'phone-elements'
type Move = { clock: number; length: number; from: number; to: number; stop: Stop }
const clone = (l: Live) => ({ ...l, hand: { ...l.hand } })

/** Keep one mutable record for the renderer, and publish discrete snapshots
 * for the title, share card and controls. All animations use the stage clock. */
export function useDemo() {
  const incoming = useIncomingShareState(), arrived = useArrivedFromShare(), calm = useWorldReducedMotion()
  const hasApart = 'apart' in incoming
  const [live] = useState(() => readPhone(incoming, worldPrefersReducedMotion()))
  const [ui, setUi] = useState(() => clone(live))
  const move = useRef<Move | null>(null), guide = useRef(false), since = useRef(0)
  const origin = useRef<Live | null>(null)
  const [repair, setRepair] = useState<'manual' | 'demo' | null>(null)
  const refresh = useCallback(() => setUi(clone(live)), [live])

  useEffect(() => {
    if (live.opening && !arrived && !live.still && !hasApart)
      move.current = { stop: { kind: 'intro' }, clock: 0, length: 3.7, from: live.apart, to: 1 }
  }, [arrived, hasApart, live])
  useEffect(() => {
    live.still = calm
    if (calm) {
      if (move.current?.stop.kind === 'intro') live.apart = 1
      else if (move.current) demonstrate(live, move.current.stop, move.current.to)
      move.current = null; live.playing = false; live.seat = 1
    }
    refresh()
  }, [live, calm, refresh])
  useEffect(() => {
    const update = (e: Event) => {
      const { worldId, playing } = (e as CustomEvent).detail ?? {}
      if (worldId === WORLD) {
        const held = !playing && guide.current && !!document.querySelector('.experience-page[data-overlays-hidden="true"]')
        guide.current = !!playing
        if (live.held !== held || (playing && live.playing)) {
          live.held = held; live.playing = false
          refresh()
        }
      }
    }
    // Closing the cinema after pausing sends a second stop request even
    // though the shared rail is already paused. Restore the controls then.
    const requested = (e: Event) => {
      const { worldId, playing } = (e as CustomEvent).detail ?? {}
      if (worldId === WORLD && live.held && !playing) {
        move.current = null; live.held = false; refresh()
      }
    }
    window.addEventListener(GUIDE_AUTOPLAY_STATE_EVENT, update)
    window.addEventListener(GUIDE_AUTOPLAY_EVENT, requested)
    return () => {
      window.removeEventListener(GUIDE_AUTOPLAY_STATE_EVENT, update)
      window.removeEventListener(GUIDE_AUTOPLAY_EVENT, requested)
    }
  }, [live, refresh])

  const interrupt = useCallback(() => {
    if (guide.current) {
      guide.current = false
      window.dispatchEvent(new CustomEvent(GUIDE_AUTOPLAY_EVENT, { detail: { worldId: WORLD, playing: false } }))
    }
    // An extra tap may interrupt the guide or rotate the camera. Let the
    // magnets finish seating before the retry action replaces the refit.
    if (move.current || live.playing || live.held) {
      live.held = false; live.playing = false; move.current = null; refresh()
    }
  }, [live, refresh])
  const patch = useCallback((change: Partial<Live>) => {
    interrupt()
    Object.assign(live, change)
    refresh()
  }, [interrupt, live, refresh])
  const enter = useCallback((stop: Stop) => {
    move.current = null
    origin.current = null; setRepair(null)
    Object.assign(live, jump(stop, live.still))
    if (!live.still && stop.kind === 'intro') move.current = { stop, from: live.apart, to: 1, clock: 0, length: 3.7 }
    refresh()
  }, [live, refresh])
  const visit = useCallback((stop: Stop) => { interrupt(); enter(stop) }, [interrupt, enter])
  const reset = useCallback(() => { patch({ hand: still() }) }, [patch])

  const diagnose = useCallback(() => {
    interrupt()
    if (!live.af) origin.current = clone(live)
    Object.assign(live, testFocus(live))
    setRepair(null); refresh()
  }, [interrupt, live, refresh])
  const probe = useCallback((part: OpticPart | null) => {
    if (live.af === 'out') patch({ probe: part })
  }, [live, patch])
  const fit = useCallback(() => {
    interrupt()
    if (refit(live)) { setRepair('manual'); refresh() }
  }, [interrupt, live, refresh])
  const back = useCallback(() => {
    interrupt()
    const previous = origin.current ?? jump({ kind: 'layers' }, live.still)
    if (previous.mode === 'pull') previous.gone = live.af === 'out'
    Object.assign(live, previous, { still: live.still })
    origin.current = null; setRepair(null); refresh()
  }, [interrupt, live, refresh])

  const run = useCallback((reverse: boolean) => {
    const stop = where(live), length = duration(stop)
    if (length === 0) return
    live.held = false
    if (stop.kind === 'remove') {
      live.gone = !reverse
    } else if (stop.kind === 'quarry' && stop.id === 'sort' && reverse) {
      live.ore = 0; move.current = null
    } else {
      const from = stop.kind === 'seal' ? 1 - live.apart : stop.kind === 'layers' ? live.apart : stop.kind === 'detail' ? live.drive : reverse ? 1 : 0
      const to = reverse ? 0 : 1
      if (live.still) demonstrate(live, stop, to)
      else move.current = { stop, from, to, clock: 0, length: length * Math.max(.2, Math.abs(to - from)) }
    }
    live.tried = true
    refresh()
  }, [live, refresh])
  const show = useCallback(() => {
    if (!live.af) run(false)
    else if (refit(live, true)) { setRepair('demo'); refresh() }
  }, [live, refresh, run])
  const toggle = useCallback(() => {
    interrupt()
    if (live.af) return
    const stop = where(live)
    if (stop.kind === 'intro') {
      enter({ kind: 'layers' })
      return
    }
    const reverse = stop.kind === 'remove' ? live.gone : stop.kind === 'seal' ? live.apart < .5 :
      stop.kind === 'layers' ? live.apart > .5 : stop.kind === 'quarry' ? live.tried : live.drive > .5
    run(reverse)
  }, [live, interrupt, enter, run])
  const tick = useCallback((dt: number) => {
    if (live.held) return
    if (settleFocus(live, dt)) {
      since.current += dt
      if (since.current >= 1 / 30 || live.seat === 1) { since.current = 0; refresh() }
      return
    }
    const m = move.current
    if (!m && !live.playing) return
    if (m) {
      m.clock += dt
      const p = clamp(m.clock / m.length), position = mix(m.from, m.to, p)
      if (m.stop.kind === 'intro') live.apart = mix(m.from, 1, ramp(p))
      else if (m.stop.kind === 'layers' || m.stop.kind === 'seal') live.apart = mix(m.stop.kind === 'seal' ? 1 - m.from : m.from, m.stop.kind === 'seal' ? 1 - m.to : m.to, ramp(p))
      else if (m.stop.kind === 'detail') live.drive = mix(m.from, m.to, ramp(p))
      else demonstrate(live, m.stop, position)
      if (p === 1) move.current = null
    } else if (live.playing) {
      live.walk = clamp(live.walk + dt / 34)
      if (live.walk === 1) live.playing = false
    }
    since.current += dt
    if (since.current >= .078 || (!move.current && !live.playing)) {
      since.current = 0; refresh()
    }
  }, [live, refresh])
  return { ui, live, interrupt, enter, visit, toggle, show, reset, patch, refresh, tick, diagnose, probe, fit, back, repair }
}
