import { useCollector } from '~/components/cabinet/collect'
import { markWorldSound } from '~/lib/app-bridge'
import { ArrowCounterClockwise, ArrowsClockwise, CaretLeft, CaretRight, GearSix, Play, Wrench, Eye, Stack, Watch as WatchIcon, X } from '@phosphor-icons/react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState } from '~/components/experiences/useShareableState'
import { useAfterPaint } from '~/components/experiences/world-kit/after-paint'
import { Action, Hint, MoreSteps, StepBar, Tool, Tools, Transport, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { subscribeWorldPlayback } from '~/lib/world-playback'
import { worldPrefersReducedMotion } from '~/lib/world-motion'
import { useExperienceI18n } from '~/i18n/experience'
import { BEATING, CHAPTER_NAMES, PIECE_ACT, PIECE_TEXT, TOUR, type Mark, type PieceId, type StepId } from './content'
import { advance, carry, CROWN_TURNS, crossing, dailyRate, DEFAULT_SETTINGS, frequency, handSeconds, pull, RESERVE_HOURS, runFree, setHands, settle, wind, type WatchState } from './model'
import type { Adjust, Turn } from './drag'
import { Scene } from './Scene'
import { atTime, isSlowStep, lengthFor, publish, restore, stageOf, stateFor, stepOf, type Act, type Focus, type ModeId } from './share'
import { cue, progress, realSeconds, seekReplay, slowdown } from './slowmo'
import { useTicker } from './sound'
import { demonstrates, DIAL, isMechanism, tourAt, type Stop } from './tour'
import { SHELF } from './stages'
import './styles/watch-movement.css'
import './styles/workshop.css'
import type { View } from './Watch'
import { elapsedOnDial, lockFocus, publishTrial, readTrial, trialShown, trialStage, trialStep } from './challenge'
import { stepLock } from './repair'
import { useWorkshop } from './useWorkshop'
import { LockControls, tapMark, trialMarks, WorkshopPanel } from './WorkshopPanel'

/** Outside the close-up the balance is shown five times slower than life, so the eye can follow it. */
const SLOW = 5
/** The first part on the optional shelf is the gold ring at the back of the watch. */
const SHOWN_PIECE: PieceId = 'balance'

export function WatchMovement({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n(), incoming = useIncomingShareState()
  const collector = useCollector()
  const escapement = useRef(0)
  const [entry] = useState(() => readTrial(incoming))
  const [initial] = useState(() => restore(entry ? { mode: 'whole', on: 'no' } : incoming, worldPrefersReducedMotion()))
  const [mode, setMode] = useState(initial.mode), [worn, setWorn] = useState(initial.worn)
  const [step, setStep] = useState(initial.step), [open, setOpen] = useState(initial.open)
  const [piece, setPiece] = useState(initial.piece), [hover, setHover] = useState<PieceId | null>(null)
  const [back, setBack] = useState(initial.back), [reset, setReset] = useState(0), [focus, setFocus] = useState<Focus>(initial.focus)
  const [rate, setRate] = useState(initial.rate)
  const ticker = useTicker()
  const [running, setRunning] = useState(initial.running), [loose, setLoose] = useState(initial.loose), [busy, setBusy] = useState(!!initial.act)
  const [done, setDone] = useState<string[]>(initial.shown ? [stepOf(initial)] : [])
  const place = { mode, worn, step, piece }
  const chapter = TOUR[step].chapter, stage = stageOf(place)
  const state = useRef(entry?.state ?? initial.state), bearing = useRef(entry?.bearing ?? initial.bearing)
  /** Running so fast that the small seconds is a blur. */
  const rush = busy && (mode === 'how' ? step === 'minutes' || step === 'hands' : piece === 'hands')
  const view = useRef<View>({ stage, traveling: false, open, loose, settings: { ...DEFAULT_SETTINGS, length: lengthFor(rate) }, picked: piece, hover: null, rush: false })
  const work = useWorkshop(entry, state, view, ticker), { trial } = work, repairing = !!trial
  const act = useRef(initial.act), hold = useRef(initial.hold), spin = useRef(entry ? false : initial.spin), last = useRef(0)
  const [now, setNow] = useState(() => read(state.current))
  const here = trial ? trialStep(trial) : stepOf(place)
  const finished = trial ? trialShown(trial) : done.includes(here)
  const film = !repairing && mode === 'how' && chapter === 'escape'
  const touring = useAfterPaint({ stage, focus, back, reset, picked: piece }, [stage, focus?.step, focus?.exit, back, reset, piece].join())
  const scene = trial ? {
    stage: trialStage(trial), focus: trial.locked ? lockFocus(state.current) : null,
    back: false, reset, picked: null,
  } : touring
  // Labels only change when the case clears the wheel, or the selection changes.
  const pins = useMemo(() => trial ? trialMarks(trial) : undefined,
    [trial?.view, trial?.selected, trial?.outcome, !!trial && trial.open >= .8])
  view.current.stage = scene.stage; view.current.loose = loose; view.current.picked = scene.picked
  view.current.hover = hover; view.current.rush = rush; view.current.reduced = work.reduced
  view.current.repair = trial ? { selected: trial.selected, pick: work.pick, open: trial.open, tooth: trial.tooth, reduced: work.reduced } : undefined
  if (!busy) view.current.open = open
  const tour = TOUR[step], told = finished && tour.after ? tour.after : tour, hours = Math.round(now.reserve * RESERVE_HOURS)
  const subject = piece ? PIECE_TEXT[piece].name : stage === 'balance' && finished ? '快慢针' : mode === 'whole' ? back ? '翻过来看摆轮' : '时间的机芯'
    : mode === 'apart' ? '拆开这块表' : told.title
  const detail = stage === 'spring' || stage === 'train' ? hours + ' ' + tx('小时')
    : stage === 'balance' && finished ? drift(rate, tx) : film ? now.slow.toLocaleString('en-US') + '×'
      : mode === 'how' && chapter === 'hands' ? clock(now.time) : stage === 'apart' ? Math.round(open * 100) + '%' : ''
  useShareableState({
    state: trial ? publishTrial(trial, state.current, bearing.current) : publish({ ...place, back, open, shown: finished, focus, rate, loose, running, hold: hold.current, act: act.current,
      state: state.current, bearing: bearing.current, spin: spin.current }),
    summary: trial ? state.current.jammed ? tx('秒针怎么停了？') : tx('秒针走了') + ' · +' + elapsedOnDial(state.current).toFixed(2) + ' s'
      : [tx(subject), detail].filter(Boolean).join(' · '),
  })
  // The watch on the wrist shows the visitor's own time.
  useEffect(() => {
    if (repairing || mode !== 'whole') return
    const align = () => { if (!document.hidden && !view.current.repair) state.current = onTime(state.current) }
    align()
    document.addEventListener('visibilitychange', align)
    const off = subscribeWorldPlayback({ onResume: align })
    return () => { document.removeEventListener('visibilitychange', align); off() }
  }, [mode, worn, repairing])

  useEffect(() => {
    if (work.reduced) { ticker.quiet(); setRunning(false) }
  }, [work.reduced, ticker])

  const tick = useCallback((dt: number) => {
    const v = view.current, a = act.current
    // A close-up has just one small contact. Wait for the camera and do not
    // consume its remaining time while the visitor has paused it.
    if (hold.current !== null && running && (v.traveling || v.stage !== 'escape')) return
    let s = state.current
    if (a) {
      const before = atTime(a)
      a.t = v.reduced ? 1 : Math.min(1, a.t + dt / a.seconds)
      const at = atTime(a)
      if (v.reduced) ticker.handle(a.kind === 'wind' ? 'ratchet' : 'set', at > before)
      else ticker.demo(a, before, at, dt)
      if (a.kind === 'wind') s = wind(s, (at - s.reserve) * CROWN_TURNS)
      else if (a.kind === 'loose') s = runFree(s, at)
      else if (a.kind === 'run') s = carry(s, at - before)
      else { v.open = at; setOpen(at) }
      if (a.t === 1) { act.current = null; setBusy(false); if (a.kind === 'loose' || a.kind === 'run') s = settle(s); if (a.kind === 'run') setLoose(false); if (a.kind === 'open') v.open = a.to }
    }
    const slow = v.stage === 'escape', moving = slow || v.stage === 'balance' ? running : !v.loose && !v.reduced
    if (moving && a?.kind !== 'loose' && a?.kind !== 'run') {
      const before = s
      s = advance(s, slow ? realSeconds(s, Math.min(dt, hold.current ?? dt)) : v.stage === 'balance' || v.stage === 'apart' || (v.stage === 'part' && v.picked && BEATING.has(v.picked)) ? dt / SLOW : dt, v.settings)
      // It never runs down while someone is only looking.
      if (!a && v.stage !== 'spring' && v.stage !== 'train' && s.reserve < .0005) s = { ...s, reserve: .76 }
      ticker.beat(before, s, v.settings, dt)
    }
    state.current = s
    if (running && hold.current !== null && (hold.current -= dt) <= 0) { hold.current = null; setRunning(false) }
    // A reduced-motion demo can start and finish in one frame. Flush its
    // final reading even if there will be no next frame to sample.
    if (a?.t === 1 || ((moving || a) && (last.current += dt) > .1)) { last.current = 0; setNow(read(s)) }
  }, [running, ticker])

  const start = (a: Omit<Act, 't'>) => {
    if (!work.reduced) markWorldSound()
    act.current = { ...a, t: 0 }; setBusy(true)
  }
  const stop = () => { ticker.quiet(); if (act.current?.kind === 'run' || act.current?.kind === 'loose') state.current = settle(state.current); if (act.current?.kind === 'run') setLoose(false); act.current = null; hold.current = null; setBusy(false) }
  /** What every step begins with: nothing picked, nothing running that should not, and the watch wound. */
  const clear = (next: string) => {
    // Count the four close-ups only when the visitor actually enters them.
    // A restored pose and StepBar's clock have no input event.
    const path = ['gate', 'push', 'kick', 'lock']
    escapement.current = !collector.manual ? 0 : next === 'gate' ? 1
      : next === path[escapement.current] ? escapement.current + 1 : 0
    work.leave(); stop(); setPiece(null); setHover(null); setFocus(null); setLoose(false); setRate(0); bearing.current = null; view.current.settings = DEFAULT_SETTINGS; setDone(d => d.filter(x => x !== next))
    if (state.current.reserve < .3) state.current = { ...state.current, reserve: .76 }
  }
  const whole = (on: boolean) => {
    if (!work.reduced) markWorldSound()
    clear('held'); setMode('whole'); setWorn(on); setBack(!on); spin.current = false
  }
  const turnOver = () => { ticker.handle('seat', !back); setDone(d => d.includes('held') ? d : [...d, 'held']); bearing.current = null; spin.current = false; setBack(b => !b); setReset(n => n + 1) }
  const spread = () => {
    clear('apart'); setMode('apart')
    if (work.reduced) { view.current.open = 1; setOpen(1); return }
    const from = mode === 'apart' ? view.current.open : 0; view.current.open = from; setOpen(from)
    if (from < 1) start({ kind: 'open', from, to: 1, seconds: 1.6 * Math.max(.3, 1 - from) })
  }
  const lift = () => { clear('part'); setMode('apart'); view.current.open = 1; setOpen(1); spin.current = false; setPiece(SHOWN_PIECE) }
  /** A step of how it works begins from the right state of wind. */
  const go = (next: StepId) => {
    if (!work.reduced) markWorldSound()
    clear(next); setMode('how'); setStep(next)
    const to = TOUR[next].chapter
    if (to !== chapter || mode !== 'how' || next === step) state.current = stateFor(to, state.current)
    if (isSlowStep(next)) {
      const c = cue(state.current, next), landing = work.reduced && next === 'lock'
      state.current = landing ? stepLock(c.state, 0) : c.state
      hold.current = landing ? null : c.until
      setRunning(!work.reduced)
      setFocus(landing ? lockFocus(state.current) : { step: next, exit: crossing(c.state, DEFAULT_SETTINGS).side === 'exit' })
    } else if (next === 'balance') {
      setDone(d => [...d, next])
      setRunning(!work.reduced)
    } else setRunning(false)
    setNow(read(state.current))
  }
  const perform = () => {
    setDone(d => d.includes(step) ? d : [...d, step]); setPiece(null)
    if (step === 'spring') { const r = state.current.reserve; if (r > .97) state.current = { ...state.current, reserve: .1 }; start({ kind: 'wind', from: state.current.reserve, to: 1, seconds: 3.2 }) }
    if (step === 'train') { setLoose(true); start({ kind: 'loose', from: state.current.reserve, to: 0, seconds: 3.2 }) }
    if (step === 'balance') {
      state.current = stateFor('balance', state.current)
      setRate(0); view.current.settings = DEFAULT_SETTINGS; setRunning(!work.reduced)
      ticker.handle('set', true)
    }
    // The fork and balance could not keep up, so they step aside while the train is run forward.
    if (step === 'seconds') { setLoose(true); start({ kind: 'run', from: 0, to: 60, seconds: 8 }) }
    if (step === 'minutes') start({ kind: 'run', from: 0, to: 3600, seconds: 9 })
    if (step === 'hours') start({ kind: 'run', from: 0, to: 3600, seconds: 6 })
    if (step === 'hands') start({ kind: 'run', from: 0, to: 12 * 3600, seconds: 16 })
  }
  /** Picks one piece up, away from all the others. */
  const inspect = (next: PieceId | null) => { stop(); ticker.handle('seat', !!next); setHover(null); spin.current = false; setPiece(next) }
  const beside = (by: number) => inspect(SHELF[(SHELF.indexOf(piece!) + by + SHELF.length) % SHELF.length])
  const demo = piece && PIECE_ACT[piece]
  const show = () => {
    if (!demo) return
    stop(); const r = state.current.reserve
    if (demo.kind === 'run') start({ kind: 'run', from: 0, to: demo.amount, seconds: demo.seconds })
    else if (demo.kind === 'spend') { if (r < demo.amount) state.current = { ...state.current, reserve: .76 }; start({ kind: 'loose', from: state.current.reserve, to: state.current.reserve - demo.amount, seconds: demo.seconds }) }
    else { if (r > .6) state.current = { ...state.current, reserve: .1 }; start({ kind: 'wind', from: state.current.reserve, to: demo.amount, seconds: demo.seconds }) }
  }
  const setWind = (value: number) => {
    if (act.current) stop()
    ticker.handle('ratchet', value > state.current.reserve)
    state.current = { ...state.current, reserve: Math.max(0, Math.min(1, value)) }
    setNow(read(state.current))
    setDone(d => d.includes('spring') ? d : [...d, 'spring'])
  }
  const regulate = (value: number) => {
    const x = Math.max(-1, Math.min(1, value))
    ticker.handle('set', x > rate)
    setRate(x); if (!work.reduced) setRunning(true)
    view.current.settings = { ...DEFAULT_SETTINGS, length: lengthFor(x) }
    setDone(d => d.includes('balance') ? d : [...d, 'balance'])
  }
  const adjust: Adjust = (which, amount) => {
    if (trial) { if (which === 'crown') work.windCrown(amount); return }
    if (which === 'crown') setWind(state.current.reserve + amount)
    else regulate((1 - view.current.settings.length) / .28 + amount)
  }
  const turn: Turn = (seconds, dragging) => {
    if (trial) return
    if (act.current) stop()
    if (Math.abs(seconds) >= 1) ticker.handle('set', seconds > 0)
    state.current = pull(state.current, seconds)
    setNow(read(state.current))
    if (!dragging) setDone(d => d.includes(step) ? d : [...d, step])
  }
  const startTrial = () => {
    clear('stalled'); setBack(false); setRunning(false); spin.current = false
    setMode('whole'); setWorn(false); setReset(n => n + 1)
    work.start()
  }
  type Visit = Step<ModeId | 'repair'>
  const stops: Record<Exclude<Stop, StepId>, Omit<Visit, 'id'>> = {
    worn: { chapter: 'whole', title: tx('时间的机芯'), enter: () => whole(true) },
    held: { chapter: 'whole', title: tx('翻过来看摆轮'), enter: () => whole(false) },
    apart: { chapter: 'apart', title: tx('拆开这块表'), enter: spread },
    part: { chapter: 'apart', title: tx(PIECE_TEXT[piece ?? SHOWN_PIECE].name), enter: lift },
    stalled: { chapter: 'repair', title: tx('秒针怎么停了？'), enter: startTrial },
    trace: { chapter: 'repair', title: tx('力传到哪里了？'), enter: () => { if (!trial) startTrial(); work.find() }, show: work.demonstrate, seconds: 9 },
    contact: { chapter: 'repair', title: tx('响两声，走过一个齿'), enter: () => { if (!trial) startTrial(); work.contact() } },
  }
  const mechanism = (id: StepId): Visit => ({
    id, chapter: 'how', title: tx(id === 'balance' && TOUR[id].after ? TOUR[id].after.title : TOUR[id].title), enter: () => go(id),
    show: demonstrates(id) ? perform : undefined, seconds: 9,
  })
  const steps = tourAt(here).map(id => isMechanism(id) ? mechanism(id) : { id, ...stops[id] })
  const more = <MoreSteps title={tx('还想看')} steps={[
    { id: 'part', title: tx('单独看一个零件'), enter: lift },
    ...DIAL.map(mechanism),
  ]} />
  const toggle = () => {
    if (film && step === 'lock' && focus?.step === 'lock' && !running && hold.current === null &&
        escapement.current === 4 && collector.manual) {
      escapement.current = 0
      void collector.give({ id: 'watch-movement' })
    }
    if (running) ticker.quiet()
    if (!running && hold.current === null) setFocus(null)
    setRunning(!running)
  }
  useEffect(() => {
    if (!piece && !trial?.selected) return
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('dialog[open], .experience-page[data-overlays-hidden="true"]')) return
      if (e.target instanceof Element && e.target !== document.body && !e.target.closest('[data-world-id="watch-movement"] .wk')) return
      e.preventDefault()
      if (trial) { if (trial.outcome) work.look('proof'); else work.clearPick() }
      else setPiece(null)
    }
    // Let the selected part handle Escape before the shell's window
    // listener sends focus to the site navigation.
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [piece, trial?.selected, trial?.outcome])
  const moveLock = (by: -2 | -1 | 0 | 1 | 2) => {
    const before = state.current, s = stepLock(before, by)
    if (by && before === s) return
    stop(); setRunning(false)
    state.current = s
    setFocus(lockFocus(s)); setNow(read(s))
    if (by > 0) ticker.land(crossing(s, DEFAULT_SETTINGS).side === 'entry')
  }
  // Paused scenes still publish a new pose when the visitor orbits or zooms.
  // There is no extra render while a stationary watch waits for the next tap.
  const animated = trial ? work.moving : busy || (film || stage === 'balance' ? running : !work.reduced && !loose)
  const cameraSample = useRef({ dt: 0, key: '' })
  const onTick = (dt: number) => {
    if (trial) work.tick(dt)
    else tick(dt)
    const sample = cameraSample.current
    if (animated || view.current.traveling || (sample.dt += dt) < .1) return
    sample.dt = 0
    const pose = bearing.current
    const key = pose ? [pose.turn, pose.tilt, pose.range].map(x => x.toFixed(5)).join() : ''
    if (sample.key !== key) {
      sample.key = key
      setNow(read(state.current))
    }
  }
  const names = useCallback((m: Mark) => [m.name ?? PIECE_TEXT[m.piece].name, m.label].filter(t => t !== undefined).map(t => tx(t)).join(' · '), [tx])
  return (
    <WorldStage id="watch-movement" label={tx('时间的机芯')} controls={controls} shade="side">
      <Scene {...scene} animated={animated} trial={trial} pins={pins} bearing={bearing} state={state} view={view} open={open} quiet={rush && stage === 'hands'} spin={spin} hover={hover}
        onTick={onTick} names={names} onPick={trial ? (_, m, point) => { if (m) tapMark(work, m, point) } : mode === 'apart' ? inspect : setPiece}
        onHover={setHover} onTurn={turn} onAdjust={adjust} />
      {trial && <WorkshopPanel work={work} trial={trial} state={state.current} more={more} />}
      {!trial && mode === 'whole' && worn && (
        <WorldTitle opening kicker={tx('没有电池，也没有芯片')} title={tx('时间的机芯')} text={tx('秒针每秒跳 8 下。谁在给它打拍子？')}>
          {more}
        </WorldTitle>
      )}
      {!trial && mode === 'whole' && !worn && (
        <WorldTitle key={`held-${back}`} kicker={tx('拿在手里')} title={tx(back ? '翻过来看摆轮' : '表盘上有扇窗')} text={tx(back ? '留意那圈来回摆动的金环。它叫摆轮。' : '从右上角的窗口，也能看到摆轮来回荡。')}>
          <Action outline icon={ArrowsClockwise} onClick={turnOver}>{tx(back ? '看正面' : '看背面')}</Action>
        </WorldTitle>
      )}
      {!trial && mode === 'apart' && piece && (
        <WorldTitle key={piece} title={tx(PIECE_TEXT[piece].name)} text={<>{tx(PIECE_TEXT[piece].text)}{BEATING.has(piece) && <small className="wm-note">{tx('画面放慢 5 倍。')}</small>}</>}
          kicker={<span className="wm-shelf">{tx('单独看')} {SHELF.indexOf(piece) + 1} / {SHELF.length}<button type="button" className="wk-round" aria-label={tx('上一个')} title={tx('上一个')} onClick={() => beside(-1)}><CaretLeft /></button><button type="button" className="wk-round" aria-label={tx('下一个')} title={tx('下一个')} onClick={() => beside(1)}><CaretRight /></button></span>}>
          {demo && <Action outline icon={Play} onClick={show}>{tx(demo.act)}</Action>}
        </WorldTitle>
      )}
      {!trial && mode === 'apart' && !piece && (
        <>
          <WorldTitle key="apart" kicker={tx('从表镜到底盖')} title={tx('拆开这块表')} text={tx('点一个零件，拿出来转着看。拖动滑块，能把整块表装回去。')} />
          <Transport label={tx('拆开多少')} value={open} start={tx('合上')} end={tx('拆开')} playing={busy} playLabel={tx(open > .5 ? '合上' : '拆开')}
            onPlay={() => { if (busy) return stop(); start({ kind: 'open', from: open, to: open > .5 ? 0 : 1, seconds: 1.6 }) }} onChange={v => { stop(); ticker.handle('set', v > open); view.current.open = v; setOpen(v) }} />
        </>
      )}
      {!trial && mode === 'how' && (
        <>
          {/* A part replaces just the explanation. Keep the working mechanism
              and its controls exposed, even on a short landscape screen. */}
          <WorldTitle key={piece ?? `${step}-${finished}`} kicker={piece
            ? <span className="wm-shelf" data-detail={piece}>{tx(CHAPTER_NAMES[chapter])}<button type="button" className="wk-round" aria-label={tx('关闭')} title={tx('关闭')} onClick={() => setPiece(null)}><X /></button></span>
            : tx(CHAPTER_NAMES[chapter])}
            title={piece ? tx(PIECE_TEXT[piece].name) : step === 'balance' && finished
              ? <>{tx(told.title)} <span className="wm-period">{(1 / frequency(view.current.settings)).toFixed(3)} s</span></>
              : tx(told.title)}
            text={tx(piece ? PIECE_TEXT[piece].text : told.text)}>
            {film && <LockControls state={state.current} move={moveLock} />}
            {tour.act && !(step === 'balance' && finished) && <Action outline icon={finished ? ArrowCounterClockwise : Play} onClick={() => { if (finished) { stop(); setLoose(false); if (step === 'train') state.current = stateFor('train', state.current) } perform() }}>{tx(finished && !piece ? '再来一次' : tour.act)}</Action>}
          </WorldTitle>
          {step === 'spring' && <Transport label={tx('发条卷紧了多少')} value={now.reserve} start={tx('松')} end={tx('紧')} readout={`${tx('还能走')} ${hours} ${tx('小时')}`}
            onChange={setWind} />}
          {step === 'train' && finished && <Transport label={tx('还剩多少力气')} value={now.reserve} start={tx('空')} end={tx('满')} readout={`${hours} ${tx('小时')}`} note={tx('放光要多久为示意。')} onChange={v => { stop(); ticker.handle('ratchet', v > state.current.reserve); state.current = settle(runFree({ ...state.current, reserve: Math.max(v, state.current.reserve) }, v)); setNow(read(state.current)) }} />}
          {(step === 'hours' || step === 'hands') && <Transport label={tx('拨到几点')} value={now.time} max={12} step={1 / 60} start={tx('0 点')} end={tx('12 点')} readout={clock(now.time)}
            onChange={v => turn((v - read(state.current).time) * 3600)} />}
          {film && <Transport label={tx('一滴一答的进度')} value={now.at} start={tx('滴')} end={tx('答')} readout={`${tx('放慢')} ${now.slow.toLocaleString('en-US')}×`} playing={running} onPlay={toggle} playLabel={tx(running ? '暂停' : '播放')}
            onChange={v => { ticker.quiet(); hold.current = null; setFocus(null); setRunning(false); state.current = seekReplay(state.current, v); setNow(read(state.current)) }} note={piece ? undefined : tx('移开部分零件，落齿速度为示意。')} />}
          {step === 'balance' && finished && <Transport label={tx('快慢针')} min={-1} max={1} step={.01} value={rate} start={tx('慢')} end={tx('快')} readout={drift(rate, tx)} note={tx('画面放慢 5 倍，调节范围已放大。')}
            playing={running} onPlay={toggle} playLabel={tx(running ? '暂停' : '播放')}
            onChange={v => regulate(Math.abs(v) < .04 ? 0 : v)} />}
        </>
      )}
      <StepBar world="watch-movement" label={tx('选择看哪里')} steps={steps} now={here} shown={finished} chapters={[
        { id: 'whole', label: tx('整块表'), icon: WatchIcon }, { id: 'apart', label: tx('拆开看'), icon: Stack }, { id: 'how', label: tx('怎么走的'), icon: GearSix },
        { id: 'repair', label: tx('修表'), icon: Wrench },
      ]} />
      {((!trial && (mode === 'whole' || (mode === 'apart' && piece))) || trial?.view === 'dial') && <Hint>{tx(mode === 'whole' && worn ? '拖动换个角度 · 滚轮或双指缩放' : '拖动旋转 · 滚轮或双指缩放')}</Hint>}
      <Tools>
        {trial?.view === 'contact' && <Tool icon={Wrench} label={tx('再修一次')} onClick={work.retry} />}
        {trial?.outcome && !state.current.jammed && <Tool icon={trial.view === 'face' ? Eye : WatchIcon} label={tx(trial.view === 'face' ? '看全部齿轮' : '看表盘')}
          onClick={() => work.look(trial.view === 'face' ? 'proof' : 'face')} />}
        {trial?.outcome && !state.current.jammed && trial.view !== 'train' && trial.view !== 'contact' &&
          <Tool icon={GearSix} label={tx('看秒针的轮子')} onClick={() => work.look('train')} />}
        <Tool icon={ArrowCounterClockwise} label={tx('复位')} onClick={() => { setFocus(null); setBack(false); bearing.current = null; setReset(n => n + 1) }} />
      </Tools>
    </WorldStage>
  )
}

const read = (s: WatchState) => ({ reserve: s.reserve, at: progress(s), slow: slowdown(s), time: (handSeconds(s) / 3600 % 12 + 12) % 12 })
/** What the hands say, in figures. */
const clock = (hours: number) => { const m = Math.floor(hours * 60 + 1e-6) % 720; return `${Math.floor(m / 60) || 12}:${String(m % 60).padStart(2, '0')}` }
function onTime(s: WatchState): WatchState { const d = new Date(); return setHands(s, d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds() + d.getMilliseconds() / 1000) }
function drift(v: number, tx: (s: string) => string): string {
  const minutes = Math.round(Math.abs(dailyRate({ ...DEFAULT_SETTINGS, length: lengthFor(v) })) / 60)
  if (minutes < 1) return tx('正好')
  return `${tx(v > 0 ? '一天快' : '一天慢')} ${minutes < 60 ? `${minutes} ${tx('分钟')}` : `${(minutes / 60).toFixed(1)} ${tx('小时')}`}`
}
export { WatchMovement as worldRenderer }
