import { Fragment, useCallback, useEffect, useRef, useState } from 'react'
import { ArrowClockwise, ClockCounterClockwise, GlobeHemisphereEast, HouseLine, Pause, Play, Question, Snowflake, Sun, Timer } from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useArrivedFromShare, useIncomingShareState, useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import { Action, Card, Hint, ModeBar, Slider, Tabs, Tool, Tools, WorldStage, WorldTitle } from '~/components/experiences/world-kit'
import { useI18n } from '~/i18n'
import { useExperienceI18n } from '~/i18n/experience'
import { readNumber, readOption } from '~/lib/share-state'
import { useWorldReducedMotion, worldPrefersReducedMotion } from '~/lib/world-motion'
import groundUrl from './art/ground.webp?url&no-inline'
import platesUrl from './art/plates.webp?url&no-inline'
import turnsUrl from './art/turns.bin?url'
import { AGES, along, beltOf, clamp, clockText, groundOf, oldest, seaDrop, SIGHTS, SPANS, STOPS, underIce, warmth, type Moment, type Span } from './model'
import { CITIES, CITY_IDS, SHOWN, type CityId } from './places'
import { ahead, FIRST, Theatre, type Live, type News } from './theatre'
import { AGO, BELT, GROUND, NAMES, notes, SPAN_NAMES, storyAt } from './words'
import './styles/deep-time.css'

const FILES = '/assets/deep-time/v1/'
const URLS = { turns: turnsUrl, plates: platesUrl, ground: groundUrl, eras: `${FILES}era/`, fine: `${FILES}today-2k.webp`, finer: `${FILES}today-4k.webp`, day: `${FILES}day.webp`, night: '/assets/tides/earth-night-black-marble.webp', clouds: '/assets/earth-spin-orbit/clouds-nasa-2k.webp', moon: '/assets/solar-system/moon-lroc-2k.webp' }
const ICONS = { day: Sun, hours: GlobeHemisphereEast, minute: Snowflake, second: Timer } as const
/** The rulers are drawn in ten thousand steps. */
const STEPS = 10000

