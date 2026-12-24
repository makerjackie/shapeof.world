import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { ArrowClockwise, ArrowsSplit, FastForward, HandTap, Hourglass, Infinity as Loop, Planet, Shuffle, SunHorizon } from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useArrivedFromShare, useIncomingShareState, useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import { Action, Hint, ModeBar, Tabs, Tool, Tools, Transport, WorldStage, WorldTitle } from '~/components/experiences/world-kit'
import { useI18n } from '~/i18n'
import { useExperienceI18n } from '~/i18n/experience'
import { readBoolean, readNumber, readOption } from '~/lib/share-state'
import { useWorldReducedMotion, worldPrefersReducedMotion } from '~/lib/world-motion'
import crust from './art/crust-data.webp'
import land from './art/land.bin?url'
import slopes from './art/land-normal.webp'
import sand from './art/sand-data.webp'
import things from './art/things.bin?url'
import { AU_KM } from './gravity'
import { CROWD, YEAR, YEARS } from './fate'
import type * as Dances from './dances'
import { chapters, daysPerSecond, eraAt, heatColour, mainSky, nudges, partings, stripes, twin } from './story'
import { Theatre, still, type FateId, type Live, type ModeId } from './theatre'
import { chapterNames, danceIntro, danceOther, danceWords, eraWords, fateWords, fellWords, lastWords, nightWords, nudgeWords, pushWords, spaceWords } from './words'
import './styles/ThreeBody.css'

const MODES = ['look', 'space', 'nudge', 'fate', 'dance'] as const, FATES = ['jumble', 'pair', 'real'] as const
/** Days a second in the opening picture, where the suns come to rest before they set, and once the visitor sets time going. */
const DRIFT = 0.16, FAST = 2.6
/** Width of our Moon in the sky, degrees. */
const MOON = 0.52
/** `short`: only where there is no room for the drawing that says the same. */
type Fact = [name: string, value: string | number, unit: string, short?: boolean]

