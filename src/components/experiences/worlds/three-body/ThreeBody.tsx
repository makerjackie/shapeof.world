import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { ArrowClockwise, ArrowsSplit, Hourglass, Infinity as Loop, Planet, Shuffle, SunHorizon } from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useArrivedFromShare, useIncomingShareState, useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import { Action, Hint, StepBar, Tabs, Tool, Tools, Transport, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { useI18n } from '~/i18n'
import { useExperienceI18n } from '~/i18n/experience'
import { readNumber, readOption, readPattern } from '~/lib/share-state'
import { useWorldReducedMotion, worldPrefersReducedMotion } from '~/lib/world-motion'
import crust from './art/crust-data.webp'
import land from './art/land.bin?url'
import slopes from './art/land-normal.webp'
import sand from './art/sand-data.webp'
import things from './art/things.bin?url'
import { CROWD, YEAR, YEARS, realTriple } from './fate'
import type * as Dances from './dances'
import { chapters, daysPerSecond, eraAt, firstDayOf, heatColour, mainSky, nudges, strangers, stripes, tellingAt, twin, type ChapterId } from './story'
import { readStart, oneMetre } from './opening'
import { Theatre, still, type FateId, type Live, type ModeId } from './theatre'
import { calmWords, chapterNames, danceIntro, danceOther, danceWords, eraWords, fateWords, fellWords, lastWords, nightWords, nudgeWords, pushWords, spaceWords } from './words'
import './styles/ThreeBody.css'

const FATES = ['jumble', 'pair', 'real'] as const
/** Days per second once the visitor sets time going. */
const FAST = 2.6
/** Width of our Moon in the sky, degrees. */
const MOON = 0.52
/** The day on which the view from above begins: all three suns up, and paths long enough to follow. */
const ABOVE = 118
type Fact = [name: string, value: string | number, unit: string]

export function ThreeBody({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n(), english = useI18n().locale === 'en', incoming = useIncomingShareState(), arrived = useArrivedFromShare(), calm = useWorldReducedMotion()
  const sky = mainSky(), { course } = sky, live = useRef<Live>(null as unknown as Live), readDance = readPattern(incoming, 'dance', /^[\w.-]{3,40}$/, 'named-figure-eight')
  if (!live.current) {
    const quiet = worldPrefersReducedMotion(), start = readStart(incoming)
    live.current = {
      ...start,
      fate: readOption(incoming, 'fate', FATES, 'jumble'), year: readNumber(incoming, 'year', quiet ? 4 : 0, { min: 0, max: YEARS }), far: readNumber(incoming, 'far', 0, { min: 0, max: 1 }), dance: readDance, pushed: -1, hand: still(), playing: !start.opening && !quiet && !arrived, still: quiet,
    }
  }
  const host = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), theatre = useRef<Theatre | null>(null), marks = useRef(new Map<string, HTMLElement>())
  const [ui, show] = useState<Live>(() => ({ ...live.current }))
  const change = useCallback((patch: Partial<Live>) => { Object.assign(live.current, patch); theatre.current?.wake(); show({ ...live.current }) }, [])
  useEffect(() => { if (live.current.still !== calm) change(calm ? { still: calm, playing: false } : { still: calm }) }, [calm, change])
  const tidy = (v: number) => Math.round(v * 10) / 10
  const preview = ui.opening && ui.mode === 'nudge'
  useShareableState({ state: preview ? { mode: 'look', preview: true } : { mode: ui.mode, ...(ui.mode === 'look' || ui.mode === 'space' ? (ui.opening ? {} : { day: tidy(ui.day) }) : ui.mode === 'nudge' ? { nudge: ui.nudge, apart: tidy(ui.apart), ...(ui.paths ? { paths: true } : {}) } : ui.mode === 'fate' ? { fate: ui.fate, ...(ui.fate === 'real' ? { far: Math.round(ui.far * 100) / 100 } : { year: tidy(ui.year) }) } : { dance: ui.dance }) } })

  const [broken, setBroken] = useState(false), [dances, setDances] = useState<typeof Dances | null>(null), dancesNow = useRef<typeof Dances | null>(null)
  useShareCapture(useCallback(() => theatre.current?.snapshot() ?? null, []))
  useEffect(() => { if (ui.mode === 'dance' && !dances) void import('./dances').then(d => { dancesNow.current = d; setDances(d); theatre.current?.wake(); const { id } = d.getOrbit(live.current.dance); if (id !== live.current.dance) change({ dance: id }) }) }, [ui.mode, dances])

  const told = useRef(0), spanTold = useRef(0)
  const tick = useCallback((delta: number) => {
    const l = live.current
    if (l.playing) {
      if ((l.mode === 'look' || l.mode === 'space') && !theatre.current?.travelling) { l.day = Math.min(course.last, l.day + delta * daysPerSecond(sky, l.day, FAST)); if (l.day >= course.last) l.playing = false }
      if (l.mode === 'nudge') {
        const t = twin(l.nudge)
        l.apart = Math.min(t.until, l.apart + delta * daysPerSecond(sky, Math.min(l.apart, course.last), FAST))
        const next = t.film.find(([from]) => from > l.apart)
        if (next && !t.film.some(([from, to]) => l.apart >= from && l.apart <= to)) { l.apart = next[0]; theatre.current?.blink() }
        if (l.apart >= t.until) l.playing = false
      }
      if (l.mode === 'fate') { if (l.fate === 'real') { l.far = Math.min(1, l.far + delta / 12); if (l.far >= 1) l.playing = false } else { l.year = Math.min(YEARS, l.year + delta / 4.2); if (l.year >= YEARS) l.playing = false } }
      if (l.mode === 'dance' && l.pushed >= 0) { const d = dancesNow.current?.danceOf(l.dance); if (d) { const before = l.pushed; l.pushed = Math.min(12, l.pushed + delta / Math.min(75, Math.max(8, d.orbit.period * 1.5))); if (before < 12 && l.pushed >= 12) l.playing = false } }
    }
    told.current += delta
    if (told.current > 0.1) {
      told.current = 0
      const catching = l.mode === 'fate' && l.fate !== 'real' && (theatre.current?.crowdNow()?.day ?? 0) < l.year * YEAR - 1, span = theatre.current?.span ?? 0, wider = l.mode === 'fate' && l.fate === 'real' && Math.abs(span - spanTold.current) > span * 0.004; if (wider) spanTold.current = span
      show(old => !wider && !catching && old.day === l.day && old.apart === l.apart && old.year === l.year && old.far === l.far && old.pushed === l.pushed && old.playing === l.playing ? old : { ...l })
    }
  }, [course, sky])

  useEffect(() => {
    let t: Theatre
    try { t = theatre.current = new Theatre(canvas.current!, host.current!, { land, slopes, sand, crust, things }, live.current, sky, marks.current, id => dancesNow.current?.danceOf(id) ?? null) } catch { setBroken(true); return }
    t.onTick = tick
    return () => { t.dispose(); theatre.current = null }
  }, [tick, sky])

  // On a phone the shelf is longer than the screen, so it moves to the dance being shown.
  useEffect(() => {
    const on = host.current?.parentElement?.querySelector<HTMLElement>('.tb-shelf [aria-pressed="true"]'), shelf = on?.parentElement
    if (on && shelf) shelf.scrollLeft = on.offsetLeft - (shelf.clientWidth - on.offsetWidth) / 2
  }, [ui.mode, ui.dance, dances])

  const enter = (mode: ModeId, patch: Partial<Live> = {}) => change({ mode, hand: still(), playing: !calm, opening: false, ...patch })
  const opening = () => { const was = live.current.mode; enter('look', { day: 0, opening: true, playing: false }); if (was === 'look') theatre.current?.blink() }
  const jump = (id: ChapterId) => { const was = live.current.mode; enter('look', { day: firstDayOf(id, calm) }); if (was === 'look') theatre.current?.blink() }
  /** Two worlds, picked up a few days before the skies stop matching. */
  const split = (nudge: number) => { const was = live.current.mode; enter('nudge', { nudge, apart: calm ? twin(nudge).shows : twin(nudge).from, paths: false }); if (was === 'nudge') theatre.current?.blink() }
  const fate = (id: FateId) => enter('fate', { fate: id, year: calm ? 4 : 0, far: calm && id === 'real' ? 1 : 0 })
  const push = () => { dances?.danceOf(live.current.dance)?.forget(); change({ pushed: 0, playing: true }) }
  const steps: Step<ModeId>[] = [
    { id: 'open', chapter: 'look', title: tx('头顶有三个太阳'), enter: opening },
    ...chapters().map(c => ({ id: c.id, chapter: 'look' as const, title: tx(chapterNames[c.id]), enter: () => (c.day === 0 && live.current.mode === 'look' && live.current.opening ? change({ opening: false, playing: !calm }) : jump(c.id)), seconds: c.id === 'last' ? 22 : 14 })),
    { id: 'nudge', chapter: 'nudge', title: tx('挪一点点'), enter: () => split(0), seconds: 16 },
    { id: 'space', chapter: 'space', title: tx('天空为什么是那样'), enter: () => { const d = live.current.day; enter('space', { day: d > 20 && d < course.endsAt - 60 ? d : ABOVE }) }, seconds: 20 },
    { id: 'jumble', chapter: 'fate', title: tx('三颗乱转'), enter: () => fate('jumble'), seconds: 16 },
    { id: 'pair', chapter: 'fate', title: tx('两近一远'), enter: () => fate('pair'), seconds: 12 },
    { id: 'real', chapter: 'fate', title: tx('真实的三合星'), enter: () => fate('real'), seconds: 14 },
    { id: 'dance', chapter: 'dance', title: tx('完美的舞'), enter: () => enter('dance', { pushed: -1 }), show: push, seconds: 14 },
  ]
  const here = ui.opening ? 'open' : ui.mode === 'look' ? [...chapters()].reverse().find(c => ui.day >= c.day - 0.01)?.id ?? 'three' : ui.mode === 'fate' ? ui.fate : ui.mode
  const count = (v: number) => (english || v >= 1e4 ? v.toLocaleString('en-US') : String(v)), playLabel = tx(ui.playing ? '暂停' : '播放'), dayName = (day: number) => (english ? `Day ${count(Math.max(1, Math.floor(day)))}` : `第 ${count(Math.max(1, Math.floor(day)))} 天`)
  const heat = useMemo(() => bar([stripes(sky, course.last)]), [sky, course])
  const mark = (id: string, text: string, kind = 'name') => <span key={id} className={`tb-${kind}`} data-experience-overlay="true" ref={el => { if (el) marks.current.set(id, el); else marks.current.delete(id) }}>{text}</span>
  const inset = (text: string, onClick?: () => void) => <button type="button" className="tb-inset" data-experience-overlay="true" ref={el => { if (el) marks.current.set('inset', el); else marks.current.delete('inset') }} aria-label={text} onClick={onClick}><span>{text}</span></button>
  const bodies = () => [mark('white', tx('白太阳')), mark('orange', tx('橙太阳')), mark('red', tx('红太阳')), mark('planet', tx('你在这里'), 'home')]
  // The story and the bar share one clock.
  const play = () => { const l = live.current; change(l.day >= course.last - 0.01 ? { day: 0, playing: true } : { playing: !l.playing }) }

  return (
    <WorldStage id="three-body" label={tx('三体问题')} controls={controls} shade="side">
      <div ref={host} className="tb-stage" data-mode={ui.mode} data-fate={ui.mode === 'fate' ? ui.fate : undefined} data-opening={ui.opening && !preview || undefined} data-preview={preview || undefined}><canvas ref={canvas} aria-hidden="true" /></div>
      {broken && <p className="tb-broken" role="status">{tx('这台设备画不出三维画面，换一个新一点的浏览器试试。')}</p>}
      {(ui.mode === 'look' || ui.mode === 'space') && storyView()}
      {preview ? <>
        <WorldTitle title={tx('起点只差 1 米')} text={tx('一千多天后，左边的行星撞上白太阳，右边的擦了过去。')}>
          <Action outline icon={ArrowClockwise} onClick={opening}>{tx('回到起点')}</Action>
        </WorldTitle>
        <div className="tb-sides" aria-hidden="true"><span>{tx('原来的世界')}</span><span>{tx('红太阳挪开 1 米')}</span></div>
      </> : ui.mode === 'nudge' && nudgeView()}
      {ui.mode === 'fate' && fateView()}
      {ui.mode === 'dance' && danceView()}
      <StepBar world="three-body" label={tx('选择体验')} steps={steps} now={here} shown={ui.pushed >= 0} chapters={[
        { id: 'look', label: tx('抬头看'), icon: SunHorizon }, { id: 'nudge', label: tx('挪一点点'), icon: ArrowsSplit }, { id: 'space', label: tx('飞上去看'), icon: Planet }, { id: 'fate', label: tx('能撑多久'), icon: Hourglass }, { id: 'dance', label: tx('完美的舞'), icon: Loop },
      ]} />
      {!ui.opening && <Hint>{tx(ui.mode === 'look' || (ui.mode === 'nudge' && !ui.paths) ? '拖动，抬头转身' : '拖动旋转 · 滚轮或双指缩放')}</Hint>}
      <Tools><Tool icon={ArrowClockwise} label={tx('视角复位')} onClick={() => change({ hand: still() })} /></Tools>
    </WorldStage>
  )

  function storyView() {
    const m = sky.at(ui.day), over = ui.day >= course.endsAt - 0.02, up = m.suns.filter(s => s.lift > -s.wide / 2).length, wide = Math.max(...m.suns.filter(s => s.lift > -s.wide / 2).map(s => s.wide)), space = ui.mode === 'space'
    if (ui.opening) return (
      <>
        <WorldTitle opening kicker={tx('三体问题')} title={tx('头顶有三个太阳')} text={tx('拖动最大的太阳，把它挪开 1 米。一千多天后，会有什么不同？')} />
        <SunHandle marks={marks.current} shift={(dx, dy) => theatre.current?.moveSun(dx, dy)} move={() => enter('nudge', { ...oneMetre(), playing: false })} />
      </>
    )
    const words = over ? (space ? spaceWords.gone : fellWords) : space ? spaceWords.now : ui.day > course.endsAt - 2.5 ? lastWords : m.suns.every(s => s.lift < -6) && eraAt(ui.day).id !== 'cold' ? nightWords : ui.day >= chapters().find(c => c.id === 'last')!.day - 0.01 && tellingAt(ui.day) === 'mild' ? calmWords : eraWords[tellingAt(ui.day)]
    return (
      <>
        <WorldTitle title={tx(words.title)} text={tx(words.text)}>
          <Facts items={over ? [[tx('一共撑了'), count(Math.floor(course.endsAt)), tx('天')], [tx('气温'), count(Math.round(m.air)), '°C']] : [
            [tx('气温'), Math.round(m.air), '°C'], [tx('抬头能看见'), up, english ? (up === 1 ? 'sun' : 'suns') : '个太阳'],
            ...(up ? [[tx('最大的一个'), wide / MOON < 9.95 ? (wide / MOON).toFixed(1) : Math.round(wide / MOON), tx('个月亮宽')] as Fact] : []),
          ]} />
          {over && !space && <Action outline icon={ArrowsSplit} onClick={() => split(0)}>{tx('要是当初差了 1 米呢？')}</Action>}
        </WorldTitle>
        {space && !over && inset(tx('此刻的湖边'), () => enter('look'))}
        {space && <Marks>{bodies()}</Marks>}
        <Heat look={heat}><Transport label={tx('时间')} value={ui.day} max={Math.ceil(course.last)} step={0.1} onChange={day => change({ day: Math.min(day, course.last), playing: false })} playing={ui.playing} onPlay={play} playLabel={playLabel} readout={dayName(ui.day)} note={space ? tx('太阳画大了 9 倍，行星画大了更多') : over ? undefined : tx('长条的颜色是气温：蓝冷，红热')} /></Heat>
      </>
    )
  }

  function nudgeView() {
    const t = twin(ui.nudge)
    const words = ui.apart < t.parts ? nudgeWords.same : ui.apart >= course.endsAt ? (ui.nudge ? nudgeWords.outlived : nudgeWords.saved) : ui.apart < (ui.nudge ? strangers[ui.nudge] : course.endsAt) ? nudgeWords.parting : nudgeWords.apart
    const names = nudges.map(km => (km >= 1 ? `${count(km)} ${tx('公里')}` : `${Math.round(km * 1000)} ${tx('米')}`))
    return (
      <>
        <Tabs label={tx('红太阳挪开多少')} value={String(ui.nudge)} onChange={id => split(Number(id))} tabs={nudges.map((_, i) => ({ id: String(i), label: names[i] }))} />
        <div className="tb-sides" data-paths={ui.paths || undefined} aria-hidden="true"><span>{tx('原来的世界')}</span><span>{tx('红太阳挪开')} {names[ui.nudge]}</span></div>
        <WorldTitle title={tx(words.title)} text={(words === nudgeWords.same ? `${tx('右边只改了一处：红太阳挪开')} ${names[ui.nudge]}${english ? '. ' : '。'}` : '') + tx(words.text)}>
          {!ui.paths && ui.apart >= t.parts && <Action outline icon={Planet} onClick={() => change({ paths: true, hand: still() })}>{tx('看两边的轨道')}</Action>}
        </WorldTitle>
        {ui.paths && inset(tx('换回地面'), () => change({ paths: false, hand: still() }))}
        {ui.paths && <Marks>{[mark('white', tx('白太阳')), mark('orange', tx('橙太阳')), mark('red', tx('红太阳'))]}</Marks>}
        <Transport label={tx('时间')} value={ui.apart} min={t.from} max={t.until} step={0.1} onChange={apart => change({ apart, playing: false })} playing={ui.playing} onPlay={() => change(live.current.apart >= t.until - 0.01 ? { apart: t.from, playing: true } : { playing: !live.current.playing })} playLabel={playLabel} readout={dayName(ui.apart)} />
      </>
    )
  }

  function fateView() {
    const words = fateWords[ui.fate], crowd = ui.fate === 'real' ? null : theatre.current?.crowdNow() ?? null, alive = crowd?.alive ?? CROWD, thrown = crowd ? crowd.lot.reduce((n, x) => n + (x === 1 ? 1 : 0), 0) : 0, fell = crowd ? crowd.lot.reduce((n, x) => n + (x === 2 ? 1 : 0), 0) : 0
    return (
      <>
        <WorldTitle title={tx(words.title)} text={tx(words.text)}>
          {crowd ? <><Facts items={[[tx('还在'), alive, tx('颗')], [tx('甩出去'), thrown, tx('颗')], [tx('掉进太阳'), fell, tx('颗')]]} /><Curve lost={crowd.lostOn} year={ui.year} label={tx('还剩多少')} /></> : <Facts items={[[tx(ui.far < 0.5 ? '内圈的大小' : '外圈的大小'), count(ui.far < 0.5 ? Math.round(realTriple.size) : realTriple.farSize), tx('个日地距离')], [tx('现在画面宽'), count(Number(spanTold.current.toPrecision(2))), tx('个日地距离')]]} />}
        </WorldTitle>
        <Marks>{ui.fate === 'real' ? [mark('alpha-a', 'A'), mark('alpha-b', 'B'), mark('alpha-ab', 'A + B'), mark('leader', '', 'leader')] : null}</Marks>
        {ui.fate === 'real' && <div className="tb-detail" data-experience-overlay="true" ref={el => { if (el) marks.current.set('inset', el); else marks.current.delete('inset') }}>
          <span>{tx('比邻星')}<small>{tx('近景示意')}</small></span>
        </div>}
        {ui.fate === 'real'
          ? <Transport label={tx('从多远看')} value={ui.far} onChange={far => change({ far, playing: false })} playing={ui.playing} onPlay={() => change(live.current.far >= 0.99 ? { far: 0, playing: true } : { playing: !live.current.playing })} playLabel={playLabel} start={tx('两颗近的')} end={tx('比邻星')} note={tx('轨道按比例，星星画大了')} />
          : <Transport label={tx('过了几年')} value={ui.year} max={YEARS} step={0.01} onChange={year => change({ year, playing: false })} playing={ui.playing} onPlay={() => change(live.current.year >= YEARS - 0.01 ? { year: 0, playing: true } : { playing: !live.current.playing })} playLabel={playLabel} readout={`${ui.year.toFixed(1)} ${tx('年')}`} note={tx('行星很轻，不影响三颗星 · 太阳画大了')} />}
      </>
    )
  }

  function danceView() {
    const d = dances?.danceOf(ui.dance), known = danceWords[ui.dance], first = known && ui.pushed < 0, pushed = ui.pushed >= 0 ? (d?.brokenAt != null && ui.pushed >= d.brokenAt ? pushWords.broken : ui.pushed > 4 && d?.holds ? pushWords.steady : pushWords.waiting) : null
    const words = pushed ?? known ?? { title: d ? (english ? d.orbit.nameEn : d.orbit.nameZh) : '', text: d?.flat ? danceOther.flat : danceOther.solid }, pick = (dance: string) => { change({ dance, pushed: -1, hand: still(), playing: !calm }); theatre.current?.blink() }
    return (
      <>
        <WorldTitle kicker={first || pushed ? tx(danceIntro) : undefined} title={tx(words.title)} text={tx(words.text)}>
          {pushed && <Action outline icon={ArrowClockwise} onClick={() => change({ pushed: -1 })}>{tx('回到原来的舞')}</Action>}
          <Action outline={!pushed} icon={Shuffle} onClick={() => dances && pick(dances.anyDance(Math.random()))}>{tx('随便来一支')}</Action>
          {d && <small className="tb-from">{d.orbit.source}</small>}
        </WorldTitle>
        <div className="tb-shelf" role="group" aria-label={tx('挑一支舞')} data-experience-overlay="true">
          {dances?.shelf.map(id => <button key={id} type="button" aria-pressed={id === ui.dance} onClick={() => pick(id)}><Sketch dance={dances.danceOf(id)} /><span>{tx(danceWords[id]?.title ?? '') || (english ? dances.getOrbit(id).nameEn : dances.getOrbit(id).nameZh)}</span></button>)}
        </div>
      </>
    )
  }

}

/** The marker follows the projected disc. Only the gesture is enlarged.
 * Every release uses the same physical displacement, including Enter and tap. */
function SunHandle({ marks, shift, move }: { marks: Map<string, HTMLElement>; shift: (dx: number, dy: number) => void; move: () => void }) {
  const tx = useExperienceI18n()
  const down = useRef<{ id: number; x: number; y: number } | null>(null)
  return (
    <button type="button" className="tb-grab" data-experience-overlay="true" aria-label={tx('把红太阳挪开 1 米')}
      ref={el => { if (el) marks.set('grab', el); else marks.delete('grab') }}
      onPointerDown={e => {
        if (!e.isPrimary || e.button !== 0) return
        e.currentTarget.setPointerCapture(e.pointerId)
        e.currentTarget.dataset.held = 'true'
        down.current = { id: e.pointerId, x: e.clientX, y: e.clientY }
      }}
      onPointerMove={e => {
        const p = down.current
        if (!p || p.id !== e.pointerId) return
        const dx = e.clientX - p.x, dy = e.clientY - p.y, k = 1 / Math.max(1, Math.hypot(dx, dy) / 68)
        shift(dx * k, dy * k)
      }}
      onPointerUp={e => {
        if (down.current?.id === e.pointerId) { shift(0, 0); down.current = null; move() }
      }}
      onLostPointerCapture={e => {
        if (down.current?.id === e.pointerId) { shift(0, 0); down.current = null; delete e.currentTarget.dataset.held }
      }}
      onClick={e => { if (!e.detail) move() }}>
      <span aria-hidden="true" />
      <small aria-hidden="true">{tx('1 米 · 位移放大')}</small>
    </button>
  )
}

/** Rows of temperature as one picture for the track of the time bar. */
function bar(rows: (number | null)[][]) { return rows.map(row => `linear-gradient(90deg, ${row.map((c, i) => `${c === null ? '#0a0f18' : heatColour(c)} ${((i / row.length) * 100).toFixed(1)}% ${(((i + 1) / row.length) * 100).toFixed(1)}%`).join(', ')})`) }
function Heat({ look, children }: { look: string[]; children: ReactNode }) { return <div className="tb-heat" style={{ '--tb-heat': look[0] } as CSSProperties}>{children}</div> }
function Marks({ children }: { children: ReactNode }) { return <div className="tb-marks" aria-hidden="true">{children}</div> }
function Facts({ items }: { items: Fact[] }) { return <dl className="tb-facts">{items.map(([name, value, unit]) => <div key={name}><dt>{name}</dt><dd>{value}{unit && <small>{unit}</small>}</dd></div>)}</dl> }

/** How many planets are left, year by year. */
function Curve({ lost, year, label }: { lost: Float64Array; year: number; label: string }) {
  const days = [...lost].filter(d => d <= year * YEAR).sort((a, b) => a - b), n = lost.length, x = (d: number) => ((d / (YEARS * YEAR)) * 200).toFixed(1), y = (k: number) => (4 + (1 - k / n) * 52).toFixed(1)
  const line = `M0 4${days.map((d, i) => `H${x(d)}V${y(n - i - 1)}`).join('')}H${x(year * YEAR)}`
  return <svg className="tb-curve" viewBox="0 0 200 60" role="img" aria-label={label}><path className="is-base" d="M0 56H200M0 30H200" /><path className="is-fill" d={`${line}V56H0Z`} /><path d={line} /></svg>
}

const inks = ['#59d9ff', '#ff7350', '#ffd15c']
function Sketch({ dance }: { dance: Dances.Dance }) {
  const paths = useMemo(() => dance.path.map(p => { const step = Math.max(1, Math.floor(dance.count / 260)), k = 22 / dance.size; let d = ''; for (let i = 0; i < dance.count; i += step) { const x = p[i * 3], y = p[i * 3 + 1] + (dance.flat ? 0 : p[i * 3 + 2] * 0.6); d += `${d ? 'L' : 'M'}${(24 + x * k).toFixed(1)} ${(24 - y * k).toFixed(1)}` } return d }), [dance])
  return <svg viewBox="0 0 48 48" aria-hidden="true">{paths.map((d, i) => <path key={i} d={d} style={{ stroke: inks[i] }} />)}</svg>
}