export function DeepTime({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n(), english = useI18n().locale === 'en', incoming = useIncomingShareState(), arrived = useArrivedFromShare(), calm = useWorldReducedMotion(), first = english ? 'newyork' : 'chengdu'
  const live = useRef<Live>(null as unknown as Live), start = useRef<CityId>(first)
  if (!live.current) {
    const city = readOption(incoming, 'home', CITY_IDS, first), at = city === 'none' ? { lat: readNumber(incoming, 'lat', CITIES[first].lat, { min: -90, max: 90 }), lon: readNumber(incoming, 'lon', CITIES[first].lon, { min: -180, max: 180 }) } : CITIES[city]
    const span = readOption(incoming, 'span', SPANS, 'hours'), age = readNumber(incoming, 'age', -1, { min: -1, max: oldest('day') }); start.current = city
    live.current = { span, age: age < 0 ? 0 : clamp(age, 0, oldest(span)), playing: false, opening: age < 0 && !arrived, lat: at.lat, lon: at.lon, turn: ahead(), calm: worldPrefersReducedMotion() }
  }
  const [ui, show] = useState<Live>(() => ({ ...live.current })), [city, setCity] = useState<CityId>(start.current), [picking, setPicking] = useState(false), [news, tell] = useState<News | null>(null), [sheet, setSheet] = useState(-1), [broken, setBroken] = useState(false), [settled, setSettled] = useState(false), [gone, setGone] = useState(false)
  const change = useCallback((patch: Partial<Live>) => { Object.assign(live.current, patch); show({ ...live.current }) }, [])
  useEffect(() => { live.current.calm = calm }, [calm])
  useShareableState({ state: { home: city, ...(city === 'none' ? { lat: Math.round(ui.lat * 10) / 10, lon: Math.round(ui.lon * 10) / 10 } : {}), ...(ui.opening ? {} : { span: ui.span, age: Number(ui.age.toPrecision(4)) }) } })

  const host = useRef<HTMLDivElement>(null), theatre = useRef<Theatre | null>(null), home = useRef<HTMLSpanElement>(null), equator = useRef<HTMLSpanElement>(null)
  useShareCapture(useCallback(() => theatre.current?.snapshot() ?? null, []))
  const told = useRef(0), away = useRef(false)
  const tick = useCallback((delta: number, now: News) => { told.current += delta; if (told.current < 0.11) return; told.current = 0; tell(old => (old && old.metres === now.metres && old.warmer === now.warmer && Math.abs(old.age - now.age) < 1e-7 && old.lat === now.lat ? old : { ...now, metres: now.metres ?? (old && Math.abs(old.age - now.age) < 3 ? old.metres : null) })) }, [])
  useEffect(() => {
    let t: Theatre
    try { t = theatre.current = new Theatre(host.current!, live.current, URLS) } catch (error) { console.error(error); setBroken(true); return }
    t.onTick = tick; t.onMove = change; t.onReady = () => {
      setSettled(true); const seen = live.current.opening ? undefined : (Object.keys(SIGHTS) as (keyof typeof SIGHTS)[]).find(id => AGES[id] === live.current.age) // a link to a moment that happened far from home
      if (seen) { away.current = true; change({ turn: t.toward(SIGHTS[seen], AGES[seen]) }) }
    }
    t.onPick = place => { setGone(!place); if (!place) return; setCity('none'); change({ ...place, turn: { ...live.current.turn, yaw: 0, pitch: 0 } }) }
    t.onTags = tags => { for (const [node, at] of [[home.current, tags.home], [equator.current, tags.line]] as const) if (node) { node.style.visibility = at ? 'visible' : 'hidden'; if (at) node.style.transform = `translate(${at[0].toFixed(1)}px, ${at[1].toFixed(1)}px)` } }
    return () => { t.dispose(); theatre.current = null }
  }, [tick, change])
  useEffect(() => { if (!gone) return; const k = setTimeout(() => setGone(false), 3200); return () => clearTimeout(k) }, [gone])

  const enter = (span: Span, age = live.current.opening ? oldest(span) : Math.min(live.current.age, oldest(span)), playing = false) => { setSheet(-1); setPicking(false); change({ span, age, playing, opening: false }) }
  const go = (moment: Moment) => { const sight = moment in SIGHTS ? SIGHTS[moment as keyof typeof SIGHTS] : null, turn = sight ? theatre.current?.toward(sight, AGES[moment]) : away.current ? ahead() : undefined; away.current = !!sight; change({ age: AGES[moment], playing: false, ...(turn ? { turn } : {}) }) }
  const settle = (id: Exclude<CityId, 'none'>) => { setCity(id); change({ lat: CITIES[id].lat, lon: CITIES[id].lon, turn: { ...live.current.turn, yaw: 0, pitch: 0 } }) }
  const name = city === 'none' ? tx('你家') : tx(CITIES[city].name), words = storyAt(ui.age), number = (v: number, digits = 0) => v.toLocaleString(english ? 'en-US' : 'zh-CN', { maximumFractionDigits: digits })

  /** 4.8 亿年前, 480 million years ago. */
  const ago = (age: number) => {
    if (age < 0.00005) return tx('今天')
    const [v, unit] = english ? (age >= 1000 ? [age / 1000, AGO.billion] : age >= 1 ? [age, AGO.million] : [age * 1e6, AGO.year]) : age >= 100 ? [age / 100, AGO.yi] : age >= 0.01 ? [age * 100, AGO.wan] : [age * 1e6, AGO.year]
    const near = unit === AGO.year ? Number(v.toPrecision(2)) : v >= 1000 ? Math.round(v / 10) * 10 : v; return tx(unit).replace('{n}', number(near, near >= 100 ? 0 : near >= 10 ? 1 : 2))
  }
  /** One plain sentence about the home at the age on show. */
  const where = () => {
    const n = news; if (!n) return ''; if (n.age > 4000) return tx('今天的陆地，一块都还没有'); if (n.age > 2500) return tx('这块地多半还没长出来'); if (n.age > 545) return tx('太久了，说不准在哪')
    if (n.since < 1000 && n.since < n.age) return tx('这块地还没长出来')
    const lat = tx(n.age > 400 ? (n.lat >= 0 ? '大约北纬 {n}°' : '大约南纬 {n}°') : n.lat >= 0 ? '北纬 {n}°' : '南纬 {n}°').replace('{n}', Math.abs(n.lat).toFixed(0)), belt = tx(BELT[beltOf(n.lat)]); if (n.metres === null) return `${belt} · ${lat}`
    if (underIce(ui.lat, ui.lon, n.age)) return `${tx('压在几百米厚的冰底下')} · ${lat}`
    const ground = groundOf(n.metres, n.warmest), warm = n.age < 0.0002 || (n.age > 0.13 && n.age < 3.2) ? null : seaDrop(n.age) > 25 ? -6 : n.warmer; return tx('{belt}，{ground}').replace('{belt}', belt).replace('{ground}', tx(GROUND[ground])) + ` · ${lat}${warm === null ? '' : ` · ${tx(warmth(warm))}`}`
  }

  return (
    <WorldStage id="deep-time" label={tx('四亿多年前，你家在哪？')} controls={controls} shade="none">
      <div ref={host} className="dt-stage" data-opening={ui.opening || undefined} data-ready={settled || undefined} />
      <span ref={equator} className="dt-tag is-line" data-experience-overlay="true" aria-hidden="true" style={{ visibility: 'hidden' }}><b>{tx('赤道')}</b></span>
      <span ref={home} className="dt-tag" data-experience-overlay="true" aria-hidden="true" style={{ visibility: 'hidden' }}><b>{name}</b></span>
      {broken && <p className="dt-broken" role="status">{tx('这台设备画不出三维画面，换一个新一点的浏览器试试。')}</p>}
      {gone && <p className="dt-note is-now" role="status" data-experience-overlay="true">{tx('那块地后来沉下去了，今天已经找不到')}</p>}
      {ui.opening ? opening() : told_()}
      {picking && !ui.opening && <Tabs label={tx('选一个家')} value={city} onChange={id => settle(id as Exclude<CityId, 'none'>)} tabs={SHOWN[english ? 'en' : 'zh'].map(id => ({ id: id as CityId, label: tx(CITIES[id].name) }))} />}
      {!ui.opening && ruler()}
      {sheet >= 0 && page()}
      <ModeBar label={tx('把哪一段放大')} value={ui.opening ? (null as unknown as Span) : ui.span} onChange={span => enter(span)} modes={SPANS.map(id => ({ id, label: tx(SPAN_NAMES[id]), icon: ICONS[id] }))} />
      <Hint>{tx('拖动转地球 · 点哪里，哪里就是家')}</Hint>
      <Tools><Tool icon={ArrowClockwise} label={tx('回到家的上空')} onClick={() => change({ turn: ahead() })} /></Tools>
    </WorldStage>
  )

  function opening() {
    return (
      <>
        <WorldTitle opening kicker={news && news.age > 4 ? `${ago(Math.round(news.age / 10) * 10)}` : tx('今天')} title={tx('四亿多年前，你家在哪？')} text={tx('大陆一直在漂。那个亮点是{name}，跟着它，回到恐龙还没出现的时候。').replace('{name}', name)}>
          <Action primary icon={ClockCounterClockwise} onClick={() => enter('hours', FIRST, false)}>{tx('去那时候看看')}</Action>
          <Action icon={Sun} onClick={() => enter('day', AGES.magma, false)}>{tx('把 46 亿年当成一天')}</Action>
        </WorldTitle>
      </>
    )
  }
  function told_() {
    return (
      <WorldTitle title={tx(words.title)} text={tx(words.text)}>
        <p className="dt-home"><i /><span><b>{name}</b>{where()}</span></p>
        <Action icon={HouseLine} onClick={() => setPicking(v => !v)}>{tx(picking ? '就这里' : '换个家')}</Action>
        <Action icon={Question} onClick={() => setSheet(0)}>{tx('怎么知道的')}</Action>
      </WorldTitle>
    )
  }
  function ruler() {
    const long = oldest(ui.span), clock = clockText(ui.age, ui.span), at = along(ui.span, ui.age), stops = STOPS[ui.span], next = ui.span === 'day' ? 1 - oldest('hours') / long : ui.span === 'hours' ? 1 - oldest('minute') / long : ui.span === 'minute' ? 1 - oldest('second') / long : 1
    return (
      <div className="wk-transport dt-ruler" data-experience-overlay="true" data-span={ui.span}>
        {ui.age > 545 && <p>{tx('大陆的样子是示意，那么久以前没人说得准')}</p>}
        <div className="wk-glass">
          <button type="button" className="wk-round" aria-label={tx(ui.playing ? '停下' : '播放')} title={tx(ui.playing ? '停下' : '播放')} onClick={() => change(ui.playing ? { playing: false } : { playing: true, ...(ui.age <= long * 1e-4 ? { age: long } : {}) })}>{ui.playing ? <Pause aria-hidden="true" weight="fill" /> : <Play aria-hidden="true" weight="fill" />}</button>
          <div className="dt-clock"><time>{clock}</time><span>{ago(ui.age)}</span></div>
          <div className="dt-track">
            <Slider label={tx('时间')} value={Math.round(at * STEPS)} min={0} max={STEPS} step={1} readout={`${clock}，${ago(ui.age)}`} onChange={v => change({ age: Math.max(0, (1 - v / STEPS) * long), playing: false })} />
            {next < 1 && <i className="dt-next" style={{ left: `calc(7px + (100% - 14px) * ${Math.min(next, 0.994)})` }} />}
            {stops.map((id, k) => { const left = `calc(7px + (100% - 14px) * ${along(ui.span, AGES[id])})`; return <Fragment key={id}><i className="dt-tick" style={{ left }} /><button type="button" className="dt-stop" data-id={id} data-end={k === stops.length - 1 || undefined} data-low={k % 2 === 1 || undefined} aria-pressed={Math.abs(ui.age - AGES[id]) < long * 0.012} style={{ left }} onClick={() => go(id)}>{tx(NAMES[id])}</button></Fragment> })}
          </div>
        </div>
      </div>
    )
  }
  function page() {
    const note = notes[sheet], turn = (by: number) => setSheet((sheet + by + notes.length) % notes.length)
    return (
      <Card kicker={`${sheet + 1} / ${notes.length}`} title={tx(note.title)} onClose={() => setSheet(-1)} closeLabel={tx('关闭')} onPrevious={() => turn(-1)} onNext={() => turn(1)} previousLabel={tx('上一个')} nextLabel={tx('下一个')}>
        <p>{tx(note.text)}</p><a href={note.url} target="_blank" rel="noreferrer">{tx(note.source)}</a>
      </Card>
    )
  }
}
