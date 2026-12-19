import './styles/ChipZoom.css'
import { lazy, Suspense, useState } from 'react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState } from '~/components/experiences/useShareableState'
import { useExperienceI18n } from '~/i18n/experience'
import { readBoolean, readNumber, readOption } from '~/lib/share-state'
import { StackAct } from './stack/StackAct'
import { SHOTS } from './stack/shots'
import { BUILD_ORDER } from './stack/sky130'

const JourneyAct = lazy(() => import('./JourneyAct').then((m) => ({ default: m.JourneyAct })))

/**
 * The world is a sequence of acts sharing one serialisable state (`s=a:…,v:…,l:…`).
 *
 *   stack    opening: a real chip's wiring stack (C1)          v = shot, l = layer being built,
 *                                                              t = scan progress 0–1, p = paused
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
  const [layer] = useState(() => readOption(incoming, 'l', BUILD_ORDER, 'met3'))
  const [progress] = useState(() => readNumber(incoming, 't', 0, { min: 0, max: 1 }))
  const [paused] = useState(() => readBoolean(incoming, 'p', false))
  return <div className="cz-root" data-act={act}>
    {act === 'stack'
      ? <StackAct controls={controls} initialShot={shot} initialLayer={layer} initialProgress={progress} initialPaused={paused} onJourney={() => setAct('journey')} onLogic={() => setAct('logic')} />
      : <Suspense fallback={<div className="cz-stack-loading" role="status">{tx('正在展开真实版图')}</div>}>
        <JourneyAct controls={controls} initialLogic={act === 'logic'} onOpening={() => setAct('stack')} />
      </Suspense>}
  </div>
}
