import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowClockwise, ArrowCounterClockwise, Binoculars, CalendarDots, Eye, MapPin, MoonStars, PersonSimpleRun, SunHorizon } from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useArrivedFromShare, useIncomingShareState, useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import { Action, Hint, StepBar, Tool, Tools, Transport, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { useI18n } from '~/i18n'
import { useExperienceI18n } from '~/i18n/experience'
import { readBoolean, readNumber, readOption } from '~/lib/share-state'
import { useSiteBgm } from '~/lib/site-bgm'
import { useWorldReducedMotion, worldPrefersReducedMotion } from '~/lib/world-motion'
import { ECLIPSES, contactsAt, runAt, shadowAt, viewFrom } from './besselian'
import corona from './corona.webp'
import moonGround from './moon-ground.webp'
import { moonShade, sunGoesAt } from './ephemeris'
import { KM_PER_UNIT } from './eclipses-model'
import { ALONG, ECLIPSE_LIST, PLACES, TARIFA, type Place } from './places'
import { ShadowSound } from './sound'
import { touches } from './space'
import { lunar2028, lunarStory } from './story'
import { Theatre, chaseTime, chaseTrack, still, storyFor, tarifaStory, widest, yearOf, yearTime, type Live, type ModeId, type StepId } from './theatre'
import { beside, chase, chasePart, fromEarth, onMoon, scope, tilts, under, type MoonPart, type UnderPart } from './words'
import './styles/Eclipses.css'

const MODES = ['under', 'chase', 'tilt', 'moon', 'play'] as const
const STEPS = ['far', 'new', 'flat', 'full'] as const
const ECLIPSE_IDS = ECLIPSE_LIST.map(e => e.id)
const SECOND = 1000, CHASE_SECONDS = 54, YEAR_SECONDS = 26
/** Earth and Moon stand side by side for a moment, then the Moon goes out to where it belongs. */
const STRETCH_SECONDS = 8.5

const tarifa = (() => { let c: ReturnType<typeof contactsAt> = null; return () => (c ??= contactsAt(ECLIPSES['2027'], TARIFA.lat, TARIFA.lon))! })()
/** The show opens a few seconds before the light goes out. */
const opensAt = () => tarifaStory().progressOf(tarifa().inStart! - 11 * SECOND)
const darkest = () => tarifaStory().progressOf(tarifa().inStart! + 60 * SECOND)
const chaseFrom = () => { const [a, b] = chaseTrack(); return (tarifa().most - a) / (b - a) }

type State = Live

export function Eclipses({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n(), english = useI18n().locale === 'en', incoming = useIncomingShareState(), arrived = useArrivedFromShare(), calm = useWorldReducedMotion()
  const say = (text: string, values: Record<string, string | number>) => Object.entries(values).reduce((line, [key, value]) => line.replace(`{${key}}`, String(value)), tx(text))

  const live = useRef<State>(null as unknown as State)
  if (!live.current) {
    const quiet = worldPrefersReducedMotion(), mode = readOption(incoming, 'mode', MODES, 'under'), eclipse = readOption(incoming, 'eclipse', ECLIPSE_IDS, '2027')
    const named = readOption<string>(incoming, 'place', PLACES[eclipse].map(p => p.id), ''), known = PLACES[eclipse].find(p => p.id === named)
    const lat = readNumber(incoming, 'lat', NaN, { min: -90, max: 90 }), lon = readNumber(incoming, 'lon', NaN, { min: -180, max: 180 }), custom: Place | null = Number.isFinite(lat) && Number.isFinite(lon) ? { id: 'custom', name: '', lat, lon, ground: readOption(incoming, 'ground', ['sea', 'desert', 'land'] as const, 'land') } : null
    const opening = mode === 'under' && !readBoolean(incoming, 'told', false)
    live.current = {
      mode, opening, scope: readBoolean(incoming, 'scope', false), at: readNumber(incoming, 'at', quiet ? darkest() : opensAt(), { min: 0, max: 1 }),
      run: readNumber(incoming, 'run', chaseFrom(), { min: 0, max: 1 }), step: readOption(incoming, 'step', STEPS, 'far'), stretch: quiet || arrived ? 1 : 0, year: readNumber(incoming, 'year', quiet ? 1 : 0, { min: 0, max: 1 }),
      from: readOption(incoming, 'from', ['moon', 'earth'] as const, 'moon'), lunar: readNumber(incoming, 'moon', lunarStory.progressOf(lunar2028.most), { min: 0, max: 1 }),
      eclipse, place: known ?? custom ?? PLACES[eclipse][0], play: readNumber(incoming, 'play', .5, { min: 0, max: 1 }), hand: still(), globe: still(), still: quiet, playing: !quiet && !arrived,
    }
  }
  const [ui, show] = useState<State>(() => ({ ...live.current }))
  const change = useCallback((patch: Partial<State>) => { Object.assign(live.current, patch); show({ ...live.current }) }, [])
  useEffect(() => { live.current.still = calm }, [calm])

  const round = (v: number) => Math.round(v * 500) / 500
  useShareableState({ state: ui.mode === 'under' ? { mode: ui.mode, ...(ui.opening ? {} : { told: true, scope: ui.scope, at: round(ui.at) }) } : ui.mode === 'chase' ? { mode: ui.mode, run: round(ui.run) } : ui.mode === 'tilt' ? { mode: ui.mode, step: ui.step, ...(ui.step === 'far' ? {} : { year: round(ui.year) }) }
    : ui.mode === 'moon' ? { mode: ui.mode, from: ui.from, moon: round(ui.lunar) } : { mode: ui.mode, eclipse: ui.eclipse, scope: ui.scope, play: round(ui.play), ...(ui.place.id === 'custom' ? { lat: ui.place.lat, lon: ui.place.lon, ground: ui.place.ground } : { place: ui.place.id }) } })

  const host = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), theatre = useRef<Theatre | null>(null), marks = useRef(new Map<string, HTMLElement>())
  const [broken, setBroken] = useState(false)
  useShareCapture(useCallback(() => theatre.current?.snapshot() ?? null, []))

  // The speaker button in the top bar also works for this world's sound.
  const { muted } = useSiteBgm(), sound = useRef<ShadowSound | null>(null), quiet = useRef(muted)
  useEffect(() => { quiet.current = muted; if (muted) sound.current?.setOn(false); else sound.current?.start() }, [muted])
  useEffect(() => {
    const player = sound.current = new ShadowSound(), wake = () => { if (!quiet.current) player.start() }
    window.addEventListener('pointerup', wake); window.addEventListener('keydown', wake)
    return () => { window.removeEventListener('pointerup', wake); window.removeEventListener('keydown', wake); player.dispose(); sound.current = null }
  }, [])

  const heard = useRef({ clock: 0, light: 1 })
  const tick = useCallback((delta: number) => {
    const l = live.current, h = heard.current, t = theatre.current
    if (l.playing) {
      const move = (key: 'at' | 'run' | 'year' | 'lunar' | 'play', seconds: number) => { const next = l[key] + delta / seconds; l[key] = Math.min(1, next); if (next >= 1) l.playing = false }
      if (l.mode === 'under') {
        move('at', tarifaStory().seconds)
        if (l.opening && tarifaStory().timeAt(l.at) > tarifa().inEnd! + 40 * SECOND) { l.at = opensAt(); t?.jump(true) }
      }
      if (l.mode === 'chase') move('run', CHASE_SECONDS)
      if (l.mode === 'tilt' && l.step !== 'far') move('year', YEAR_SECONDS)
      if (l.mode === 'moon') move('lunar', lunarStory.seconds)
      if (l.mode === 'play') move('play', storyFor(l.eclipse, l.place.lat, l.place.lon)?.seconds ?? 30)
    }
    if (l.mode === 'tilt' && l.step === 'far') l.stretch = l.still ? 1 : Math.min(1, l.stretch + delta / STRETCH_SECONDS)
    const ground = l.mode === 'under' || l.mode === 'play', light = ground && t ? t.sky.light : 1
    if (ground && l.playing && (light > 0) !== (h.light > 0) && Math.abs(light - h.light) < .02) sound.current?.bell(light > 0)
    h.light = light
    sound.current?.update({ where: ground ? 'ground' : l.mode === 'moon' ? 'moon' : 'space', light, sea: l.mode === 'under' || l.place.ground === 'sea', deep: ground ? Math.max(0, 1 - light * 40) : l.mode === 'moon' ? t?.lunar?.depth ?? 0 : 0 })
    h.clock += delta
    if (h.clock > .1) { h.clock = 0; show(old => old.at === l.at && old.stretch === l.stretch && old.run === l.run && old.year === l.year && old.lunar === l.lunar && old.play === l.play && old.playing === l.playing ? old : { ...l }) }
  }, [])

  useEffect(() => {
    let t: Theatre
    try { t = theatre.current = new Theatre(canvas.current!, host.current!, corona, moonGround, live.current, marks.current) } catch { setBroken(true); return }
    t.onTick = tick
    t.onPick = (lat, lon, ground) => { change({ place: { id: 'custom', name: '', lat, lon, ground }, play: .5, playing: false }); t.jump() }
    const later = window.setTimeout(() => t.prepare(), 1800)
    return () => { window.clearTimeout(later); t.dispose(); theatre.current = null }
  }, [tick, change])
  useEffect(() => { theatre.current?.plantStars(ECLIPSES[ui.mode === 'play' ? ui.eclipse : '2027'].t0) }, [ui.mode, ui.eclipse])

  const enter = (mode: ModeId, from: State['from'] = 'moon') => {
    const l = live.current, playing = !calm
    if (mode === 'under') return change({ mode, opening: true, scope: false, at: calm ? darkest() : opensAt(), playing })
    if (mode === 'chase') return change({ mode, opening: false, run: l.mode === 'under' ? chaseFrom() : calm ? chaseFrom() : .02, playing })
    if (mode === 'moon') return change({ mode, from, hand: still(), lunar: lunarStory.progressOf(calm ? lunar2028.most : from === 'moon' ? sunGoesAt(lunar2028.partial[0], lunar2028.most) - 14 * 60 * SECOND : lunar2028.total[0] - 26 * 60 * SECOND), playing })
    change({ mode, scope: false, play: .5, playing: false })
  }
  /** The last light goes, first to the bare eye, then through a telescope. */
  const watch = (near: boolean, at = calm ? darkest() : tarifaStory().progressOf(tarifa().inStart! - (near ? 20 : 75) * SECOND)) => { const was = live.current.mode; change({ mode: 'under', opening: false, scope: near, hand: still(), at, playing: !calm }); if (was === 'under') theatre.current?.jump(true) }
  const step = (next: StepId) => {
    const l = live.current, sameYear = l.mode === 'tilt' && ((next === 'flat' && l.step === 'new') || (next === 'new' && l.step === 'flat'))
    change({ mode: 'tilt', step: next, ...(next === 'far' ? { stretch: calm ? 1 : 0, year: 0 } : { year: calm || sameYear || next === 'flat' ? 1 : 0, playing: !calm && !sameYear && next !== 'flat' }) })
  }
  const slide = (key: 'at' | 'run' | 'year' | 'lunar' | 'play') => (value: number) => { const far = Math.abs(live.current[key] - value) > .02; change({ [key]: value, playing: false }); if (far) theatre.current?.jump() }
  const toggle = (key: 'at' | 'run' | 'year' | 'lunar' | 'play') => () => { const l = live.current; if (!l.playing && l[key] >= .999) { change({ [key]: 0, playing: true }); theatre.current?.jump(true) } else change({ playing: !l.playing }) }
  const choose = (eclipse: State['eclipse']) => { change({ eclipse, place: PLACES[eclipse][0], play: .5, playing: false, globe: still() }); theatre.current?.jump(true) }
  const settle = (place: Place) => { change({ place, play: .5, playing: false }); theatre.current?.jump(true) }

  const route: Step<ModeId>[] = [
    { id: 'open', chapter: 'under', title: tx('站进月亮的影子里'), enter: () => enter('under'), seconds: 12 },
    { id: 'watch', chapter: 'under', title: tx('天黑了'), enter: () => watch(false), seconds: 34 },
    { id: 'scope', chapter: 'under', title: tx('望远镜'), enter: () => watch(true), seconds: 26 },
    { id: 'chase', chapter: 'chase', title: tx('追影子'), enter: () => enter('chase'), seconds: 40 },
    { id: 'far', chapter: 'tilt', title: tx(tilts.far.title), enter: () => step('far'), seconds: 13 },
    { id: 'new', chapter: 'tilt', title: tx(tilts.new.title), enter: () => step('new'), seconds: 27 },
    { id: 'flat', chapter: 'tilt', title: tx(tilts.flat.title), enter: () => step('flat'), seconds: 9 },
    { id: 'full', chapter: 'tilt', title: tx(tilts.full.title), enter: () => step('full'), seconds: 27 },
    { id: 'moon', chapter: 'moon', title: tx('站在月亮上'), enter: () => enter('moon'), seconds: 30 },
    { id: 'earth', chapter: 'moon', title: tx('从地球看'), enter: () => enter('moon', 'earth'), seconds: 24 },
    { id: 'play', chapter: 'play', title: tx('自己试'), enter: () => enter('play'), seconds: 12 },
  ]
  const here = ui.mode === 'under' ? (ui.opening ? 'open' : ui.scope ? 'scope' : 'watch') : ui.mode === 'tilt' ? ui.step : ui.mode === 'moon' && ui.from === 'earth' ? 'earth' : ui.mode
  const label = (id: string, text: string, side = false) => <span key={id} className="ecl-mark" data-side={side || undefined} data-arrow={id === 'sun' || undefined} data-wide={id === 'gap' || undefined} data-experience-overlay="true" ref={el => { if (el) marks.current.set(id, el); else marks.current.delete(id) }}><i />{text}</span>
  const playLabel = tx(ui.playing ? '暂停' : '播放')
  const tilt = ui.step === 'far' && ui.stretch < .3 ? beside : tilts[ui.step]
  const dark = ui.mode === 'under' ? partOf(tarifaStory().timeAt(ui.at)) : 'bite'

  return (
    <WorldStage id="eclipses" label={tx('日食和月食')} controls={controls} shade="side">
      <div ref={host} className="ecl-stage" data-mode={ui.mode} data-step={ui.mode === 'tilt' ? ui.step : undefined} data-opening={ui.opening || undefined}><canvas ref={canvas} aria-hidden="true" /></div>
      {broken && <p className="ecl-broken" role="status">{tx('这台设备画不出三维画面，换一个新一点的浏览器试试。')}</p>}
      <div className="ecl-marks" aria-hidden="true">
        {ui.mode === 'chase' && ALONG.map((p, i) => label(p.id, tx(p.name), i % 2 === 1))}
        {ui.mode === 'tilt' && label('sun', tx('太阳在这边'))}
        {ui.mode === 'tilt' && ui.step === 'far' && <>{label('earth', tx('地球'))}{label('moon', tx('月亮'))}{label('gap', tx('中间排得下 29 个地球'))}</>}
        {ui.mode === 'tilt' && ui.step !== 'far' && <>{ui.step !== 'full' && label('earth', tx('地球'))}{ui.step === 'full' && label('shade', tx('地球的影子'))}</>}
        {ui.mode === 'play' && label('place', placeName())}
      </div>

      {ui.mode === 'under' && ui.opening && (
        <WorldTitle opening kicker={tx('2027 年 8 月 2 日 · 西班牙塔里法')} title={tx('站进月亮的影子里')} text={tx('月亮的影子从大西洋上扫过来，每秒一公里多。大白天几秒就黑，一黑四分多钟。')}>
          <Action outline icon={Eye} onClick={() => watch(false, 0)}>{tx('从头慢慢看')}</Action>
        </WorldTitle>
      )}
      {ui.mode === 'under' && !ui.opening && (
        <>
          <WorldTitle title={tx((ui.scope ? scope : under)[dark].title)} text={tx((ui.scope ? scope : under)[dark].text)}><Facts items={underFacts()} /></WorldTitle>
          <Transport label={tx('日食走到哪里')} value={ui.at} playing={ui.playing} onPlay={toggle('at')} playLabel={playLabel} onChange={slide('at')} start={tx('开始')} end={tx('结束')} note={tx(dark === 'dark' ? (ui.scope ? '只有全黑的这几分钟可以直接看' : '只有全黑的这几分钟可以直接看 · 日月画大了') : (ui.scope ? '没全黑时直接看会伤眼睛，要戴日食眼镜' : '没全黑时直接看会伤眼睛，要戴日食眼镜 · 日月画大了'))} />
        </>
      )}

      {ui.mode === 'chase' && chaseView()}

      {ui.mode === 'tilt' && (
        <>
          <WorldTitle title={tx(tilt.title)} text={tx(tilt.text)}>
            <Facts items={tiltFacts()} />
            {ui.step === 'flat' && <Action outline icon={ArrowCounterClockwise} onClick={() => step('new')}>{tx('变回真实的样子')}</Action>}
          </WorldTitle>
          {ui.step !== 'far' && <Transport label={tx('一年里的日子')} value={ui.year} playing={ui.playing} onPlay={toggle('year')} playLabel={playLabel} onChange={slide('year')} readout={monthText(yearTime(ui.step, ui.year))} note={tx(ui.step === 'full' ? '橙色：碰到影子 · 蓝色：错过' : '橙色：落到地球 · 蓝色：错过')} />}
        </>
      )}

      {ui.mode === 'moon' && moonView()}
      {ui.mode === 'play' && playView()}

      <StepBar world="eclipses" label={tx('选择体验')} steps={route} now={here} chapters={[
        { id: 'under', label: tx('影子里'), icon: SunHorizon }, { id: 'chase', label: tx('追影子'), icon: PersonSimpleRun }, { id: 'tilt', label: tx('每个月'), icon: CalendarDots },
        { id: 'moon', label: tx('红月亮'), icon: MoonStars }, { id: 'play', label: tx('自己试'), icon: MapPin },
      ]} />
      <Hint>{tx(ui.mode === 'under' || ui.mode === 'moon' ? '拖动，朝四周看' : ui.mode === 'play' ? '拖动天空或地球 · 点地球换地方' : '拖动旋转 · 滚轮或双指缩放')}</Hint>
      <Tools>
        {(ui.mode === 'play' || (ui.mode === 'under' && !ui.opening)) && <Tool icon={Binoculars} label={tx('望远镜')} pressed={ui.scope} onClick={() => change({ scope: !live.current.scope, hand: still() })} />}
        <Tool icon={ArrowClockwise} label={tx('视角复位')} onClick={() => change({ hand: still(), globe: still() })} />
      </Tools>
    </WorldStage>
  )

  function partOf(time: number): UnderPart {
    const c = tarifa(), a = time - c.inStart!, b = time - c.inEnd!
    return a < -300 * SECOND ? 'bite' : a < -14 * SECOND ? 'thin' : a < 1.5 * SECOND ? 'beads' : b < -4 * SECOND ? 'dark' : b < 12 * SECOND ? 'back' : 'after'
  }
  function underFacts(): Fact[] {
    const time = tarifaStory().timeAt(ui.at), c = tarifa(), v = viewFrom(shadowAt(ECLIPSES['2027'], time), TARIFA.lat, TARIFA.lon), inside = time >= c.inStart! && time <= c.inEnd!
    return [[tx('太阳被盖住'), percent(v.covered), '%'], inside ? [tx('还剩'), clock(c.inEnd! - time), ''] : time < c.inStart! ? [tx('离全黑'), clock(c.inStart! - time), ''] : [tx('一共黑了'), clock(c.inEnd! - c.inStart!), ''], [tx('世界时'), utc(time), '']]
  }

  function chaseView(): ReactNode {
    const time = chaseTime(ui.run), run = runAt(ECLIPSES['2027'], time), words = chase[chasePart(run?.lon ?? (ui.run < .5 ? -40 : 80))]
    return (
      <>
        <WorldTitle kicker={tx('2027 年 8 月 2 日')} title={tx(words.title)} text={tx(words.text)}>
          <Facts items={run ? [[tx('影子的速度'), run.speed < 9.95 ? run.speed.toFixed(1) : Math.round(run.speed), tx('公里/秒')], [tx('影子宽'), Math.round(run.width), tx('公里')], [tx('正中间黑'), clock(run.lasts * SECOND), '']] : []} />
        </WorldTitle>
        <Transport label={tx('影子走到哪里')} value={ui.run} playing={ui.playing} onPlay={toggle('run')} playLabel={playLabel} onChange={slide('run')} start={tx('大西洋')} end={tx('印度洋')} readout={utc(time).slice(0, 5)} note={tx('世界时 · 云是以前拍的，不是当天的天气')} />
      </>
    )
  }

  function tiltFacts(): Fact[] {
    if (ui.step === 'far') { if (ui.stretch < .9) return []; const m = widest(); return [[tx('地球到月亮'), distance(m.moon.length() * KM_PER_UNIT), ''], [tx('影子偏开'), distance(Math.abs(m.miss) * KM_PER_UNIT), ''], [tx('月亮的路斜了'), '5.1', '°']] }
    // Counted against the whole year, or the first full Moon of 2028, which happens to touch the shadow, would read as "every time".
    const all = yearOf(ui.step, ui.step === 'flat' ? 0 : 1), list = all.filter(m => m.time <= yearTime(ui.step, ui.year)), of = (n: number) => english ? `/ ${n}` : `/ ${n} ${tx('次')}`
    return [[tx(ui.step === 'full' ? '满月' : '新月'), list.length, of(all.length)], [tx(ui.step === 'full' ? '月食' : '日食'), list.filter(touches).length, of(all.filter(touches).length)]]
  }

  function moonView(): ReactNode {
    const time = lunarStory.timeAt(ui.lunar), { total, partial } = lunar2028, shade = moonShade(time), dark = ui.from === 'moon' ? shade.hidden >= 1 : time >= total[0] && time <= total[1], part: MoonPart = dark ? 'dark' : time < lunar2028.most ? 'before' : 'after', words = (ui.from === 'moon' ? onMoon : fromEarth)[part]
    return (
      <>
        <WorldTitle kicker={tx('2028 年跨年夜 · 中国看得到')} title={tx(words.title)} text={tx(words.text)}>
          <Facts items={[ui.from === 'moon' ? [tx('太阳被挡住'), percent(shade.hidden), '%'] : [tx('月亮进了影子'), percent(shade.dark), '%'], [tx('整个变红'), '71', tx('分钟')], [tx('全程'), clock(partial[1] - partial[0], true), '']]} />
        </WorldTitle>
        <Transport label={tx('月食走到哪里')} value={ui.lunar} playing={ui.playing} onPlay={toggle('lunar')} playLabel={playLabel} onChange={slide('lunar')} readout={lunarClock(time)} note={tx(ui.from === 'moon' ? '红圈画粗了些，灯光调亮了，小坑是添上去的' : '圆圈是地球影子的边')} />
      </>
    )
  }

  function placeName(): string {
    const { place } = ui
    if (place.id !== 'custom') return tx(place.name)
    const lat = `${Math.abs(place.lat).toFixed(1)}°`, lon = `${Math.abs(place.lon).toFixed(1)}°`
    return english ? `${lat} ${place.lat < 0 ? 'S' : 'N'}, ${lon} ${place.lon < 0 ? 'W' : 'E'}` : `${tx(place.lat < 0 ? '南纬' : '北纬')} ${lat} ${tx(place.lon < 0 ? '西经' : '东经')} ${lon}`
  }
  function playView(): ReactNode {
    const e = ECLIPSES[ui.eclipse], { place } = ui, story = storyFor(ui.eclipse, place.lat, place.lon), c = contactsAt(e, place.lat, place.lon), time = story ? story.timeAt(ui.play) : e.t0, v = viewFrom(shadowAt(e, time), place.lat, place.lon)
    const up = c && c.best.altitude > -.3, ring = e.kind === 'annular', full = c?.inStart != null && c.inEnd != null
    const title = !c || !up ? tx('这里看不到') : full ? say(ring ? '金环 {t}' : '天黑 {t}', { t: clock(c.inEnd! - c.inStart!) }) : say('最多盖住 {n}%', { n: percent(c.best.covered) })
    const text = !c ? tx('月亮的影子碰不到这里。点一下地球上的橙色带子，就站到影子正中间。') : !up ? tx('日食最深的时候，这里太阳在地平线下面。') : full ? tx(ring ? '月亮这次离得远，看起来比太阳小，盖不严，留下一圈金环。' : '影子最黑的那一块会从这里扫过。拖动时间，看天怎么黑下来。') : tx('这里在影子边上。只要还露出一点太阳，天就不会全黑，日冕也看不见。')
    return (
      <>
        <WorldTitle title={title} text={text}>
          <div className="ecl-picks">
            <label><span>{tx('哪一次')}</span><select value={ui.eclipse} onChange={event => choose(event.currentTarget.value as State['eclipse'])}>{ECLIPSE_LIST.map(item => <option key={item.id} value={item.id}>{tx(item.name)}</option>)}</select></label>
            <label><span>{tx('在哪里看')}</span><select value={place.id} onChange={event => { const next = PLACES[ui.eclipse].find(p => p.id === event.currentTarget.value); if (next) settle(next) }}>{PLACES[ui.eclipse].map(p => <option key={p.id} value={p.id}>{tx(p.name)}</option>)}{place.id === 'custom' && <option value="custom">{placeName()}</option>}</select></label>
          </div>
          <Facts items={c && up ? [[tx('此刻盖住'), percent(v.covered), '%'], [tx('太阳高度'), Math.round(v.altitude), '°']] : []} />
        </WorldTitle>
        {c && up && <Transport label={tx('日食走到哪里')} value={ui.play} playing={ui.playing} onPlay={toggle('play')} playLabel={playLabel} onChange={slide('play')} readout={utc(time)} note={tx('世界时 · 没全黑时别直接看太阳')} />}
      </>
    )
  }

  function distance(km: number) { return english ? `${(Math.round(km / 1000) * 1000).toLocaleString('en-US')} km` : `${(km / 10_000).toFixed(1)} ${tx('万公里')}` }
  function monthText(time: number) { const d = new Date(time); return english ? d.toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' }) : `${d.getUTCFullYear()} ${tx('年')} ${d.getUTCMonth() + 1} ${tx('月')}` }
  function lunarClock(time: number) { return english ? `${utc(time).slice(0, 5)} UTC` : `${tx('北京')} ${utc(time + 8 * 3600 * SECOND).slice(0, 5)}` }
  function clock(ms: number, hours = false) {
    const s = Math.max(0, Math.round(ms / SECOND)), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60
    if (hours || h) return english ? `${h} h ${m} min` : `${h} ${tx('小时')} ${m} ${tx('分')}`
    return english ? (m ? `${m} min ${s % 60} s` : `${s} s`) : m ? `${m} ${tx('分')} ${s % 60} ${tx('秒')}` : `${s} ${tx('秒')}`
  }
}

type Fact = [string, string | number, string]
function Facts({ items }: { items: Fact[] }) {
  if (!items.length) return null
  return <dl className="ecl-facts">{items.map(([name, value, unit]) => <div key={name}><dt>{name}</dt><dd>{value}{unit && <small className={/[%°]/.test(unit) ? 'is-tight' : undefined}>{unit}</small>}</dd></div>)}</dl>
}
const utc = (time: number) => new Date(time).toISOString().slice(11, 19)
/** Never round up to 100: the last sliver is what keeps the day bright. */
const percent = (share: number) => share >= 1 ? '100' : share > .99 ? (Math.floor(share * 1000) / 10).toFixed(1) : String(Math.round(share * 100))
