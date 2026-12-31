import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import {
  AirplaneTakeoff, ArrowCounterClockwise, Barcode, Crosshair, Hand, Info, Moon, Package, Pause, Play, Scissors,
  SpeakerHigh, SpeakerSlash, SuitcaseRolling, Sun,
} from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { GUIDE_AUTOPLAY_EVENT } from '~/components/experiences/guide-events'
import { useIncomingShareState, useShareableState } from '~/components/experiences/useShareableState'
import {
  useAudioTransport, Action, Card, Hint, StepBar, Tool, Tools, Transport, WorldStage, WorldTitle, type Step,
} from '~/components/experiences/world-kit'
import { useI18n } from '~/i18n'
import { useExperienceI18n } from '~/i18n/experience'
import { useSiteBgm } from '~/lib/site-bgm'
import { useWorldReducedMotion } from '~/lib/world-motion'
import { listenToCard, returnToTrigger } from './card'
import { createDirector, sectionName, shared, type Director } from './director'
import { HELD } from './Hold'
import { BOOK, clock, isLab, minuteAt, type Chapter } from './model'
import { Scene } from './Scene'
import { REFERENCES, SCRIPT, tell } from './script'
import { createAirportSound } from './sound'
import './styles/airport.css'

function useAirportSound(director: Director) {
  const { muted, toggleMuted } = useSiteBgm()
  const mixer = useRef<ReturnType<typeof createAirportSound> | null>(null)
  useEffect(() => {
    const sound = createAirportSound()
    mixer.current = sound
    director.setSound(sound)
    return () => { sound.dispose(); director.setSound(null); mixer.current = null }
  }, [director])
  useEffect(() => {
    if (muted) { mixer.current?.mute(); return }
    function unlock() { void mixer.current?.enable() }
    window.addEventListener('pointerdown', unlock, true)
    window.addEventListener('keydown', unlock, true)
    return () => {
      window.removeEventListener('pointerdown', unlock, true)
      window.removeEventListener('keydown', unlock, true)
    }
  }, [muted])
  function toggle() {
    if (toggleMuted()) mixer.current?.mute()
    else void mixer.current?.enable().then(ok => { if (ok) mixer.current?.cue('click') })
  }
  return { mixer, muted, toggle }
}

