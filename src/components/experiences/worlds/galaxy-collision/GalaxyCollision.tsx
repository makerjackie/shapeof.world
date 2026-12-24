import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowClockwise, Images, Mountains, Planet, Play, Shuffle, Sparkle } from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useArrivedFromShare, useIncomingShareState, useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import { Action, Hint, ModeBar, Tabs, Tool, Tools, Transport, WorldStage, WorldTitle } from '~/components/experiences/world-kit'
import { useI18n } from '~/i18n'
import { useExperienceI18n } from '~/i18n/experience'
import { readNumber, readOption } from '~/lib/share-state'
import { useWorldReducedMotion, worldPrefersReducedMotion } from '~/lib/world-motion'
import andromeda from './art/andromeda.webp'
import antennae from './art/antennae.webp'
import fornax from './art/fornax.webp'
import mice from './art/mice.webp'
import { END } from './dance'
import { FUTURES, measured, type Measured } from './odds'
import { LY } from './orbit'
import { LAST_NIGHT } from './story'
import { greatNight, still, Theatre, type Live, type ModeId } from './theatre'
import { oddsTitle, oddsWords, openingWords, photos, skyWords, spaceWords, starsWords, type PhotoId } from './words'
import './styles/GalaxyCollision.css'

const MODES = ['sky', 'space', 'odds', 'stars', 'photos'] as const, PHOTOS = photos.map(p => p.id), PICTURES: Record<PhotoId, string> = { andromeda, mice, antennae, fornax }
/** Sideways speed of the path that the sky and the view from space follow at first. */
const USUAL = 19.4
/** Seconds from today to the end. */
const TELLING = 80
type Fact = [name: string, value: string | number, unit: string]

