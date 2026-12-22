import { ArrowCounterClockwise, ArrowLeft, ArrowRight, ArrowsClockwise, GearSix, HandGrabbing, Play, SpeakerHigh, SpeakerSlash, Stack, Watch as WatchIcon } from '@phosphor-icons/react'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState } from '~/components/experiences/useShareableState'
import { Action, Card, Hint, ModeBar, Tabs, Tool, Tools, Transport, WorldStage, WorldTitle } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { readNumber, readOption } from '~/lib/share-state'
import { BEATING, CHAPTER_NAMES, CHAPTERS, PIECE_ACT, PIECE_TEXT, STEPS, TOUR, type Chapter, type Mark, type PieceId, type StepId } from './content'
import { advance, carry, CROWN_TURNS, crossing, dailyRate, DEFAULT_SETTINGS, handSeconds, initialState, pull, RESERVE_HOURS, runFree, setHands, settle, wind, type WatchState } from './model'
import { Scene, type Focus } from './Scene'
import { cue, progress, realSeconds, seek, slowdown, type Step } from './slowmo'
import { Ticker } from './sound'
import { SHELF, type Stage } from './stages'
import './styles/watch-movement.css'
import type { View } from './Watch'

const modes = ['whole', 'apart', 'how'] as const
type ModeId = (typeof modes)[number]
/** Outside the close-up the balance is shown five times slower than life, so the eye can follow it. */
const SLOW = 5
/** Something the visitor set going: winding, letting the train run, taking the watch apart, running the hands forward. */
type Act = { kind: 'wind' | 'loose' | 'open' | 'run'; from: number; to: number; t: number; seconds: number; done?: number }
const ease = (t: number) => t * t * (3 - 2 * t)
const isSlowStep = (s: StepId): s is Step => s === 'push' || s === 'kick' || s === 'lock'
const firstOf = (c: Chapter) => STEPS.find(s => TOUR[s].chapter === c)!
/** The regulator slider, -1 slow to 1 fast, as spring length. */
const lengthFor = (v: number) => 1 - v * .28

