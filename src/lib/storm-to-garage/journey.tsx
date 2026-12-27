import { ArrowLeft, ArrowRight } from '@phosphor-icons/react'
import { useEffect, useMemo, useRef } from 'react'

import { useIncomingShareState } from '~/components/experiences/useShareableState'
import { useI18n } from '~/i18n'
import { encodeShareState, SHARE_STATE_PARAM, withShareState, type ShareState } from '~/lib/share-state'
import { parseWorldPath } from '~/lib/world-urls'
import { entryFor, journeyAt, stopHref, worlds, type Stop } from './stops'
import './journey.css'

export function useStormEntry(stop: Stop) {
  const incoming = useIncomingShareState()
  return useMemo(() => entryFor(stop, incoming, typeof window === 'undefined'
    ? null : new URLSearchParams(window.location.search).get('path')), [stop, incoming])
}

// The shell reads the live share state on demand. Also bookmark a settled
// experiment in this history entry for reload or browser Back. Do not push
// a new page on every tick, or replace the URL of an unrelated route.
function useCheckpoint(stop: Stop, packed: string) {
  const latest = useRef(packed)
  latest.current = packed
  const save = () => {
    if (!latest.current || parseWorldPath(location.pathname)?.worldId !== worlds[stop]) return
    if (new URLSearchParams(location.search).get(SHARE_STATE_PARAM) === latest.current) return
    try {
      history.replaceState(history.state, '', withShareState(location.href, latest.current))
    } catch { /* A sandbox can restrict History. Links still carry the experiment. */ }
  }

  const enabled = !!packed
  useEffect(() => {
    if (!enabled) return
    const hide = () => { if (document.hidden) save() }
    window.addEventListener('pagehide', save)
    document.addEventListener('visibilitychange', hide)
    return () => {
      window.removeEventListener('pagehide', save)
      document.removeEventListener('visibilitychange', hide)
    }
  }, [stop, enabled])
  useEffect(() => {
    if (!packed) return
    const timer = window.setTimeout(save, 160)
    return () => window.clearTimeout(timer)
  }, [stop, packed])
  return save
}

export function useStormJourney(stop: Stop, current: ShareState | null) {
  const { locale } = useI18n()
  const incoming = useStormEntry(stop)
  const journey = journeyAt(stop, current, incoming)
  const save = useCheckpoint(stop, journey ? encodeShareState(journey.state) : '')
  if (!journey) return { state: null, links: null }

  const zh = locale === 'zh'
  const qa = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('qa') === '1'
  const labels = zh
    ? { city: '回街道', garage: stop === 'city' ? '去车库' : '回车库', eye: '去测风' }
    : { city: 'Street', garage: 'Garage', eye: 'Find the wind' }

  const links = (
    <nav className="storm-journey" data-experience-overlay="true" aria-label={zh ? '追踪这场雨' : 'Follow the storm'}>
      {journey.links.map(({ to, packed }) => {
        const back = to === 'city' || stop === 'eye'
        return (
          <a key={to} href={stopHref(to, locale, packed, qa)} onClick={save}>
            {back && <ArrowLeft aria-hidden="true" />}
            {labels[to]}
            {!back && <ArrowRight aria-hidden="true" />}
          </a>
        )
      })}
    </nav>
  )
  return { state: journey.state, links }
}
