import { useCollector } from '~/components/cabinet/collect'
import { ArrowCounterClockwise, ArrowsClockwise, CircleHalf, Drop, Heart as HeartIcon, Heartbeat as Pulse, Lightning } from '@phosphor-icons/react'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState } from '~/components/experiences/useShareableState'
import { Action, Card, Hint, StepBar, Tool, Tools, Transport, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { readBoolean, readNumber, readOption, type ShareState } from '~/lib/share-state'
import { useWorldReducedMotion } from '~/lib/world-motion'
import { subscribeWorldPlayback } from '~/lib/world-playback'
import { LEGS, legAt, type Leg, type Place } from './circuit'
import { BEAT, FOLLOW, FRONT, PINS, STEPS, SURFACE, TRIP, WAVE, WAVES, type PinId, type StepId, type WaveId } from './content'
import type { View } from './Heart'
import { crossed, FASTEST, poseAt, REST, retime, SLOWEST, STROKE, timesAt, volumeAt } from './model'
import { Scene, type Mode } from './Scene'
import { SoundCheck, type SoundGesture } from './SoundCheck'
import { addMark, CYCLE as NORMAL, INTERVAL, LAST_MS, onTick, SLOW_MO, SOUND, SOUNDMARKS, soundWindow, valveSound, type SoundId, type SoundMarks } from './sounds'
import { Shares, Trace } from './Strip'
import { newTrip } from './Tour'
import { useHeartSound } from './useHeartSound'
import './styles/heartbeat.css'

const modes = ['beat', 'open', 'follow', 'signal', 'rate'] as const satisfies readonly Mode[]
const NONE: readonly PinId[] = []
const CORONARY: readonly PinId[] = ['coronary']
const TRIP_SLOW = 2.5
const phase = (ms: number) => ms % NORMAL.beat

function Heartbeat({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n(), incoming = useIncomingShareState(), reduced = useWorldReducedMotion()
  const [mode, setMode] = useState<Mode>(() => readOption(incoming, 'mode', modes, 'beat'))
  const [surface, setSurface] = useState(() => readOption(incoming, 'detail', ['cut', 'surface'], 'cut') === 'surface')
  const [step, setStep] = useState<StepId>(() => readOption(incoming, 'step', STEPS, 'rooms'))
  const checking = mode === 'open' && step === 'sounds'
  const [marks, setMarks] = useState<SoundMarks>(() => checking ? readOption(incoming, 'marks', SOUNDMARKS, 'none') : 'none')
  const pending = useRef<SoundId | null>(null)
  const [wave, setWave] = useState<WaveId>(() => readOption(incoming, 'wave', WAVES, 'start'))
  const [cut, setCut] = useState(() => readNumber(incoming, 'cut', 1, { min: 0, max: 1 }))
  const [rate, setRate] = useState(() => Math.round(readNumber(incoming, 'rate', REST, { min: SLOWEST, max: FASTEST })))
  const [picked, setPicked] = useState<PinId | null>(() => {
    const visible = mode === 'open' && (step !== 'rooms' || cut >= .92) ? BEAT[step].pins
      : mode === 'signal' ? WAVE[wave].pins : mode === 'beat' && surface ? CORONARY : NONE
    return readOption<PinId | ''>(incoming, 'pin', visible, '') || null
  })
  const [tried, setTried] = useState(checking ? marks !== 'none' : (mode === 'rate' && rate !== REST) || (mode === 'open' && (cut < 1 || !!picked)))
  const [reset, setReset] = useState(0)
  const player = useHeartSound()

  const free = mode === 'open' && step === 'rooms'
  const told = mode === 'open' ? BEAT[step] : mode === 'signal' ? WAVE[wave] : null
  const slow = told?.slow ?? (mode === 'follow' ? TRIP_SLOW : 1)
  const span = told?.span?.(NORMAL)
  const still = checking || (readBoolean(incoming, 'still', false) && (mode === 'follow' || !!span))
  const initial = still || mode === 'follow' ? readNumber(incoming, 'ms', 0, { min: 0, max: checking ? LAST_MS : NORMAL.beat }) : span?.[0] ?? 0
  const start = checking ? onTick(initial) : initial
  const [running, setPlaying] = useState(!still)
  // A release or a step change can occur between the DOM and the canvas
  // commits. Stop the simulation clock before another frame can sound.
  const playing = useRef(!still)
  const setRunning = useCallback((value: boolean) => { playing.current = value; setPlaying(value) }, [])
  const spin = useRef(true)
  const view = useRef<View>({
    ms: start, step: 0, rate: mode === 'rate' ? rate : REST, open: 0, cut: 'outlet', wave: false,
    blood: 0, ready: false, tracking: false, focus: null,
  })
  const trip = useRef(newTrip(readNumber(incoming, 'trip', 0, { min: 0, max: 1 })))
  const [now, setNow] = useState(() => ({ part: phase(start), place: 'ra' as Place, share: trip.current.share }))
  // Schedule the two comparison sounds only once the matching valve cue reaches the DOM.
  useLayoutEffect(() => { if (checking) player.present(now.part) }, [checking, now, player])
  // A short lead-in gives the camera time to reach the valve before the sound.
  const hold = useRef<number | null>(still ? null : span?.[1] ?? null)
  const settle = useRef(span && !still ? .8 : 0), elapsed = useRef(0)
  const ramp = useRef<{ from: number; to: number; seconds: number } | null>(null)
  const here = mode === 'open' ? step : mode === 'signal' ? wave : mode === 'follow' ? trip.current.leg ?? legAt(now.place) : mode === 'rate' ? 'rate' : surface ? 'surface' : 'front'

  view.current.tracking = mode === 'follow'
  view.current.open = mode === 'open' ? free ? cut : 1 : 0
  view.current.cut = mode === 'open' && step !== 'push' && step !== 'rest' && !checking ? 'rooms' : 'outlet'
  view.current.wave = mode === 'signal'
  view.current.focus = !checking ? null : picked === 'mitral' || picked === 'aortic' ? picked : 'both'
  view.current.blood = checking ? .75 : mode === 'follow' || (mode === 'open' && !free) ? 1 : free ? .4 : 0

  const caption = now.place === 'body' && now.share < trip.current.arteryEnd ? 'aorta' : now.place
  const frozen: ShareState = checking ? { still: 1, ms: Math.round(now.part * 100) / 100, marks }
    : !running ? { still: 1, ms: Math.round(now.part) } : {}
  if (picked) frozen.pin = picked
  const summary = checking && (marks === 'both' || marks === 'demo') ? tx('两声相隔约') + ' ' + INTERVAL + ' ms'
    : picked ? tx(PINS[picked].name)
    : free ? `${tx('剖开')} ${Math.round(cut * 100)}%`
    : mode === 'signal' && !running ? `${tx('心电图')} · ${(now.part / 1000).toFixed(2)} ${tx('秒')}`
    : told ? tx(told.title)
    : mode === 'follow' ? tx(TRIP[caption].title)
    : mode === 'beat' && surface ? tx(PINS.coronary.name)
    : `${mode === 'rate' ? rate : REST} ${tx('次/分')}`
  useShareableState({
    summary,
    state: mode === 'open' ? { mode, step, cut: Math.round(cut * 1000) / 1000, ...frozen }
      : mode === 'signal' ? { mode, wave, ...frozen }
      : mode === 'rate' ? { mode, rate }
      : mode === 'follow' ? { mode, trip: Math.round(now.share * 10000) / 10000, ms: Math.round(now.part), ...frozen }
      : surface ? { mode, detail: 'surface', ...frozen } : { mode },
  })

  const tune = useCallback((next: number) => {
    const v = view.current
    if (next === v.rate) { setRate(next); return }
    v.ms = retime(v.ms, timesAt(v.rate), timesAt(next))
    v.rate = next
    setRate(next)
  }, [])

  const collector = useCollector(), held = useRef<SoundId | null>(null), heard = useRef(new Set<SoundId>())
  const record = useCallback((id: SoundId) => {
    if (held.current === id) {
      held.current = null
      heard.current.add(id)
      if (heard.current.size === 2) void collector.give({ id: 'heartbeat' })
    }
    pending.current = null
    setMarks(old => addMark(old, id))
    setTried(true)
  }, [collector])
  const tick = useCallback((dt: number) => {
    const v = view.current, p = trip.current
    if ((v.open || v.tracking) && !v.ready) { v.step = 0; return }
    const rising = ramp.current
    if (rising) {
      rising.seconds += dt
      const x = Math.min(1, rising.seconds / 1.6)
      tune(Math.round(rising.from + (rising.to - rising.from) * x * x * (3 - 2 * x)))
      if (x === 1) ramp.current = null
    }
    const before = v.ms, delay = Math.min(dt, settle.current)
    settle.current -= delay
    const arrived = v.tracking && p.done
    const moving = playing.current
    v.step = moving && !arrived ? (dt - delay) * 1000 / (pending.current ? SLOW_MO : slow) : 0
    v.ms += v.step
    const ended = moving && hold.current !== null && v.ms >= hold.current
    if (ended && hold.current !== null) {
      v.step = Math.max(0, hold.current - before)
      v.ms = hold.current
      hold.current = null
    }
    if (moving && (ended || arrived)) setRunning(false)
    if (ended && pending.current) record(pending.current)
    let sounded = false
    if (v.step) {
      const t = timesAt(v.rate), frame = checking ? v.ms : undefined
      if (crossed(before, v.ms, t.shut, t.beat)) { player.play(true, frame); sounded = true }
      if (crossed(before, v.ms, t.stop, t.beat)) { player.play(false, frame); sounded = true }
    }
    // Updating the caption must not redraw the entire control tree at 60 Hz.
    if (mode === 'beat' || mode === 'rate') return
    if ((elapsed.current += dt) >= .08 || ended || sounded || (arrived && moving)) {
      elapsed.current = 0
      const part = phase(v.ms)
      setNow(n => part === n.part && p.place === n.place && p.share === n.share
        ? n : { part, place: p.place, share: p.share })
    }
  }, [checking, mode, player, record, setRunning, slow, tune])

  const play = (cue?: [number, number], delay = 0) => {
    player.hush()
    pending.current = null
    settle.current = delay
    hold.current = cue?.[1] ?? null
    if (cue) {
      view.current.ms = cue[0]
      setNow(n => ({ ...n, part: phase(cue[0]) }))
    }
    setRunning(true)
  }

  const enter = (next: Mode) => {
    ramp.current = null
    setMode(next)
    setPicked(null)
    setTried(false)
    setMarks('none')
    setReset(n => n + 1)
    setCut(1)
    spin.current = true
    tune(REST)
    play()
  }
  const goBeat = (id: StepId) => {
    enter('open')
    setStep(id)
    if (id === 'sounds') scrub(0)
    else play(BEAT[id].span?.(NORMAL), .8)
  }
  const goWave = (id: WaveId) => {
    enter('signal')
    setWave(id)
    play(WAVE[id].span?.(NORMAL), .72)
  }
  const follow = (place: Leg, continuous = false) => {
    const p = trip.current
    // A quick Next from the left atrium used to skip the entire arch.
    // Show the last part of ejection before following the descending aorta.
    const onward = mode === 'follow' && place === 'body' && legAt(p.place) === 'la'
    if (!onward) enter('follow')
    p.seek = null
    if (onward && p.place === 'aorta') p.jump = null
    else if (onward) {
      p.place = 'lv'
      p.jump = 'aorta'
      view.current.ms = NORMAL.eject - 40
    } else p.place = p.jump = place
    p.leg = continuous ? null : place
    p.done = false
    setNow(n => ({ ...n, place: p.place }))
    play(undefined, onward ? .36 : .58)
  }
  const sprint = () => {
    setTried(true)
    ramp.current = { from: rate, to: rate < 145 ? 170 : 52, seconds: 0 }
  }
  const inspect = (id: PinId) => {
    const sound = checking ? valveSound(id) : null
    if (sound) { check(sound, 'tap'); return }
    if (free) setTried(true)
    setPicked(id)
  }
  const demonstrate = () => {
    setPicked(null)
    setTried(true)
    setMarks('demo')
    if (reduced) scrub(NORMAL.stop)
    else play([0, LAST_MS], .2)
  }

  const steps: Step<Mode>[] = [
    { id: 'front', chapter: 'beat', title: tx('心脏跳一下'), enter: () => { enter('beat'); setSurface(false) } },
    { id: 'surface', chapter: 'beat', title: tx('谁给心脏供血？'), enter: () => { enter('beat'); setSurface(true) } },
    ...STEPS.map((id): Step<Mode> => ({
      id, chapter: 'open', title: tx(BEAT[id].title), enter: () => goBeat(id),
      show: id === 'rooms' ? () => { setCut(1); inspect('lv') } : id === 'sounds' ? demonstrate : undefined,
      seconds: id === 'sounds' ? 9 : undefined,
    })),
    ...LEGS.map((id): Step<Mode> => ({
      id, chapter: 'follow', title: tx(TRIP[id].title), enter: () => follow(id), seconds: 10,
    })),
    ...WAVES.map((id): Step<Mode> => ({
      id, chapter: 'signal', title: tx(WAVE[id].title), enter: () => goWave(id), seconds: id === 'after' ? 9 : 6,
    })),
    { id: 'rate', chapter: 'rate', title: tx('调一调心率'), enter: () => enter('rate'), show: sprint },
  ]
  const toggle = () => {
    // Share the frame the visitor paused, including the fractional point
    // on the circuit. The regular readout only refreshes every 80 ms.
    if (playing.current) {
      const { place, share } = trip.current
      setNow({ part: phase(view.current.ms), place, share })
      player.hush()
      if (pending.current) { pending.current = null; hold.current = null }
    } else if (checking && hold.current !== LAST_MS) {
      setTried(true)
      play([0, LAST_MS])
      return
    }
    if (!running && mode === 'follow') { trip.current.leg = null; trip.current.done = false }
    setRunning(!playing.current)
  }
  const scrub = useCallback((value: number) => {
    player.hush()
    pending.current = null
    settle.current = 0
    hold.current = null
    setRunning(false)
    view.current.ms = value
    setNow(n => ({ ...n, part: value }))
  }, [player, setRunning])
  const check = (id: SoundId, gesture: SoundGesture) => {
    if (gesture !== 'release') held.current = gesture !== 'cancel' && collector.manual ? id : null
    if (gesture === 'cancel' || gesture === 'release') {
      // We may already have reached the valve, or left this step.
      if (pending.current !== id) return
      if (gesture === 'cancel') { scrub(view.current.ms); setPicked(null); return }
    }
    setPicked(SOUND[id].pin)
    if (gesture === 'press') {
      if (reduced) scrub(soundWindow(id)[0])
      else play(soundWindow(id))
      pending.current = id
    } else {
      scrub(SOUND[id].at)
      record(id)
      player.play(id === 's1', SOUND[id].at)
    }
  }
  const seek = (value: number) => {
    player.hush()
    const p = trip.current
    p.leg = p.jump = null
    p.done = false
    p.seek = value
    setRunning(false)
    setNow(n => ({ ...n, share: value }))
  }
  useEffect(() => {
    const cancel = () => {
      if (!pending.current) return
      scrub(view.current.ms)
      setPicked(null)
    }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { cancel(); setPicked(null) } }
    const unsubscribe = subscribeWorldPlayback({ onPause: cancel })
    window.addEventListener('blur', cancel)
    document.addEventListener('visibilitychange', cancel)
    window.addEventListener('keydown', key)
    return () => {
      unsubscribe()
      window.removeEventListener('blur', cancel)
      document.removeEventListener('visibilitychange', cancel)
      window.removeEventListener('keydown', key)
    }
  }, [scrub])

  const name = useCallback((id: PinId) => {
    const label = tx(PINS[id].name)
    if (!checking) return label
    const pose = poseAt(now.part, NORMAL)
    return label + ' · ' + tx((id === 'mitral' ? pose.inlet : pose.outlet) > 0 ? '开' : '关')
  }, [tx, checking, now.part])
  const shot = told?.shot ?? (mode === 'follow' ? FOLLOW : here === 'surface' ? SURFACE : FRONT)
  const pins = here === 'surface' ? CORONARY : free && cut < .92 ? NONE : told?.pins ?? NONE
  const readout = mode === 'open'
    ? `${tx('左室')} ${Math.round(volumeAt(now.part, NORMAL))} ${tx('毫升')}`
    : `${(now.part / 1000).toFixed(2)} ${tx('秒')}`
  const playLabel = tx(running ? '暂停' : '播放')
  const replay = () => { setPicked(null); play(span) }

  return (
    <WorldStage id="heartbeat" label={tx('心脏跳一下')} controls={controls} shade="side">
      <Scene view={view} trip={trip} mode={mode} resting={!running} shot={shot} shotKey={mode === 'follow' ? 'follow' : here}
        reset={reset} spin={spin} pins={pins} picked={picked} pinName={name} onPick={inspect} onTick={tick} />

      {here === 'front' && <WorldTitle key={here} opening kicker={tx('静息时，每分钟 70 次')} title={tx('心脏跳一下')}
        text={tx(reduced ? '一天约十万次心跳。点一声心音，看看哪道瓣膜合上了。' : '一天约十万次心跳。按住一声心音，看看哪道瓣膜合上了。')}>
        <Action outline icon={Pulse} onClick={() => goBeat('sounds')}>{tx('核对两声心音')}</Action>
      </WorldTitle>}
      {here === 'surface' && <WorldTitle key={here} title={tx('谁给心脏供血？')}
        text={tx('沿着表面这条红色的血管往下看。心脏也需要氧，冠状动脉把血送进心肌。')} />}
      {mode === 'beat' && <Hint>{tx('拖动旋转 · 滚轮或双指缩放')}</Hint>}

      {checking && <SoundCheck view={view} part={now.part} running={running} marked={marks}
        focus={valveSound(picked)} pending={pending.current} reduced={reduced} check={check}
        onPlay={toggle} onChange={value => { setTried(true); scrub(value) }}
        onClose={() => { if (pending.current) scrub(view.current.ms); setPicked(null) }}
        onRetry={() => { scrub(0); setMarks('none'); setTried(false); setPicked(null) }} />}

      {told && !checking && (
        <>
          <WorldTitle key={here} title={tx(told.title)} text={tx(told.text)}>
            {span && <Action outline icon={ArrowCounterClockwise} onClick={replay}>{tx('再看一次')}</Action>}
          </WorldTitle>
          {mode === 'signal'
            ? <Trace view={view} part={now.part} wave={wave} onChange={scrub} readout={readout} label={tx('心电图')}
                playing={running} onPlay={toggle} playLabel={playLabel} note={`${tx('放慢')} ${slow} ${tx('倍')} · ${tx('拖动示意曲线')}`} />
            : free
            ? <Transport label={tx('剖开多少')} value={cut} onChange={value => { setCut(value); setPicked(null); setTried(true) }}
                start={tx('合上')} end={tx('剖开')} note={tx('放慢 3 倍 · 血液画成半透明，便于观察')} />
            : <Transport label={tx('这一跳的进度')} value={now.part} max={NORMAL.beat} step={1} onChange={scrub}
                playing={running} onPlay={toggle} playLabel={playLabel} readout={readout}
                note={`${tx('放慢')} ${slow} ${tx('倍')}`} />}
        </>
      )}

      {mode === 'follow' && (
        <>
          <WorldTitle key="follow" kicker={tx('跟着一个红细胞')} title={tx(TRIP[caption].title)} text={tx(TRIP[caption].text)}>
            <Action outline icon={ArrowsClockwise} onClick={() => follow('ra', true)}>{tx('连看一圈')}</Action>
          </WorldTitle>
          <Transport label={tx('这一圈走到哪')} value={now.share} onChange={seek} start={tx('回心脏')} end={tx('到全身')}
            playing={running} onPlay={toggle} playLabel={playLabel} note={tx(caption === 'aorta' || caption === 'lv' ? '红细胞已放大 · 主动脉剖面示意' : '红细胞已放大 · 蓝光表示氧少，血仍是红色')} />
        </>
      )}

      {mode === 'rate' && (
        <>
          <WorldTitle key={here} title={tx(rate >= 130 ? '跳得快，休息就短' : rate <= 58 ? '跳得慢，休息就长' : '一跳之间，能歇多久？')}
            text={tx('拖动滑块，看看哪一段缩得更快。心室要趁放松的这段时间重新装满血。')}>
            <Action outline icon={Lightning} onClick={sprint}>{tx(rate < 145 ? '试试冲刺' : '慢下来')}</Action>
          </WorldTitle>
          <Shares view={view} rate={rate} work={tx('收缩')} rest={tx('舒张')} seconds={tx('秒')}
            note={`${tx('每分钟约')} ${(rate * STROKE / 1000).toFixed(1)} ${tx('升')} · ${tx('按每次 60 毫升估算')}`} />
          <Transport label={tx('心率')} min={SLOWEST} max={FASTEST} step={1} value={rate}
            onChange={value => { ramp.current = null; setTried(true); tune(value) }}
            start={tx('慢')} end={tx('快')} readout={`${rate} ${tx('次/分')}`} />
        </>
      )}

      {picked && !checking && <Card title={name(picked)} onClose={() => setPicked(null)} closeLabel={tx('关闭')}><p>{tx(PINS[picked].text)}</p></Card>}
      <StepBar world="heartbeat" label={tx('选择看什么')} steps={steps} now={here} shown={tried} chapters={[
        { id: 'beat', label: tx('跳动'), icon: HeartIcon },
        { id: 'open', label: tx('剖开'), icon: CircleHalf },
        { id: 'follow', label: tx('跟着血走'), icon: Drop },
        { id: 'signal', label: tx('电信号'), icon: Lightning },
        { id: 'rate', label: tx('调心率'), icon: Pulse },
      ]} />
      <Tools>
        {(span || mode === 'rate') && (
          <span className="hb-compact">
            {span ? <Tool icon={ArrowsClockwise} label={tx('再看一次')} onClick={replay} />
              : <Tool icon={Lightning} label={tx(rate < 145 ? '试试冲刺' : '慢下来')} onClick={sprint} />}
          </span>
        )}
        <Tool icon={ArrowCounterClockwise} label={tx('复位')} onClick={() => { setReset(n => n + 1); spin.current = true; setPicked(null) }} />
      </Tools>
    </WorldStage>
  )
}

export { Heartbeat as worldRenderer }
