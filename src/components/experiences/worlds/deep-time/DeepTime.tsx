import { Fragment, useCallback, useEffect, useRef, useState } from 'react'
import { ArrowClockwise, ArrowLeft, ClockCounterClockwise, HouseLine, Pause, Play, Question, Sun } from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useArrivedFromShare, useIncomingShareState, useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import { useAudioTransport, Action, Card, Hint, Slider, StepBar, Tabs, Tool, Tools, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { useI18n } from '~/i18n'
import { useExperienceI18n } from '~/i18n/experience'
import { readNumber, readOption } from '~/lib/share-state'
import { useWorldReducedMotion, worldPrefersReducedMotion } from '~/lib/world-motion'
import groundUrl from './art/ground.webp?url&no-inline'
import platesUrl from './art/plates.webp?url&no-inline'
import turnsUrl from './art/turns.bin?url'
import { AGE, AGES, along, beltOf, clamp, clockText, groundOf, hereOf, oldest, SIGHTS, spanOf, spread, STOPS, UNSURE, type Ground, type Here, type Moment } from './model'
import { CITIES, CITY_IDS, rangeOf, SHOWN, twinOf, type CityId } from './places'
import { ahead, Theatre, type Live, type News } from './theatre'
import { AGO, BELT, GROUND, HERE, NAMES, notes, storyAt } from './words'
import './styles/deep-time.css'

const FILES = '/assets/deep-time/v1/'
const URLS = { turns: turnsUrl, plates: platesUrl, ground: groundUrl, eras: `${FILES}era/`, fine: `${FILES}today-2k.webp`, finer: `${FILES}today-4k.webp`, day: `${FILES}day.webp`, night: '/assets/tides/earth-night-black-marble.webp', moon: '/assets/solar-system/moon-lroc-2k.webp' }
/** The day is drawn in ten thousand steps; the drift in steps of a million years. */
const FINE = 10000
const BACK = oldest('drift')

type Chapter = 'home' | 'back' | 'day'
type StepId = 'open' | 'pick' | 'india' | 'atlantic' | 'pangaea' | 'sea' | 'day'
/** Which step an age belongs to: a hand on the time bar walks through them too. */
const stepAt = (age: number): StepId => (age < 0.00001 ? 'pick' : age < 100 ? 'india' : age < 200 ? 'atlantic' : age < 330 ? 'pangaea' : 'sea')

/** Holds a line of words until it has stayed the same for a moment, so that a fast hand does not make them flicker. */
function useSteady(words: string, wait: number) {
  const [held, hold] = useState(words)
  useEffect(() => { if (words === held) return; const k = setTimeout(() => hold(words), wait); return () => clearTimeout(k) }, [words, held, wait])
  return held
}

export function DeepTime({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n(), english = useI18n().locale === 'en', incoming = useIncomingShareState(), arrived = useArrivedFromShare(), calm = useWorldReducedMotion(), first = english ? 'newyork' : 'chengdu'
  const live = useRef<Live>(null as unknown as Live), start = useRef<CityId>(first)
  if (!live.current) {
    const city = readOption(incoming, 'home', CITY_IDS, first), at = city === 'none' ? { lat: readNumber(incoming, 'lat', CITIES[first].lat, { min: -90, max: 90 }), lon: readNumber(incoming, 'lon', CITIES[first].lon, { min: -180, max: 180 }) } : CITIES[city]
    const span = readOption(incoming, 'span', ['drift', 'day'] as const, 'drift'), age = readNumber(incoming, 'age', -1, { min: -1, max: AGE }); start.current = city
    live.current = { span: age < 0 ? 'drift' : span, age: age < 0 ? 0 : clamp(age, 0, oldest(span)), playing: false, opening: age < 0 && !arrived, lat: at.lat, lon: at.lon, turn: ahead(), calm: worldPrefersReducedMotion() }
  }
  const [ui, show] = useState<Live>(() => ({ ...live.current })), [city, setCity] = useState<CityId>(start.current), [picking, setPicking] = useState(false), [chosen, setChosen] = useState(false), [news, tell] = useState<News | null>(null), [sheet, setSheet] = useState(-1), [broken, setBroken] = useState(false), [settled, setSettled] = useState(false), [gone, setGone] = useState(false)
  const syncAudio = useAudioTransport(ui.playing, ui.span)
  const change = useCallback((patch: Partial<Live>) => { Object.assign(live.current, patch); show({ ...live.current }) }, [])
  useEffect(() => { live.current.calm = calm }, [calm])
  useShareableState({ state: { home: city, ...(city === 'none' ? { lat: Math.round(ui.lat * 10) / 10, lon: Math.round(ui.lon * 10) / 10 } : {}), ...(ui.opening ? {} : { ...(ui.span === 'day' ? { span: 'day' } : {}), age: Number(ui.age.toPrecision(4)) }) } })

  const host = useRef<HTMLDivElement>(null), theatre = useRef<Theatre | null>(null), home = useRef<HTMLSpanElement>(null), equator = useRef<HTMLSpanElement>(null), now = useRef<HTMLSpanElement>(null)
  useShareCapture(useCallback(() => theatre.current?.snapshot() ?? null, []))
  const told = useRef(0), away = useRef(false)
  const tick = useCallback((delta: number, fresh: News) => { told.current += delta; if (told.current < 0.05) return; told.current = 0; tell(old => (old && old.metres === fresh.metres && Math.abs(old.age - fresh.age) < 1e-7 && old.lat === fresh.lat ? old : { ...fresh, metres: fresh.metres ?? (old && Math.abs(old.age - fresh.age) < 8 ? old.metres : null), readAt: fresh.metres === null ? old?.readAt : fresh.age })) }, [])
  useEffect(() => {
    let t: Theatre
    try { t = theatre.current = new Theatre(host.current!, live.current, URLS) } catch (error) { console.error(error); setBroken(true); return }
    t.onTick = tick; t.onMove = change; t.onReady = () => {
      setSettled(true); const seen = live.current.opening || live.current.span === 'day' ? undefined : (Object.keys(SIGHTS) as Moment[]).find(id => AGES[id] === live.current.age) // a link to a moment that happened far from home
      if (seen) { away.current = true; change({ turn: t.toward(SIGHTS[seen]!, AGES[seen]) }) }
    }
    t.onPick = place => { setGone(!place); if (!place) return; setCity('none'); setChosen(true); change({ ...place, turn: ahead() }) }
    t.onTags = tags => { for (const [node, at] of [[home.current, tags.home], [now.current, tags.today], [equator.current, tags.line]] as const) if (node) { node.style.visibility = at ? 'visible' : 'hidden'; if (at) node.style.transform = `translate(${at[0].toFixed(1)}px, ${at[1].toFixed(1)}px)` }
      if (now.current && tags.today && tags.home) { // never up among the buttons, nor under the name of the home
        const above = tags.today[1] < tags.home[1] && tags.today[1] > (t.narrow ? 300 : 90); now.current.toggleAttribute('data-above', above)
        if (Math.abs(tags.today[0] - tags.home[0]) < 68 && Math.abs(tags.today[1] + (above ? -20 : 20) - tags.home[1] + 31) < 24) now.current.style.visibility = 'hidden'
      } }
    return () => { t.dispose(); theatre.current = null }
  }, [tick, change])
  useEffect(() => { if (!gone) return; const k = setTimeout(() => setGone(false), 3200); return () => clearTimeout(k) }, [gone])

  /** Drifts to a moment. When it happened elsewhere, the globe turns until both can be seen. */
  const go = (moment: Moment) => {
    const t = theatre.current, sight = SIGHTS[moment], age = AGES[moment]; away.current = !!sight; setSheet(-1); setPicking(false)
    change({ span: 'drift', opening: false, playing: false, age, turn: sight && t ? t.toward(sight, age) : ahead() }); t?.travel(age)
  }
  const pull = (age: number) => { change({ age, playing: false, ...(away.current ? { turn: ahead() } : {}) }); away.current = false }
  const settle = (id: Exclude<CityId, 'none'>) => { setCity(id); setChosen(true); away.current = false; change({ lat: CITIES[id].lat, lon: CITIES[id].lon, turn: ahead() }) }
  const wholeDay = () => { away.current = false; setSheet(-1); setPicking(false); change({ span: 'day', opening: false, playing: true, age: AGE - 1, turn: ahead() }) }

  const name = city === 'none' ? tx('你家') : tx(CITIES[city].name), riding = theatre.current?.travelling ?? false, age = news && (riding || ui.opening || ui.playing) ? news.age : ui.age, number = (v: number, digits = 0) => v.toLocaleString(english ? 'en-US' : 'zh-CN', { maximumFractionDigits: digits })
  const here: StepId = ui.opening ? 'open' : ui.span === 'day' ? 'day' : stepAt(ui.age)

  /** 4.8 亿年前, 480 million years ago. */
  const ago = (at: number) => {
    if (at < 0.00005) return tx('今天')
    const [v, unit] = english ? (at >= 1000 ? [at / 1000, AGO.billion] : at >= 1 ? [at, AGO.million] : [at * 1e6, AGO.year]) : at >= 100 ? [at / 100, AGO.yi] : at >= 0.01 ? [at * 100, AGO.wan] : [at * 1e6, AGO.year]
    const near = unit === AGO.year ? Number(v.toPrecision(2)) : v >= 1000 ? Math.round(v / 10) * 10 : v; return tx(unit).replace('{n}', number(near, near >= 100 ? 0 : near >= 10 ? 1 : 2))
  }
  /** One plain sentence about the home at the age on show. */
  const formed = !news || news.since >= 1000 || news.since >= news.age, range = news ? rangeOf(city, news.lat, news.age) : ([0, 0] as [number, number])
  const lastGround = useRef<Ground>('land'), lastHere = useRef<Here>('mild'), known = news?.readAt !== undefined && Math.abs(news.readAt - news.age) < 8 // the picture of a far-off age may still be on its way
  if (news && news.metres !== null) { lastGround.current = groundOf(news.metres, news.warmest); lastHere.current = hereOf(lastGround.current, news.age, news.warmest, news.mean, news.rain) }
  const unsure = range[1] - range[0] > UNSURE, parallel = (lat: number) => tx(lat >= 0 ? '北纬 {n}°' : '南纬 {n}°').replace('{n}', Math.abs(lat).toFixed(0))
  const sentence = () => {
    if (!news || news.age < 3.2) return tx(storyAt(age).title)
    if (!formed) return tx('{name}脚下这块地，还没长出来').replace('{name}', name)
    const belt = beltOf(news.lat, ...range), sure = !unsure || belt === 'either'
    if (!known) return tx(sure ? '{name}{belt}' : '{name}大概{belt}').replace('{name}', name).replace('{belt}', tx(BELT[belt]))
    return tx(unsure && belt !== 'either' ? '{name}大概{belt}，{ground}' : '{name}{belt}，{ground}').replace('{name}', name).replace('{belt}', tx(BELT[belt])).replace('{ground}', tx(GROUND[lastGround.current]))
  }
  const title = useSteady(sentence(), 160), world = tx(storyAt(age).text), text = useSteady(news && news.age > 12 && news.age <= 541 && formed && known && here !== 'day' ? `${tx(HERE[lastHere.current])}${english ? ' ' : ''}${world}` : world, 160), twin = useSteady(news ? tx(twinOf(news.lat, city === 'none' ? '' : CITIES[city].name)) : '', 160), gap = spread(...range)

  const steps: Step<Chapter>[] = [
    { id: 'open', chapter: 'home', title: tx('四亿多年前，你家在哪？'), enter: () => { away.current = false; setSheet(-1); setPicking(false); change({ span: 'drift', opening: true, playing: false, age: 0, turn: ahead() }) } },
    { id: 'pick', chapter: 'home', title: tx('点一下你家'), enter: () => go('today') },
    ...(['india', 'atlantic', 'pangaea', 'sea'] as const).map(id => ({ id, chapter: 'back' as const, title: tx(NAMES[id]), enter: () => go(id), seconds: 11 })),
    { id: 'day', chapter: 'day', title: tx('把 46 亿年当成一天'), enter: wholeDay, seconds: 52 },
  ]
  const chapters = [{ id: 'home', label: tx('你家'), icon: HouseLine }, { id: 'back', label: tx('往回拉'), icon: ClockCounterClockwise }, { id: 'day', label: tx('当成一天'), icon: Sun }] as const

  return (
    <WorldStage id="deep-time" label={tx('四亿多年前，你家在哪？')} controls={controls} shade="none">
      <div ref={host} className="dt-stage" data-opening={ui.opening || undefined} data-day={here === 'day' || undefined} data-ready={settled || undefined} />
      <span ref={equator} className="dt-tag is-line" data-experience-overlay="true" aria-hidden="true" style={{ visibility: 'hidden' }}><b>{tx('赤道')}</b></span>
      <span ref={now} className="dt-tag is-now" data-experience-overlay="true" aria-hidden="true" style={{ visibility: 'hidden' }}><b>{tx('今天在这里')}</b></span>
      <span ref={home} className="dt-tag" data-experience-overlay="true" aria-hidden="true" style={{ visibility: 'hidden' }}><b>{name}</b></span>
      {broken && <p className="dt-broken" role="status">{tx('这台设备画不出三维画面，换一个新一点的浏览器试试。')}</p>}
      {gone && <p className="dt-note" role="status" data-experience-overlay="true">{tx('那块地后来沉下去了，今天已经找不到')}</p>}
      {here === 'open' ? opening() : here === 'pick' ? asking() : here === 'day' ? clock() : drifting()}
      {(here === 'pick' || (picking && ui.span === 'drift' && !ui.opening)) && <Tabs label={tx('选一个家')} value={city} onChange={id => settle(id as Exclude<CityId, 'none'>)} tabs={SHOWN[english ? 'en' : 'zh'].map(id => ({ id: id as CityId, label: tx(CITIES[id].name) }))} />}
      {!ui.opening && (ui.span === 'day' ? dayRuler() : driftRuler())}
      {sheet >= 0 && page()}
      <StepBar world="deep-time" label={tx('选择看哪里')} chapters={chapters} steps={steps} now={here} />
      <Hint>{tx('拖动转地球 · 点哪里，哪里就是家')}</Hint>
      <Tools><Tool icon={ArrowClockwise} label={tx('回到家的上空')} onClick={() => { away.current = false; change({ turn: ahead() }) }} /></Tools>
    </WorldStage>
  )

  function opening() {
    return <WorldTitle key="open" opening kicker={news && news.age > 4 ? ago(Math.round(news.age / 10) * 10) : tx('今天')} title={tx('四亿多年前，你家在哪？')} text={tx('大陆一直在漂。那个亮点是{name}，金线是它走过的路。').replace('{name}', name)} />
  }
  function asking() {
    return <WorldTitle key="pick" className="dt-words" kicker={tx('今天')} title={tx(chosen ? '现在，把时间往左拉' : '点一下你家')} text={tx(chosen ? '按住下面的圆点，慢慢往回拉。盯着亮点，看它漂到哪里去。' : '在地球上点，点哪里，哪里就是家。看不到就转一转。')} />
  }
  function drifting() {
    return (
      <WorldTitle key="drift" className="dt-words is-drift" kicker={ago(age)} title={title} text={text}>
        {news && news.age > 12 && formed && <p className="dt-home">{unsure && city !== 'none' ? <span>{tx('几套模型说法不一：从{a}到{b}，差 {km} 公里。').replace('{a}', parallel(range[0])).replace('{b}', parallel(range[1])).replace('{km}', number(gap))}</span>
          : <><span>{tx('纬度和今天的{place}差不多。').replace('{place}', twin)}</span>{gap >= 100 && <span>{tx(city === 'none' ? '换一套模型算，南北可能差 {km} 公里。' : '换一套模型算，南北能差 {km} 公里。').replace('{km}', number(gap))}</span>}</>}</p>}
        <Action icon={HouseLine} onClick={() => setPicking(v => !v)}>{tx(picking ? '就这里' : '换个家')}</Action>
        <Action icon={Question} onClick={() => setSheet(0)}>{tx('怎么知道的')}</Action>
      </WorldTitle>
    )
  }
  function clock() {
    return (
      <WorldTitle key="day" className="dt-words" kicker={tx('把 46 亿年当成一天')} title={tx(storyAt(age).title)} text={text}>
        <Action icon={Question} onClick={() => setSheet(3)}>{tx('那时一天真有 24 小时吗？')}</Action>
      </WorldTitle>
    )
  }
  /** The one thing to move: from today, at the right end, back. */
  function driftRuler() {
    const at = riding ? age : ui.age
    return (
      <div className="wk-transport dt-ruler" data-experience-overlay="true" data-still={here === 'pick' || undefined}>
        {here !== 'pick' && <p className="dt-key"><span>{tx('你家走过的路')}</span><span>{tx('今天的海岸')}</span></p>}
        <div className="dt-track">
          <Slider label={tx('多少年前')} value={Math.round(BACK - at)} min={0} max={BACK} step={1} readout={ago(at)} onChange={v => pull(BACK - v)} />
          {here === 'pick' && <span className="dt-pull" aria-hidden="true"><ArrowLeft weight="bold" />{tx('往左拉')}</span>}
          {STOPS.drift.map(id => { const left = `calc(11px + (100% - 22px) * ${along('drift', AGES[id])})`; return <Fragment key={id}><i className="dt-tick" style={{ left }} /><button type="button" className="dt-stop" data-id={id} aria-pressed={Math.abs(ui.age - AGES[id]) < 6} style={{ left }} onClick={() => go(id)}>{tx(NAMES[id])}</button></Fragment> })}
        </div>
      </div>
    )
  }
  function dayRuler() {
    const at = along('day', ui.age), stops = STOPS.day
    return (
      <div className="wk-transport dt-ruler is-day" data-experience-overlay="true">
        {ui.age > 545 && <p>{tx('大陆的样子是示意，那么久以前没人说得准')}</p>}
        <div className="dt-day">
          <button type="button" className="wk-round" aria-label={tx(ui.playing ? '停下' : '播放')} title={tx(ui.playing ? '停下' : '播放')} onClick={() => { syncAudio(); change(ui.playing ? { playing: false } : { playing: true, ...(ui.age <= 0.5 ? { age: AGE - 1 } : {}) }) }}>{ui.playing ? <Pause aria-hidden="true" weight="fill" /> : <Play aria-hidden="true" weight="fill" />}</button>
          <div className="dt-clock"><time>{clockText(ui.age)}</time><span>{ago(ui.age)}</span></div>
          <div className="dt-track">
            <Slider label={tx('这一天的几点')} value={Math.round(at * FINE)} min={0} max={FINE} step={1} readout={`${clockText(ui.age)}，${ago(ui.age)}`} onChange={v => change({ age: Math.max(0, (1 - v / FINE) * AGE), playing: false })} />
            {stops.map(id => { const left = `calc(11px + (100% - 22px) * ${along('day', AGES[id])})`; return <Fragment key={id}><i className="dt-tick" style={{ left }} /><button type="button" className="dt-stop" data-id={id} aria-pressed={Math.abs(ui.age - AGES[id]) < 40} style={{ left }} onClick={() => change({ age: AGES[id], playing: false })}>{tx(NAMES[id])}</button></Fragment> })}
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