export function Airport({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n()
  const { locale } = useI18n()
  const incoming = useIncomingShareState()
  const reduced = useWorldReducedMotion()
  const [director] = useState(() => createDirector(incoming, reduced))
  const [failed, setFailed] = useState(false)
  const audio = useAirportSound(director)
  const v = useSyncExternalStore(director.subscribe, director.snapshot, director.snapshot)
  const p = director.schedule()
  const { step, paused, note, cut, night } = v
  const syncAudio = useAudioTransport(!paused && v.u < 1, step)
  const opening = step === 'counter', lab = isLab(step) ? step : null
  const manual = !failed && (v.zoom !== 1 || v.lift !== 0 || v.turn !== 0)
  const prompt = SCRIPT[step]
  const title = tx(prompt.title)
  const split = opening && locale === 'zh' ? title.indexOf('是如何') : -1
  const [source, url] = REFERENCES[prompt.reference]
  const minute = minuteAt(step, v.u, p), time = clock(minute)
  const stamp = opening ? tx('湾港国际机场') : time
  const lost = Math.round(v.delay)
  const summary = [title, time, lost > 0 && tx(HELD[v.task === 'fuel' ? 'fuel' : 'delay']) + ' +' + lost + ' ' + tx('分钟')].filter(Boolean).join(' · ')
  useShareableState({ state: shared(v), summary, question: tx('一样东西晚了，哪些会跟着晚？') })
  useEffect(() => { director.reduce(reduced) }, [director, reduced])
  const infoLabel = tx('查看这一幕的依据')
  const sourceLink = useRef<HTMLAnchorElement>(null)
  const dismiss = useCallback(() => {
    if (!director.view.note) return
    const stage = sourceLink.current?.closest('.wk')
    const owner = document.activeElement
    director.inspect()
    if (stage) requestAnimationFrame(() => returnToTrigger(stage, infoLabel, owner))
  }, [director, infoLabel])
  useEffect(() => {
    const stage = sourceLink.current?.closest('.wk')
    if (note && stage) return listenToCard(stage, dismiss)
  }, [note, dismiss])
  useEffect(() => {
    function play(e: Event) {
      const { worldId, playing } = (e as CustomEvent).detail ?? {}
      if (worldId !== 'airport' || !playing) return
      if (director.view.note) director.inspect()
      if (director.view.paused || director.view.u === 1) director.toggle()
    }
    window.addEventListener(GUIDE_AUTOPLAY_EVENT, play)
    return () => window.removeEventListener(GUIDE_AUTOPLAY_EVENT, play)
  }, [director])

  const steps: Step<Chapter>[] = BOOK.map(([id, chapter, seconds]) => ({
    id, chapter, title: tx(SCRIPT[id].title),
    seconds: !isLab(id) ? seconds + .52 : v.tried ? 27 : 5,
    enter: () => director.enter(id, step === 'climb' && id === 'counter'),
    show: isLab(id) ? () => director.lean(10) : undefined,
  }))
  const description = failed && lab ? tx('行李晚 10 分钟，飞机只晚 2 分钟。加油晚 10 分钟，飞机要晚 8 分钟。') : tx(tell(step, minute, p))
  const cutLabel = tx(cut ? '合拢剖面' : sectionName(step))
  const timer = !failed && paused && !lab && !note
  const toggleLabel = tx(v.u === 1 || director.finished() ? '重播这一幕' : paused ? '播放' : '暂停')
  const again = !failed && lab && !director.movable()
  return (
    <WorldStage id="airport" label={tx(SCRIPT.counter.title)} controls={controls}>
      <Scene director={director} mixer={audio.mixer} failed={failed} setFailed={setFailed} />
      <WorldTitle key={step} className={'airport-copy airport-' + step} opening={opening}
        kicker={stamp}
        title={split > 0 ? <>{title.slice(0, split)}<br />{title.slice(split)}</> : title}
        text={description}>
        {manual ? <Action outline icon={Crosshair} onClick={director.track}>{tx('回到跟拍')}</Action>
          : again ? <Action outline icon={Hand} onClick={() => director.enter(step)}>{tx('回到路上')}</Action>
          : !failed && (step === 'sort' || step === 'load') ? <Action outline icon={Scissors} onClick={director.section}>{cutLabel}</Action>
          : step === 'climb' && v.u > .5 ? <Action outline icon={Hand} onClick={() => director.enter('delay')}>{tx('回去再拖一次')}</Action>
          : null}
      </WorldTitle>
      {note && <Card kicker={tx('湾港国际机场 · 情景示意')} title={tx(prompt.heading)}
        closeLabel={tx('关闭说明')} onClose={dismiss}>
        <p>{tx(prompt.detail)}</p>
        <a ref={sourceLink} href={url} target="_blank" rel="noreferrer">{tx(source)} ↗</a>
      </Card>}
      {timer && <Transport label={tx('镜头进度')} value={v.u} readout={time} onChange={director.skip}
        playing={false} playLabel={toggleLabel} onPlay={director.toggle} />}
      <StepBar world="airport" label={tx('选择机场环节')} now={step} steps={steps} shown={!!lab && v.tried}
        chapters={[
          { id: 'hall', label: tx('交运'), icon: SuitcaseRolling },
          { id: 'below', label: tx('分拣'), icon: Barcode },
          { id: 'apron', label: tx('拖住它'), icon: Hand },
          { id: 'hold', label: tx('装机'), icon: Package },
          { id: 'leave', label: tx('起飞'), icon: AirplaneTakeoff },
        ]} />
      {!failed && opening && !timer && !note && <Hint>{tx('拖动环绕 · 双指或滚轮缩放')}</Hint>}
      {!note && <Tools>
        {!failed && !timer && <Tool icon={paused || v.u === 1 ? Play : Pause} label={toggleLabel} onClick={() => { syncAudio(); director.toggle() }} />}
        {!failed && !opening && (manual || (step !== 'sort' && step !== 'load')) &&
          <Tool icon={Scissors} label={cutLabel} pressed={cut} onClick={director.section} />}
        <Tool icon={Info} label={infoLabel} onClick={director.inspect} />
        {!failed && <Tool icon={night ? Sun : Moon} label={tx(night ? '恢复日光' : '切换夜景')} pressed={night} onClick={director.toggleNight} />}
        <Tool icon={ArrowCounterClockwise} label={tx('复原视角和条件')} onClick={director.reset} />
        <Tool icon={audio.muted ? SpeakerSlash : SpeakerHigh} label={tx('机场现场声')} pressed={!audio.muted} onClick={audio.toggle} />
      </Tools>}
    </WorldStage>
  )
}
