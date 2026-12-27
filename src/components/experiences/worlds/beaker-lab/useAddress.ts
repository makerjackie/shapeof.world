import { useEffect, useRef } from 'react'
import { decodeShareState, SHARE_STATE_PARAM, withShareState } from '~/lib/share-state'
import { parseWorldPath } from '~/lib/world-urls'
import { replay } from './bench'
import { restore } from './share'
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

export function useAddress(lab: Runner, ui: View, packed: string) {
  const latest = useRef({ ui, packed })
  latest.current = { ui, packed }
  const last = useRef({ mode: ui.bench.mode, lens: ui.lens.open, journal: ui.bench.log, savedAt: 0, packed: '' })
  const navigating = useRef(false)
  useEffect(() => {
    const back = () => {
      if (parseWorldPath(location.pathname)?.worldId !== 'beaker-lab') return
      navigating.current = true
      lab.restore(openSample(decodeShareState(new URL(location.href).searchParams.get(SHARE_STATE_PARAM))))
    }
    window.addEventListener('popstate', back)
    return () => window.removeEventListener('popstate', back)
  }, [lab])
  useEffect(() => {
    if (parseWorldPath(location.pathname)?.worldId !== 'beaker-lab') return
    const { ui: state } = latest.current
    const before = last.current
    const changed = before.mode !== state.bench.mode || before.lens !== state.lens.open
    if (!changed && before.journal === state.bench.log && before.packed === packed) return
    const now = performance.now()
    const autoFrame = state.lens.open ? state.lens.playing : !state.paused && !state.slow
    if (!changed && autoFrame && before.journal === state.bench.log && now - before.savedAt < 800) return
    const clean = packed === 'step:snow'
    const url = withShareState(location.href, clean ? '' : packed)
    const live = state.bench
    const beakerLab = { v: 1, log: live.log.slice(0, 1024), clock: live.time, initial: live.initial, packed: clean ? null : packed }
    try {
      const cinema = document.querySelector('.experience-page')?.getAttribute('data-guide-autoplay') === 'true'
      const method = changed && !cinema && !navigating.current ? 'pushState' : 'replaceState'
      history[method]({ ...history.state, beakerLab }, '', url)
      last.current = { mode: live.mode, lens: state.lens.open, journal: live.log, savedAt: now, packed }
    } catch { /* The shell's share action also works in restricted frames. */ }
    navigating.current = false
  }, [packed, ui.bench.log])
}
