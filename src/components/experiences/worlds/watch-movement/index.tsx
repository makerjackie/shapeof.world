import { ArrowCounterClockwise, MagnifyingGlassPlus, SpeakerHigh, SpeakerSlash, Watch } from '@phosphor-icons/react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState } from '~/components/experiences/useShareableState'
import { Action, Card, Hint, ModeBar, Tabs, Tool, Tools, Transport, WorldStage, WorldTitle } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { readNumber, readOption } from '~/lib/share-state'
import { PIECE_TEXT, STORY, type Piece } from './content'
import { crossing, DEFAULT_SETTINGS, initialState, type WatchState } from './model'
import { Scene, type Focus } from './Scene'
import { cue, progress, realSeconds, seek, slowdown, stepAt, STEPS, type Step } from './slowmo'
import { Ticker } from './sound'
import './styles/watch-movement.css'

const modes = ['whole', 'tick'] as const
type ModeId = (typeof modes)[number]
/** The whole movement runs five times slower than life, so the balance can be followed by eye. */
const WHOLE_SLOW = 5

export function WatchMovement({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n(), incoming = useIncomingShareState()
  const [mode, setMode] = useState<ModeId>(() => readOption(incoming, 'mode', modes, 'whole'))
  const state = useRef<WatchState | null>(null)
  state.current ??= seek({ ...initialState(), beats: 2 }, readNumber(incoming, 'at', .06, { min: 0, max: 1 }))
  const watch = state as { current: WatchState }
  const [playing, setPlaying] = useState(() => !incoming.at && !(typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches))
  const [now, setNow] = useState(() => ({ at: progress(watch.current), slow: slowdown(watch.current), step: stepAt(watch.current) }))
  const [piece, setPiece] = useState<Piece | null>(null)
  const [reset, setReset] = useState(0)
  const [focus, setFocus] = useState<Focus>(null)
  const [sound, setSound] = useState(false)
  const ticker = useRef<Ticker | null>(null), hold = useRef<number | null>(null), last = useRef({ stage: 'swing', shown: 0 })
  const close = mode === 'tick'
  useEffect(() => () => ticker.current?.close(), [])
  useShareableState({ state: close ? { mode, at: Math.round(now.at * 200) / 200 } : { mode } })

  const pace = useCallback((s: WatchState, dt: number) => close ? realSeconds(s, dt) : dt / WHOLE_SLOW, [close])
  const show = useCallback(() => {
    const s = watch.current
    setNow({ at: progress(s), slow: slowdown(s), step: stepAt(s) })
  }, [watch])
  const frame = useCallback((dt: number) => {
    const s = watch.current, { stage, side } = crossing(s, DEFAULT_SETTINGS)
    if (stage !== last.current.stage) {
      if (stage === 'lock') ticker.current?.play(.9, side === 'entry')
      if (stage === 'unlock' && close) ticker.current?.play(.22, side === 'exit')
      last.current.stage = stage
    }
    if (hold.current !== null && (hold.current -= dt) <= 0) { hold.current = null; setPlaying(false); show() }
    if (close && (last.current.shown += dt) > .08) { last.current.shown = 0; show() }
  }, [close, show, watch])

  const enter = (next: ModeId) => { setMode(next); setPiece(null); setFocus(null); hold.current = null; setPlaying(true); if (next === 'tick') watch.current = seek(watch.current, .02) }
  const jump = (step: Step) => { const c = cue(watch.current, step); watch.current = c.state; hold.current = c.until; setPiece(null); setPlaying(true); show()
    setFocus({ step, exit: crossing(watch.current, DEFAULT_SETTINGS).side === 'exit' }) }
  const toggle = useCallback(() => { hold.current = null; setPlaying(p => !p); setFocus(null) }, [])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || (e.target as HTMLElement)?.closest('input,button,a,textarea')) return
      e.preventDefault(); toggle()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [toggle])
  const names = useMemo(() => Object.fromEntries(Object.entries(PIECE_TEXT).map(([id, p]) => [id, tx(p.name)])) as Record<Piece, string>, [tx])
  const story = STORY[now.step]

  return (
    <WorldStage id="watch-movement" label={tx('时间的机芯')} controls={controls} shade="side">
      <Scene state={watch} playing={playing} pace={pace} close={close} reset={reset} focus={focus} onFrame={frame} names={names} show={story.show} onPick={setPiece} />
      {close ? (
        <>
          <WorldTitle title={tx(story.title)} text={tx(story.text)} />
          <Tabs label={tx('一声滴答的三步')} value={now.step} onChange={jump} tabs={STEPS.map(id => ({ id, label: tx(STORY[id].tab) }))} />
          {piece && <Card title={tx(PIECE_TEXT[piece].name)} onClose={() => setPiece(null)} closeLabel={tx('关闭')}>{PIECE_TEXT[piece].text.map(t => <p key={t}>{tx(t)}</p>)}</Card>}
          <Transport label={tx('一滴一答的进度')} value={now.at} start={tx('滴')} end={tx('答')} readout={`${tx('放慢')} ${now.slow.toLocaleString('en-US')}×`}
            onChange={v => { hold.current = null; setPlaying(false); watch.current = seek(watch.current, v); show() }}
            playing={playing} onPlay={toggle} playLabel={tx(playing ? '暂停' : '播放')} note={piece ? undefined : tx('挡住视线的零件已经移开。越到关键处放得越慢；齿下落的那一瞬为示意。')} />
        </>
      ) : (
        <WorldTitle opening kicker={tx('每小时 28,800 声')} title={tx('时间的机芯')} text={tx('滴答声，是一枚齿撞上红宝石的声音。')}>
          <Action primary icon={MagnifyingGlassPlus} onClick={() => enter('tick')}>{tx('凑近看这一声')}</Action>
        </WorldTitle>
      )}
      <ModeBar label={tx('选择看哪里')} value={mode} onChange={enter} modes={[
        { id: 'whole', label: tx('整枚机芯'), icon: Watch },
        { id: 'tick', label: tx('滴答'), icon: MagnifyingGlassPlus },
      ]} />
      {!close && <Hint>{tx('画面放慢 5 倍 · 拖动旋转 · 滚轮或双指缩放')}</Hint>}
      <Tools>
        <Tool icon={sound ? SpeakerHigh : SpeakerSlash} pressed={sound} label={tx('滴答声')} onClick={() => setSound((ticker.current ??= new Ticker()).toggle())} />
        <Tool icon={ArrowCounterClockwise} label={tx('复位')} onClick={() => { setFocus(null); setReset(n => n + 1) }} />
      </Tools>
    </WorldStage>
  )
}

export { WatchMovement as worldRenderer }
