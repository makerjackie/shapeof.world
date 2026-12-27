import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import {
  AirplaneLanding, AirplaneTakeoff, ArrowCounterClockwise, ClockCountdown, Crosshair,
  Info, Moon, Pause, Play, Scissors, SpeakerHigh, SpeakerSlash, SuitcaseRolling, Sun, TrafficSignal, Wrench,
} from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { GUIDE_AUTOPLAY_EVENT } from '~/components/experiences/guide-events'
import { useIncomingShareState, useShareableState } from '~/components/experiences/useShareableState'
import {
  Action, Card, Hint, StepBar, Tool, Tools, Transport, WorldStage, WorldTitle, type Step,
} from '~/components/experiences/world-kit'
import { useI18n } from '~/i18n'
import { useExperienceI18n } from '~/i18n/experience'
import { useSiteBgm } from '~/lib/site-bgm'
import { useWorldReducedMotion } from '~/lib/world-motion'
import { listenToCard, returnToTrigger } from './card'
import { createDirector, sectionName, type Director } from './director'
import { Dispatch, Outcome, WORK } from './Dispatch'
import { BOOK, clock, minuteAt, TARGET, type Chapter } from './model'
import { Scene } from './Scene'
import { REFERENCES, SCRIPT } from './script'
import { SERVICE } from './stations'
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
  const opening = step === 'approach', lab = step === 'delay', runway = step === 'queue'
  const manual = !failed && (v.zoom !== 1 || v.lift !== 0 || v.turn !== 0)
  const prompt = SCRIPT[step]
  const title = tx(prompt.title)
  const split = opening && locale === 'zh' ? title.indexOf('是如何') : -1
  const info = v.station === 'none' ? prompt : SERVICE[v.station]
  const [source, url] = REFERENCES[info.reference]
  const extra = v.station === 'none' ? tx('湾港国际机场 · 情景示意')
    : v.station === 'loader' ? tx('货舱就绪') + ' · ' + clock(p.bags)
      : tx('预计完成') + ' · ' + clock(p[v.station])
  const time = clock(minuteAt(step, v.u, p), true)
  const flight = ['approach', 'touchdown', 'taxi'].includes(step) ? 'BY 217' : step === 'dock' ? 'BY 217 → BY 218' : 'BY 218'
  const stamp = opening ? 'BAYPORT   ·   BY 217' : flight + '   /   ' + time
  const summary = [title, flight, time, v.delay && tx(WORK[v.task]) + ' +' + v.delay + ' ' + tx('分钟')].filter(Boolean).join(' · ')
  useShareableState({ state: { ...v }, summary, question: tx('哪项工作会让下一班也晚点？') })
  useEffect(() => { director.reduce(reduced) }, [director, reduced])
  const infoLabel = tx('查看这一幕的依据')
  const opener = v.station === 'none' ? infoLabel : tx(SERVICE[v.station].label)
  const sourceLink = useRef<HTMLAnchorElement>(null)
  const dismiss = useCallback(() => {
    if (!director.view.note) return
    const stage = sourceLink.current?.closest('.wk')
    const owner = document.activeElement
    director.inspect()
    if (stage) requestAnimationFrame(() => returnToTrigger(stage, opener, owner))
  }, [director, opener])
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
    seconds: id === 'delay' && !v.tried ? 6 : seconds + .52,
    enter: () => director.enter(id, step === 'climb' && id === 'approach'),
    show: id === 'delay' ? () => director.change({ delay: 10 }, true) : undefined,
  }))
  const description = lab && v.tried
    ? tx(p.last === 'both' ? '货舱和客舱同时就绪，还剩 2 分钟。' :
      p.push === TARGET ? '两边都来得及，仍在 17:46 推出。' :
      p.last === 'bags' ? '行李用完了 8 分钟余量，飞机得等它。' :
      v.task === 'clean' ? '原本清洁比加油早结束 2 分钟，推出前还留了 2 分钟。' : '登机要等加油，推出前只留了 2 分钟。')
    : runway && v.occupied
      ? tx(p.blocked === 3 ? '飞机准点推出，要在跑道外多等 3 分钟。' :
        p.blocked ? '晚到的几分钟，抵掉了一部分跑道等待。' : '地面已经晚了至少 3 分钟，不必再多等。')
      : failed && step === 'service' ? tx('17:10。清洁、配餐和加油都在进行。') : tx(prompt.text)
  const cutLabel = tx(cut ? '合拢剖面' : sectionName(step))
  const textAction = !failed && ['transfer', 'sort', 'dispatch', 'dock', 'cabin', 'board', 'service', 'load', 'together'].includes(step)
  const timer = !failed && paused && !lab && !note
  const toggleLabel = tx(v.u === 1 ? '重播这一幕' : paused ? '播放' : '暂停')
  return (
    <WorldStage id="airport" label={tx(SCRIPT.approach.title)} controls={controls}>
      <Scene director={director} mixer={audio.mixer} failed={failed} setFailed={setFailed} />
      <WorldTitle key={step} className={'airport-copy airport-' + step} opening={opening}
        kicker={stamp}
        title={split > 0 ? <>{title.slice(0, split)}<br />{title.slice(split)}</> : title}
        text={description}
        more={lab ? <Dispatch director={director} view={v} schedule={p} /> :
          runway || step === 'climb' ? <Outcome p={p} queue={runway} /> : undefined}>
        {manual && !lab ? <Action outline icon={Crosshair} onClick={director.track}>{tx('回到跟拍')}</Action>
          : runway ? <Action outline icon={TrafficSignal} onClick={() => director.change({ occupied: !v.occupied })}>
            {tx(v.occupied ? '恢复正常放行' : '前机多占 3 分钟')}
          </Action>
          : textAction ? <Action outline icon={Scissors} onClick={director.section}>{cutLabel}</Action>
          : step === 'climb' ? <Action outline icon={ClockCountdown} onClick={() => director.enter('delay')}>
            {tx('比较另一个环节')}
          </Action> : null}
      </WorldTitle>
      {note && <Card kicker={extra} title={tx(info.heading)}
        closeLabel={tx('关闭说明')} onClose={dismiss}>
        <p>{tx(info.detail)}</p>
        <a ref={sourceLink} href={url} target="_blank" rel="noreferrer">{tx(source)} ↗</a>
      </Card>}
      {timer && <Transport label={tx('镜头进度')} value={v.u} readout={time} onChange={director.skip}
        playing={false} playLabel={toggleLabel} onPlay={director.toggle} />}
      <StepBar world="airport" label={tx('选择机场环节')} now={step} steps={steps} shown={lab && v.tried}
        chapters={[
          { id: 'arrival', label: tx('落地'), icon: AirplaneLanding },
          { id: 'connect', label: tx('转机'), icon: SuitcaseRolling },
          { id: 'turn', label: tx('过站'), icon: Wrench },
          { id: 'control', label: tx('调度'), icon: ClockCountdown },
          { id: 'departure', label: tx('起飞'), icon: AirplaneTakeoff },
        ]} />
      {!failed && opening && !timer && !note && <Hint>{tx('拖动环绕 · 双指或滚轮缩放')}</Hint>}
      {!note && <Tools>
        {!failed && !timer && <Tool icon={paused || v.u === 1 ? Play : Pause} label={toggleLabel} onClick={director.toggle} />}
        {!failed && (!textAction || manual) && <Tool icon={Scissors} label={cutLabel} pressed={cut} onClick={director.section} />}
        {lab && manual && <Tool icon={Crosshair} label={tx('回到跟拍')} onClick={director.track} />}
        <Tool icon={Info} label={infoLabel} onClick={director.inspect} />
        {!failed && <Tool icon={night ? Sun : Moon} label={tx(night ? '恢复日光' : '切换夜景')} pressed={night} onClick={director.toggleNight} />}
        <Tool icon={audio.muted ? SpeakerSlash : SpeakerHigh} label={tx('机场现场声')} pressed={!audio.muted} onClick={audio.toggle} />
        <Tool icon={ArrowCounterClockwise} label={tx('复原视角和条件')} onClick={director.reset} />
      </Tools>}
    </WorldStage>
  )
}
