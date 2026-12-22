import { ArrowCounterClockwise, ArrowRight, CircleHalf, Drop, FastForward, Heartbeat as Pulse, Lightning, Heart as HeartIcon, SpeakerHigh, SpeakerSlash } from '@phosphor-icons/react'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState } from '~/components/experiences/useShareableState'
import { Action, Card, Hint, ModeBar, Tabs, Tool, Tools, Transport, WorldStage, WorldTitle } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { readNumber, readOption } from '~/lib/share-state'
import { PLACES, type Place } from './circuit'
import { BEAT, FOLLOW, FRONT, PINS, RATES, STEPS, TRIP, WAVE, WAVES, type PinId, type StepId, type WaveId } from './content'
import type { View } from './Heart'
import { FASTEST, REST, SLOWEST, STROKE, timesAt, volumeAt } from './model'
import { Scene, type Mode } from './Scene'
import { Thump } from './sound'
import { Shares, Trace } from './Strip'
import { newTrip } from './Tour'
import './styles/heartbeat.css'

const modes = ['beat', 'open', 'follow', 'signal', 'rate'] as const satisfies readonly Mode[]
const NONE: readonly PinId[] = []
/** How much slower than life the red cell is followed. */
const TRIP_SLOW = 2.5

function Heartbeat({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n(), incoming = useIncomingShareState()
  const [mode, setMode] = useState<Mode>(() => readOption(incoming, 'mode', modes, 'beat')), [step, setStep] = useState<StepId>(() => readOption(incoming, 'step', STEPS, 'rooms')), [wave, setWave] = useState<WaveId>(() => readOption(incoming, 'wave', WAVES, 'start'))
  const [rate, setRate] = useState(() => Math.round(readNumber(incoming, 'rate', REST, { min: SLOWEST, max: FASTEST }))), [cut, setCut] = useState(() => readNumber(incoming, 'cut', 1, { min: 0, max: 1 }))
  const [running, setRunning] = useState(true), [seen, setSeen] = useState(false), [picked, setPicked] = useState<PinId | null>(null), [reset, setReset] = useState(0), [sound, setSound] = useState(false)
  const beatRate = mode === 'rate' ? rate : REST, view = useRef<View>({ ms: 0, rate: beatRate, step: 0, open: 0, cut: 'outlet', wave: false, blood: false }), trip = useRef(newTrip(readNumber(incoming, 'trip', 0, { min: 0, max: 1 }))), spin = useRef(true)
  /** Where a step ends, in milliseconds of the running clock; the picture waits there. */
  const hold = useRef<number | null>(null), thump = useRef<Thump | null>(null), shown = useRef(0)
  const [now, setNow] = useState({ part: 0, volume: 98, place: 'ra' as Place, share: 0 })
  const told = mode === 'open' ? BEAT[step] : mode === 'signal' ? WAVE[wave] : null, free = mode === 'open' && step === 'rooms'
  const slow = told ? told.slow : mode === 'follow' ? TRIP_SLOW : 1
  view.current.open = mode === 'beat' || mode === 'rate' ? 0 : mode === 'open' ? free ? cut : 1 : 0; view.current.cut = mode === 'open' && step !== 'push' && step !== 'rest' ? 'rooms' : 'outlet'; view.current.wave = mode === 'signal'; view.current.blood = mode === 'open' || mode === 'follow'
  if (view.current.rate !== beatRate) { view.current.ms = (view.current.ms % timesAt(view.current.rate).beat) / timesAt(view.current.rate).beat * timesAt(beatRate).beat; view.current.rate = beatRate }
  useShareableState({ state: mode === 'open' ? { mode, step, cut: Math.round(cut * 100) / 100 } : mode === 'signal' ? { mode, wave } : mode === 'rate' ? { mode, rate } : mode === 'follow' ? { mode, trip: Math.round(now.share * 20) / 20 } : { mode } })
  useEffect(() => () => thump.current?.close(), [])

  const tick = useCallback((dt: number) => {
    const v = view.current, before = v.ms
    v.step = running ? dt * 1000 / slow : 0; v.ms += v.step
    if (hold.current !== null && v.ms >= hold.current) { v.step = Math.max(0, hold.current - before); v.ms = hold.current; hold.current = null; setRunning(false); setSeen(true) }
    const t = timesAt(v.rate), passed = (at: number) => Math.floor((v.ms - at) / t.beat) > Math.floor((before - at) / t.beat)
    if (v.step) { if (passed(t.shut)) thump.current?.play(true); if (passed(t.stop)) thump.current?.play(false) }
    if ((shown.current += dt) > .1) { shown.current = 0; const p = trip.current, part = ((v.ms % t.beat) + t.beat) % t.beat; setNow({ part, volume: volumeAt(v.ms, t), place: p.place, share: p.share }) }
  }, [running, slow])

  const play = (span?: [number, number]) => { if (span) { view.current.ms = span[0]; hold.current = span[1] } else hold.current = null; setSeen(!span); setRunning(true) }
  const goBeat = (s: StepId) => { setMode('open'); setStep(s); setPicked(null); play(BEAT[s].span?.(timesAt(REST))) }
  const goWave = (w: WaveId) => { setMode('signal'); setWave(w); setPicked(null); play(WAVE[w].span?.(timesAt(REST))) }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (mode === 'open') goBeat(step); if (mode === 'signal') goWave(wave) }, [])
  const enter = (m: Mode) => { if (m === 'open') return goBeat(mode === 'open' ? step : 'rooms'); if (m === 'signal') return goWave('start'); setMode(m); setPicked(null); spin.current = true; play(); if (m === 'follow') trip.current.seek = 0 }
  const again = () => { setPicked(null); play(told?.span?.(timesAt(REST))) }
  const onward = () => {
    if (mode === 'open') { const n = STEPS[STEPS.indexOf(step) + 1]; return n ? goBeat(n) : enter('follow') }
    const n = WAVES[WAVES.indexOf(wave) + 1]; return n ? goWave(n) : enter('rate')
  }
  const toggle = useCallback(() => { hold.current = null; setSeen(true); setRunning(r => !r) }, [])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPicked(null)
      if (e.code !== 'Space' || mode === 'beat' || (e.target as HTMLElement)?.closest('input,button,a,textarea')) return
      e.preventDefault(); toggle()
    }
    window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key)
  }, [mode, toggle])
  const scrub = (v: number) => { hold.current = null; setSeen(true); setRunning(false); view.current.ms = v; setNow(n => ({ ...n, part: v, volume: volumeAt(v, timesAt(REST)) })) }
  const name = useCallback((id: PinId) => tx(PINS[id].name), [tx]), beat = timesAt(REST).beat, shot = told ? told.shot : mode === 'follow' ? FOLLOW : FRONT
  const pins = free && cut < .7 ? NONE : told ? told.pins : NONE, stop = PLACES[(PLACES.indexOf(now.place) + 1) % PLACES.length], share = Math.round(now.volume)

  return (
    <WorldStage id="heartbeat" label={tx('心脏跳一下')} controls={controls} shade="side">
      <Scene view={view} trip={trip} mode={mode} shot={shot} shotKey={mode === 'open' ? step : mode === 'signal' ? wave : mode === 'follow' ? 'follow' : 'front'} reset={reset} spin={spin} pins={pins} picked={picked} pinName={name} onPick={setPicked} onTick={tick} />
      {mode === 'beat' && (
        <WorldTitle opening kicker={tx('这就是平静时的速度')} title={tx('心脏跳一下')} text={tx('一天约十万次，从不停工。每一下之间，它都偷偷歇了一会儿。打开看看里面。')}>
          <Action primary icon={CircleHalf} onClick={() => goBeat('rooms')}>{tx('剖开看看')}</Action>
        </WorldTitle>
      )}
      {told && (
        <>
          {mode === 'open' ? <Tabs label={tx('一跳分四步')} value={step} onChange={goBeat} tabs={STEPS.map(id => ({ id, label: tx(BEAT[id].tab) }))} />
            : <Tabs label={tx('信号怎么跑')} value={wave} onChange={goWave} tabs={WAVES.map(id => ({ id, label: tx(WAVE[id].tab) }))} />}
          <WorldTitle title={tx(told.title)} text={tx(told.text)}>
            <Action primary={seen} icon={ArrowRight} onClick={onward}>{tx(told.next)}</Action>
            {told.span && <Action icon={ArrowCounterClockwise} onClick={again}>{tx('再看一次')}</Action>}
          </WorldTitle>
          {mode === 'signal' && <Trace view={view} label={tx('心电图')} note={tx('示意曲线')} />}
          {free ? <Transport label={tx('剖开多少')} value={cut} onChange={setCut} start={tx('合上')} end={tx('剖开')} note={tx('跳动放慢 3 倍。血细胞画大了几百倍。')} />
            : <Transport label={tx('这一跳的进度')} value={now.part} max={beat} step={1} onChange={scrub} playing={running} onPlay={toggle} playLabel={tx(running ? '暂停' : '播放')}
              readout={mode === 'open' ? `${tx('左心室')} ${share} ${tx('毫升')}` : `${(now.part / 1000).toFixed(2)} ${tx('秒')}`} note={`${tx('放慢')} ${slow} ${tx('倍')}`} />}
        </>
      )}
      {mode === 'follow' && (
        <>
          <WorldTitle kicker={tx('跟着一个红细胞')} title={tx(TRIP[now.place].title)} text={tx(TRIP[now.place].text)}>
            <Action primary icon={FastForward} onClick={() => { trip.current.jump = stop; setRunning(true) }}>{tx('跳到下一站')}</Action>
          </WorldTitle>
          <Transport label={tx('这一圈走到哪')} value={now.share} onChange={v => { trip.current.seek = v; setNow(n => ({ ...n, share: v })) }} start={tx('回心脏')} end={tx('到全身')} playing={running} onPlay={toggle} playLabel={tx(running ? '暂停' : '播放')} note={tx('放慢 2.5 倍。肺和全身的血管是示意，真走一圈约一分钟。')} />
        </>
      )}
      {mode === 'rate' && (
        <>
          <Tabs label={tx('你在做什么')} value={RATES.find(r => r.rate === rate)?.id ?? 'free'} onChange={id => { const r = RATES.find(x => x.id === id); if (r) setRate(r.rate) }} tabs={RATES.map(r => ({ id: r.id as string, label: tx(r.name) }))} />
          <WorldTitle title={tx(rate >= 130 ? '跳得快，省的是休息' : rate <= 58 ? '跳得慢，歇得久' : '每一跳，都有一段休息')} text={tx('拖动滑块，让它快起来。用力的时间只短了一点，被压缩的主要是休息。而心室正是在休息时灌满血的。')}>
            <Action primary={rate < 150} icon={Lightning} onClick={() => setRate(rate < 150 ? 170 : REST)}>{tx(rate < 150 ? '冲刺试试' : '慢下来')}</Action>
          </WorldTitle>
          <Shares rate={rate} work={tx('用力')} rest={tx('休息')} seconds={tx('秒')} note={`${tx('每分钟送出约')} ${(rate * STROKE / 1000).toFixed(1)} ${tx('升')} · ${tx('按每次 60 毫升估算')}`} />
          <Transport label={tx('心率')} min={SLOWEST} max={FASTEST} step={1} value={rate} onChange={setRate} start={tx('慢')} end={tx('快')} readout={`${rate} ${tx('次/分')}`} />
        </>
      )}
      {picked && <Card title={tx(PINS[picked].name)} onClose={() => setPicked(null)} closeLabel={tx('关闭')}><p>{tx(PINS[picked].text)}</p></Card>}
      <ModeBar label={tx('选择看什么')} value={mode} onChange={enter} modes={[
        { id: 'beat', label: tx('跳动'), icon: HeartIcon }, { id: 'open', label: tx('剖开'), icon: CircleHalf }, { id: 'follow', label: tx('跟着血走'), icon: Drop }, { id: 'signal', label: tx('电信号'), icon: Lightning }, { id: 'rate', label: tx('调心率'), icon: Pulse },
      ]} />
      {mode === 'beat' && <Hint>{tx('拖动转一圈 · 滚轮或双指缩放')}</Hint>}
      <Tools>
        <Tool icon={sound ? SpeakerHigh : SpeakerSlash} pressed={sound} label={tx('心跳声')} onClick={() => setSound((thump.current ??= new Thump()).toggle())} />
        <Tool icon={ArrowCounterClockwise} label={tx('复位')} onClick={() => { setReset(n => n + 1); spin.current = true }} />
      </Tools>
    </WorldStage>
  )
}
export { Heartbeat as worldRenderer }
