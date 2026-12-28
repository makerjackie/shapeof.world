import { useCallback, useEffect, useRef } from 'react'
import { decodeShareState, encodeShareState, SHARE_STATE_PARAM, withShareState } from '~/lib/share-state'
import { parseWorldPath } from '~/lib/world-urls'
import { replay } from './bench'
import { publish, restore } from './share'
import type { Runner, Setup, View } from './runner'

/** A reload in this tab can also recover the exact event times and undo stack.
 * Only a compact, whitelisted recipe travels with a shared URL. */
export function openSample(data: Record<string, string>): Setup {
  const setup = restore(data)
  if (typeof window === 'undefined') return setup
  const saved = history.state?.beakerLab
  if (saved?.v !== 1 || saved.packed !== new URL(location.href).searchParams.get(SHARE_STATE_PARAM)) return setup
  const { log, clock, initial } = saved
  if (!Array.isArray(log) || log.length > 1024 || ![.5, 1, 2].includes(initial) ||
    !Number.isFinite(clock) || clock < 0 || clock > 1e8) return setup
  try {
    const b = replay(setup.bench.mode, initial, log, clock)
    if (b.log.length === log.length && b.comparison === setup.bench.comparison) setup.bench = b
  } catch { /* A malformed history entry falls back to the public sample. */ }
  return setup
}

const signature = (packed: string) => packed.replace(/,(?:age|ref|ml|p|x):[^,]*/g, '')
// Modest bursts stay immediate. Sustained edits share one trailing save.
// Leave room for shell navigation and pagehide in WebKit's history budget.
const refillMs = 160
function available(budget: { count: number; at: number }, now: number) {
  return Math.min(10, budget.count + (now - budget.at) / refillMs)
}
const inLab = () => parseWorldPath(location.pathname)?.worldId === 'beaker-lab'

export function useAddress(lab: Runner, ui: View, packed: string) {
  const last = useRef({ mode: ui.bench.mode, lens: ui.lens.open, journal: ui.bench.log, savedAt: 0, packed: '' })
  const budget = useRef({ count: 10, at: 0 })
  const navigating = useRef(false), hidden = useRef(false), pending = useRef(0)
  const save = useCallback((state: Setup, value: string, push: boolean) => {
    if (!inLab()) return
    const live = state.bench
    const clean = value === 'step:snow'
    const url = withShareState(location.href, clean ? '' : value)
    // Never attach a truncated journal to a complete share recipe.
    const beakerLab = live.log.length > 1024 ? undefined :
      { v: 1, log: live.log, clock: live.time, initial: live.initial, packed: clean ? null : value }
    try {
      const cinema = document.querySelector('.experience-page')?.getAttribute('data-guide-autoplay') === 'true'
      const method = push && !cinema && !navigating.current ? 'pushState' : 'replaceState'
      const entry = { ...history.state, beakerLab }
      if (hidden.current) {
        // Last synchronous checkpoint. The router subscribes to the instance
        // methods, so calling its wrapper from pagehide would start a new
        // loader as the page is being discarded. Keep all router metadata.
        History.prototype.replaceState.call(history, entry, '', url)
      } else history[method](entry, '', url)
      const at = performance.now()
      budget.current = { count: Math.max(0, available(budget.current, at) - 1), at }
      last.current = { mode: live.mode, lens: state.lens.open, journal: live.log, savedAt: at, packed: value }
    } catch { /* The shell's share action also works in restricted frames. */ }
    navigating.current = false
  }, [])

  useEffect(() => {
    const cancel = () => { window.clearTimeout(pending.current); pending.current = 0 }
    const back = () => {
      if (!inLab()) return
      cancel()
      const data = decodeShareState(new URL(location.href).searchParams.get(SHARE_STATE_PARAM))
      if (data.rx) return
      navigating.current = true
      lab.restore(openSample(data))
    }
    const sleep = () => {
      if (hidden.current) return
      hidden.current = true
      cancel()
      // Scene stops the physical clock first. Flush that exact instant here;
      // no timer can alter a dormant tab or its back/forward cache entry.
      save(lab.state, encodeShareState(publish(lab.state)), false)
    }
    const resume = () => { hidden.current = false }
    const visibility = () => { if (document.hidden) sleep(); else resume() }
    const abort = new AbortController(), opts = { signal: abort.signal }
    window.addEventListener('popstate', back, opts)
    window.addEventListener('pagehide', sleep, opts)
    window.addEventListener('pageshow', resume, opts)
    document.addEventListener('visibilitychange', visibility, opts)
    return () => { abort.abort(); cancel() }
  }, [lab, save])

  useEffect(() => {
    if (hidden.current || !inLab()) return
    const before = last.current, live = ui.bench
    const changed = before.mode !== live.mode || before.lens !== ui.lens.open
    if (!changed && before.journal === live.log && before.packed === packed) return
    // Preserve pauses, reagent changes and chapter/track choices straight away.
    // Coalesce clock frames (also in slow motion) and slider scrubs. The trailing
    // write covers the final value even when the animation has gone to sleep.
    const continuous = !changed && !navigating.current && before.journal === live.log &&
      signature(packed) === signature(before.packed)
    const playing = ui.lens.open ? ui.lens.playing : !ui.paused
    const now = performance.now()
    const lensSwitch = changed && before.mode === live.mode && !navigating.current
    const interval = continuous ? (playing ? 900 : 180) : lensSwitch ? 160 : 0
    const delay = Math.max(interval - (now - before.savedAt), (1 - available(budget.current, now)) * refillMs)
    if (delay <= 0) { save(ui, packed, changed); return }
    const target = location.href
    pending.current = window.setTimeout(() => {
      if (location.href === target && !hidden.current) save(ui, packed, changed)
    }, delay)
    return () => window.clearTimeout(pending.current)
  }, [packed, ui.bench.log, save])
}
