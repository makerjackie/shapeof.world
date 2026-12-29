import { useCallback, useEffect, useRef, useState } from 'react'
import { AirplaneTilt, ArrowClockwise, Camera, Eye, Lightning, MapPin, Mountains, RocketLaunch, SlidersHorizontal, Sun } from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useArrivedFromShare, useIncomingShareState, useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import { Action, Hint, StepBar, Tabs, Tool, Tools, Transport, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { useI18n } from '~/i18n'
import { useExperienceI18n } from '~/i18n/experience'
import { readBoolean, readNumber, readOption } from '~/lib/share-state'
import { getSiteBgmController, useSiteBgm } from '~/lib/site-bgm'
import { useWorldReducedMotion, worldPrefersReducedMotion } from '~/lib/world-motion'
import { clamp, stopsAt } from './air'
import field from './art/field.bin?url'
import land from './art/land.bin?url'
import north from './art/north.webp'
import slopes from './art/land-normal.webp'
import { edgeAt, edgeFor, EARTH, FOOT, heightInSky, noseAt, ringOver, sightAt } from './place'
import { cities, places, placeStep, readPlace, towns, type PlaceId } from './places'
import { ShoreSound } from './sound'
import { burstAt, climbAt, climbTo, electronSpeed, levelAt, levelStop, storm, stormKpAt, stormTime, thinner, untilBump, type Level } from './story'
import { still, Theatre, tuneHeights, type Live, type ModeId, type WindView } from './theatre'
import { burstWords, climbWords, energyWords, eyeSightWords, eyeWords, sightWords, stormWords, wallWords, windWords } from './words'
import './styles/Aurora.css'

const MODES = ['look', 'rise', 'wind', 'where', 'tune'] as const, VIEWS = ['side', 'pole', 'storm'] as const
/** Energy slider, 0 to 1, in keV. */
const SLOWEST = 0.15, FASTEST = 100
const energyOf = (x: number) => SLOWEST * (FASTEST / SLOWEST) ** x, sliderOf = (energy: number) => Math.log(energy / SLOWEST) / Math.log(FASTEST / SLOWEST)
type Fact = [name: string, value: string | number, unit: string]

export function Aurora({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n(), english = useI18n().locale === 'en', incoming = useIncomingShareState(), arrived = useArrivedFromShare(), calm = useWorldReducedMotion()
  const live = useRef<Live>(null as unknown as Live)
  if (!live.current) {
    const quiet = worldPrefersReducedMotion(), mode = readOption(incoming, 'mode', MODES, 'look')
    live.current = {
      mode, eye: readBoolean(incoming, 'eye', false), burst: -1, rise: readNumber(incoming, 'rise', 0, { min: 0, max: 1 }), windView: readOption(incoming, 'view', VIEWS, 'side'), pull: 1, kp: readNumber(incoming, 'kp', mode === 'where' ? 9 : 2, { min: 0, max: 9 }),
      storm: readNumber(incoming, 'storm', quiet ? 0.5 : 0, { min: 0, max: 1 }), place: readPlace(incoming), energy: readNumber(incoming, 'energy', 4, { min: SLOWEST, max: FASTEST }), hand: still(), playing: !quiet && !arrived, still: quiet,
    }
  }
  const [ui, show] = useState<Live>(() => ({ ...live.current }))
  const change = useCallback((patch: Partial<Live>) => { Object.assign(live.current, patch); show({ ...live.current }) }, [])
  useEffect(() => { live.current.still = calm }, [calm])
  const round = (v: number, k = 500) => Math.round(v * k) / k
  useShareableState({ state: { mode: ui.mode, ...(ui.mode === 'look' ? (ui.eye ? { eye: true } : {}) : ui.mode === 'rise' ? { rise: round(ui.rise) } : ui.mode === 'wind' ? { view: ui.windView, ...(ui.windView === 'storm' ? { storm: round(ui.storm) } : { kp: ui.kp }) } : ui.mode === 'where' ? { place: ui.place, kp: ui.kp, ...(ui.eye ? { eye: true } : {}) } : { energy: round(ui.energy, 100) }) } })

  const host = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), theatre = useRef<Theatre | null>(null), marks = useRef(new Map<string, HTMLElement>())
  const [broken, setBroken] = useState(false)
  useShareCapture(useCallback(() => theatre.current?.snapshot() ?? null, []))

  // The speaker button in the top bar also works for this world's sound, which takes the place of the site's music.
  const { muted } = useSiteBgm(), sound = useRef<ShoreSound | null>(null), quiet = useRef(muted)
  useEffect(() => { quiet.current = muted; if (muted) sound.current?.setOn(false); else sound.current?.start() }, [muted])
  useEffect(() => { const music = getSiteBgmController(), hush = () => { if (music.isActive()) music.yieldPlayback() }; hush(); return music.subscribe(hush) }, [])
  useEffect(() => {
    const player = sound.current = new ShoreSound(), wake = () => { if (!quiet.current) player.start() }
    window.addEventListener('pointerup', wake); window.addEventListener('keydown', wake)
    return () => { window.removeEventListener('pointerup', wake); window.removeEventListener('keydown', wake); player.dispose(); sound.current = null }
  }, [])

  const clock = useRef({ told: 0, idle: 0 })
  const tick = useCallback((delta: number) => {
    const l = live.current, t = theatre.current, c = clock.current
    if (l.mode === 'look') {
      if (l.burst >= 0) { l.burst += delta; if (l.burst > (t?.burstSeconds ?? 26)) { l.burst = -1; c.idle = 0 } } else c.idle += delta
    }
    if (l.playing && !l.still) {
      if (l.mode === 'rise') { l.rise = Math.min(1, l.rise + delta / (t?.climbSeconds ?? 46)); if (l.rise >= 1) l.playing = false }
      if (l.mode === 'wind' && l.windView === 'storm') { l.storm = Math.min(1, l.storm + delta / (t?.stormSeconds ?? 44)); if (l.storm >= 1) l.playing = false }
    }
    const b = l.mode === 'look' && l.burst >= 0 ? burstAt(l.burst).power : 0
    sound.current?.update({ height: l.mode === 'look' ? 0 : l.mode === 'rise' ? climbAt(l.rise).height : l.mode === 'where' ? 0 : null, sea: l.mode === 'look' || l.mode === 'rise', glow: l.mode === 'look' ? b : l.mode === 'wind' ? (t?.kp ?? 2) / 9 : l.mode === 'where' ? l.kp / 12 : 0.3 })
    c.told += delta
    if (c.told > 0.1) { c.told = 0; show(old => old.rise === l.rise && old.storm === l.storm && old.burst === l.burst && old.playing === l.playing ? old : { ...l }) }
  }, [])

  useEffect(() => {
    let t: Theatre
    try { t = theatre.current = new Theatre(canvas.current!, host.current!, { land, slopes, north, field }, live.current, marks.current) } catch { setBroken(true); return }
    t.onTick = tick
    return () => { t.dispose(); theatre.current = null }
  }, [tick])

  /** True once the sudden brightening has been set off here. */
  const [flared, setFlared] = useState(false)
  const flare = () => { setFlared(true); change({ burst: 0 }) }
  const enter = (mode: ModeId, patch: Partial<Live> = {}) => { cancelAnimationFrame(goTo.current); setFlared(false); change({ mode, hand: still(), eye: false, burst: -1, playing: !calm, ...patch }) }
  const goTo = useRef(0)
  /** Glides to the chosen height; `most` keeps a long way slow enough to look around. */
  const travel = (to: number, most = Infinity) => {
    cancelAnimationFrame(goTo.current); change({ playing: false }); if (calm) return change({ rise: to })
    let last = performance.now()
    const go = (now: number) => { const l = live.current, gap = to - l.rise, step = Math.max(Math.min(Math.abs(gap) * 1.9, most), 0.02) * Math.min(0.1, (now - last) / 1000); last = now; if (l.mode !== 'rise' || l.playing) return; if (Math.abs(gap) <= step) return change({ rise: to }); l.rise += Math.sign(gap) * step; goTo.current = requestAnimationFrame(go) }
    goTo.current = requestAnimationFrame(go)
  }
  useEffect(() => () => cancelAnimationFrame(goTo.current), [])
  const rise = (level: Level) => { const to = climbTo(levelStop[level]), was = live.current.mode; if (was !== 'rise') enter('rise', { rise: was === 'look' ? 0 : to }); travel(to, 0.055) }
  const view = (windView: WindView) => enter('wind', { windView, pull: 1, kp: 3, ...(windView === 'storm' ? { storm: calm ? 0.5 : 0 } : {}) })
  const stand = (place: PlaceId) => enter('where', { place, kp: 5 })
  const steps: Step<ModeId>[] = [
    { id: 'look', chapter: 'look', title: tx('站在极光下面'), enter: () => enter('look'), show: flare, seconds: 9 },
    { id: 'green', chapter: 'rise', title: tx(climbWords.green.title), enter: () => rise('green'), seconds: 19 },
    { id: 'red', chapter: 'rise', title: tx(climbWords.red.title), enter: () => rise('red'), seconds: 11 },
    { id: 'station', chapter: 'rise', title: tx(climbWords.station.title), enter: () => rise('station'), seconds: 11 },
    { id: 'wind', chapter: 'wind', title: tx(windWords.calm.title), enter: () => enter('wind', { windView: 'side', pull: calm || live.current.mode !== 'rise' || live.current.rise < 0.97 ? 1 : 0, kp: 2 }), show: () => change({ kp: 7.5 }), seconds: 14 },
    { id: 'pole', chapter: 'wind', title: tx(windWords.ring.title), enter: () => view('pole'), seconds: 10 },
    { id: 'storm', chapter: 'wind', title: tx('2024 年 5 月'), enter: () => view('storm'), seconds: 30 },
    { id: 'tromso', chapter: 'where', title: tx('特罗姆瑟'), enter: () => stand('tromso'), seconds: 9 },
    { id: 'china', chapter: 'where', title: tx('再往南，还看得见吗？'), enter: () => stand('mohe'), seconds: 12 },
    { id: 'tune', chapter: 'tune', title: tx('自己调'), enter: () => enter('tune', { energy: 4 }), seconds: 12 },
  ]
  const level = levelAt(climbAt(ui.rise).height), here = ui.mode === 'rise' ? (level === 'red' || level === 'station' ? level : 'green') : ui.mode === 'wind' ? (ui.windView === 'side' ? 'wind' : ui.windView) : ui.mode === 'where' ? placeStep(ui.place) : ui.mode
  const shown = ui.mode === 'look' ? flared : ui.mode === 'wind' && ui.kp >= 5
  const count = (v: number) => v.toLocaleString(english ? 'en-US' : 'zh-CN')
  const playLabel = tx(ui.playing ? '暂停' : '播放')
  const mark = (id: string, text: string, kind: 'town' | 'height' | 'glow') => <span key={id} className={`aur-${kind}`} data-experience-overlay="true" ref={el => { if (el) marks.current.set(id, el); else marks.current.delete(id) }}><i />{text}</span>

  return (
    <WorldStage id="aurora" label={tx('极光')} controls={controls} shade="side">
      <div ref={host} className="aur-stage" data-mode={ui.mode}><canvas ref={canvas} aria-hidden="true" /></div>
      {broken && <p className="aur-broken" role="status">{tx('这台设备画不出三维画面，换一个新一点的浏览器试试。')}</p>}
      <div className="aur-marks" aria-hidden="true">
        {ui.mode === 'wind' && ui.windView !== 'side' && towns.map(t => mark(t.id, tx(t.name), 'town'))}
        {ui.mode === 'where' && glowMarks()}
        {ui.mode === 'tune' && tuneHeights.map(h => mark(`h${h}`, `${h} ${tx('公里')}`, 'height'))}
      </div>
      {ui.mode === 'look' && lookView()}
      {ui.mode === 'rise' && riseView()}
      {ui.mode === 'wind' && windPanel()}
      {ui.mode === 'where' && whereView()}
      {ui.mode === 'tune' && tuneView()}
      <StepBar world="aurora" label={tx('选择体验')} steps={steps} now={here} shown={shown} chapters={[
        { id: 'look', label: tx('抬头看'), icon: Mountains }, { id: 'rise', label: tx('升上去'), icon: RocketLaunch }, { id: 'wind', label: tx('太阳风'), icon: Sun }, { id: 'where', label: tx('哪里能看'), icon: MapPin }, { id: 'tune', label: tx('自己调'), icon: SlidersHorizontal },
      ]} />
      <Hint>{tx(ui.mode === 'wind' ? '拖动旋转 · 滚轮或双指缩放' : '拖动，抬头转身')}</Hint>
      <Tools>
        {(ui.mode === 'look' || ui.mode === 'where') && <Tool icon={ui.eye ? Camera : Eye} label={tx(ui.eye ? '换回相机' : '换成肉眼看')} pressed={ui.eye} onClick={() => change({ eye: !live.current.eye })} />}
        <Tool icon={ArrowClockwise} label={tx('视角复位')} onClick={() => change({ hand: still() })} />
      </Tools>
    </WorldStage>
  )

  /** Camera or naked eye. */
  function swap() { return <Action icon={ui.eye ? Camera : Eye} onClick={() => change({ eye: !live.current.eye })}>{tx(ui.eye ? '换回相机' : '换成肉眼看')}</Action> }

  function lookView() {
    const part = ui.burst >= 0 ? burstAt(ui.burst).part : null, words = part ? burstWords[part] : ui.eye ? eyeWords : null
    const more = <Action outline icon={Lightning} onClick={flare}>{tx('来一次爆发')}</Action>
    if (words) return <WorldTitle title={tx(words.title)} text={tx(words.text)}>{!part && more}{swap()}</WorldTitle>
    return <WorldTitle opening kicker={tx('挪威特罗姆瑟 · 冬夜')} title={tx('站在极光下面')} text={tx('头顶的光，是电子从太空砸进空气里，在一百多公里高的地方点亮的。拖动画面，抬头看看。')}>{more}{swap()}</WorldTitle>
  }

  function riseView() {
    const { height } = climbAt(ui.rise), words = climbWords[level], bump = untilBump(height), times = thinner(height)
    return (
      <>
        <WorldTitle title={tx(words.title)} text={tx(words.text)}>
          <Facts items={[
            height < 1 ? [tx('高度'), Math.max(3, Math.round(height * 1000)), tx('米')] : [tx('高度'), height < 10 ? height.toFixed(1) : Math.round(height), tx('公里')],
            [tx('空气比海边稀'), ...large(times)],
            ...(bump === null || (level !== 'red' && level !== 'station') ? [] : [[tx('红光多久被撞掉'), ...span(bump)] as Fact]),
          ]} />
        </WorldTitle>
        <Ruler height={height} tx={tx} onPick={id => travel(climbTo(levelStop[id]))} />
        <Transport label={tx('升到多高')} value={ui.rise} onChange={rise => { cancelAnimationFrame(goTo.current); change({ rise, playing: false }) }} playing={ui.playing} onPlay={() => { cancelAnimationFrame(goTo.current); change(live.current.rise >= 0.999 ? { rise: 0, playing: true } : { playing: !live.current.playing }) }} playLabel={playLabel} start={tx('海边')} end={tx('空间站')} />
      </>
    )
  }

  function windPanel() {
    const replay = ui.windView === 'storm', time = stormTime(ui.storm), words = replay ? stormWords[time < storm.hit ? 'before' : time < storm.hit + 4 * 3600000 ? 'hit' : ui.storm < 0.82 ? 'peak' : 'after'] : ui.windView === 'pole' ? windWords.ring : ui.kp < 5 ? windWords.calm : windWords.strong
    const kp = replay ? stormKpAt(time) : ui.kp
    return (
      <>
        <WorldTitle title={tx(words.title)} text={tx(words.text)}>
          <Facts items={[
            [tx('磁暴指数 Kp'), replay ? kp.toFixed(1) : ui.kp, ''],
            ui.windView === 'side' ? [tx('磁场挡在'), noseAt(kp).toFixed(1), tx('个地球半径外')] : [tx('环往南推到'), `${Math.round(edgeAt(kp))}°`, tx('磁纬')],
          ]} />
        </WorldTitle>
        {replay
          ? <Transport label={tx('磁暴走到哪里')} value={ui.storm} onChange={value => change({ storm: value, playing: false })} playing={ui.playing} onPlay={() => change(live.current.storm >= 0.999 ? { storm: 0, playing: true } : { playing: !live.current.playing })} playLabel={playLabel} readout={stormClock(time)} note={tx('世界时 · 强弱是实测的，环的样子是画的')} />
          : <Transport label={tx('太阳风强弱')} value={ui.kp} min={0} max={9} step={0.5} onChange={value => change({ kp: value })} start={tx('平静')} end={tx('大风暴')} readout={`Kp ${ui.kp}`} note={tx(ui.windView === 'side' ? '地球画大了近一倍，粒子画大了很多' : '亮度调高了，白天的极光其实看不见')} />}
      </>
    )
  }

  function whereView() {
    const p = places.find(x => x.id === ui.place)!, sight = sightAt(p.magnetic, ui.kp), away = edgeAt(ui.kp) - p.magnetic, top = heightInSky(away, 400), words = ui.eye && sight !== 'none' ? eyeSightWords[sight] : sight === 'camera' && p.id === 'beijing' ? wallWords : sightWords[sight]
    return (
      <>
        {ui.place !== 'tromso' && <Tabs<PlaceId> label={tx('换个地方看')} value={ui.place} tabs={cities.map(c => ({ id: c.id, label: tx(c.label) }))} onChange={place => change({ place })} />}
        <WorldTitle kicker={`${tx(p.name)} · ${english ? '' : `${tx('北纬')} `}${Math.round(p.lat)}°${english ? ' N' : ''}`} title={tx(words.title)} text={tx(words.text)}>
          <Facts items={[
            [tx('光环离这里'), away <= 0 ? 0 : count(Math.round(away * 11.12) * 10), tx('公里')],
            top >= 0 ? [tx('红光顶最高到'), `${Math.round(top)}°`, ''] : [tx('红光顶在地平线下'), `${Math.max(1, Math.round(-top))}°`, ''],
          ]} />
          <Section away={away} wide={ringOver(p.magnetic, ui.kp)} name={tx(p.name)} note={tx('按真实比例画的侧面，直线以下被地球挡住')} />
          {sight === 'none' ? <Action icon={Lightning} onClick={() => change({ kp: 9 })}>{tx('来一场大磁暴')}</Action> : swap()}
        </WorldTitle>
        <Transport label={tx('太阳风强弱')} value={ui.kp} min={0} max={9} step={0.5} onChange={kp => change({ kp })} start={tx('平静')} end={tx('大风暴')} readout={`Kp ${ui.kp}`} note={tx(!ui.eye && ui.kp < edgeFor(p.magnetic) ? '天晴、没有月光时，朝北看 · 曝光拉长了' : '天晴、没有月光时，朝北看')} />
      </>
    )
  }

  /** Says in the picture itself how high each colour is, and that the Earth hides the green. */
  function glowMarks() {
    const away = edgeAt(ui.kp) - places.find(x => x.id === ui.place)!.magnetic
    return <>{mark('red', tx('红光顶，400 公里高'), 'glow')}{mark('green', tx(heightInSky(away, FOOT) > 0 ? '绿光，110 公里高' : '绿光在地平线下面'), 'glow')}</>
  }

  function tuneView() {
    const { peak } = stopsAt(ui.energy), words = energyWords[ui.energy < 1 ? 'slow' : ui.energy < 9 ? 'middle' : ui.energy < 28 ? 'fast' : 'wild'], speed = electronSpeed(ui.energy)
    return (
      <>
        <WorldTitle title={tx(words.title)} text={tx(words.text)}>
          <Facts items={[
            [tx('多半停在'), Math.round(peak), tx('公里高')],
            [tx('电子的速度'), english ? count(Math.round(speed / 1000) * 1000) : (speed / 10000).toFixed(1), tx('万公里/秒')],
          ]} />
        </WorldTitle>
        <Transport label={tx('电子有多快')} value={sliderOf(ui.energy)} onChange={x => change({ energy: energyOf(x) })} start={tx('慢')} end={tx('快')} readout={`${ui.energy < 10 ? ui.energy.toFixed(1) : Math.round(ui.energy)} keV`} note={tx('真的光帘里快慢都有，所以下绿上红。这里只放一种')} />
      </>
    )
  }

  function large(times: number): [string, string] {
    if (times < 1.05) return [tx('一样'), '']
    if (times < 100) return [times < 10 ? times.toFixed(1) : String(Math.round(times)), tx('倍')]
    if (english) return times < 1e6 ? [count(Number(times.toPrecision(2))), '×'] : times < 1e9 ? [String(Number((times / 1e6).toPrecision(2))), 'million ×'] : times < 1e12 ? [String(Number((times / 1e9).toPrecision(2))), 'billion ×'] : [String(Number((times / 1e12).toPrecision(2))), 'trillion ×']
    return times < 1e4 ? [String(Number(times.toPrecision(2))), '倍'] : times < 1e8 ? [String(Number((times / 1e4).toPrecision(2))), '万倍'] : times < 1e12 ? [String(Number((times / 1e8).toPrecision(2))), '亿倍'] : [String(Number((times / 1e12).toPrecision(2))), '万亿倍']
  }
  function span(seconds: number): [string, string] { return seconds < 0.001 ? [String(Math.max(1, Number((seconds * 1e6).toPrecision(2)))), tx('微秒')] : seconds < 1 ? [String(Number((seconds * 1000).toPrecision(2))), tx('毫秒')] : seconds < 90 ? [seconds < 10 ? seconds.toFixed(1) : String(Math.round(seconds)), tx('秒')] : seconds < 5400 ? [String(Number((seconds / 60).toPrecision(2))), tx('分钟')] : [tx('几小时'), ''] }
  function stormClock(time: number) { return new Date(Math.floor(time / 3600000) * 3600000).toLocaleString(english ? 'en-GB' : 'zh-CN', { timeZone: 'UTC', month: english ? 'short' : 'long', day: 'numeric', hour: '2-digit', hourCycle: 'h23', ...(english ? { minute: '2-digit' } : {}) }) }
}

function Facts({ items }: { items: Fact[] }) {
  return <dl className="aur-facts">{items.map(([name, value, unit]) => <div key={name}><dt>{name}</dt><dd>{value}{unit && <small>{unit}</small>}</dd></div>)}</dl>
}

/** Heights to scale: how low planes and clouds are, and which colour sits where. */
function Ruler({ height, tx, onPick }: { height: number; tx: (text: string) => string; onPick: (level: Level) => void }) {
  const at = (km: number) => `${(clamp(km / 450) * 100).toFixed(2)}%`
  return (
    <div className="aur-ruler" role="group" aria-label={tx('升到哪里')} data-experience-overlay="true">
      <i className="is-red" style={{ bottom: at(200), height: at(200) }} /><i className="is-green" style={{ bottom: at(100), height: at(100) }} /><i className="is-pink" style={{ bottom: at(90), height: at(10) }} />
      {([['station', 420], ['red', 300], ['green', 155], ['edge', 88], ['plane', 10]] as const).map(([id, km]) => <button key={id} type="button" style={{ bottom: at(km) }} onClick={() => onPick(id)}>{id === 'plane' && <AirplaneTilt weight="fill" />}{tx(climbWords[id].tab)}</button>)}
      <b style={{ bottom: at(height) }} />
    </div>
  )
}

/** The Earth from the side, to scale: the straight line is the horizon, everything under it is hidden. */
function Section({ away, wide, name, note }: { away: number; wide: number; name: string; note: string }) {
  const k = 200 / 2300, x0 = 8, y0 = 46, on = (degrees: number, km: number) => { const a = (degrees * Math.PI) / 180; return [x0 + (EARTH + km) * Math.sin(a) * k, y0 - ((EARTH + km) * Math.cos(a) - EARTH) * k] as const }
  const line = (degrees: number, from: number, to: number) => { const a = on(degrees, from), b = on(degrees, to); return `M${a[0].toFixed(1)} ${a[1].toFixed(1)}L${b[0].toFixed(1)} ${b[1].toFixed(1)}` }
  const ground = Array.from({ length: 23 }, (_, i) => on(i - 1, 0)), bars = Array.from({ length: Math.ceil(wide / 1.2) }, (_, i) => away + i * 1.2).filter(d => d > -0.8 && d < 20.4)
  return (
    <figure className="aur-section">
      <svg viewBox="0 0 208 72" role="img" aria-label={note}>
        <path className="is-ground" d={`M${ground.map(p => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('L')}L208 72L0 72Z`} />
        <path className="is-green" d={bars.map(d => line(d, 100, 150)).join('')} /><path className="is-red" d={bars.map(d => line(d, 180, 400)).join('')} />
        <path className="is-hidden" d={`M0 ${y0}H208V72H0Z`} /><path className="is-sight" d={`M${x0} ${y0}H208`} /><circle cx={x0} cy={y0} r="2.6" /><text x={x0 - 5} y={y0 + 6}>{name}</text>
      </svg>
      <figcaption>{note}</figcaption>
    </figure>
  )
}
