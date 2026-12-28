import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowClockwise, ArrowUp, ArrowsInLineHorizontal, Basketball, Buildings, Eraser, GlobeHemisphereEast, House, RoadHorizon, Signpost, Timer } from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import { Action, Hint, ModeBar, Tabs, Tool, Tools, Transport, WorldStage, WorldTitle } from '~/components/experiences/world-kit'
import { useI18n } from '~/i18n'
import { useExperienceI18n } from '~/i18n/experience'
import { readBoolean, readNumber, readOption } from '~/lib/share-state'
import { useWorldReducedMotion, worldPrefersReducedMotion } from '~/lib/world-motion'
import disc from './art/sun-disc.webp'
import limb from './art/sun-limb.webp'
import sky from './art/milky-way.webp'
import cityA from './art/city-a.webp'
import cityB from './art/city-b.webp'
import cityC from './art/city-c.webp'
import cityD from './art/city-d.webp'
import cityE from './art/city-e.webp'
import shapes from './art/city.bin?url'
import region from './art/region.webp'
import { CITIES, nearest } from './cities'
import { HOME_PLACE } from './earth'
import { eyeAway, riseFor, SPOTS, targetsFor, type Spot } from './ground'
import { AU, AU_KM, BODIES, FILLERS, gapFor, julian, LIGHT_KM, MOON, moonAt, PLANET_IDS, placeOf, rowLength, sayHeight, sayKm, sayTime, sayYears, shrunk, VOYAGER_AU, yearsByCar, type Filler, type PlanetId } from './model'
import { STOP_IDS } from './route'
import { sayMillimetres } from './stand'
import { Theatre, type Live, type ModeId } from './theatre'
import { bareWords, riseWords, spotWords, stopWords } from './words'
import './styles/MoonPixel.css'

const MODES = ['ride', 'gap', 'ball'] as const, VIEWS = ['pitch', 'rise', 'globe'] as const, HERE = nearest(HOME_PLACE).city
const HOMES = ['New York', 'Beijing', 'Shanghai', 'London', 'Sydney'].map(en => CITIES.find(c => c.en === en)!)
type Fact = [name: string, value: string]
type Seen = { s: number; speed: number; at: number; parked: boolean; flying: boolean }

