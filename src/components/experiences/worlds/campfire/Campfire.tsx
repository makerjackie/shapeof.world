import './styles/Campfire.css'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState } from '~/components/experiences/useShareableState'
import { useWorldReducedMotion } from '~/lib/world-motion'
import { WorldStage } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { START_NM, type Observation } from './thermal'
import { FireSteps } from './FireSteps'
import { FireScene } from './FireScene'
import { isCandle, readHistorySetup, readSetup, type FlameStep, type Setup, type Stop } from './journey'

const CandleScene = lazy(() => import('./candle/CandleScene'))
const legacyCandle = () => typeof location !== 'undefined' && new URLSearchParams(location.search).get('scene') === 'candle'

export function Campfire({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n()
  const incoming = useIncomingShareState()
  const calm = useWorldReducedMotion()
  const [arrival,setArrival] = useState(() => ({ entry:readSetup(incoming,legacyCandle(),calm), visit:0 }))
  useEffect(() => {
    const path = location.pathname
    const back = () => {
      if (location.pathname !== path) return
      const entry = readHistorySetup(location.search,calm)
      // A history entry can also change fuel, slice, camera and pause.
      // Dispose the previous simulation just as on a fresh shared visit.
      setArrival(previous => ({ entry, visit:previous.visit + 1 }))
    }
    window.addEventListener('popstate',back)
    return () => window.removeEventListener('popstate',back)
  },[calm])
  return <WorldStage id="campfire" label={tx('篝火与蜡烛')} controls={controls} shade="none">
    <FireVisit key={arrival.visit} entry={arrival.entry} controls={controls}/>
  </WorldStage>
}

function FireVisit({ entry, controls }: { entry: Setup; controls: ExperienceControls }) {
  const [now,setNow] = useState<Stop>(entry.at)
  const initialNm = entry.observation?.nm ?? START_NM
  const [observation,setObservation] = useState<Observation>(entry.observation ?? { nm:initialNm, via:'ready' })
  const [covered,setCovered] = useState(false)
  // Browser activation can predate this visit. Remember only input here,
  // including a tap while the simulation is loading or the header is muted.
  const audioGesture = useRef(false)
  useEffect(() => {
    const events = new AbortController()
    const remember = (event: Event) => {
      if (!event.isTrusted || document.hidden) return
      audioGesture.current = true
      events.abort()
    }
    for (const type of ['pointerdown', 'keydown', 'click']) {
      window.addEventListener(type, remember, { capture:true, passive:true, signal:events.signal })
    }
    return () => events.abort()
  }, [])
  const last = useRef<Setup>(entry)
  const enter = useRef<((step: FlameStep) => void) | null>(null)
  const candle = isCandle(now)
  const go = (step: Stop) => {
    controls.registerInteraction()
    const nextCandle = isCandle(step)
    if (candle !== nextCandle) {
      const url = new URL(location.href)
      if (nextCandle) url.searchParams.set('scene','candle')
      else url.searchParams.delete('scene')
      url.searchParams.delete('s')
      history.replaceState(history.state,'',url)
      setCovered(false)
    }
    if (!isCandle(step) && !candle) enter.current?.(step)
    setNow(step)
  }
  return <div className="cf-experience" data-candle={candle}>
    {isCandle(now) ? <Suspense fallback={<div className="cf-world"/>}>
      <CandleScene step={now} select={go} startPaused={last.current.paused} audioGesture={audioGesture}
        onPause={paused => { last.current = { ...last.current, paused } }}/>
    </Suspense> : <FireScene observation={observation} audioGesture={audioGesture}
      onRead={nm => setObservation({ nm, via:'manual' })}
      onReset={() => setObservation({ nm:initialNm, via:'ready' })} controls={controls} step={now} home={last} navigate={enter} onStep={setNow} onCover={setCovered}/>}
    {!covered && <FireSteps now={now} go={go} observed={observation.via !== 'ready'}
      show={() => setObservation({ nm:initialNm === 620 ? 550 : 620, via:'demo' })}/>}
  </div>
}
