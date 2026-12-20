import './styles/ChipZoom.css'
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState } from '~/components/experiences/useShareableState'
import { useExperienceI18n } from '~/i18n/experience'
import { encodeShareState, readBoolean, readNumber, readOption, withShareState } from '~/lib/share-state'
import { preloadJourney, releaseJourneyLayout } from './journey-preload'
import { useBilingual } from './stack/copy'
import { StackAct, type ReturnPoint } from './stack/StackAct'
import { OPENING_SHOT } from './stack/opening'
import { SHOTS } from './stack/shots'
import { BUILD_ORDER } from './stack/sky130'

const JourneyAct = lazy(() => import('./JourneyAct').then((m) => ({ default: m.JourneyAct })))

/**
 * The world is a sequence of acts sharing one serialisable state (`s=a:…,v:…,l:…`).
 *
 *   stack    opening: a corner of a real chip, out to the whole   v = shot, l = level being patterned,
 *            die, in to the cells and the scan                   (no v: the opening, the corner)
 *                                                              t = progress 0–1 within the level, p = paused,
 *                                                              ca, ce, cz = the user's turn, tilt (degrees) and zoom (log)
 *   journey  continuous zoom, phone → atoms (C0 version, to be rebuilt)
 *   logic    the adder lab (C0 version, to be rebuilt)
 *   litho    the EUV scanner                                   reserved
 *   fab      build a transistor step by step                   reserved
 *   bench    resolution bench (wavelength, NA, k1)             reserved
 */
export const ACTS = ['stack', 'journey', 'logic'] as const
export type Act = typeof ACTS[number]
type Away = 'journey' | 'logic'

function queryParam(name: string) {
  return typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get(name)
}

/** The journey and the adder are entries in the browser's history, so Back returns to the opening
 * (where the user left it) instead of leaving the site. The entry keeps the router's own state
 * fields and advances its index, as the router's own navigation would. */
type HistoryState = Record<string, unknown> & { czAct?: Away; __TSR_index?: number }
function pushAway(act: Away) {
  try {
    const state = (window.history.state ?? {}) as HistoryState
    const key = Math.random().toString(36).slice(2, 10)
    const next: HistoryState = { ...state, key, __TSR_key: key, czAct: act }
    if (typeof state.__TSR_index === 'number') next.__TSR_index = state.__TSR_index + 1
    window.history.pushState(next, '', withShareState(window.location.href, encodeShareState({ a: act })))
    return true
  } catch {
    return false
  }
}
const awayInHistory = () => typeof window !== 'undefined' && !!(window.history.state as HistoryState | null)?.czAct

/** Away from the opening, a shared link opens the same act. */
function PublishAct({ act }: { act: Away }) {
  const tx = useExperienceI18n()
  useShareableState({ state: { a: act }, summary: act === 'logic' ? tx('算一次加法') : tx('从手机到原子') })
  return null
}

export function ChipZoom({ controls }: { controls: ExperienceControls }) {
  const bi = useBilingual()
  const incoming = useIncomingShareState()
  const [act, setAct] = useState<Act>(() => {
    // Older direct links (?stage=…, ?mode=logic) still open the journey they pointed at.
    if (queryParam('mode') === 'logic') return 'logic'
    if (queryParam('stage') || queryParam('view')) return 'journey'
    return readOption(incoming, 'a', ACTS, 'stack')
  })
  const [shot] = useState(() => readOption(incoming, 'v', SHOTS, OPENING_SHOT))
  const [layer] = useState(() => readOption(incoming, 'l', BUILD_ORDER, 'li1'))
  const [progress] = useState(() => readNumber(incoming, 't', 0, { min: 0, max: 1 }))
  const [paused] = useState(() => readBoolean(incoming, 'p', false))
  // Where the opening was when the user went to the journey or the adder: Back comes here.
  const [back, setBack] = useState<ReturnPoint | null>(null)
  // The opening's last frame, shown while the journey's code and layout arrive (no black flash).
  const [frame, setFrame] = useState<string | null>(null)
  const go = (next: Away) => (still: string | null, from: ReturnPoint) => {
    preloadJourney()
    setFrame(still)
    setBack(from)
    pushAway(next)
    setAct(next)
  }
  // Back and Forward move between the opening and the act the user went to.
  useEffect(() => {
    const pop = () => {
      const away = (window.history.state as HistoryState | null)?.czAct
      setAct(away === 'journey' || away === 'logic' ? away : 'stack')
    }
    window.addEventListener('popstate', pop)
    return () => window.removeEventListener('popstate', pop)
  }, [])
  // Back on the opening (and staying there), the journey's layout and its geometry are released.
  const visited = useRef(false)
  useEffect(() => {
    if (act !== 'stack') { visited.current = true; return }
    if (!visited.current) return
    const timer = window.setTimeout(releaseJourneyLayout, 8000)
    return () => window.clearTimeout(timer)
  }, [act])
  const toOpening = useCallback(() => {
    // Our own history entry: step back over it, so Back later does not land on the journey again.
    if (awayInHistory()) window.history.back()
    else setAct('stack')
  }, [])
  // Escape leaves the immersive view (the shell's corner button). The world listens first, in the
  // capture phase, and marks the key handled; panels of the shell and the guide keep their own Escape.
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      if (document.querySelector('dialog[open], .experience-page[data-panel-open="true"]')) return
      const exit = [...document.querySelectorAll<HTMLButtonElement>('.experience-page[data-overlays-hidden="true"] .experience-overlay-toggle[aria-pressed="true"], .experience-page[data-overlays-hidden="true"] .experience-mobile-immersive[aria-pressed="true"]')]
        .find((button) => button.getClientRects().length > 0)
      if (!exit) return
      exit.click()
      e.preventDefault()
    }
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  }, [])
  const loading = <div className="cz-stack-loading cz-stack-loading-act" role="status" style={frame ? { backgroundImage: `url(${frame})` } : undefined}>
    <span>{act === 'logic' ? bi('正在打开加法实验', 'Opening the adder') : bi('正在打开尺度旅程：从手机到原子', 'Opening the journey from a phone to atoms')}</span>
  </div>
  return <div className="cz-root" data-act={act}>
    {act === 'stack'
      ? <StackAct controls={controls} initialShot={back?.shot ?? shot} initialLayer={back?.layer ?? layer} initialProgress={back ? 0 : progress} initialPaused={back ? false : paused}
        initialView={back ? back.view : undefined} onJourney={go('journey')} onLogic={go('logic')} onPrefetch={preloadJourney} />
      : <Suspense fallback={loading}>
        <PublishAct act={act} />
        <JourneyAct controls={controls} initialLogic={act === 'logic'} backdrop={frame} onOpening={toOpening} />
      </Suspense>}
  </div>
}