export function MoonPixel({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n(), english = useI18n().locale === 'en', incoming = useIncomingShareState(), calm = useWorldReducedMotion()
  const live = useRef<Live>(null as unknown as Live), first = useRef('')
  if (!live.current) {
    const at = readOption(incoming, 'at', STOP_IDS, ''), mode = readOption(incoming, 'mode', MODES, 'ride')
    first.current = at
    live.current = { mode, started: mode !== 'ride' || at !== '', bare: readBoolean(incoming, 'bare', false), filled: FILLERS.slice(0, readNumber(incoming, 'filled', 0, { min: 0, max: 7 })), apart: readNumber(incoming, 'apart', MOON.mean, { min: MOON.near, max: MOON.far }), month: false, view: readOption(incoming, 'view', VIEWS, 'pitch'), spot: readOption(incoming, 'spot', SPOTS, 'sun'), rise: readNumber(incoming, 'rise', 0, { min: 0, max: 1 }), place: { lat: readNumber(incoming, 'lat', HERE.lat, { min: -85, max: 85 }), lon: readNumber(incoming, 'lon', HERE.lon, { min: -180, max: 180 }) }, still: worldPrefersReducedMotion() }
  }
  const [ui, show] = useState<Live>(() => ({ ...live.current })), [seen, look] = useState<Seen>({ s: 2.6, speed: 0, at: -1, parked: false, flying: false }), [leap, setLeap] = useState<{ km: number; n: number } | null>(null)
  const change = useCallback((patch: Partial<Live>) => { Object.assign(live.current, patch); show({ ...live.current }) }, [])
  useEffect(() => { live.current.still = calm }, [calm])

  const host = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), theatre = useRef<Theatre | null>(null), marks = useRef(new Map<string, HTMLElement>())
  const here = seen.at < 0 ? 'start' : STOP_IDS[seen.at + 1] ?? 'start'
  const [broken, setBroken] = useState(false), clock = useRef({ told: 0, leaps: 0 })
  useShareableState({ state: ui.mode === 'ride' ? { ...(ui.started ? { at: here } : {}), ...(ui.bare ? { bare: true } : {}) } : ui.mode === 'gap' ? { mode: 'gap', filled: ui.filled.length, apart: Math.round(ui.apart / 100) * 100 } : { mode: 'ball', view: ui.view, ...(ui.view === 'pitch' ? { spot: ui.spot } : ui.view === 'rise' ? { rise: Math.round(ui.rise * 1000) / 1000 } : { lat: Math.round(ui.place.lat * 100) / 100, lon: Math.round(ui.place.lon * 100) / 100 }) } })
  useShareCapture(useCallback(() => theatre.current?.snapshot() ?? null, []))

  /** Seconds since the visitor came to an empty gap: Mercury and Venus go in by themselves, to show what happens. -1 once a hand has taken over. */
  const demo = useRef(-1)
  const tick = useCallback((dt: number) => {
    const l = live.current, t = theatre.current, c = clock.current; if (!t) return
    if (demo.current >= 0 && l.mode === 'gap') { demo.current += dt; const n = l.still ? 2 : demo.current > 2.6 ? 2 : demo.current > 1.4 ? 1 : 0; if (n > l.filled.length) change({ filled: FILLERS.slice(0, n) }); if (n === 2) demo.current = -1 }
    if (l.mode === 'gap' && l.month) { month.current += dt * 1.6; l.apart = Math.min(MOON.far, Math.max(MOON.near, moonAt(month.current))) }
    if (l.mode === 'ball' && l.view === 'rise' && l.month) { l.rise = Math.min(1, l.rise + dt / 26); if (l.rise === 1) l.month = false }
    c.told += dt; if (c.told < .1) return
    c.told = 0; const r = t.road.ride
    look(old => old.s === r.s && old.at === r.at && old.flying === !!r.flight ? old : { s: r.s, speed: r.speed, at: r.at, parked: r.parked, flying: !!r.flight })
    show(old => old.apart === l.apart && old.rise === l.rise && old.started === l.started && old.month === l.month ? old : { ...l })
  }, [change])
  const month = useRef(julian(Date.now())), names = useRef<Record<string, string>>({}); for (const id of SPOTS) names.current[id] = id === 'sun' ? tx('太阳') : tx(BODIES[id].name)
  useEffect(() => {
    let t: Theatre
    try { t = theatre.current = new Theatre(canvas.current!, host.current!, { disc, limb, sky, city: { a: cityA, b: cityB, c: cityC, d: cityD, e: cityE, shapes, region } }, live.current, english, names.current, marks.current) } catch { setBroken(true); return }
    t.onTick = tick; t.onChange = change; t.onStart = () => change({ started: true })
    t.road.ride.onLand = km => { if (km > 1e6) setLeap({ km, n: ++clock.current.leaps }) }
    t.gap.onApart = apart => { demo.current = -1; change({ apart, month: false }) }
    t.gap.onPick = id => { demo.current = -1; change({ filled: live.current.filled.filter(f => f !== id) }) }
    if (first.current && live.current.mode === 'ride') t.road.ride.jump(first.current)
    return () => { t.dispose(); theatre.current = null }
  }, [tick, change, english])
  useEffect(() => { if (!leap) return; const id = setTimeout(() => setLeap(null), 5200); return () => clearTimeout(id) }, [leap])

  const fillTwo = () => { demo.current = live.current.filled.length ? -1 : 0 }
  const enter = (mode: ModeId) => { if (mode === live.current.mode) { if (mode === 'ride' && live.current.started) home(); return } if (mode === 'gap') fillTwo(); change({ mode, started: live.current.started || mode !== 'ride' ? live.current.started : false, month: false }) }
  const home = () => { theatre.current?.road.ride.begin(); change({ mode: 'ride', started: false, bare: false }); setLeap(null) }
  const goTo = (id: string) => { const ride = theatre.current?.road.ride; if (!ride) return; const i = ride.route.findIndex(r => r.id === id); if (!live.current.started) change({ started: true }); ride.go(i) }
  const mark = (id: string, text: string) => <span key={id} className="mp-mark" data-id={id} data-experience-overlay="true" ref={el => { if (el) marks.current.set(id, el); else marks.current.delete(id) }}>{text}</span>

  return (
    <WorldStage id="moon-pixel" label={tx('太阳系有多空')} controls={controls} shade={ui.mode === 'ride' && !ui.started ? 'side' : 'ends'}>
      <div ref={host} className="mp-stage" data-mode={ui.mode} data-view={ui.mode === 'ball' ? ui.view : undefined} data-started={ui.started || undefined}><canvas ref={canvas} aria-hidden="true" /></div>
      {broken && <p className="mp-broken" role="status">{tx('这台设备画不出三维画面，换一个新一点的浏览器试试。')}</p>}
      <div className="mp-marks" aria-hidden="true">
        {ui.mode === 'ride' && !ui.started && mark('home', tx('地球'))}
        {ui.mode === 'ride' && ui.started && mark('moon', tx('月球'))}
        {ui.mode === 'gap' && ['earth', 'moon', ...FILLERS].map(id => mark(`g-${id}`, tx(BODIES[id as Filler].name)))}
        {ui.mode === 'ball' && ballMarks().map(([id, text]) => mark(id, text))}
      </div>
      {ui.mode === 'ride' && (ui.started ? rideView() : openingView())}
      {ui.mode === 'gap' && gapView()}
      {ui.mode === 'ball' && ballView()}
      <ModeBar label={tx('选择体验')} value={ui.mode} onChange={enter} modes={[{ id: 'ride', label: tx('骑一束光'), icon: RoadHorizon }, { id: 'gap', label: tx('塞行星'), icon: ArrowsInLineHorizontal }, { id: 'ball', label: tx('缩成篮球'), icon: Basketball }]} />
      {ui.mode === 'ride' && <Hint>{tx(ui.started ? '上划或滚轮往前飞 · 下划往回' : '大小是真的，远近是假的')}</Hint>}
      {ui.mode === 'ride' && ui.started && <Tools>
        <Tool icon={ui.bare ? Signpost : Eraser} label={tx(ui.bare ? '放回路牌' : '拿掉路牌')} pressed={ui.bare} onClick={() => change({ bare: !live.current.bare })} />
        <Tool icon={House} label={tx('回到太阳')} onClick={home} />
      </Tools>}
    </WorldStage>
  )

  function ballMarks(): [string, string][] {
    if (ui.view === 'pitch') return [['b-sun', tx('太阳')], ['b-moon', tx('月球')], ...(ui.spot === 'sun' ? [] : [['b-planet', `${names.current[ui.spot]} · ${sayMillimetres(ui.spot)} ${tx('毫米')}`] as [string, string]])]
    if (ui.view === 'rise') return [['b-ball', tx('篮球')], ...(['jupiter', 'saturn', 'uranus', 'neptune'] as const).map(id => [`b-${id}`, `${tx(BODIES[id].name)} ${Math.round(shrunk(BODIES[id].au * AU_KM))} ${tx('米')}`] as [string, string]), ['b-voyager', `${tx('旅行者 1 号')} ${(shrunk(VOYAGER_AU * AU_KM) / 1000).toFixed(1)} ${tx('公里')}`]]
    const near = nearest(ui.place); return [['b-ball', `${tx('篮球')}${near.off < 260 ? ` · ${english ? near.city.en : near.city.zh}` : ''}`], ...targetsFor(ui.place).map((t, i) => [`b-next${i}`, english ? t.city.en : t.city.zh] as [string, string])]
  }
  function ballView() {
    const spot = ui.spot, i = SPOTS.indexOf(spot), next = SPOTS[i + 1]
    if (ui.view === 'pitch') {
      const words = spotWords[spot]
      return (
        <>
          <WorldTitle title={tx(words.title)} text={tx(words.text)}>
            {next ? <Action primary icon={ArrowUp} onClick={() => change({ spot: next })}>{tx(spot === 'sun' ? '往外走' : '再往外走')}</Action> : <Action primary icon={Buildings} onClick={() => change({ view: 'rise', rise: 0 })}>{tx('升到城市上空')}</Action>}
          </WorldTitle>
          <Tabs label={tx('走到哪一颗')} value={spot} onChange={(id: Spot) => change({ spot: id })} tabs={SPOTS.map(id => ({ id, label: names.current[id] }))} />
          {next && <Tools><Tool icon={Buildings} label={tx('升到城市上空')} onClick={() => change({ view: 'rise', rise: 0 })} /></Tools>}
          <Credit english={english} />
        </>
      )
    }
    if (ui.view === 'rise') {
      const away = eyeAway(ui.rise), k = (host.current?.clientWidth ?? 1440) <= 720 ? 1.7 : 1, step = away < 1100 * k ? 0 : away < 4200 * k ? 1 : away < 45000 ? 2 : away < 2e6 ? 3 : 4, words = riseWords[step]
      return (
        <>
          <WorldTitle title={tx(words.title)} text={tx(words.text)}>
            {step === 4 && <Action primary icon={GlobeHemisphereEast} onClick={() => change({ view: 'globe', place: { ...HERE } })}>{tx('找最近的恒星')}</Action>}
          </WorldTitle>
          <Transport label={tx('离地多高')} value={ui.rise} min={0} max={1} step={.001} onChange={rise => change({ rise })} playing={ui.month} onPlay={() => { const l = live.current; change({ month: !l.month, rise: l.rise > .995 ? 0 : l.rise }) }} playLabel={tx(ui.month ? '暂停' : '一直往上升')} start={tx('楼顶')} end={tx('太空')} readout={sayHeight(away, english)} />
          <Tools><Tool icon={Basketball} label={tx('回到草地')} onClick={() => change({ view: 'pitch', month: false })} /></Tools>
          <Credit english={english} />
        </>
      )
    }
    const near = nearest(ui.place), [star] = targetsFor(ui.place), name = (c: { zh: string; en: string }) => english ? c.en : c.zh, far = near.off > 900, by = near.off > 60, city = name(near.city)
    return (
      <>
        <WorldTitle title={tx(far ? '篮球在这里，最近的恒星在{star}' : by ? '篮球在{city}附近，最近的恒星在{star}' : '篮球在{city}，最近的恒星在{star}').replace('{city}', city).replace('{star}', name(star.city))} text={tx('比邻星只有乒乓球那么大，要放在 6,930 公里外，红圈上的任何一处。两颗球之间，除了几粒沙子，什么都没有。点地球，把篮球放到你那里。')} />
        <Tabs label={tx('篮球放在哪里')} value={near.off < 5 ? near.city.en : ''} onChange={(en: string) => change({ place: { ...HOMES.find(c => c.en === en)! } })} tabs={HOMES.map(c => ({ id: c.en, label: name(c) }))} />
        <Tools><Tool icon={Buildings} label={tx('回到城市')} onClick={() => change({ view: 'rise', rise: riseFor(9000) })} /></Tools>
      </>
    )
  }
  function openingView() {
    return (
      <WorldTitle opening title={tx('太阳系有多空？')} text={tx('太阳旁边那粒小蓝点，就是地球。大小是真的，远近是假的：真正的地球在 1.5 亿公里外，连光都要走 8 分 19 秒。')}>
        <Action primary icon={RoadHorizon} onClick={() => change({ started: true })}>{tx('骑上一束光')}</Action>
      </WorldTitle>
    )
  }
  function rideView() {
    const s = seen.parked && PLANET_IDS.includes(here as PlanetId) ? placeOf(here as PlanetId) : seen.s, words = ui.bare && !seen.parked ? bareWords : stopWords[here], times = Math.abs(seen.speed), fast = seen.flying && times > 1.6, going = seen.flying && fast
    return (
      <>
        <WorldTitle className="mp-ride" title={tx(words.title)} text={tx(words.text)} more={<Facts items={[[tx('离太阳'), sayKm(s * LIGHT_KM, english)], [tx('光走到这里'), sayTime(s, english)], ...(seen.parked ? [] : [[tx('现在的速度'), going ? `${tx('光速')} × ${Math.round(times).toLocaleString('en-US')}` : tx('光速')] as Fact])]} />}>
          {here === 'neptune' && !seen.flying && <Action primary icon={Timer} onClick={() => { change({ mode: 'gap', filled: [] }); fillTwo() }}>{tx('1.3 秒有多长')}</Action>}
          {here === 'end' && !seen.flying ? <Action primary icon={Basketball} onClick={() => change({ mode: 'ball' })}>{tx('把太阳缩成篮球')}</Action>
            : <Action primary={here !== 'neptune'} icon={ArrowUp} onClick={() => theatre.current?.nudge(1)}>{tx('往前飞')}</Action>}
        </WorldTitle>
        {leap && !seen.flying && <p key={leap.n} className="mp-leap" role="status" data-experience-overlay="true"><b>{tx('这一下飞了')} {sayKm(leap.km, english)}</b><span>{tx('开车要')} {sayYears(yearsByCar(leap.km), english)}</span></p>}
        <Strip s={seen.s} tx={tx} go={goTo} />
      </>
    )
  }
  function gapView() {
    const left = gapFor(ui.apart) - rowLength(ui.filled), full = ui.filled.length === 7, fits = left >= 0, two = ui.filled.join() === 'mercury,venus', waiting = FILLERS.filter(id => !ui.filled.includes(id))
    const title = full ? (fits ? '七颗行星，全塞进去了' : '塞不下了') : ui.filled.length && !two && demo.current < 0 ? '还有地方' : '地球和月球之间，能塞下什么？'
    const text = full ? (fits ? '光走这一段，只要 1.3 秒。拖动月球试试：它时近时远，走近的日子就塞不下。算下来，一年里约有 71% 的日子塞得下。' : '月球走近了。每个月它都会靠近一次，这几天，最后一颗行星就没地方放了。') : two ? '大小和距离都是真的。水星和金星放进去，还空着一大截。点下面的行星，接着往里放。' : ui.filled.length && demo.current < 0 ? '大小和距离都是真的。继续往里放。' : '大小和距离都是真的。那道光正在地球和月球之间来回跑，快慢也是真的：单程 1.3 秒。点下面的行星，放进去试试。'
    return (
      <>
        <WorldTitle title={tx(title)} text={tx(text)} more={<Facts items={[[tx('地球到月球'), sayKm(ui.apart, english)], [tx(fits ? '还剩' : '还差'), sayKm(Math.abs(left), english)]]} />} />
        {waiting.length > 0
          ? <div className="mp-tray wk-glass" role="group" aria-label={tx('把行星放进去')} data-experience-overlay="true">
              {waiting.map(id => <button key={id} type="button" onClick={() => { demo.current = -1; change({ filled: [...live.current.filled, id].sort((a, b) => FILLERS.indexOf(a) - FILLERS.indexOf(b)) }) }}><i data-id={id} />{tx(BODIES[id].name)}</button>)}
              <button type="button" className="mp-all" onClick={() => { demo.current = -1; change({ filled: [...FILLERS] }) }}>{tx('全放进去')}</button>
            </div>
          : <Transport label={tx('月球离地球多远')} value={ui.apart} min={MOON.near} max={MOON.far} step={100} onChange={apart => change({ apart, month: false })} playing={ui.month} onPlay={() => change({ month: !live.current.month })} playLabel={tx(ui.month ? '暂停' : '播放')} start={tx('最近')} end={tx('最远')} readout={sayKm(ui.apart, english)} />}
        {ui.filled.length > 0 && <Tools><Tool icon={ArrowClockwise} label={tx('拿出来')} onClick={() => change({ filled: [], apart: MOON.mean, month: false })} /></Tools>}
      </>
    )
  }
}

