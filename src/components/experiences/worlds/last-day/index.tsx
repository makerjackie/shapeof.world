import { ArrowCounterClockwise, ArrowRight, Binoculars, CloudFog, GlobeHemisphereWest, Meteor, Mountains, Play, Question, Sun } from '@phosphor-icons/react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState } from '~/components/experiences/useShareableState'
import { Action, Card, Hint, ModeBar, Tabs, Tool, Tools, Transport, WorldStage, WorldTitle } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { readNumber, readOption } from '~/lib/share-state'
import { useSiteBgm } from '~/lib/site-bgm'
import { AFTER_SCRIPT, at, CLEAR_LINE, EVENT_TEXT, FALL_SCRIPT, HOLE_SCRIPT, LAYER_TEXT, LOCAL_MARK, LOCAL_TEXT, MARK_TEXT, OPEN_QUESTIONS, PLACE_TEXT, type Line } from './content'
import { Marks } from './Marks'
import { arrivals, cooling, isEstimate, CRATER, degreesBetween, firstGrains, kmBetween, lightForPlants, PLACE_IDS, PLACES, seismic, TSUNAMI, type PlaceId } from './model'
import { Scene, type ModeId } from './Scene'
import { Sound, type Hearing } from './sound'
import { along, DAY_SECONDS_EACH, dayTrack, FALL, FALL_SECONDS, HOLE, HOLE_SECONDS, LAYERS, SPAN, SPAN_SECONDS, whereIs, YEAR_SECONDS, yearsAt, yearsTo, type LayerId } from './timeline'
import './styles/last-day.css'

const modes = ['fall', 'hole', 'globe', 'stand', 'after'] as const
type Tx = (text: string) => string
/** 6 分, 13 小时 40 分, 2 天. */
function clock(exact: number, tx: Tx) {
  const minutes = exact < 1 ? exact : Math.round(exact)
  if (minutes < 1) return `${Math.max(0, Math.round(minutes * 60))} ${tx('秒')}`
  if (minutes < 100) return `${Math.round(minutes)} ${tx('分')}`
  const hours = Math.floor(minutes / 60 + 1e-6), rest = Math.round(minutes - hours * 60)
  return hours >= 20 || rest === 0 ? `${Math.round(minutes / 60)} ${tx('小时')}` : `${hours} ${tx('小时')} ${rest} ${tx('分')}`
}
const yearsText = (y: number, tx: Tx) => y < .12 ? `${Math.max(0, Math.round(y * 365))} ${tx('天')}` : y < 2 ? `${Math.round(y * 12)} ${tx('个月')}` : `${y < 10 ? y.toFixed(1) : Math.round(y)} ${tx('年')}`

