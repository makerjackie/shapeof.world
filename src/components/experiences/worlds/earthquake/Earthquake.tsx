import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowClockwise, ArrowRight, Broadcast, Buildings, Circle, HandGrabbing, HandPalm, Info, Question, SquaresFour, Stack, StackSimple, X } from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useArrivedFromShare, useIncomingShareState, useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import { Action, Card, Hint, ModeBar, Tabs, Tool, Tools, Transport, WorldStage, WorldTitle } from '~/components/experiences/world-kit'
import { useI18n } from '~/i18n'
import { useExperienceI18n } from '~/i18n/experience'
import { readBoolean, readNumber, readOption } from '~/lib/share-state'
import { getSiteBgmController, useSiteBgm } from '~/lib/site-bgm'
import { useWorldReducedMotion, worldPrefersReducedMotion } from '~/lib/world-motion'
import { Phone } from './Phone'
import { Ground } from './sound'
import { across, Theatre, TOWN_MAX, TOWN_MIN, type Grip, type Live, type ModeId, type Quake } from './theatre'
import type { Extra } from './towers'
import { ALERT, arrival, energy, motion, peakSpeed, VP, VS } from './waves'
import { dutyPages, foretellPages, howPages, pushWords, raceWords, sizeWords, towerWords, type Words } from './words'
import './styles/earthquake.css'

const MODES = ['push', 'race', 'towers', 'size'] as const, EXTRAS = ['none', 'ball', 'pads', 'both'] as const
const FAMOUS = [{ id: 'one', at: 7 }, { id: 'wenchuan', at: 7.9 }, { id: 'japan', at: 9.1 }, { id: 'chile', at: 9.5 }] as const
/** How long the strong shaking is shown after the slow wave has come. */
const SHAKES = 21
type Sheet = { of: 'duty' | 'foretell' | 'how'; at: number } | null
type Fact = [name: string, value: string | number, unit: string]
/** The slider runs evenly from quick to slow in the way the ear hears pitch. */
const beatAt = (v: number) => 0.25 * 14 ** v, atBeat = (s: number) => Math.log(s / 0.25) / Math.log(14)

