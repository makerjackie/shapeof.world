import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowClockwise, ArrowRight, ArrowUUpLeft, Flashlight, Gauge, Info, RocketLaunch, Timer } from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useArrivedFromShare, useIncomingShareState, useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import { Action, Hint, ModeBar, Tabs, Tool, Tools, Transport, WorldStage, WorldTitle } from '~/components/experiences/world-kit'
import { Explain } from '~/components/experiences/world-ui'
import { useI18n } from '~/i18n'
import { useExperienceI18n } from '~/i18n/experience'
import { readBoolean, readNumber, readOption } from '~/lib/share-state'
import { getSiteBgmController, useSiteBgm } from '~/lib/site-bgm'
import { useWorldReducedMotion, worldPrefersReducedMotion } from '~/lib/world-motion'
import cabin from './art/cabin.bin?url'
import stars from './art/stars.bin?url'
import band from './art/milky-way.webp'
import knotFront from './art/knot-front.webp'
import knotRest from './art/knot-rest.webp'
import skyFront from './art/sky-front.webp'
import skyRest from './art/sky-rest.webp'
import lampsFront from './art/lamps-front.webp'
import lampsRest from './art/lamps-rest.webp'
import glassFront from './art/glass-front.webp'
import glassRest from './art/glass-rest.webp'
import shipFront from './art/ship-front.webp'
import shipSky from './art/ship-sky.webp'
import shipOwn from './art/ship-own.webp'
import markFront from './art/mark-front.webp'
import markSky from './art/mark-sky.webp'
import markOwn from './art/mark-own.webp'
import { along, betaOf, C, FULL, gammaOf, notches, percent, places, pushOf, trip, type PlaceId } from './physics'
import { FLIGHT, still, Theatre, type Live, type ModeId, type Words } from './theatre'
import { CabinSound } from './sound'
import { clockWords, farWords, flyWords, lampWords, leftOut, placeWords } from './words'
import './styles/LightSpeed.css'

const MODES = ['fly', 'lamp', 'clock', 'far'] as const, PLACES = ['proxima', 'centre', 'andromeda'] as const
const FILES = { cabin, stars, band, pictures: { knotFront, knotRest, skyFront, skyRest, lampsFront, lampsRest, glassFront, glassRest }, sides: { shipFront, shipSky, shipOwn, markFront, markSky, markOwn }, earth: { day: '/assets/solar-system/earth-day.webp', clouds: '/assets/earth-spin-orbit/clouds-nasa-2k.webp' } }
/** Seconds a trip takes on screen. */
const TRIP = 34
type Fact = [name: string, value: string, unit: string]