export function LastDay({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n(), incoming = useIncomingShareState()
  const [mode, setMode] = useState<ModeId>(() => readOption(incoming, 'mode', modes, 'fall'))
  const [layer, setLayer] = useState<LayerId>(() => readOption(incoming, 'layer', LAYERS, 'rock'))
  const [place, setPlace] = useState<PlaceId>(() => readOption(incoming, 'place', PLACE_IDS, 'tanis'))
  const [clear, setClear] = useState(() => readOption(incoming, 'sky', ['dark', 'clear'] as const, 'dark') === 'clear')
  const [u, setU] = useState(() => readNumber(incoming, 'at', 0, { min: 0, max: 1 }))
  const [opening, setOpening] = useState(() => mode === 'fall' && u === 0), [playing, setPlaying] = useState(() => mode !== 'fall' && u === 0)
  const [notes, setNotes] = useState(false), [reset, setReset] = useState(0)
  const still = useMemo(() => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches, [])
  const track = useMemo(() => dayTrack(place), [place]), events = useMemo(() => arrivals(place), [place])
  const valueOf = useCallback((x: number) => mode === 'fall' ? along(FALL, x) : mode === 'hole' ? along(HOLE, x) : mode === 'globe' ? x * SPAN[layer] : mode === 'stand' ? along(track, x) : yearsAt(x), [mode, layer, track])
  const progress = useRef(u), value = useRef(0), shown = useRef(0); value.current = valueOf(progress.current)
  const now = useMemo(() => ({ progress, value }), []), run = useRef({ playing, seconds: 1 })
  run.current.playing = playing; run.current.seconds = mode === 'fall' ? FALL_SECONDS : mode === 'hole' ? HOLE_SECONDS : mode === 'globe' ? SPAN_SECONDS : mode === 'stand' ? events.length * DAY_SECONDS_EACH : YEAR_SECONDS
  useShareableState({ state: { mode, at: Math.round(u * 1000) / 1000, ...(mode === 'globe' ? { layer } : mode === 'stand' ? { place } : mode === 'after' ? { sky: clear ? 'clear' : 'dark' } : {}) } })

  const move = useCallback((x: number) => { progress.current = Math.min(1, Math.max(0, x)); value.current = valueOf(progress.current); setU(progress.current) }, [valueOf])
  // The speaker button in the header turns these sounds off along with the site's music.
  const { muted } = useSiteBgm(), sound = useRef<Sound | null>(null), heard = useRef<Omit<Hearing, 'u' | 'value'>>(null!)
  heard.current = { mode, opening, playing, layer, place, clear }
  useEffect(() => {
    const s = sound.current = new Sound(), wake = () => s.wake(), look = () => s.rest(document.hidden)
    document.addEventListener('pointerup', wake); document.addEventListener('keydown', wake); document.addEventListener('visibilitychange', look)
    return () => { document.removeEventListener('pointerup', wake); document.removeEventListener('keydown', wake); document.removeEventListener('visibilitychange', look); s.close(); sound.current = null }
  }, [])
  useEffect(() => { sound.current?.mute(muted) }, [muted])
  const tick = useCallback((delta: number) => {
    sound.current?.update({ ...heard.current, u: progress.current, value: value.current })
    if (!run.current.playing) return
    progress.current = Math.min(1, progress.current + delta / run.current.seconds); value.current = valueOf(progress.current); shown.current += delta
    if (progress.current >= 1) { setPlaying(false); setU(1) } else if (shown.current > .08) { shown.current = 0; setU(progress.current) }
  }, [valueOf])
  const start = (x = 0) => { progress.current = x; setU(x); setPlaying(true) }
  const enter = (next: ModeId) => { setOpening(false); setNotes(false); setReset(n => n + 1); setMode(next); if (next === 'after') setClear(false); start() }
  const stand = (next: PlaceId) => { setPlace(next); enter('stand') }
  const home = () => { setNotes(false); setMode('fall'); setOpening(true); setPlaying(false); progress.current = 0; setU(0); setReset(n => n + 1) }
  const play = () => u >= 1 ? start() : setPlaying(p => !p)
  const toggle = useRef(play); toggle.current = play
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.code !== 'Space' || opening || (e.target as HTMLElement)?.closest('input,button,a,textarea')) return; e.preventDefault(); toggle.current() }
    window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key)
  }, [opening])

  const current = valueOf(u), done = u >= .995
  const tags = useMemo(() => Object.fromEntries(PLACE_IDS.map(id => {
    const far = degreesBetween(PLACES[id], CRATER), when = layer === 'rock' ? seismic(far).p : layer === 'stones' ? firstGrains(far) : TSUNAMI[id]
    return [id, `${tx(PLACE_TEXT[id].tab)} · ${when === undefined ? tx('没有直接到') : clock(when, tx)}`]
  })) as Record<PlaceId, string>, [layer, tx])
  const labels = useMemo(() => ({ everest: tx('珠穆朗玛峰，同一比例'), depth: tx('30 公里'), rock: tx('陨石，宽 14 公里') }), [tx])
  // which arrival the clock has reached; -1 is the moment before
  let reached = -1
  if (mode === 'stand') events.forEach((e, i) => { if (current >= e.at - .005) reached = i })
  const told: Line = mode === 'fall' ? FALL_SCRIPT[at(FALL_SCRIPT, current)] : mode === 'hole' ? HOLE_SCRIPT[at(HOLE_SCRIPT, current)] : mode === 'globe' ? LAYER_TEXT[layer]
    : mode === 'after' ? clear ? CLEAR_LINE : AFTER_SCRIPT[at(AFTER_SCRIPT, current)] : reached < 0 ? PLACE_TEXT[place].before : LOCAL_TEXT[place]?.[events[reached].id] ?? EVENT_TEXT[events[reached].id]
  const when = ({ id, at }: (typeof events)[number]) => isEstimate(place, id) ? `${tx('约')} ${clock(at < 120 ? at : Math.round(at / 10) * 10, tx)}` : clock(at, tx), row = (id: (typeof events)[number]['id']) => tx(LOCAL_TEXT[place]?.[id]?.row ?? EVENT_TEXT[id].row)
  const marks = useMemo(() => events.map(({ id, at }) => ({ id, at: whereIs(track, at), name: tx(LOCAL_MARK[place]?.[id] ?? MARK_TEXT[id]),
    time: id === 'dark' ? tx('随后') : `${isEstimate(place, id) ? `${tx('约')} ` : ''}${at < 100 ? clock(at, tx) : `${(at / 60).toFixed(at < 600 ? 1 : 0)} ${tx('小时')}`}` })), [events, track, place, tx])
  const jump = (minutes: number) => { move(whereIs(track, minutes)); setPlaying(true) }
  const upcoming = mode === 'stand' ? events[reached + 1] : undefined
  const nextPlace = PLACE_IDS[PLACE_IDS.indexOf(place) + 1], nextLayer = LAYERS[LAYERS.indexOf(layer) + 1]
  const readout = mode === 'fall' ? current < 0 ? `${tx('还有')} ${Math.ceil(-current)} ${tx('秒')}` : `+${clock(current / 60, tx)}` : mode === 'after' ? yearsText(current, tx) : mode === 'hole' ? `${Math.floor(current / 60)}:${String(Math.floor(current % 60)).padStart(2, '0')}` : `+${clock(Math.max(0, current), tx)}`
  const km = Math.round(kmBetween(PLACES[place], CRATER) / 100) * 100
  const kicker = mode === 'stand' ? `${tx(PLACE_TEXT[place].now)} · ${km.toLocaleString('en-US')} ${tx('公里外')}` : mode === 'after' && !clear ? `${tx('植物能用的光')} ${Math.round(lightForPlants(current) * 100)}% · ${tx('降温')} ${Math.round(cooling(current).dust)}–${Math.round(cooling(current).sulfur)} °C` : undefined

  return (
    <WorldStage id="last-day" label={tx('恐龙灭绝那一天')} controls={controls} shade={mode === 'stand' && !opening ? 'none' : 'side'}>
      <Scene mode={mode} opening={opening} layer={layer} place={place} clear={clear} now={now} onTick={tick} tags={tags} crater={tx('撞击点')} labels={labels} onPick={stand} reset={reset} still={still} />
      {opening ? (
        <WorldTitle opening kicker={tx('6600 万年前')} title={tx('恐龙灭绝那一天')} text={tx('一块 14 公里宽的石头，还有一分钟落进今天的墨西哥。可真正要命的，主要不是撞的这一下。')}>
          <Action primary icon={Play} onClick={() => { setOpening(false); start() }}>{tx('看它落下来')}</Action>
          <Action icon={Binoculars} onClick={() => stand('tanis')}>{tx('站在河边等它')}</Action>
        </WorldTitle>
      ) : (
        <WorldTitle kicker={kicker} title={tx(told.title)} text={tx(told.text)}>
          {mode === 'fall' && <Action primary={done || current >= 60} icon={ArrowRight} onClick={() => enter('hole')}>{tx('看坑里立起一座山')}</Action>}
          {mode === 'hole' && <Action primary={done} icon={ArrowRight} onClick={() => { setLayer('rock'); enter('globe') }}>{tx('看它传遍全球')}</Action>}
          {mode === 'globe' && <Action primary={done} icon={ArrowRight} onClick={() => { if (nextLayer) { setLayer(nextLayer); start() } else stand('gulf') }}>{tx(nextLayer ? LAYER_TEXT[nextLayer].tab : '站到地面上看')}</Action>}
          {mode === 'stand' && upcoming && <Action icon={ArrowRight} onClick={() => jump(upcoming.at)}>{`${tx('跳到')} ${when(upcoming)} · ${row(upcoming.id)}`}</Action>}
          {mode === 'stand' && !upcoming && <Action primary icon={CloudFog} onClick={() => enter('after')}>{tx('天黑以后呢')}</Action>}
          {mode === 'stand' && !upcoming && nextPlace && <Action icon={ArrowRight} onClick={() => stand(nextPlace)}>{tx(PLACE_TEXT[nextPlace].name)}</Action>}
          {mode === 'after' && <Action primary={done} icon={clear ? CloudFog : Sun} onClick={() => { setClear(c => !c); if (done) start() }}>{tx(clear ? '回到真实发生的' : '假如天没黑')}</Action>}
          {mode === 'after' && done && <Action icon={ArrowCounterClockwise} onClick={home}>{tx('从头再看')}</Action>}
        </WorldTitle>
      )}
      {mode === 'globe' && <Tabs label={tx('选择看哪一样')} value={layer} onChange={id => { setLayer(id); start() }} tabs={LAYERS.map(id => ({ id, label: tx(LAYER_TEXT[id].tab) }))} />}
      {mode === 'stand' && <Tabs label={tx('选择地点')} value={place} onChange={stand} tabs={PLACE_IDS.map(id => ({ id, label: tx(PLACE_TEXT[id].tab) }))} />}
      {!opening && <Transport label={tx('时间')} value={u} onChange={x => { setPlaying(false); move(x) }} playing={playing} onPlay={play} playLabel={tx(playing ? '暂停' : '播放')} readout={readout}
        note={mode === 'hole' ? tx('上下左右同一比例。快慢和起伏按模拟结果拟合。') : mode === 'globe' && layer === 'sea' ? tx('浪高放大了很多倍，先后按古海底的深浅算出。') : undefined} />}
      {mode === 'stand' && !opening && <Marks marks={marks} reached={reached} />}
      {mode === 'after' && !notes && <div className="ld-side"><Card title={tx('光和温度')} kicker={tx('撞击后 30 年')}><Chart years={current} clear={clear} tx={tx} /></Card></div>}
      {notes && <Card title={tx('哪些还没有定论')} onClose={() => setNotes(false)} closeLabel={tx('关闭')}><dl className="ld-notes">{OPEN_QUESTIONS.map(q => <div key={q.title}><dt>{tx(q.title)}</dt><dd>{tx(q.text)}</dd></div>)}</dl></Card>}
      <ModeBar label={tx('选择看哪里')} value={mode} onChange={next => next === 'fall' ? (setOpening(false), enter('fall')) : enter(next)} modes={[
        { id: 'fall', label: tx('撞下来'), icon: Meteor }, { id: 'hole', label: tx('坑里的山'), icon: Mountains }, { id: 'globe', label: tx('传遍全球'), icon: GlobeHemisphereWest }, { id: 'stand', label: tx('站在那里'), icon: Binoculars }, { id: 'after', label: tx('天黑以后'), icon: CloudFog },
      ]} />
      <Hint>{tx(mode === 'stand' || mode === 'after' ? '拖动转头看 · 滚轮或双指放大' : '拖动换个角度 · 滚轮或双指缩放')}</Hint>
      <Tools>
        <Tool icon={Question} pressed={notes} label={tx('哪些还没有定论')} onClick={() => setNotes(n => !n)} />
        <Tool icon={ArrowCounterClockwise} label={tx('复位')} onClick={() => setReset(n => n + 1)} />
      </Tools>
    </WorldStage>
  )
}

