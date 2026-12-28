import { ArrowLeft, ArrowRight } from '@phosphor-icons/react'
import { useCallback, useContext, useEffect, useMemo, useRef } from 'react'

import { ShareStateContext, useIncomingShareState as useShellShareState } from '~/components/experiences/useShareableState'
import { useI18n } from '~/i18n'
import { decodeShareState, encodeShareState, SHARE_STATE_PARAM, withShareState, type ShareState } from '~/lib/share-state'
import { parseWorldPath } from '~/lib/world-urls'
import { entryFor, journeyAt, stopHref, worlds, type Stop } from './stops'
import './journey.css'

// A reload may request the old URL before pagehide can replace it. Bridge
// that one navigation within this tab. Ordinary links, shared moments and
// visits to another world always use their URL, never a stored experiment.
const reloadKey = 'oneworld.storm.reload'
function restoredOnReload(stop: Stop, search: URLSearchParams) {
  try {
    const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined
    if (navigation?.type !== 'reload') return
    const frame = JSON.parse(sessionStorage.getItem(reloadKey) || 'null')
    if (frame?.stop === stop && frame.from === search.get(SHARE_STATE_PARAM) && typeof frame.to === 'string') {
      return decodeShareState(frame.to)
    }
  } catch { /* Storage is optional. The URL still carries a recent frame. */ }
}

function forgetFrame() {
  try { sessionStorage.removeItem(reloadKey) } catch { /* Storage disabled. */ }
}

// Resolve once per mount. The renderer and its cross-world links must use
// the same bookmark, including on Back/Reload and on a bare route link.
export function useIncomingShareState() {
  const incoming = useShellShareState()
  return useMemo(() => {
    if (typeof window === 'undefined') return incoming
    const worldId = parseWorldPath(window.location.pathname)?.worldId
    const stop = (Object.keys(worlds) as Stop[]).find(key => worlds[key] === worldId)
    if (!stop) return incoming
    const search = new URLSearchParams(window.location.search)
    return entryFor(stop, restoredOnReload(stop, search) ?? incoming, search.get('path'))
  }, [incoming])
}

// The shell reads the live share state on demand. Also bookmark a settled
// experiment in this history entry for reload or browser Back. Do not push
// a new page on every tick, or replace the URL of an unrelated route.
function useCheckpoint(stop: Stop, packed: string, markers: string) {
  const published = useContext(ShareStateContext)
  const latest = useRef(packed)
  const wasActive = useRef(false)
  const lastWrite = useRef(0)
  latest.current = packed
  const write = useCallback((value: string) => {
    if (parseWorldPath(location.pathname)?.worldId !== worlds[stop]) return
    if (new URLSearchParams(location.search).get(SHARE_STATE_PARAM) === value) return
    try {
      history.replaceState(history.state, '', withShareState(location.href, value))
      lastWrite.current = performance.now()
    } catch { /* A sandbox can restrict History. Links still carry the experiment. */ }
  }, [stop])
  const save = useCallback(() => { if (latest.current) write(latest.current) }, [write])

  const enabled = !!packed
  useEffect(forgetFrame, [])
  useEffect(() => {
    // The normal tour publishes its own snapshot later in the same render.
    // On exit, remove the stale experiment once. Leave ordinary visits alone.
    if (!enabled) {
      if (wasActive.current) write(published?.current.packed ?? '')
      wasActive.current = false
      return
    }
    wasActive.current = true
    const remember = () => {
      const to = latest.current
      if (!to || parseWorldPath(location.pathname)?.worldId !== worlds[stop]) return
      const from = new URLSearchParams(location.search).get(SHARE_STATE_PARAM)
      if (from !== to) {
        try { sessionStorage.setItem(reloadKey, JSON.stringify({ stop, from, to })) } catch { /* Optional. */ }
        save()
      }
    }
    const hide = () => { if (document.hidden) remember(); else forgetFrame() }
    window.addEventListener('pagehide', remember)
    document.addEventListener('visibilitychange', hide)
    return () => {
      window.removeEventListener('pagehide', remember)
      document.removeEventListener('visibilitychange', hide)
    }
  }, [enabled, published, save, stop, write])
  useEffect(() => {
    if (enabled) save()
  }, [enabled, markers, save])
  useEffect(() => {
    if (!packed) return
    // Frequent model ticks must not keep cancelling the only checkpoint.
    // Save a settled clock promptly and a running clock twice a second.
    const remaining = lastWrite.current + 500 - performance.now()
    if (remaining <= 0) return save()
    const timer = window.setTimeout(save, Math.min(160, remaining))
    return () => window.clearTimeout(timer)
  }, [packed, save])
  return save
}

export function useStormJourney(stop: Stop, current: ShareState | null, incoming: Record<string, string>) {
  const { locale } = useI18n()
  const journey = journeyAt(stop, current, incoming)
  const markers = [current?.step, current?.c, current?.l, current?.mode].join('_')
  const save = useCheckpoint(stop, journey ? encodeShareState(journey.state) : '', markers)
  if (!journey) return { state: null, links: null }

  const zh = locale === 'zh'
  const qa = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('qa') === '1'
  const next = zh
    ? { city: '去街道', garage: '去车库', eye: '去测风' }
    : { city: 'Street', garage: 'Garage', eye: 'Find the wind' }
  const again = zh
    ? { city: '回街道', garage: '回车库', eye: '回台风' }
    : { city: 'Street', garage: 'Garage', eye: 'Typhoon' }

  const links = (
    <nav className="storm-journey" data-experience-overlay="true" aria-label={zh ? '追踪这场雨' : 'Follow the storm'}>
      {journey.links.map(({ to, packed, time, revisit }) => {
        const back = to === 'city' || stop === 'eye'
        const label = (revisit ? again : next)[to]
        const name = time ? label + (zh ? '，回到 ' : ', resume at ') + time : label
        return (
          <a key={to} href={stopHref(to, locale, packed, qa)} aria-label={name} onClick={save}>
            {back && <ArrowLeft aria-hidden="true" />}
            {label}
            {time && <time>{time}</time>}
            {!back && <ArrowRight aria-hidden="true" />}
          </a>
        )
      })}
    </nav>
  )
  return { state: journey.state, links }
}