export function LightSpeed({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n(), english = useI18n().locale === 'en', incoming = useIncomingShareState(), arrived = useArrivedFromShare(), calm = useWorldReducedMotion()
  const live = useRef<Live>(null as unknown as Live)
  if (!live.current) {
    const quiet = worldPrefersReducedMotion(), mode = readOption(incoming, 'mode', MODES, 'fly')
    live.current = { mode, push: pushOf(0.99), opening: mode === 'fly' && !arrived, go: readOption<PlaceId>(incoming, 'go', PLACES, 'centre'), trip: readNumber(incoming, 'trip', 0, { min: 0, max: 1 }), home: readBoolean(incoming, 'home', false), hand: still(), playing: !quiet && !arrived, still: quiet }
    live.current.push = readNumber(incoming, 'push', live.current.push, { min: 0, max: FULL })
  }
  const [ui, show] = useState<Live>(() => ({ ...live.current })), [more, setMore] = useState(false), [done, setDone] = useState(false)
  const change = useCallback((patch: Partial<Live>) => { Object.assign(live.current, patch); show({ ...live.current }) }, [])
  useEffect(() => { live.current.still = calm }, [calm])
  const round = (v: number, k = 1000) => Math.round(v * k) / k
  useShareableState({ state: { mode: ui.mode, ...(ui.mode === 'far' ? { go: ui.go, trip: round(ui.trip), ...(ui.home ? { home: true } : {}) } : { push: round(ui.push) }) } })

  const host = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), theatre = useRef<Theatre | null>(null), marks = useRef(new Map<string, HTMLElement>())
  const [broken, setBroken] = useState(false)
  useShareCapture(useCallback(() => theatre.current?.snapshot() ?? null, []))
  const count = useCallback((v: number) => v.toLocaleString(english ? 'en-US' : 'zh-CN'), [english])

  /** Years as people say them. */
  const years = useCallback((y: number): [string, string] => {
    if (y < 1) return [String(Math.floor(y * 12)), tx('个月')]
    if (y < 1000) return [y < 100 ? y.toFixed(1) : String(Math.round(y)), tx('年')]
    if (!english && y >= 99500) return [count(Math.round(y / 1e4)), '万年']
    if (english && y >= 999500) return [(y / 1e6).toFixed(2), 'million years']
    return [count(Math.round(y)), tx('年')]
  }, [count, english, tx])
  const words = useMemo<Words>(() => {
    const two = (v: number) => String(Math.floor(v)).padStart(2, '0')
    return { ship: tx('船上'), earth: tx('地球'), behind: tx('船尾'), sun: tx('太阳'), galaxy: tx('银河系'), seconds: s => s < 3600 ? `${two(s / 60)}:${two(s % 60)}.${Math.floor(s * 10 % 10)}` : `${Math.floor(s / 3600)}:${two(s / 60 % 60)}:${two(s % 60)}`, years: y => years(y).join(' ') }
  }, [tx, years])

  // The speaker button in the top bar also works for this world's sound, which takes the place of the site's music.
  const { muted } = useSiteBgm(), sound = useRef<CabinSound | null>(null), quiet = useRef(muted), heard = useRef({ ship: 0, earth: 0, lit: false })
  useEffect(() => { quiet.current = muted; if (muted) sound.current?.setOn(false); else sound.current?.start() }, [muted])
  useEffect(() => { const music = getSiteBgmController(), hush = () => { if (music.isActive()) music.yieldPlayback() }; hush(); return music.subscribe(hush) }, [])
  useEffect(() => {
    const player = sound.current = new CabinSound(), wake = () => { if (!quiet.current) player.start() }, sleep = () => player.setOn(!document.hidden && !quiet.current)
    window.addEventListener('pointerup', wake); window.addEventListener('keydown', wake); document.addEventListener('visibilitychange', sleep)
    return () => { window.removeEventListener('pointerup', wake); window.removeEventListener('keydown', wake); document.removeEventListener('visibilitychange', sleep); player.dispose(); sound.current = null }
  }, [])

  const told = useRef(0)
  const tick = useCallback((delta: number) => {
    const l = live.current, t = theatre.current
    if (l.mode === 'far' && l.playing && !l.still) { const dark = l.trip > 0.53 && l.trip < 0.82 && gammaOf(trip(places[l.go]).push) > 50 ? 3 : 1; l.trip = Math.min(1, l.trip + delta / TRIP * dark); if (l.trip >= 1) l.playing = false }
    if (t) {
      const now = t.beats, was = heard.current, s = sound.current; s?.update({ aboard: l.mode === 'fly' || l.mode === 'far', push: l.mode === 'far' ? 0 : l.push, thrust: l.mode === 'far' && l.playing ? 1 : 0, ember: t.ember })
      if (now.ship > was.ship) s?.tick('ship'); if (now.earth > was.earth && gammaOf(l.push) < 18) s?.tick('earth', 1 / Math.sqrt(gammaOf(l.push))); if (now.lit && !was.lit) s?.bell()
      heard.current = now
    }
    told.current += delta
    if (told.current > 0.1) { told.current = 0; setDone(t?.settled ?? false); show(old => old.trip === l.trip && old.playing === l.playing && old.push === l.push ? old : { ...l }) }
  }, [])
  useEffect(() => {
    let t: Theatre
    try { t = theatre.current = new Theatre(canvas.current!, host.current!, FILES, live.current, words, marks.current) } catch { setBroken(true); return }
    t.onTick = tick
    return () => { t.dispose(); theatre.current = null }
    // The words can change without a new picture; the next effect hands them over.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick])
  useEffect(() => { theatre.current?.name(words) }, [words])

  const enter = (mode: ModeId) => {
    const l = live.current, fresh = { mode, opening: false, hand: still(), playing: !calm }
    change(mode === 'far' ? { ...fresh, trip: calm ? 0.4 : 0, home: false } : mode === 'fly' ? fresh : { ...fresh, push: l.mode === 'far' || l.push < 0.3 ? pushOf(0.99) : l.push })
    theatre.current?.again()
  }
  const pushTo = (push: number) => change({ push, opening: false })
  const speed = (push: number): Fact => push < 1e-4 ? [tx('速度'), '0', ''] : [tx('速度'), `${percent(push)}%`, tx('光速')]
  const on = String(notches.find(b => Math.abs(pushOf(b) - ui.push) < 0.02) ?? '')
  const mark = (id: string, children: React.ReactNode, kind = '') => <div key={id} className={`ls-mark ${kind}`} data-experience-overlay="true" ref={el => { if (el) marks.current.set(id, el); else marks.current.delete(id) }}>{children}</div>

  return (
    <WorldStage id="light-speed" label={tx('为什么追不上光？')} controls={controls} shade={ui.mode === 'far' || ui.mode === 'fly' ? 'side' : 'ends'}>
      <div ref={host} className="ls-stage" data-mode={ui.mode}><canvas ref={canvas} aria-hidden="true" /></div>
      {broken && <p className="ls-broken" role="status">{tx('这台设备画不出三维画面，换一个新一点的浏览器试试。')}</p>}
      {ui.mode === 'fly' && flyView()}
      {ui.mode === 'lamp' && lampView()}
      {ui.mode === 'clock' && clockView()}
      {ui.mode === 'far' && farView()}
      <ModeBar label={tx('选择体验')} value={ui.mode} onChange={enter} modes={[
        { id: 'fly', label: tx('推油门'), icon: Gauge }, { id: 'lamp', label: tx('开前灯'), icon: Flashlight }, { id: 'clock', label: tx('看钟'), icon: Timer }, { id: 'far', label: tx('去远方'), icon: RocketLaunch },
      ]} />
      {(ui.mode === 'fly' || ui.mode === 'far') && <Hint>{tx('拖动，转头看看')}</Hint>}
      <Tools>
        <Tool icon={Info} label={tx('画面里省略了什么')} onClick={() => setMore(true)} />
        <Tool icon={ArrowClockwise} label={tx('重来')} onClick={() => { change({ hand: still(), ...(live.current.mode === 'far' ? { trip: 0, home: false, playing: !calm } : {}) }); theatre.current?.again() }} />
      </Tools>
      {more && <Explain title={tx('画面里省略了什么')} closeLabel={tx('关闭')} onClose={() => setMore(false)}>{leftOut.map(w => <section key={w.title}><h3>{tx(w.title)}</h3><p>{tx(w.text)}</p></section>)}</Explain>}
    </WorldStage>
  )

  function throttle() {
    return (
      <>
        <Tabs label={tx('光速的几倍')} value={on} onChange={id => pushTo(pushOf(Number(id)))} tabs={notches.map(b => ({ id: String(b), label: b ? String(b) : tx('停') }))} />
        <Transport label={tx('油门')} value={ui.push / FULL} onChange={x => pushTo(x * FULL)} start={tx('停')} end={ui.push < 1e-4 ? '0' : `${percent(ui.push)}% ${tx('光速')}`} />
      </>
    )
  }
  function flyView() {
    const b = betaOf(ui.push), g = gammaOf(ui.push), state = b < 0.2 ? 'rest' : b < 0.8 ? 'half' : b < 0.97 ? 'fast' : b < 0.9985 ? 'near' : 'edge', w = flyWords[state]
    if (ui.opening) return <WorldTitle opening kicker={tx('飞船上 · 光速的 99%')} title={tx('为什么追不上光？')} text={tx('你坐在船头。满天的星星被挤到正前方，变蓝，变亮，身后一片黑。')}><Action primary icon={Gauge} onClick={() => pushTo(0)}>{tx('从停着开始，推油门')}</Action></WorldTitle>
    return <><WorldTitle title={tx(w.title)} text={tx(w.text)}><Facts items={[[tx('船上过'), '1', tx('秒')], [tx('地球过'), g < 1.0005 ? '1' : g < 10 ? g.toFixed(2) : g.toFixed(1), tx('秒')]]} />{b > 0.4 && <Action icon={Flashlight} onClick={() => enter('lamp')}>{tx('打开前灯')}</Action>}</WorldTitle>{throttle()}</>
  }
  function lampView() {
    const w = lampWords[!done ? 'going' : ui.push < 0.1 ? 'rest' : 'done'], c = count(Math.round(C / 1000))
    return (
      <>
        <WorldTitle title={tx(w.title)} text={tx(w.text)}><Facts items={[[tx('船上量到的光速'), c, tx('公里/秒')], [tx('路边量到的光速'), c, tx('公里/秒')]]} /><Action primary icon={Flashlight} onClick={() => theatre.current?.again()}>{tx('再开一次灯')}</Action>{done && ui.push > 0.1 && <Action icon={ArrowRight} onClick={() => enter('clock')}>{tx('那是谁让步了')}</Action>}</WorldTitle>
        {mark('who-ship', tx('坐在船上量'), 'is-who')}{mark('who-mark', tx('站在路边量'), 'is-who')}
        {mark('gap-ship', <><i /><span><b data-value />{tx('米')}</span></>, 'is-gap')}{mark('gap-mark', <><i /><span><b data-value />{tx('米')}</span></>, 'is-gap')}
        {throttle()}
      </>
    )
  }
  function clockView() {
    const w = clockWords[ui.push < 0.1 ? 'rest' : 'going'], g = gammaOf(ui.push), ticks = english ? '' : '下'
    return (
      <>
        <WorldTitle title={tx(w.title)} text={tx(w.text)}><Facts items={[[tx('船上响'), '1', ticks], [tx('路边响'), g < 1.0005 ? '1' : g < 10 ? g.toFixed(2) : g.toFixed(1), ticks]]} />{ui.push > 0.1 && <Action primary icon={RocketLaunch} onClick={() => enter('far')}>{tx('那就去远方')}</Action>}<Action icon={Info} onClick={() => setMore(true)}>{tx('谁的钟慢')}</Action></WorldTitle>
        {mark('tick-ship', <>{tx('船上的钟')}<b data-value /></>, 'is-tick')}{mark('tick-mark', <>{tx('路边的钟')}<b data-value /></>, 'is-tick')}
        {throttle()}
      </>
    )
  }
  function farView() {
    const L = places[ui.go], whole = trip(L), at = along(L, Math.min(1, ui.trip / FLIGHT)), s = ui.trip / FLIGHT, there = ui.trip > 0.985, p = placeWords[ui.go], before = ui.home ? whole : { ship: 0, earth: 0 }
    const w = there ? (ui.home ? p.home : p.there) : s > 0.46 && s < 0.56 ? farWords.turn : s > 1 ? farWords.face : s >= 0.56 ? (at.push < 3 ? farWords.back : farWords.brake) : at.push > 6 ? farWords.ember : at.push > 3 ? farWords.dot : at.push > 1.2 ? farWords.gap : farWords.start
    return (
      <>
        <Tabs label={tx('去哪里')} value={ui.go} onChange={go => change({ go, trip: calm ? 0.4 : 0, home: false, playing: !calm, hand: still() })} tabs={PLACES.map(id => ({ id, label: tx(placeWords[id].name) }))} />
        <WorldTitle title={tx(w.title)} text={tx(w.text)}>
          <Facts items={[[tx('船上过了'), ...years(at.ship + before.ship)], [tx('地球过了'), ...years(at.earth + before.earth)], speed(at.push)]} />
          {there && !ui.home && <Action primary icon={ArrowUUpLeft} onClick={() => change({ home: true, trip: calm ? 1 : 0, playing: !calm })}>{tx('掉头回家')}</Action>}
          {there && ui.home && <Action icon={Info} onClick={() => setMore(true)}>{tx('画面里省略了什么')}</Action>}
        </WorldTitle>
        <Transport label={tx('走到哪里了')} value={ui.trip} onChange={trip => change({ trip, playing: false })} playing={ui.playing} onPlay={() => change(live.current.trip >= 0.999 ? { trip: 0, home: false, playing: true } : { playing: !live.current.playing })} playLabel={tx(ui.playing ? '暂停' : '播放')} start={ui.home ? tx(p.name) : tx('地球')} end={ui.home ? tx('地球') : tx(p.name)} />
      </>
    )
  }
}
function Facts({ items }: { items: Fact[] }) {
  return <dl className="ls-facts">{items.map(([name, value, unit]) => <div key={name}><dt>{name}</dt><dd>{value}{unit && <small>{unit}</small>}</dd></div>)}</dl>
}