/** Light for plants and the yearly global mean, over thirty years; the x axis follows the slider. */
function Chart({ years, clear, tx }: { years: number; clear: boolean; tx: Tx }) {
  const W = 284, H = 128, x = (y: number) => yearsTo(y) * W, steps = Array.from({ length: 91 }, (_, i) => yearsAt(i / 90))
  const line = (f: (y: number) => number) => steps.map((y, i) => `${i ? 'L' : 'M'}${x(y).toFixed(1)} ${f(y).toFixed(1)}`).join('')
  const light = line(y => 10 + (1 - lightForPlants(y)) * 44), dust = (y: number) => 74 + cooling(y).dust * 1.7, sulfur = (y: number) => 74 + cooling(y).sulfur * 1.7
  const band = `${line(dust)}${[...steps].reverse().map(y => `L${x(y).toFixed(1)} ${sulfur(y).toFixed(1)}`).join('')}Z`, c = cooling(years)
  return (
    <div className="ld-chart" data-clear={clear || undefined}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={tx('光和温度')}>
        <path d={light} className="is-light" /><path d={band} className="is-cold" /><line x1="0" x2={W} y1="74" y2="74" className="is-zero" />
        {[1, 5, 10, 20].map(y => <g key={y}><line x1={x(y)} x2={x(y)} y1="4" y2="122" className="is-tick" /><text x={x(y) + 3} y="126">{y}</text></g>)}
        <line x1={x(years)} x2={x(years)} y1="2" y2="122" className="is-now" />
      </svg>
      <p><i className="is-light" />{tx('植物能用的光')}<b>{clear ? 100 : Math.round(lightForPlants(years) * 100)}%</b></p>
      <p><i className="is-cold" />{tx('全球平均降温')}<b>{clear ? '0' : `${Math.round(c.dust)}–${Math.round(c.sulfur)}`} °C</b></p>
    </div>
  )
}
export { LastDay as worldRenderer }