export function WatchMovement({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n(), incoming = useIncomingShareState()
  const [mode, setMode] = useState<ModeId>(() => readOption(incoming, 'mode', modes, 'whole'))
  const [worn, setWorn] = useState(() => readOption(incoming, 'on', ['yes', 'no'] as const, 'yes') === 'yes')
  const [step, setStep] = useState<StepId>(() => readOption(incoming, 'step', STEPS, 'spring'))
  const [open, setOpen] = useState(() => readNumber(incoming, 'open', 1, { min: 0, max: 1 }))
  const [done, setDone] = useState<StepId[]>([])
  const [back, setBack] = useState(false), [reset, setReset] = useState(0), [focus, setFocus] = useState<Focus>(null)
  const [piece, setPiece] = useState<PieceId | null>(() => { const p = readOption(incoming, 'part', ['none', ...SHELF] as const, 'none'); return p === 'none' ? null : p }), [hover, setHover] = useState<PieceId | null>(null), [sound, setSound] = useState(false), [rate, setRate] = useState(0)
  const [running, setRunning] = useState(false), [loose, setLoose] = useState(false), [busy, setBusy] = useState(false)
  const chapter = TOUR[step].chapter, stage: Stage = mode === 'whole' ? worn ? 'worn' : 'held' : mode === 'apart' ? piece ? 'part' : 'apart' : step === 'seconds' || step === 'minutes' || step === 'hours' ? step : chapter
  const state = useRef<WatchState>(null as unknown as WatchState); state.current ??= stateFor(stage, initialState())
  /** Running so fast that the small seconds is a blur. */
  const rush = busy && (mode === 'how' ? step === 'minutes' || step === 'hands' : piece === 'hands')
  const view = useRef<View>({ stage, open, loose, settings: DEFAULT_SETTINGS, picked: piece, hover: null, rush: false })
  view.current.stage = stage; view.current.loose = loose; view.current.picked = piece; view.current.hover = hover; view.current.rush = rush; if (!busy) view.current.open = open
  const act = useRef<Act | null>(null), hold = useRef<number | null>(null), spin = useRef(true), last = useRef({ stage: 'swing', shown: 0, click: 0 }), ticker = useRef<Ticker | null>(null)
  const [now, setNow] = useState(() => read(state.current))
  const finished = done.includes(step), film = mode === 'how' && chapter === 'escape'
  useEffect(() => () => ticker.current?.close(), [])
  useShareableState({ state: mode === 'whole' ? { mode, on: worn ? 'yes' : 'no' } : mode === 'apart' ? { mode, open: Math.round(open * 100) / 100, part: piece ?? 'none' } : { mode, step } })
  // The watch on the wrist shows the visitor's own time.
  useEffect(() => { if (mode === 'whole') state.current = onTime(state.current) }, [mode, worn])

  const tick = useCallback((dt: number) => {
    const v = view.current, a = act.current
    let s = state.current
    if (a) {
      a.t = Math.min(1, a.t + dt / a.seconds); const at = a.from + (a.to - a.from) * (a.kind === 'loose' ? 1 - (1 - a.t) ** 1.6 : ease(a.t))
      if (a.kind === 'wind') {
        s = wind(s, (at - s.reserve) * CROWN_TURNS); last.current.click += dt
        if (last.current.click > .07) { last.current.click = 0; ticker.current?.play(.35, a.t % .2 > .1) }
      } else if (a.kind === 'loose') s = runFree(s, at)
      else if (a.kind === 'run') { s = carry(s, at - (a.done ?? 0)); a.done = at }
      else { v.open = at; setOpen(at) }
      if (a.t === 1) { act.current = null; setBusy(false); if (a.kind === 'loose' || a.kind === 'run') s = settle(s); if (a.kind === 'run') setLoose(false); if (a.kind === 'open') v.open = a.to }
    }
    const slow = v.stage === 'escape', moving = slow ? running : v.stage === 'balance' ? running : !v.loose
    if (moving && a?.kind !== 'loose' && a?.kind !== 'run') {
      s = advance(s, slow ? realSeconds(s, dt) : v.stage === 'balance' || v.stage === 'apart' || (v.stage === 'part' && v.picked && BEATING.has(v.picked)) ? dt / SLOW : dt, v.settings)
      // It never runs down while someone is only looking.
      if (v.stage !== 'spring' && v.stage !== 'train' && s.reserve < .5) s = { ...s, reserve: .76 }
      const { stage: contact, side } = crossing(s, v.settings)
      if (contact !== last.current.stage) {
        if (contact === 'lock') ticker.current?.play(.9, side === 'entry')
        if (contact === 'unlock' && slow) ticker.current?.play(.22, side === 'exit')
        last.current.stage = contact
      }
    }
    state.current = s
    if (hold.current !== null && (hold.current -= dt) <= 0) { hold.current = null; setRunning(false) }
    if ((last.current.shown += dt) > .1) { last.current.shown = 0; if (v.stage !== 'worn' && v.stage !== 'held') setNow(read(s)) }
  }, [running])

  const start = (a: Omit<Act, 't'>) => { act.current = { ...a, t: 0 }; setBusy(true) }
  const stop = () => { if (act.current?.kind === 'run') { state.current = settle(state.current); setLoose(false) } act.current = null; hold.current = null; setBusy(false) }
  /** Everything a step needs to begin: the right state of wind, nothing moving that should not. */
  const go = (next: StepId) => {
    stop(); setMode('how'); setStep(next); setPiece(null); setFocus(null); setLoose(false); setDone(d => d.filter(x => x !== next))
    setRate(0); view.current.settings = DEFAULT_SETTINGS
    const to = TOUR[next].chapter
    if (to !== chapter || mode !== 'how') state.current = stateFor(to, state.current)
    if (isSlowStep(next)) {
      const c = cue(state.current, next); state.current = c.state; hold.current = c.until; setRunning(true)
      setFocus({ step: next, exit: crossing(c.state, DEFAULT_SETTINGS).side === 'exit' })
    } else setRunning(false)
    setNow(read(state.current))
  }
  // A shared link to one of the slow steps plays it.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (mode === 'how' && isSlowStep(step)) go(step) }, [])
  const enter = (next: ModeId) => {
    if (next === 'how') return go(step === 'hands' && done.includes('hands') ? 'spring' : step)
    stop(); setPiece(null); setFocus(null); setLoose(false); view.current.settings = DEFAULT_SETTINGS; setMode(next)
    if (state.current.reserve < .3) state.current = { ...state.current, reserve: .76 }
    if (next === 'apart') { if (mode !== 'apart') { view.current.open = 0; setOpen(0) } start({ kind: 'open', from: mode === 'apart' ? open : 0, to: 1, seconds: 5.5 }) }
    if (next === 'whole') { setBack(false); spin.current = true }
  }
  const perform = () => {
    setDone(d => d.includes(step) ? d : [...d, step]); setPiece(null)
    if (step === 'spring') { const r = state.current.reserve; if (r > .97) state.current = { ...state.current, reserve: .1 }; start({ kind: 'wind', from: state.current.reserve, to: 1, seconds: 5 }) }
    if (step === 'train') { setLoose(true); start({ kind: 'loose', from: state.current.reserve, to: 0, seconds: 7 }) }
    if (step === 'balance') setRunning(true)
    // The fork and balance could not keep up, so they step aside while the train is run forward.
    if (step === 'seconds') { setLoose(true); start({ kind: 'run', from: 0, to: 60, seconds: 8 }) }
    if (step === 'minutes') start({ kind: 'run', from: 0, to: 3600, seconds: 9 })
    if (step === 'hours') start({ kind: 'run', from: 0, to: 3600, seconds: 6 })
    if (step === 'hands') start({ kind: 'run', from: 0, to: 12 * 3600, seconds: 16 })
  }
  /** Picks one piece up, away from all the others. */
  const inspect = (next: PieceId | null) => { stop(); setHover(null); spin.current = true; setPiece(next) }
  const beside = (by: number) => inspect(SHELF[(SHELF.indexOf(piece!) + by + SHELF.length) % SHELF.length])
  const demo = piece && PIECE_ACT[piece]
  const show = () => {
    if (!demo) return
    stop(); const r = state.current.reserve
    if (demo.kind === 'run') start({ kind: 'run', from: 0, to: demo.amount, seconds: demo.seconds })
    else if (demo.kind === 'spend') { if (r < demo.amount) state.current = { ...state.current, reserve: .76 }; start({ kind: 'loose', from: state.current.reserve, to: state.current.reserve - demo.amount, seconds: demo.seconds }) }
    else { if (r > .6) state.current = { ...state.current, reserve: .1 }; start({ kind: 'wind', from: state.current.reserve, to: demo.amount, seconds: demo.seconds }) }
  }
  const turn = (seconds: number) => { if (act.current) stop(); state.current = pull(state.current, seconds) }
  const home = () => { stop(); setMode('whole'); setWorn(true); setLoose(false); setPiece(null); setFocus(null); setStep('spring'); setDone([]) }
  const following = STEPS[STEPS.indexOf(step) + 1], onward = () => following ? go(following) : home()
  const toggle = useCallback(() => { hold.current = null; setFocus(null); setRunning(p => !p) }, [])
  useEffect(() => {
    if (mode !== 'apart' || !piece) return
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setPiece(null) }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [mode, piece])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (!film || e.code !== 'Space' || (e.target as HTMLElement)?.closest('input,button,a,textarea')) return
      e.preventDefault(); toggle()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [film, toggle])
  const names = useCallback((m: Mark) => [m.name ?? PIECE_TEXT[m.piece].name, m.label].filter(t => t !== undefined).map(t => tx(t)).join(' · '), [tx])
  const tour = TOUR[step], told = finished && tour.after ? tour.after : tour, hours = Math.round(now.reserve * RESERVE_HOURS)
  const next = <Action primary={finished || !tour.act} icon={following || !finished ? ArrowRight : WatchIcon} onClick={onward}>{tx(finished || !tour.act ? tour.next : '下一步')}</Action>

  return (
    <WorldStage id="watch-movement" label={tx('时间的机芯')} controls={controls} shade="side">
      <Scene state={state} view={view} stage={stage} open={open} quiet={rush && stage === 'hands'} focus={focus} back={back} reset={reset} spin={spin} picked={piece} hover={hover} onTick={tick} names={names} onPick={mode === 'apart' ? inspect : setPiece} onHover={setHover} onTurn={turn} />
      {mode === 'whole' && worn && (
        <WorldTitle opening kicker={tx('没有电池，也没有芯片')} title={tx('时间的机芯')} text={tx('手上这块表，只靠一根卷起来的钢片，每秒走 8 小步。它现在走的，就是你的时间。')}>
          <Action primary icon={HandGrabbing} onClick={() => { setWorn(false); setBack(false); spin.current = true }}>{tx('摘下来看看')}</Action>
        </WorldTitle>
      )}
      {mode === 'whole' && !worn && (
        <WorldTitle kicker={tx('拿在手里')} title={tx(back ? '背面能看见它在走' : '转着看一圈')} text={tx(back ? '底盖中间是透明的。来回荡的那个金色圆环，就是整块表的节拍器。' : '拖动就能转。表盘右上角开了一扇窗，里面一直在动。')}>
          <Action primary icon={Stack} onClick={() => enter('apart')}>{tx('一层层拆开')}</Action>
          <Action icon={ArrowsClockwise} onClick={() => { spin.current = false; setBack(b => !b); setReset(n => n + 1) }}>{tx(back ? '看正面' : '看背面')}</Action>
        </WorldTitle>
      )}
      {mode === 'apart' && piece && (
        <WorldTitle kicker={`${tx('单独看')} ${SHELF.indexOf(piece) + 1} / ${SHELF.length}`} title={tx(PIECE_TEXT[piece].name)} text={<>{tx(PIECE_TEXT[piece].text)}{BEATING.has(piece) && <small className="wm-note">{tx('画面放慢 5 倍。')}</small>}</>}>
          {demo && <Action primary icon={Play} onClick={show}>{tx(demo.act)}</Action>}
          <Action primary={!demo} icon={ArrowRight} onClick={() => beside(1)}>{tx('下一个')}</Action>
          <Action icon={ArrowLeft} onClick={() => beside(-1)}>{tx('上一个')}</Action>
          <Action icon={Stack} onClick={() => inspect(null)}>{tx('放回去')}</Action>
        </WorldTitle>
      )}
      {mode === 'apart' && !piece && (
        <>
          <WorldTitle kicker={tx('从表镜到底盖')} title={tx('一块表，拆成这么多层')} text={tx('点一下任何零件，把它单独拿出来，转着看、放大看。拖动滑块，可以装回去再拆开。')}>
            <Action primary icon={GearSix} onClick={() => go('spring')}>{tx('它是怎么走的')}</Action>
          </WorldTitle>
          <Transport label={tx('拆开多少')} value={open} start={tx('合上')} end={tx('拆开')} playing={busy} playLabel={tx(open > .5 ? '合上' : '拆开')}
            onPlay={() => { if (busy) return stop(); start({ kind: 'open', from: open, to: open > .5 ? 0 : 1, seconds: 4.5 }) }} onChange={v => { stop(); view.current.open = v; setOpen(v) }} />
        </>
      )}
      {mode === 'how' && (
        <>
          <Tabs label={tx('五步看懂机械表')} value={chapter} onChange={c => go(firstOf(c))} tabs={CHAPTERS.map((id, i) => ({ id, label: `${i + 1} ${tx(CHAPTER_NAMES[id])}` }))} />
          <WorldTitle title={tx(told.title)} text={tx(told.text)}>
            {tour.act && <Action primary={!finished} icon={finished ? ArrowCounterClockwise : Play} onClick={() => { if (finished) { stop(); setLoose(false); if (step === 'train') state.current = stateFor('train', state.current) } perform() }}>{tx(finished ? '再来一次' : tour.act)}</Action>}
            {next}
            {((film && step !== 'gate') || (chapter === 'hands' && step !== 'seconds')) && <Action icon={ArrowLeft} onClick={() => go(STEPS[STEPS.indexOf(step) - 1])}>{tx('上一步')}</Action>}
          </WorldTitle>
          {step === 'spring' && <Transport label={tx('发条卷紧了多少')} value={now.reserve} start={tx('松')} end={tx('紧')} readout={`${tx('还能走')} ${hours} ${tx('小时')}`}
            onChange={v => { stop(); state.current = { ...state.current, reserve: v }; setNow(read(state.current)); setDone(d => d.includes('spring') ? d : [...d, 'spring']) }} />}
          {step === 'train' && finished && <Transport label={tx('还剩多少力气')} value={now.reserve} start={tx('空')} end={tx('满')} readout={`${hours} ${tx('小时')}`} note={tx('放光要多久为示意。')} onChange={v => { stop(); state.current = settle(runFree({ ...state.current, reserve: Math.max(v, state.current.reserve) }, v)); setNow(read(state.current)) }} />}
          {(step === 'hours' || step === 'hands') && <Transport label={tx('拨到几点')} value={now.time} max={12} step={1 / 60} start={tx('0 点')} end={tx('12 点')} readout={clock(now.time)}
            onChange={v => { if (act.current) stop(); state.current = pull(state.current, (v - read(state.current).time) * 3600); setNow(read(state.current)) }} />}
          {film && <Transport label={tx('一滴一答的进度')} value={now.at} start={tx('滴')} end={tx('答')} readout={`${tx('放慢')} ${now.slow.toLocaleString('en-US')}×`} playing={running} onPlay={toggle} playLabel={tx(running ? '暂停' : '播放')}
            onChange={v => { hold.current = null; setRunning(false); state.current = seek(state.current, v); setNow(read(state.current)) }} note={piece ? undefined : tx('挡住视线的零件已移开。齿落下那一瞬的快慢为示意。')} />}
          {step === 'balance' && finished && <Transport label={tx('快慢针')} min={-1} max={1} step={.01} value={rate} start={tx('慢')} end={tx('快')} readout={drift(rate, tx)} note={tx('画面放慢 5 倍。真表只能微调，这里的范围放大了很多。')}
            onChange={v => { const x = Math.abs(v) < .04 ? 0 : v; setRate(x); view.current.settings = { ...DEFAULT_SETTINGS, length: lengthFor(x) } }} />}
        </>
      )}
      {piece && mode === 'how' && <Card title={tx(PIECE_TEXT[piece].name)} onClose={() => setPiece(null)} closeLabel={tx('关闭')}><p>{tx(PIECE_TEXT[piece].text)}</p></Card>}
      <ModeBar label={tx('选择看哪里')} value={mode} onChange={enter} modes={[
        { id: 'whole', label: tx('整块表'), icon: WatchIcon }, { id: 'apart', label: tx('拆开看'), icon: Stack }, { id: 'how', label: tx('怎么走的'), icon: GearSix },
      ]} />
      {(mode === 'whole' || (mode === 'apart' && piece)) && <Hint>{tx(mode === 'whole' && worn ? '拖动换个角度 · 滚轮或双指缩放' : '拖动转一圈 · 滚轮或双指缩放')}</Hint>}
      <Tools>
        <Tool icon={sound ? SpeakerHigh : SpeakerSlash} pressed={sound} label={tx('滴答声')} onClick={() => setSound((ticker.current ??= new Ticker()).toggle())} />
        <Tool icon={ArrowCounterClockwise} label={tx('复位')} onClick={() => { setFocus(null); setBack(false); setReset(n => n + 1) }} />
      </Tools>
    </WorldStage>
  )
}