export function GalaxyCollision({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n(), english = useI18n().locale === 'en', incoming = useIncomingShareState(), arrived = useArrivedFromShare(), calm = useWorldReducedMotion()
  const live = useRef<Live>(null as unknown as Live)
  if (!live.current) live.current = {
    mode: readOption(incoming, 'mode', MODES, 'sky'), time: readNumber(incoming, 't', 0, { min: 0, max: END }), playing: false, across: readNumber(incoming, 'v', USUAL, { min: 0, max: 200 }),
    odds: readNumber(incoming, 'side', 65, { min: 0, max: 200 }), error: 0, grown: readNumber(incoming, 'big', 0, { min: 0, max: 7 }), hand: still(), still: worldPrefersReducedMotion(),
  }
  const [source, setSource] = useState<Measured | null>(() => { const id = readOption(incoming, 'by', ['', ...measured.map(m => m.id)] as const, ''), m = measured.find(x => x.id === id); if (m) { live.current.odds = m.across; live.current.error = m.spread } return m?.id ?? null })
  const [ui, show] = useState<Live>(() => ({ ...live.current })), [opening, setOpening] = useState(() => !arrived && live.current.mode === 'sky' && !('t' in incoming)), [photo, setPhoto] = useState<PhotoId>(() => readOption(incoming, 'photo', PHOTOS, 'mice'))
  const change = useCallback((patch: Partial<Live>) => { Object.assign(live.current, patch); show({ ...live.current }) }, [])
  useEffect(() => { live.current.still = calm }, [calm])
  const round = (v: number, k = 200) => Math.round(v * k) / k
  useShareableState({ state: { mode: ui.mode, ...(ui.mode === 'odds' ? (source ? { by: source } : { side: ui.odds }) : ui.mode === 'stars' ? { big: round(ui.grown, 50) } : ui.mode === 'photos' ? { photo } : opening ? {} : { t: round(ui.time), ...(ui.across === USUAL ? {} : { v: ui.across }) }) } })

  const host = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), theatre = useRef<Theatre | null>(null), marks = useRef(new Map<string, HTMLElement>())
  const [broken, setBroken] = useState(false), [ready, setReady] = useState(false), [hits, setHits] = useState<number | null>(null), first = useRef(opening)
  useShareCapture(useCallback(() => theatre.current?.snapshot() ?? null, []))

  const told = useRef(0)
  const tick = useCallback((delta: number) => {
    const l = live.current, t = theatre.current; if (!t) return
    if (l.playing && (l.mode === 'sky' || l.mode === 'space')) {
      const slide = Math.min(1, t.slide + delta / TELLING); l.time = t.timeOf(slide)
      if (slide >= 0.9999) { l.time = t.end; l.playing = false }
    }
    told.current += delta
    if (told.current > 0.1) { told.current = 0; show(old => old.time === l.time && old.playing === l.playing ? old : { ...l }) }
  }, [])
  useEffect(() => {
    let t: Theatre
    try { t = theatre.current = new Theatre(canvas.current!, host.current!, live.current, marks.current) } catch { setBroken(true); return }
    // The world opens on the great night itself, then goes back to today.
    if (first.current) change({ time: greatNight(t.dance) })
    t.onTick = tick; t.onStars = () => change({}); t.onOdds = () => setHits(t.futures.length < FUTURES ? null : t.futures.filter(f => f.merged !== null).length); setReady(true)
    return () => { t.dispose(); theatre.current = null }
  }, [tick, change])

  const enter = (mode: ModeId) => {
    const l = live.current; if (mode === l.mode) return
    const fresh = { mode, hand: still(), playing: false }
    // The two views share one clock, so changing between them shows the same moment from the other side.
    if (opening && mode === 'space') change({ ...fresh, time: 0, playing: !calm }); else change({ ...fresh, time: mode === 'sky' ? Math.min(l.time, LAST_NIGHT) : l.time, playing: (mode === 'sky' || mode === 'space') && l.playing })
    setOpening(false)
  }
  const go = (time: number, playing = !calm) => { setOpening(false); change({ time, playing, hand: still() }) }
  const follow = (across: number) => { if (live.current.across !== across) { theatre.current?.follow(across); live.current.across = across } }
  const watch = (mode: ModeId, time: number, across: number, playing: boolean) => { follow(across); setOpening(false); change({ mode, time, playing, hand: still() }) }
  const playLabel = tx(ui.playing ? '暂停' : '播放'), t = theatre.current, d = t?.dance
  const when = (time: number) => time < 0.005 ? tx('今天') : english ? `${time.toFixed(2)} billion years` : `${(time * 10).toFixed(1)} ${tx('亿年后')}`
  const wide = (kpc: number): [string, string] => { const ly = kpc * LY / 1e4; return english ? (ly >= 100 ? [(ly / 100).toFixed(2), 'million light-years'] : [Math.round(ly * 10).toLocaleString('en-US') + ',000', 'light-years']) : [ly >= 10 ? String(Math.round(ly)) : ly.toFixed(1), tx('万光年')] }
  const mark = (id: string, text: string) => <span key={id} className={`gc-mark is-${id}`} data-experience-overlay="true" ref={el => { if (el) marks.current.set(id, el); else marks.current.delete(id) }}>{id === 'sun' && <i />}{text}</span>

  return (
    <WorldStage id="galaxy-collision" label={tx('银河系会撞上仙女座吗')} controls={controls} shade="side">
      <div ref={host} className="gc-stage" data-mode={ui.mode}><canvas ref={canvas} aria-hidden="true" /></div>
      {broken && ui.mode !== 'photos' && <p className="gc-broken" role="status">{tx('这台设备画不出三维画面，换一个新一点的浏览器试试。真照片还能看。')}</p>}
      {(ui.mode === 'sky' || ui.mode === 'space' || ui.mode === 'odds') && <div className="gc-marks" aria-hidden="true">{mark('andromeda', tx('仙女座星系'))}{mark('milkyway', tx('银河系'))}{ui.mode === 'space' && mark('sun', tx('太阳'))}</div>}
      {ui.mode === 'sky' && skyView()}
      {ui.mode === 'space' && spaceView()}
      {ui.mode === 'odds' && oddsView()}
      {ui.mode === 'stars' && starsView()}
      {ui.mode === 'photos' && photoView()}
      <ModeBar label={tx('选择体验')} value={ui.mode} onChange={enter} modes={[
        { id: 'sky', label: tx('抬头看'), icon: Mountains }, { id: 'space', label: tx('从太空看'), icon: Planet }, { id: 'odds', label: tx('会不会撞'), icon: Shuffle }, { id: 'stars', label: tx('恒星呢'), icon: Sparkle }, { id: 'photos', label: tx('真照片'), icon: Images },
      ]} />
      {ui.mode !== 'photos' && <Hint>{tx(ui.mode === 'sky' ? '拖动，抬头转身' : '拖动旋转 · 滚轮或双指缩放')}</Hint>}
      {ui.mode !== 'photos' && <Tools><Tool icon={ArrowClockwise} label={tx('视角复位')} onClick={() => change({ hand: still() })} /></Tools>}
    </WorldStage>
  )

  function timeline(note: string) {
    if (!t || !ready) return null
    return <Transport label={tx('时间')} value={t.slide} onChange={slide => { setOpening(false); change({ time: t.timeOf(slide), playing: false }) }} playing={ui.playing} onPlay={() => { if (opening) return go(0); change(live.current.time >= t.end - 0.001 ? { time: 0, playing: true } : { playing: !live.current.playing }) }} playLabel={playLabel} start={tx('今天')} readout={when(Math.min(ui.time, t.end))} note={note} />
  }
  function path() { return ui.across === USUAL ? '' : `${tx('横着挪的速度')} ${ui.across} ${tx('公里/秒')} · ` }

  function skyView() {
    if (opening) return <WorldTitle opening kicker={tx(openingWords.kicker)} title={tx(openingWords.title)} text={tx(openingWords.text)}><Action primary icon={Play} onClick={() => go(0)}>{tx('从今天看起')}</Action><Action icon={Shuffle} onClick={() => enter('odds')}>{tx('真的会撞吗')}</Action></WorldTitle>
    const words = d ? skyWords(d, ui.time) : null
    return <>{words && <WorldTitle title={tx(words.title)} text={tx(words.text)} />}{timeline(path() + tx('像长时间曝光的照片 · 太阳绕银河系转的圈省掉了'))}</>
  }
  function spaceView() {
    if (!t || !d) return null
    const words = spaceWords(d, ui.time), p = t.painter, a = p.place(0, ui.time), b = p.place(1, ui.time), c = p.place(0, ui.time + 0.01), e = p.place(1, ui.time + 0.01), apart = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), speed = Math.hypot(e[0] - c[0] - b[0] + a[0], e[1] - c[1] - b[1] + a[1], e[2] - c[2] - b[2] + a[2]) / 0.01 / 1.0227122, one = d.merged !== null && ui.time > d.merged
    return (
      <>
        <WorldTitle title={tx(words.title)} text={tx(words.text)}>{!one && <Facts items={[[tx('两个中心隔着'), ...wide(apart)], [tx('相对速度'), Math.round(speed), tx('公里/秒')]]} />}</WorldTitle>
        {timeline(path() + tx('轨道按 N 体模拟校准 · 新恒星和尘埃的多少是示意'))}
      </>
    )
  }
  function oddsView() {
    const words = oddsWords[source ?? 'free'], title = hits === null ? tx('正在算一百种未来…') : oddsTitle(hits, english)
    return (
      <>
        <Tabs label={tx('谁量的速度')} value={source ?? ('' as Measured)} onChange={id => { const m = measured.find(x => x.id === id)!; setSource(id); change({ odds: m.across, error: m.spread }) }} tabs={measured.map(m => ({ id: m.id, label: tx(oddsWords[m.id].tab) }))} />
        <WorldTitle title={title} text={tx(words.text)}>
          <p className="gc-key"><span className="is-hit">{tx('撞上，合成一个')}</span><span>{tx('一百亿年内没撞上')}</span></p>
          <Action icon={Play} onClick={() => watch('space', 0, Math.round(live.current.odds), !calm)}>{tx('放一遍看看')}</Action>
        </WorldTitle>
        <Transport label={tx('横着挪的速度')} value={ui.odds} min={0} max={200} step={1} onChange={odds => { setSource(null); change({ odds, error: 0 }) }} start={tx('直直冲来')} end={tx('擦身而过')} readout={`${Math.round(ui.odds)} ${tx('公里/秒')}`} note={tx('每条线是一种可能：质量、距离都在测量误差里随机取 · 星系画大了')} />
      </>
    )
  }
  function starsView() {
    const times = 10 ** ui.grown, pairs = t?.crossing?.hits(times) ?? 0, words = ui.grown < 0.05 ? starsWords.real : pairs === 0 ? starsWords.none : pairs < 30 ? starsWords.few : starsWords.many
    return (
      <>
        <WorldTitle title={tx(words.title)} text={tx(words.text)}><Facts items={[ui.grown < 0.05 ? [tx('恒星画成'), tx('真实大小'), ''] : [tx('恒星放大'), ...large(times)], [tx('交错一遍，撞上'), pairs, tx('对')]]} /></WorldTitle>
        <Transport label={tx('把恒星放大')} value={ui.grown} min={0} max={7} step={0.01} onChange={grown => change({ grown })} start={tx('真实大小')} end={tx('一千万倍')} readout={english ? `×${large(times).join(' ').replace(/ times$/, '')}` : large(times).join(' ')} note={tx('两边各四百多颗恒星，疏密和太阳附近一样 · 尾巴是它们刚走过的路')} />
      </>
    )
  }
  function photoView() {
    const p = photos.find(x => x.id === photo)!
    return (
      <>
        <figure className="gc-photo" data-photo={p.id} key={p.id}><img src={PICTURES[p.id]} alt={tx(p.title)} /></figure>
        <Tabs label={tx('撞到哪一步')} value={photo} onChange={setPhoto} tabs={photos.map(x => ({ id: x.id, label: tx(x.tab) }))} />
        <WorldTitle title={tx(p.title)} text={tx(p.text)}>{d && <Action icon={Planet} onClick={() => { const usual = USUAL; follow(usual); watch('space', p.when(theatre.current!.dance), usual, false) }}>{tx('看模拟里相像的一刻')}</Action>}</WorldTitle>
        <p className="gc-credit" data-experience-overlay="true">{tx('哈勃空间望远镜')} · <a href={p.url} target="_blank" rel="noreferrer">{p.credit}</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a></p>
      </>
    )
  }
  function large(times: number): [string, string] {
    const n = (v: number) => String(Number(v.toPrecision(2)))
    return english ? (times < 1e6 ? [Number(times.toPrecision(2)).toLocaleString('en-US'), 'times'] : [n(times / 1e6), 'million times']) : times < 1e4 ? [n(times), '倍'] : [n(times / 1e4), '万倍']
  }
}

function Facts({ items }: { items: Fact[] }) {
  return <dl className="gc-facts">{items.map(([name, value, unit]) => <div key={name}><dt>{name}</dt><dd>{value}{unit && <small>{unit}</small>}</dd></div>)}</dl>
}
