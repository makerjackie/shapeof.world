import './styles/ChipZoom.css'
import { lazy, Suspense, useState } from 'react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState } from '~/components/experiences/useShareableState'
import { useExperienceI18n } from '~/i18n/experience'
import { readBoolean, readNumber, readOption } from '~/lib/share-state'
import { preloadJourney } from './journey-preload'
import { StackAct } from './stack/StackAct'
import { SHOTS } from './stack/shots'
import { BUILD_ORDER } from './stack/sky130'

const JourneyAct = lazy(() => import('./JourneyAct').then((m) => ({ default: m.JourneyAct })))

/**
 * The world is a sequence of acts sharing one serialisable state (`s=a:…,v:…,l:…`).
 *
 *   stack    opening: a real chip's wiring stack (C1)          v = shot, l = level being patterned,
 *                                                              t = progress 0–1 within the level, p = paused
 *   journey  continuous zoom, phone → atoms (C0 version, to be rebuilt)
 *   logic    the adder lab (C0 version, to be rebuilt)
 *   litho    the EUV scanner                                   reserved
 *   fab      build a transistor step by step                   reserved
 *   bench    resolution bench (wavelength, NA, k1)             reserved
 */
export const ACTS = ['stack', 'journey', 'logic'] as const
export type Act = typeof ACTS[number]

function queryParam(name: string) {
  return typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get(name)
}

export function ChipZoom({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n()
  const incoming = useIncomingShareState()
  const [act, setAct] = useState<Act>(() => {
    // Older direct links (?stage=…, ?mode=logic) still open the journey they pointed at.
    if (queryParam('mode') === 'logic') return 'logic'
    if (queryParam('stage') || queryParam('view')) return 'journey'
    return readOption(incoming, 'a', ACTS, 'stack')
  })
  const [shot] = useState(() => readOption(incoming, 'v', SHOTS, 'corner'))
  const [layer] = useState(() => readOption(incoming, 'l', BUILD_ORDER, 'li1'))
  const [progress] = useState(() => readNumber(incoming, 't', 0, { min: 0, max: 1 }))
  const [paused] = useState(() => readBoolean(incoming, 'p', false))
  // The opening's last frame, shown while the journey's code and layout arrive (no black flash).
  const [frame, setFrame] = useState<string | null>(null)
  const go = (next: Act) => (still: string | null) => { preloadJourney(); setFrame(still); setAct(next) }
  const loading = <div className="cz-stack-loading cz-stack-loading-act" role="status" style={frame ? { backgroundImage: `url(${frame})` } : undefined}>
    <span>{tx('正在展开真实版图')}</span>
  </div>
  return <div className="cz-root" data-act={act}>
    {act === 'stack'
      ? <StackAct controls={controls} initialShot={shot} initialLayer={layer} initialProgress={progress} initialPaused={paused}
        onJourney={go('journey')} onLogic={go('logic')} onPrefetch={preloadJourney} />
      : <Suspense fallback={loading}>
        <JourneyAct controls={controls} initialLogic={act === 'logic'} backdrop={frame} onOpening={() => setAct('stack')} />
      </Suspense>}
  </div>
}