const read = (s: WatchState) => ({ reserve: s.reserve, at: progress(s), slow: slowdown(s), time: (handSeconds(s) / 3600 % 12 + 12) % 12 })
/** What the hands say, in figures. */
const clock = (hours: number) => { const m = Math.floor(hours * 60 + 1e-6) % 720; return `${Math.floor(m / 60) || 12}:${String(m % 60).padStart(2, '0')}` }
function onTime(s: WatchState): WatchState { const d = new Date(); return setHands(s, d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds() + d.getMilliseconds() / 1000) }
/** Chapters begin from a known state: nearly run down before winding, held just before the tooth is freed, and so on. */
function stateFor(stage: Stage, s: WatchState): WatchState {
  if (stage === 'spring') return { ...s, reserve: .1 }
  const ready = { ...s, reserve: initialState().reserve }
  // 8:18 keeps the three hands, and their names, apart.
  if (stage === 'hands' || stage === 'seconds' || stage === 'minutes' || stage === 'hours') return setHands(ready, handSeconds(initialState()))
  return stage === 'escape' || stage === 'balance' ? seek({ ...ready, beats: ready.beats + 2 }, .06) : ready
}
function drift(v: number, tx: (s: string) => string): string {
  const minutes = Math.round(Math.abs(dailyRate({ ...DEFAULT_SETTINGS, length: lengthFor(v) })) / 60)
  if (minutes < 1) return tx('正好')
  return `${tx(v > 0 ? '一天快' : '一天慢')} ${minutes < 60 ? `${minutes} ${tx('分钟')}` : `${(minutes / 60).toFixed(1)} ${tx('小时')}`}`
}
export { WatchMovement as worldRenderer }