export function Earthquake({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n(), english = useI18n().locale === 'en', incoming = useIncomingShareState(), arrived = useArrivedFromShare(), calm = useWorldReducedMotion()
  const live = useRef<Live>(null as unknown as Live)
  if (!live.current) { const mode = readOption(incoming, 'mode', MODES, 'push'); live.current = { mode, opening: mode === 'push' && !arrived, town: readNumber(incoming, 'town', 62, { min: TOWN_MIN, max: TOWN_MAX }), size: readNumber(incoming, 'size', 7, { min: 5, max: 9.5 }), still: worldPrefersReducedMotion(), apart: readBoolean(incoming, 'apart', false) } }
  const [ui, show] = useState<Live>(() => ({ ...live.current })), [ready, setReady] = useState(false), [broken, setBroken] = useState(false), [sheet, setSheet] = useState<Sheet>(null), [grip, setGrip] = useState<Grip | null>(null)
  const [bend, setBend] = useState({ metres: 0, years: 0 }), [quakes, setQuakes] = useState<Quake[]>([]), [tremors, setTremors] = useState(0), [fresh, setFresh] = useState(false), pulled = useRef(false)
  const [clock, setClock] = useState(-1), [beat, setBeat] = useState(() => readNumber(incoming, 'beat', 0.4, { min: 0.25, max: 3.5 })), [extra, setExtra] = useState<Extra>(() => readOption(incoming, 'extra', EXTRAS, 'none')), [shook, setShook] = useState(false), [lean, setLean] = useState([0, 0, 0])
  const change = useCallback((patch: Partial<Live>) => { Object.assign(live.current, patch); show({ ...live.current }) }, [])
  useEffect(() => { change({ still: calm }) }, [calm, change])
  useShareableState({ state: { mode: ui.mode, ...(ui.mode === 'race' ? { town: Math.round(ui.town) } : ui.mode === 'towers' ? { beat: Math.round(beat * 100) / 100, extra } : ui.mode === 'size' ? { size: Math.round(ui.size * 10) / 10 } : ui.apart ? { apart: true } : {}) } })

  const host = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), theatre = useRef<Theatre | null>(null), marks = useRef<HTMLDivElement>(null), soon = useRef(0)
  useShareCapture(useCallback(() => theatre.current?.snapshot() ?? null, []))

  // The speaker button in the top bar also works for this world's sound, which takes the place of the site's music.
  const { muted } = useSiteBgm(), sound = useRef<Ground | null>(null), quiet = useRef(muted)
  useEffect(() => { quiet.current = muted; if (muted) sound.current?.setOn(false); else sound.current?.start() }, [muted])
  useEffect(() => { const music = getSiteBgmController(), hush = () => { if (music.isActive()) music.yieldPlayback() }; hush(); return music.subscribe(hush) }, [])
  useEffect(() => {
    const player = sound.current = new Ground(), wake = () => { if (!quiet.current) player.start() }
    window.addEventListener('pointerup', wake); window.addEventListener('keydown', wake)
    return () => { window.removeEventListener('pointerup', wake); window.removeEventListener('keydown', wake); player.dispose(); sound.current = null }
  }, [])

  const go = useCallback((wait = 0) => { window.clearTimeout(soon.current); soon.current = window.setTimeout(() => { theatre.current?.go(); sound.current?.crack(7) }, wait) }, [])
  const told = useRef(0), rang = useRef(false), creaked = useRef(0)
  const tick = useCallback((delta: number) => {
    const t = theatre.current, l = live.current, s = sound.current; if (!t) return
    if (l.mode === 'race') {
      const c = t.clock, d = across(l.town); if (c < ALERT) rang.current = false; else if (!rang.current) { rang.current = true; s?.knock() }
      s?.level(c > 0 ? Math.min(1, (Math.abs(motion(d, l.town, c).speed) + 0.4 * Math.abs(motion(d, l.town, c + 0.12).speed)) / 5 + 0.16 * Math.exp(-c * 0.5)) : 0)
    } else if (l.mode === 'towers') s?.level(Math.min(0.5, Math.abs(t.house.table.v) * 2.4)); else if (l.mode === 'push') { s?.level(t.shaking); if (t.pulling && (creaked.current -= delta) < 0) { creaked.current = 0.16 + Math.random() * 0.3; s?.creak(Math.min(1, t.strain.metres / 4)) } } else s?.level(0)
    told.current += delta
    if (told.current > 0.09) { told.current = 0; if (l.mode === 'race') setClock(t.clock); else if (l.mode === 'push') setBend(old => { const b = t.strain; return Math.abs(old.metres - b.metres) < 0.02 ? old : b }); else if (l.mode === 'towers') setLean([...t.house.table.peak]) }
  }, [])

  useEffect(() => {
    let t: Theatre
    try { t = theatre.current = new Theatre(canvas.current!, host.current!, live.current) } catch (error) { console.error(error); setBroken(true); return }
    t.onTick = tick; t.onReady = () => { setReady(true); if (live.current.mode === 'race') go(2200) }; t.onGrab = what => { setGrip(what); if (what === 'plate') { pulled.current = true; setFresh(false); if (live.current.opening) change({ opening: false }) } if (what === 'table') setShook(true) }
    t.onQuake = q => { setQuakes(all => [...all.slice(-6), q]); setFresh(true); sound.current?.crack(q.magnitude) }; t.onTremor = m => { setTremors(n => n + 1); sound.current?.crack(m) }
    t.onTown = (town, done) => { change({ town }); window.clearTimeout(soon.current); if (done) go(350) }
    t.onPlace = places => { const all = marks.current?.children; if (all) [...all].forEach((c, i) => { const p = places[i], e = c as HTMLElement; e.style.visibility = p ? 'visible' : 'hidden'; if (p) e.style.transform = `translate(${p[0].toFixed(1)}px, ${p[1].toFixed(1)}px)` }) }
    return () => { window.clearTimeout(soon.current); t.dispose(); theatre.current = null }
  }, [tick, change, go])
  useEffect(() => { const t = theatre.current; if (!t) return; const { table } = t.house; table.period = beat; table.towers[2].hasBall = extra === 'ball' || extra === 'both'; table.towers[0].hasPads = extra === 'pads' || extra === 'both' }, [beat, extra])

  const enter = (mode: ModeId) => {
    setSheet(null); if (mode === live.current.mode && !live.current.opening) return
    theatre.current?.recentre(); theatre.current?.stop(); window.clearTimeout(soon.current); setClock(-1); setShook(false); setFresh(false); change({ mode, opening: false, apart: false, ...(mode === 'size' ? { size: 7 } : {}) }); if (mode === 'race') go(2400)
  }
  const swap = (what: 'ball' | 'pads') => { setShook(false); const ball = (extra === 'ball' || extra === 'both') !== (what === 'ball'), pads = (extra === 'pads' || extra === 'both') !== (what === 'pads'); setExtra(ball && pads ? 'both' : ball ? 'ball' : pads ? 'pads' : 'none'); if (what === 'ball' && ball) setBeat(2.4); if (what === 'pads' && pads) setBeat(0.4) }
  const num = (v: number) => Math.round(v).toLocaleString(english ? 'en-US' : 'zh-CN').replace(/,/g, english ? ',' : ''), d = across(ui.town), slow = arrival(d, VS), fast = arrival(d, VP), lead = slow - ALERT

  return (
    <WorldStage id="earthquake" label={tx('地震还没到，手机怎么先响了？')} controls={controls} shade="side">
      <div ref={host} className="eq-stage" data-mode={ui.mode} data-ready={ready || undefined}><canvas ref={canvas} aria-hidden="true" /></div>
      {broken && <p className="eq-broken" role="status">{tx('这台设备画不出三维画面，换一个新一点的浏览器试试。')}</p>}
      {marksView()}
      {ui.mode === 'push' && pushView()}
      {ui.mode === 'race' && raceView()}
      {ui.mode === 'towers' && towersView()}
      {ui.mode === 'size' && sizeView()}
      {sheet && sheetView(sheet)}
      <ModeBar label={tx('选择体验')} value={ui.mode} onChange={enter} modes={[
        { id: 'push', label: tx('掰断它'), icon: HandGrabbing }, { id: 'race', label: tx('赛跑'), icon: Broadcast }, { id: 'towers', label: tx('晃楼'), icon: Buildings }, { id: 'size', label: tx('多大'), icon: SquaresFour },
      ]} />
      <Hint>{tx(ui.mode === 'push' ? (ui.apart ? '往下拖，接着推' : '往下拖左边的山 · 拖右边转着看') : ui.mode === 'race' ? '拖城市改远近 · 拖空处转着看' : ui.mode === 'towers' ? '抓住台子左右晃' : '拖动转着看')}</Hint>
      <Tools><Tool icon={Info} label={tx('怎么算的')} onClick={() => setSheet({ of: 'how', at: 0 })} /><Tool icon={ArrowClockwise} label={tx('视角复位')} onClick={() => theatre.current?.recentre()} /></Tools>
    </WorldStage>
  )

  /** Labels that sit on the picture. The theatre moves them. */
  function marksView() {
    const peak = Math.max(...lean), tag = (i: number, floors: number) => <span key={i} className="eq-roof" data-hot={(lean[i] > 1 / 330 && lean[i] === peak) || undefined}>{floors} {tx('层')}</span>
    return (
      <div ref={marks} className="eq-marks" data-experience-overlay="true" aria-hidden="true">
        <div style={{ visibility: 'hidden' }}>{ui.mode === 'race' && <span className="eq-town" data-held={grip === 'town' || undefined}>{Math.round(d)} {tx('公里')}</span>}</div>
        <div style={{ visibility: 'hidden' }}>{ui.mode === 'race' && clock < 3 && <span className="eq-centre">{tx('从这里断')}</span>}</div>
        <div style={{ visibility: 'hidden' }}>{ui.mode === 'push' && !pulled.current && !quakes.length && <span className="eq-pull"><HandGrabbing weight="fill" />{tx('往下拉')}</span>}</div>
        {[4, 10, 24].map((n, i) => <div key={n} style={{ visibility: 'hidden' }}>{ui.mode === 'towers' && tag(i, n)}</div>)}
      </div>
    )
  }

  function pushView() {
    if (ui.opening) return (
      <WorldTitle opening kicker={tx('抢在大晃前面的几秒')} title={tx('地震还没到，手机怎么先响了？')} text={tx('地震也有闪电和雷声。先到的一波只轻轻一晃，后到的一波才真厉害。')}>
        <Action primary icon={Broadcast} onClick={() => enter('race')}>{tx('看它们赛跑')}</Action>
        <Action icon={HandGrabbing} onClick={() => enter('push')}>{tx('先把大地掰断')}</Action>
      </WorldTitle>
    )
    const last = quakes.at(-1), words: Words = ui.apart ? pushWords.apart : fresh && last ? (quakes.length > 1 && last.years < 70 ? pushWords.short : last.years > 260 ? pushWords.long : pushWords.broke) : bend.metres > 1.2 && pulled.current ? pushWords.bent : pushWords.idle
    const facts: Fact[] = fresh && last ? [[tx('震级'), last.magnitude.toFixed(1), tx('级')], [tx('等了'), num(last.years), tx('年')], [tx('错开'), last.metres.toFixed(1), tx('米')]] : [[tx('弯了'), bend.metres.toFixed(1), tx('米')], [tx('攒了'), num(bend.years), tx('年')], ...(tremors ? [[tx('途中小震'), tremors, tx('次')] as Fact] : [])]
    return (
      <>
        <WorldTitle title={tx(words.title)} text={tx(words.text)}>
          <Facts items={facts} />
          {quakes.length > 0 && !ui.apart && <Action primary icon={ArrowRight} onClick={() => enter('race')}>{tx('手机怎么抢先？')}</Action>}
          {(quakes.length > 0 || ui.apart) && <Action icon={ui.apart ? X : StackSimple} onClick={() => { theatre.current?.recentre(); change({ apart: !ui.apart }) }}>{tx(ui.apart ? '合上' : '拉开看断层')}</Action>}
          {quakes.length > 1 && !ui.apart && <Action icon={Question} onClick={() => setSheet({ of: 'foretell', at: 0 })}>{tx('能预报吗？')}</Action>}
        </WorldTitle>
        {quakes.length > 1 && !sheet && <div className="eq-waits wk-glass" data-experience-overlay="true" role="img" aria-label={tx('每次断开前等了多少年')}><span>{tx('每次等了多久')}</span>{quakes.map((q, i) => <b key={i}><i style={{ height: `${Math.min(100, 6 + q.years / 5.5)}%` }} data-last={i === quakes.length - 1 || undefined} /><em>{num(q.years)}</em></b>)}<span>{tx('年')}</span></div>}
      </>
    )
  }

  function raceView() {
    const over = Math.max(slow, ALERT) + SHAKES, phase = clock < 0 ? 'aim' : clock > over ? (lead > 0 ? 'calm' : 'late') : clock >= slow ? (lead > 0 ? 'shake' : 'blind') : clock < ALERT ? 'start' : clock > fast + 0.2 && clock < fast + 3.4 && fast > ALERT ? 'soft' : 'call', words = raceWords[phase], done = phase === 'calm' || phase === 'late'
    return (
      <>
        <WorldTitle title={tx(words.title)} text={tx(words.text)}>
          <Facts items={[clock >= 0 && !done ? [tx('断开以后'), clock.toFixed(1), tx('秒')] : lead > 0 ? [tx('手机能抢先'), Math.round(lead), tx('秒')] : [tx('大晃先到'), Math.max(1, Math.round(-lead)), tx('秒')]]} />
          {done && <Action primary icon={HandPalm} onClick={() => setSheet({ of: 'duty', at: 0 })}>{tx('响了该做什么？')}</Action>}
          {done && <Action icon={ArrowClockwise} onClick={() => go()}>{tx('再来一次')}</Action>}
          {done && <Action icon={Buildings} onClick={() => enter('towers')}>{tx('哪栋楼先受不了？')}</Action>}
        </WorldTitle>
        {!sheet && <Phone clock={clock} across={d} away={ui.town} lead={lead} slow={slow} over={over} speed={peakSpeed(ui.town)} />}
      </>
    )
  }

  function towersView() {
    const ball = extra === 'ball' || extra === 'both', pads = extra === 'pads' || extra === 'both', words = shook ? towerWords.hand : beat < 0.56 ? (pads ? towerWords.pads : towerWords.low) : beat > 0.8 && beat < 1.32 ? towerWords.mid : beat > 1.9 && beat < 3.05 ? (ball ? towerWords.ball : towerWords.high) : towerWords.none
    return (
      <>
        <WorldTitle title={tx(words.title)} text={tx(words.text)}>
          <Action icon={Circle} onClick={() => swap('ball')}>{tx(ball ? '取下钢球' : '给高楼挂颗钢球')}</Action>
          <Action icon={Stack} onClick={() => swap('pads')}>{tx(pads ? '撤掉软垫' : '给矮楼垫上软垫')}</Action>
        </WorldTitle>
        <Transport label={tx('晃一个来回要多久')} value={atBeat(beat)} step={0.005} onChange={v => { setShook(false); setBeat(beatAt(v)) }} start={tx('快')} end={tx('慢')} readout={`${beat.toFixed(1)} ${tx('秒一个来回')}`} note={tx('楼的摆动画大了 14 倍')} />
      </>
    )
  }

  function sizeView() {
    const found = FAMOUS.find(f => Math.abs(f.at - ui.size) < 0.05), words = sizeWords[found && found.id !== 'one' ? found.id : ui.size < 6.95 ? 'crumb' : ui.size < 7.3 ? 'one' : 'more'], n = energy(7, ui.size)
    return (
      <>
        <Tabs label={tx('有名的几次地震')} value={found?.id ?? ''} onChange={id => change({ size: FAMOUS.find(f => f.id === id)?.at ?? 7 })} tabs={[{ id: 'one', label: tx('一次 7 级') }, { id: 'wenchuan', label: tx('2008 汶川') }, { id: 'japan', label: tx('2011 日本') }, { id: 'chile', label: tx('1960 智利') }]} />
        <WorldTitle title={tx(words.title)} text={tx(words.text)}>
          <Facts items={[[tx('震级'), ui.size.toFixed(1), tx('级')], n >= 0.95 ? [tx('相当于 7 级'), num(n), tx('次')] : [tx('相当于 7 级的'), `1/${num(1 / n)}`, '']]} />
        </WorldTitle>
        <Transport label={tx('震级')} value={ui.size} min={5} max={9.5} step={0.1} onChange={size => change({ size })} start={tx('小')} end={tx('大')} readout={`${ui.size.toFixed(1)} ${tx('级')}`} />
      </>
    )
  }

  function sheetView({ of, at }: NonNullable<Sheet>) {
    const all = { duty: dutyPages, foretell: foretellPages, how: howPages }[of], page = all[at], turn = (by: number) => setSheet({ of, at: (at + by + all.length) % all.length })
    return (
      <Card kicker={`${at + 1} / ${all.length}`} title={tx(page.title)} onClose={() => setSheet(null)} closeLabel={tx('关闭')} onPrevious={() => turn(-1)} onNext={() => turn(1)} previousLabel={tx('上一个')} nextLabel={tx('下一个')}>
        <p>{tx(page.text)}</p>{page.url && <a href={page.url} target="_blank" rel="noreferrer">{tx(page.source!)}</a>}
      </Card>
    )
  }
}

function Facts({ items }: { items: Fact[] }): ReactNode {
  return <dl className="eq-facts">{items.map(([name, value, unit]) => <div key={name}><dt>{name}</dt><dd>{value}{unit && <small>{unit}</small>}</dd></div>)}</dl>
}