/** Where the pictures under the ball come from. */
function Credit({ english }: { english: boolean }) {
  return <p className="mp-credit" data-experience-overlay="true">{english ? 'New York · Photo: USGS, USDA NAIP · Buildings © OpenStreetMap contributors' : '纽约中央公园 · 航拍 USGS / USDA NAIP · 楼房 © OpenStreetMap 贡献者'}</p>
}

function Facts({ items }: { items: Fact[] }) {
  return <dl className="mp-facts">{items.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
}

/** The whole road at one true scale. The inner planets are crowded at its left end; that is how it is. */
function Strip({ s, tx, go }: { s: number; tx: (text: string) => string; go: (id: string) => void }) {
  const far = VOYAGER_AU * AU, end = s > placeOf('neptune') * 1.04 ? far * 1.01 : placeOf('neptune') * 1.012, at = (v: number) => `${Math.min(100, v / end * 100).toFixed(3)}%`
  const outer = ['jupiter', 'saturn', 'uranus', 'neptune'] as const
  return (
    <div className="mp-strip" data-experience-overlay="true" role="group" aria-label={tx('按真实比例画的路')} data-wide={end > far || undefined}>
      <div>
        {PLANET_IDS.map(id => <i key={id} style={{ left: at(placeOf(id)) }} />)}
        <b style={{ left: at(s) }} />
        <button type="button" style={{ left: at(placeOf('earth')) }} onClick={() => go('earth')}>{tx('地球')}</button>
        {end < far ? outer.map(id => <button key={id} type="button" style={{ left: at(placeOf(id)) }} onClick={() => go(id)}>{tx(BODIES[id].name)}</button>)
          : <><button type="button" style={{ left: at(placeOf('neptune')) }} onClick={() => go('neptune')}>{tx('海王星')}</button><button type="button" style={{ left: at(far) }} onClick={() => go('voyager')}>{tx('旅行者 1 号')}</button></>}
      </div>
    </div>
  )
}