export function ThreeBody({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n(), english = useI18n().locale === 'en', incoming = useIncomingShareState(), arrived = useArrivedFromShare(), calm = useWorldReducedMotion()
  const sky = mainSky(), { course } = sky, live = useRef<Live>(null as unknown as Live), readDance = typeof incoming?.dance === 'string' && /^[\w.-]{3,40}$/.test(incoming.dance) ? incoming.dance : 'named-figure-eight'
  if (!live.current) {
    const quiet = worldPrefersReducedMotion(), mode = readOption(incoming, 'mode', MODES, 'look'), day = readNumber(incoming, 'day', 0, { min: 0, max: course.last })
    live.current = {
      mode, opening: mode === 'look' && day === 0, day, nudge: readNumber(incoming, 'nudge', 0, { min: 0, max: 2 }) | 0, apart: readNumber(incoming, 'apart', 0, { min: 0, max: course.last + 24 }), paths: readBoolean(incoming, 'paths', false),
      fate: readOption(incoming, 'fate', FATES, 'jumble'), year: readNumber(incoming, 'year', quiet ? 4 : 0, { min: 0, max: YEARS }), far: readNumber(incoming, 'far', 0, { min: 0, max: 1 }), dance: readDance, pushed: -1, hand: still(), playing: !quiet && !arrived, still: quiet,
    }
  }
  const [ui, show] = useState<Live>(() => ({ ...live.current }))
  const change = useCallback((patch: Partial<Live>) => { Object.assign(live.current, patch); show({ ...live.current }) }, [])
  useEffect(() => { live.current.still = calm }, [calm])
  const tidy = (v: number) => Math.round(v * 10) / 10
  useShareableState({ state: { mode: ui.mode, ...(ui.mode === 'look' || ui.mode === 'space' ? (ui.opening ? {} : { day: tidy(ui.day) }) : ui.mode === 'nudge' ? { nudge: ui.nudge, apart: tidy(ui.apart), ...(ui.paths ? { paths: true } : {}) } : ui.mode === 'fate' ? { fate: ui.fate, ...(ui.fate === 'real' ? { far: Math.round(ui.far * 100) / 100 } : { year: tidy(ui.year) }) } : { dance: ui.dance }) } })

  const host = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), theatre = useRef<Theatre | null>(null), marks = useRef(new Map<string, HTMLElement>())
  const [broken, setBroken] = useState(false), [dances, setDances] = useState<typeof Dances | null>(null), dancesNow = useRef<typeof Dances | null>(null)
  useShareCapture(useCallback(() => theatre.current?.snapshot() ?? null, []))
  useEffect(() => { if (ui.mode === 'dance' && !dances) void import('./dances').then(d => { dancesNow.current = d; setDances(d); const { id } = d.getOrbit(live.current.dance); if (id !== live.current.dance) change({ dance: id }) }) }, [ui.mode, dances])

  const told = useRef(0), spanTold = useRef(0)
  const tick = useCallback((delta: number) => {
    const l = live.current
    if (l.playing && !l.still) {
      if ((l.mode === 'look' || l.mode === 'space') && !theatre.current?.travelling) { l.day = Math.min(course.last, l.day + delta * (l.opening ? DRIFT * Math.max(0, 1 - l.day / 3) : daysPerSecond(sky, l.day, FAST))); if (l.day >= course.last) l.playing = false }
      if (l.mode === 'nudge') {
        const t = twin(l.nudge), skip = (from: number, to: number) => { if (l.apart > from && l.apart < to - 14) { l.apart = to; theatre.current?.blink() } }
        l.apart = Math.min(t.until, l.apart + delta * daysPerSecond(sky, Math.min(l.apart, course.last), FAST))
        // Nothing can be told apart for a long while, so the film skips to where it can, and then to how it ends.
        if (l.apart < t.parts) skip(9, t.parts - 12); else skip(t.parts + 48, course.endsAt - 16)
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

  const enter = (mode: ModeId) => {
    const l = live.current; if (mode === l.mode && mode !== 'look') return
    const fresh = { mode, hand: still(), playing: !calm, opening: false }
    if (mode === 'look') return change(l.mode === 'look' ? { ...fresh, day: 0, opening: true } : { ...fresh, opening: false })
    change(mode === 'nudge' ? { ...fresh, nudge: 0, apart: calm ? twin(0).parts + 6 : 0, paths: false } : mode === 'fate' ? { ...fresh, fate: 'jumble', year: calm ? 4 : 0, far: 0 } : mode === 'dance' ? { ...fresh, pushed: -1 } : fresh)
  }
  const count = (v: number) => (english || v >= 1e4 ? v.toLocaleString('en-US') : String(v)), playLabel = tx(ui.playing ? '暂停' : '播放'), dayName = (day: number) => (english ? `Day ${count(Math.max(1, Math.floor(day)))}` : `第 ${count(Math.max(1, Math.floor(day)))} 天`)
  const heat = useMemo(() => bar([stripes(sky, course.last)]), [sky, course])
  const mark = (id: string, text: string, kind = 'name') => <span key={id} className={`tb-${kind}`} data-experience-overlay="true" ref={el => { if (el) marks.current.set(id, el); else marks.current.delete(id) }}>{text}</span>
  const inset = (text: string, onClick?: () => void) => <button type="button" className="tb-inset" data-experience-overlay="true" ref={el => { if (el) marks.current.set('inset', el); else marks.current.delete('inset') }} aria-label={text} onClick={onClick}><span>{text}</span></button>
  const bodies = () => [mark('white', tx('白太阳')), mark('orange', tx('橙太阳')), mark('red', tx('红太阳')), mark('planet', tx('你在这里'), 'home')]
  // The story and the bar share one clock.
  const play = () => { const l = live.current; change(l.day >= course.last - 0.01 ? { day: 0, playing: true, opening: false } : l.opening ? { opening: false, playing: true } : { playing: !l.playing }) }

  return (
    <WorldStage id="three-body" label={tx('三体问题')} controls={controls} shade="side">
      <div ref={host} className="tb-stage" data-mode={ui.mode} data-opening={ui.opening || undefined}><canvas ref={canvas} aria-hidden="true" /></div>
      {broken && <p className="tb-broken" role="status">{tx('这台设备画不出三维画面，换一个新一点的浏览器试试。')}</p>}
      {(ui.mode === 'look' || ui.mode === 'space') && storyView()}
      {ui.mode === 'nudge' && nudgeView()}
      {ui.mode === 'fate' && fateView()}
      {ui.mode === 'dance' && danceView()}
      <ModeBar label={tx('选择体验')} value={ui.mode} onChange={enter} modes={[
        { id: 'look', label: tx('抬头看'), icon: SunHorizon }, { id: 'space', label: tx('飞上去看'), icon: Planet }, { id: 'nudge', label: tx('挪一点点'), icon: ArrowsSplit }, { id: 'fate', label: tx('能撑多久'), icon: Hourglass }, { id: 'dance', label: tx('完美的舞'), icon: Loop },
      ]} />
      <Hint>{tx(ui.mode === 'look' || (ui.mode === 'nudge' && !ui.paths) ? '拖动，抬头转身' : '拖动旋转 · 滚轮或双指缩放')}</Hint>
      <Tools><Tool icon={ArrowClockwise} label={tx('视角复位')} onClick={() => change({ hand: still() })} /></Tools>
    </WorldStage>
  )

  function storyView() {
    const m = sky.at(ui.day), over = ui.day >= course.endsAt - 0.02, up = m.suns.filter(s => s.lift > -s.wide / 2).length, wide = Math.max(...m.suns.map(s => s.wide)), space = ui.mode === 'space', list = chapters()
    if (ui.opening) return (
      <WorldTitle opening kicker={tx('三体问题')} title={tx('头顶有三个太阳')} text={tx('你站在一颗行星上，它绕着三颗星转。三颗星互相拉扯，路线从不重复，所以日出日落没有规律，冷暖也没有。')}>
        <Action primary icon={FastForward} onClick={play}>{tx('让时间快进')}</Action>
        <Action icon={Planet} onClick={() => enter('space')}>{tx('飞上去看')}</Action>
      </WorldTitle>
    )
    const words = over ? (space ? spaceWords.gone : fellWords) : space ? spaceWords.now : ui.day > course.endsAt - 2.5 ? lastWords : up === 0 && eraAt(ui.day).id !== 'cold' ? nightWords : eraWords[eraAt(ui.day).id as keyof typeof eraWords] ?? eraWords.mild
    const now = [...list].reverse().find(c => ui.day >= c.day - 0.01)?.id ?? list[0].id
    return (
      <>
        <Tabs label={tx('跳到哪一段')} value={now} onChange={id => { change({ day: list.find(c => c.id === id)!.day, playing: !calm, hand: still() }); theatre.current?.blink() }} tabs={list.map(c => ({ id: c.id, label: tx(chapterNames[c.id]) }))} />
        <WorldTitle title={tx(words.title)} text={tx(words.text)}>
          <Facts items={over ? [[tx('一共撑了'), count(Math.floor(course.endsAt)), tx('天')], [tx('气温'), count(Math.round(m.air)), '°C']] : [
            [tx('气温'), Math.round(m.air), '°C'], [tx('抬头能看见'), up, english ? (up === 1 ? 'sun' : 'suns') : '个太阳'],
            [tx('最大的一个'), wide / MOON < 9.95 ? (wide / MOON).toFixed(1) : Math.round(wide / MOON), tx('个月亮宽')],
          ]} />
          {over && !space && <Action primary icon={ArrowsSplit} onClick={() => enter('nudge')}>{tx('要是当初差了 1 米呢？')}</Action>}
        </WorldTitle>
        {space && !over && inset(tx('同一时刻，地面上看到的'), () => enter('look'))}
        {space && <Marks>{bodies()}</Marks>}
        <Heat look={heat}><Transport label={tx('时间')} value={ui.day} max={Math.ceil(course.last)} step={0.1} onChange={day => change({ day: Math.min(day, course.last), playing: false })} playing={ui.playing} onPlay={play} playLabel={playLabel} readout={dayName(ui.day)} note={space ? tx('太阳画大了 9 倍，行星画大了更多') : over ? undefined : tx('长条的颜色是气温：蓝冷，红热')} /></Heat>
      </>
    )
  }

  function nudgeView() {
    const t = twin(ui.nudge), a = sky.at(Math.min(ui.apart, course.last)), b = t.sky.at(Math.min(ui.apart, t.sky.course.last)), p = a.places[2], q = b.places[2], off = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) * AU_KM
    const words = ui.apart < t.parts ? nudgeWords.same : ui.apart >= course.endsAt ? (ui.nudge ? nudgeWords.outlived : nudgeWords.saved) : ui.apart < t.parts + 24 ? nudgeWords.parting : nudgeWords.apart, choose = (nudge: number) => { change({ nudge, apart: calm ? twin(nudge).parts + 6 : 0, playing: !calm, hand: still() }); theatre.current?.blink() }
    const names = nudges.map(km => (km >= 1 ? `${count(km)} ${tx('公里')}` : `${Math.round(km * 1000)} ${tx('米')}`)), longest = course.last
    return (
      <>
        <Tabs label={tx('红太阳挪开多少')} value={String(ui.nudge)} onChange={id => choose(Number(id))} tabs={nudges.map((_, i) => ({ id: String(i), label: names[i] }))} />
        <div className="tb-sides" data-paths={ui.paths || undefined} aria-hidden="true"><span>{tx('原来的世界')}</span><span>{tx('红太阳挪开')} {names[ui.nudge]}</span></div>
        <WorldTitle title={tx(words.title)} text={(words === nudgeWords.same ? `${tx('右边只改了一处：红太阳挪开')} ${names[ui.nudge]}${english ? '. ' : '。'}` : '') + tx(words.text)}>
          <Facts items={[[tx('两边的红太阳相差'), ...distance(off)], [tx('过了'), count(Math.floor(ui.apart)), tx('天')], [tx('开始不一样'), dayName(t.parts), '', true]]} />
          <figure className="tb-parting"><figcaption>{tx('多少天以后，两边对不上')}</figcaption>{nudges.map((_, i) => <button key={i} type="button" aria-pressed={i === ui.nudge} onClick={() => choose(i)}><span>{names[i]}</span><i style={{ width: `${(partings[i] / longest) * 100}%` }} /><b>{count(Math.floor(partings[i]))}</b></button>)}</figure>
        </WorldTitle>
        {inset(tx(ui.paths ? '换回地面' : '看两边的轨道'), () => change({ paths: !live.current.paths, hand: still() }))}
        {ui.paths && <Marks>{[mark('white', tx('白太阳')), mark('orange', tx('橙太阳')), mark('red', tx('红太阳'))]}</Marks>}
        <Heat look={bar([stripes(sky, t.until), stripes(t.sky, t.until)])}><Transport label={tx('时间')} value={ui.apart} max={t.until} step={0.1} onChange={apart => change({ apart, playing: false })} playing={ui.playing} onPlay={() => change(live.current.apart >= t.until - 0.01 ? { apart: 0, playing: true } : { playing: !live.current.playing })} playLabel={playLabel} readout={dayName(ui.apart)} note={ui.paths ? undefined : tx('上面一条是左边的气温，下面一条是右边的')} /></Heat>
      </>
    )
  }

  function fateView() {
    const words = fateWords[ui.fate], crowd = ui.fate === 'real' ? null : theatre.current?.crowdNow() ?? null, alive = crowd?.alive ?? CROWD, thrown = crowd ? crowd.lot.reduce((n, x) => n + (x === 1 ? 1 : 0), 0) : 0, fell = crowd ? crowd.lot.reduce((n, x) => n + (x === 2 ? 1 : 0), 0) : 0
    return (
      <>
        <Tabs label={tx('三颗星怎么排')} value={ui.fate} onChange={(fate: FateId) => { change({ fate, year: calm ? 4 : 0, far: 0, playing: !calm, hand: still() }) }} tabs={[{ id: 'jumble', label: tx('三颗乱转') }, { id: 'pair', label: tx('两近一远') }, { id: 'real', label: tx('真实的三合星') }]} />
        <WorldTitle title={tx(words.title)} text={tx(words.text)}>
          {crowd ? <><Facts items={[[tx('还在'), alive, tx('颗')], [tx('甩出去'), thrown, tx('颗')], [tx('掉进太阳'), fell, tx('颗')]]} /><Curve lost={crowd.lostOn} year={ui.year} label={tx('还剩多少')} /></> : <Facts items={[[tx('两颗近的平均相隔'), 23, tx('个日地距离')], [tx('比邻星平均离它们'), count(8700), tx('个日地距离')], [tx('现在画面宽'), count(Number(spanTold.current.toPrecision(2))), tx('个日地距离')]]} />}
        </WorldTitle>
        <Marks>{ui.fate === 'real' ? [mark('alpha-a', tx('半人马座 α A')), mark('alpha-b', tx('半人马座 α B')), mark('alpha-ab', tx('A 和 B')), mark('proxima', tx('比邻星'))] : null}</Marks>
        {ui.fate === 'real'
          ? <Transport label={tx('从多远看')} value={ui.far} onChange={far => change({ far, playing: false })} playing={ui.playing} onPlay={() => change(live.current.far >= 0.99 ? { far: 0, playing: true } : { playing: !live.current.playing })} playLabel={playLabel} start={tx('两颗近的')} end={tx('比邻星')} note={tx('轨道按比例，星星画大了')} />
          : <Transport label={tx('过了几年')} value={ui.year} max={YEARS} step={0.01} onChange={year => change({ year, playing: false })} playing={ui.playing} onPlay={() => change(live.current.year >= YEARS - 0.01 ? { year: 0, playing: true } : { playing: !live.current.playing })} playLabel={playLabel} readout={`${ui.year.toFixed(1)} ${tx('年')}`} note={tx('行星很轻，不影响三颗星 · 太阳画大了')} />}
      </>
    )
  }

  function danceView() {
    const d = dances?.danceOf(ui.dance), known = danceWords[ui.dance], first = known && ui.pushed < 0, push = ui.pushed >= 0 ? (d?.brokenAt != null && ui.pushed >= d.brokenAt ? pushWords.broken : ui.pushed > 4 && d?.holds ? pushWords.steady : pushWords.waiting) : null
    const words = push ?? known ?? { title: d ? (english ? d.orbit.nameEn : d.orbit.nameZh) : '', text: d?.flat ? danceOther.flat : danceOther.solid }, pick = (dance: string) => { change({ dance, pushed: -1, hand: still(), playing: !calm }); theatre.current?.blink() }
    return (
      <>
        <WorldTitle kicker={first || push ? tx(danceIntro) : undefined} title={tx(words.title)} text={tx(words.text)}>
          {push ? <Action primary icon={ArrowClockwise} onClick={() => change({ pushed: -1 })}>{tx('回到原来的舞')}</Action> : <Action primary icon={HandTap} onClick={() => { d?.forget(); change({ pushed: 0, playing: true }) }}>{tx('轻轻推一下')}</Action>}
          <Action icon={Shuffle} onClick={() => dances && pick(dances.anyDance(Math.random()))}>{tx('随便来一支')}</Action>
          {d && <small className="tb-from">{d.orbit.source}</small>}
        </WorldTitle>
        <div className="tb-shelf" role="group" aria-label={tx('挑一支舞')} data-experience-overlay="true">
          {dances?.shelf.map(id => <button key={id} type="button" aria-pressed={id === ui.dance} onClick={() => pick(id)}><Sketch dance={dances.danceOf(id)} /><span>{tx(danceWords[id]?.title ?? '') || (english ? dances.getOrbit(id).nameEn : dances.getOrbit(id).nameZh)}</span></button>)}
        </div>
      </>
    )
  }

  function distance(km: number): [string, string] {
    if (km < 1) return [km < 0.01 ? (km * 1000).toFixed(0) : String(Math.round(km * 1000)), tx('米')]
    if (km < 9950) return [count(km < 10 ? Number(km.toFixed(1)) : Math.round(km)), tx('公里')]
    const v = Number(km.toPrecision(2)); return english ? (v >= 1e6 ? [String(v / 1e6), 'million km'] : [count(v), 'km']) : v >= 1e8 ? [String(v / 1e8), '亿公里'] : [count(v / 1e4), '万公里']
  }
}

/** Rows of temperature as one picture for the track of the time bar. */
function bar(rows: (number | null)[][]) { return rows.map(row => `linear-gradient(90deg, ${row.map((c, i) => `${c === null ? '#0a0f18' : heatColour(c)} ${((i / row.length) * 100).toFixed(1)}% ${(((i + 1) / row.length) * 100).toFixed(1)}%`).join(', ')})`) }
function Heat({ look, children }: { look: string[]; children: ReactNode }) { return <div className="tb-heat" data-rows={look.length} style={{ '--tb-heat': look[0], '--tb-heat-two': look[1] ?? look[0] } as CSSProperties}>{children}</div> }
function Marks({ children }: { children: ReactNode }) { return <div className="tb-marks" aria-hidden="true">{children}</div> }
function Facts({ items }: { items: Fact[] }) { return <dl className="tb-facts">{items.map(([name, value, unit, short]) => <div key={name} className={short ? 'is-short' : undefined}><dt>{name}</dt><dd>{value}{unit && <small>{unit}</small>}</dd></div>)}</dl> }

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
