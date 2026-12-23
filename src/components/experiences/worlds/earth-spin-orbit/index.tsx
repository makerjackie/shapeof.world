import { ArrowCounterClockwise, ArrowsClockwise, ArrowUp, CalendarDots, Camera, Clock, GlobeHemisphereEast, GlobeSimple, MapPin, Planet, Question, Sun, SunHorizon, type Icon } from '@phosphor-icons/react'
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useArrivedFromShare, useIncomingShareState, useShareableState } from '~/components/experiences/useShareableState'
import { Action, Hint, ModeBar, Tabs, Tool, Tools, Transport, WorldStage, WorldTitle } from '~/components/experiences/world-kit'
import { useI18n } from '~/i18n'
import { useExperienceI18n } from '~/i18n/experience'
import { getApproximateEarthLocation } from '~/lib/earth-location'
import { readBoolean, readNumber, readOption } from '~/lib/share-state'
import { useWorldReducedMotion } from '~/lib/world-motion'
import { eightLine, skyLine, yearLine, type SkyDay } from './content'
import { carriedKm, clocksNow, clockText, DAY, extremes, HOUR, localMidnight, lookAtSun, offsetAt, riseAndSet, seasons, solarNoon, sunAt, swing, TILT, twoDigits, wallClock, yearOfSun, type Season } from './model'
import { CITIES, cityOf, LATITUDES, nearestCity, spotOf, type LatitudeId, type Spot } from './places'
import { Scene, type Bridge, type ClockFace, type Labels, type Live, type View } from './Scene'
import { closestLatitude, MODES, readOldLink, type ModeId } from './share'
import { Wave } from './Wave'
import './styles/earth.css'

const FACES = ['now', 'west', 'dates'] as const
/** Seconds on screen for one day, one year, or one year of noons. */
const PACE = { opening: 80, day: 36, year: 27, clocks: 44, sky: 26, eight: 24 }
const MINUTE = 60_000

export function EarthWorld({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n(), english = useI18n().locale === 'en', still = useWorldReducedMotion()
  const incoming = useIncomingShareState(), shared = useArrivedFromShare(), old = useMemo(() => typeof window === 'undefined' ? null : readOldLink(window.location.search), []), arrived = shared || !!old
  const [mode, setMode] = useState<ModeId>(() => old?.mode ?? readOption(incoming, 'mode', MODES, 'day')), [opening, setOpening] = useState(() => !arrived || (!old && readBoolean(incoming, 'open', false)))
  const home = cityOf(english ? 'london' : 'beijing')
  const [spot, setSpot] = useState<Spot>(() => { const lat = old?.lat ?? readNumber(incoming, 'lat', home.lat, { min: -90, max: 90 }), lon = old?.lon ?? readNumber(incoming, 'lon', home.lon, { min: -180, max: 180 }); return nearestCity(lat, lon, .3) ?? { lat, lon } })
  const [latitude, setLatitude] = useState<LatitudeId>(() => old ? closestLatitude(old.lat) : readOption(incoming, 'at', LATITUDES, 'beijing'))
  const [face, setFace] = useState<ClockFace>(() => readOption(incoming, 'face', FACES, 'now')), [eight, setEight] = useState(() => readBoolean(incoming, 'eight', false))
  const live = useRef<Live>(null as unknown as Live)
  live.current ??= { epoch: old?.epoch ?? readNumber(incoming, 't', Date.now() / MINUTE, { min: Date.UTC(1900, 0, 1) / MINUTE, max: Date.UTC(2101, 0, 1) / MINUTE }) * (old ? 1 : MINUTE), tilt: readNumber(incoming, 'tilt', TILT, { min: 0, max: 90 }) }
  const [epoch, setEpoch] = useState(live.current.epoch), [tilt, setTilt] = useState(live.current.tilt), tiltTo = useRef<number | null>(null)
  const standing = mode === 'sky' || mode === 'year' ? spotOf(latitude) : mode === 'clocks' ? home : spot
  const [dayStart, setDayStart] = useState(() => localMidnight(live.current.epoch, { lon: standing.lon, zone: standing.zone }))
  const [playing, setPlaying] = useState(false), [reset, setReset] = useState(0), [status, setStatus] = useState({ ready: false, failed: false })
  /** The clock view keeps real time until something is touched. */
  const ticking = useRef(!arrived), touched = useRef(arrived), shownAt = useRef(0), owed = useRef(0), bridge = useRef<Bridge | null>(null), labels = useRef<Labels>(new Map())
  const year = new Date(epoch).getUTCFullYear(), yearStart = Date.UTC(year, 0, 1), yearSpan = Date.UTC(year + 1, 0, 1) - yearStart
  const say = (zh: string, en: string) => english ? en : zh, nameOf = (s: Spot) => s.name ? tx(s.name) : coordinates(s, english)

  useShareableState({ state: { mode, t: Math.round(epoch / MINUTE), ...(opening ? { open: true } : mode === 'day' ? { lat: Math.round(spot.lat * 100) / 100, lon: Math.round(spot.lon * 100) / 100 } : mode === 'year' ? { at: latitude, tilt: Math.round(tilt * 10) / 10 } : mode === 'clocks' ? { face } : { at: latitude, eight }) } })

  // Start with the visitor's own part of the world, if it is known and nothing has been touched yet.
  useEffect(() => {
    if (arrived) return
    const stop = new AbortController(), timer = window.setTimeout(() => stop.abort(), 3000)
    getApproximateEarthLocation(stop.signal).then(l => {
      if (!l || touched.current || !(Math.abs(l.latitude) <= 90) || !(Math.abs(l.longitude) <= 180)) return
      const city = nearestCity(l.latitude, l.longitude, 1)
      const here: Spot = city ?? { lat: l.latitude, lon: l.longitude, name: '你附近', zone: l.timeZone ?? undefined }
      setSpot(here); setDayStart(localMidnight(live.current.epoch, here))
    }).catch(() => {}).finally(() => window.clearTimeout(timer))
    return () => { stop.abort(); window.clearTimeout(timer) }
  }, [arrived])

  const run = useRef({ mode, opening, playing, eight, dayStart, still, place: standing }); run.current = { mode, opening, playing, eight, dayStart, still, place: standing }
  const go = useCallback((to: number) => { live.current.epoch = to; setEpoch(to) }, [])
  const tick = useCallback((dt: number) => {
    const l = live.current, r = run.current
    if (tiltTo.current !== null) {
      const gap = tiltTo.current - l.tilt, step = Math.max(Math.abs(gap) * 2.6, 3) * dt
      if (Math.abs(gap) <= step || r.still) { l.tilt = tiltTo.current; tiltTo.current = null; setTilt(l.tilt) } else l.tilt += Math.sign(gap) * step
    }
    if (r.opening) { if (!r.still) l.epoch += dt * DAY / PACE.opening }
    else if (r.playing) {
      if (r.mode === 'year') {
        // Linger where the surprise is: at the nearest and the farthest day.
        const lon = sunAt(l.epoch).lon, off = Math.min(Math.abs(swing(lon - 283)), Math.abs(swing(lon - 103))), first = Date.UTC(new Date(l.epoch).getUTCFullYear(), 0, 1)
        l.epoch += dt * 365.2422 * DAY / PACE.year * (.34 + .9 * Math.min(1, Math.max(0, (off - 8) / 24)))
        if (l.epoch >= Date.UTC(new Date(first).getUTCFullYear() + 1, 0, 1)) l.epoch -= Date.UTC(new Date(first).getUTCFullYear() + 1, 0, 1) - first
      } else if (r.mode === 'sky' && r.eight) {
        // Whole days only: every picture is taken at the same time of day.
        const y = new Date(l.epoch).getUTCFullYear(), days = Math.floor(owed.current += dt * 365 / PACE.eight); owed.current -= days; l.epoch += days * DAY
        if (new Date(l.epoch).getUTCFullYear() !== y) l.epoch -= Date.UTC(y + 1, 0, 1) - Date.UTC(y, 0, 1)
      } else {
        // Nights go by faster when looking up; the pole's one long day does not.
        const dark = r.mode === 'sky' && r.place.lat < 80 && lookAtSun(r.place.lat, r.place.lon, sunAt(l.epoch)).alt < -9
        l.epoch += dt * DAY / PACE[r.mode] * (dark ? 2.6 : 1)
        if (l.epoch >= r.dayStart + DAY) { if (r.mode === 'sky') l.epoch -= DAY; else setDayStart(r.dayStart = run.current.dayStart = localMidnight(l.epoch + HOUR, r.place)) }
      }
    } else if (r.mode === 'clocks' && ticking.current) l.epoch = Date.now()
    if ((shownAt.current += dt) < .09) return
    shownAt.current = 0
    if (r.opening || r.playing || ticking.current) setEpoch(l.epoch)
    if (tiltTo.current !== null) setTilt(l.tilt)
  }, [])

  const lean = (to: number) => { tiltTo.current = to; if (still) { live.current.tilt = to; tiltTo.current = null; setTilt(to) } }
  const begin = (next: ModeId) => { touched.current = true; controls.registerInteraction(); setOpening(false); setMode(next); setReset(n => n + 1); ticking.current = false; setPlaying(!still); if (next !== 'year') lean(TILT) }
  const toDay = (place: Spot = spot, at = opening ? live.current.epoch : Date.now()) => { begin('day'); setSpot(place); setDayStart(localMidnight(at, place)); go(at) }
  const toYear = (id: LatitudeId = 'beijing') => {
    begin('year'); setLatitude(id); lean(TILT)
    go(Date.UTC(new Date().getUTCFullYear(), 0, 1, 12))
  }
  const toClocks = () => { begin('clocks'); setPlaying(false); setFace('now'); ticking.current = true; const t = Date.now(); setDayStart(localMidnight(t, home)); go(t) }
  /** Shows a whole day here, starting a little before sunrise. */
  const look = (id: LatitudeId, day?: number) => {
    begin('sky'); setLatitude(id); setEight(false)
    const place = spotOf(id) as Spot & { zone: string }, when = day ?? (id === 'pole' ? seasons(new Date().getUTCFullYear()).jun : Date.now()), start = localMidnight(when, place), { rise } = riseAndSet(when, place)
    setDayStart(start); go(still ? solarNoon(when, place) : Math.max(start, (rise ?? start + 4 * HOUR) - .7 * HOUR))
  }
  const toEight = () => {
    const place = spotOf(latitude), y = new Date(live.current.epoch).getUTCFullYear(), jan = Date.UTC(y, 0, 1, 12)
    begin('sky'); setEight(true); go(latitude === 'pole' ? Date.UTC(y, 1, 26, 12) : solarNoon(jan, place) - ((solarNoon(jan, place) / MINUTE) % 5) * MINUTE)
  }
  const enter = (next: ModeId) => next === 'day' ? toDay() : next === 'year' ? toYear() : next === 'clocks' ? toClocks() : look('beijing')

  const west = cityOf('kashgar')
  const toWest = () => { touched.current = true; ticking.current = false; setPlaying(false); setFace('west'); const t = solarNoon(Date.now(), west); setDayStart(localMidnight(t, home)); go(t) }
  const toDates = () => { ticking.current = false; setPlaying(false); setFace('dates'); const d = new Date(), t = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 10, 30); setDayStart(localMidnight(t, home)); go(t) }
  const pick = useCallback((lat: number, lon: number) => {
    if (run.current.mode !== 'day') return
    touched.current = true
    const place: Spot = nearestCity(lat, lon, 2.4) ?? { lat: Math.round(lat * 10) / 10, lon: Math.round(lon * 10) / 10 }
    setSpot(place); setDayStart(localMidnight(live.current.epoch, place)); setOpening(false)
  }, [])

  const whole = mode === 'year' || (mode === 'sky' && eight), at = whole ? (epoch - yearStart) / yearSpan : Math.min(1, Math.max(0, (epoch - dayStart) / DAY))
  const slide = (x: number) => {
    setPlaying(false); ticking.current = false
    if (mode === 'sky' && eight) { const days = Math.min(364, Math.round(x * 365)); go(yearStart + days * DAY + (epoch - yearStart) % DAY) } else go(whole ? yearStart + Math.min(x, .9999) * yearSpan : dayStart + x * DAY)
  }
  const play = () => { ticking.current = false; if (!playing && mode === 'clocks') setDayStart(localMidnight(live.current.epoch, home)); setPlaying(p => !p) }
  const toggle = useRef(play); toggle.current = play
  useEffect(() => {
    const key = (e: globalThis.KeyboardEvent) => { if (e.code !== 'Space' || opening || (e.target as HTMLElement)?.closest('input,button,a,textarea')) return; e.preventDefault(); toggle.current() }
    window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key)
  }, [opening])

  const sun = sunAt(epoch, tilt), sky = useMemo(() => {
    const place = spotOf(latitude) as Spot & { name: string }, s = seasons(year), dates = { jun: localMidnight(s.jun, place), mar: localMidnight(s.mar, place), dec: localMidnight(s.dec, place) }
    return { place, dates, kind: latitude === 'pole' ? 'snow' as const : latitude === 'beijing' ? 'field' as const : 'shore' as const }
  }, [latitude, year])
  const face_ = latitude === 'pole' ? 0 : (eight ? 0 : sun.dec) < sky.place.lat ? 180 : 0
  const view = useMemo<View>(() => ({ mode, opening, spot: mode === 'day' ? spot : spotOf(latitude), dayStart, face, sky: { ...sky, face: eight && latitude === 'pole' ? 180 : face_, epoch: 0, start: dayStart, eight } }), [mode, opening, spot, latitude, dayStart, face, sky, face_, eight])
  const words = useMemo(() => ({ 0: tx('半夜'), 6: tx('清晨'), 12: tx('正午'), 18: tx('傍晚') }), [tx])

  const watched = spotOf(latitude), wave = useMemo(() => yearOfSun(year, watched.lat, tilt), [year, watched.lat, tilt]), real = useMemo(() => yearOfSun(year, watched.lat, TILT), [year, watched.lat])
  const marks = useMemo(() => {
    const path = (start: number) => Array.from({ length: 480 }, (_, i) => lookAtSun(sky.place.lat, sky.place.lon, sunAt(start + i / 480 * DAY)))
    return (['jun', 'mar', 'dec'] as const).map(id => ({ id, path: path(sky.dates[id]) }))
  }, [sky, latitude])
  const day: SkyDay = marks.find(m => Math.abs(sky.dates[m.id] - dayStart) < 1.5 * DAY)?.id ?? 'other'

  const other = day === 'jun' || (day === 'other' && sun.dec > 0) ? 'dec' as const : 'jun' as const
  const local = wallClock(epoch, standing), date = (d: Date, long = false) => english ? d.toLocaleDateString('en-GB', { day: 'numeric', month: long ? 'long' : 'short', timeZone: 'UTC' }) : `${d.getUTCMonth() + 1} 月 ${d.getUTCDate()} 日`
  const label = (id: string, more: Omit<Labels extends Map<string, infer L> ? L : never, 'el'> = {}) => (el: HTMLElement | null) => { if (el) labels.current.set(id, { el, ...more }); else labels.current.delete(id) }
  const aim = tiltTo.current ?? tilt, upright = aim < 1.5, natural = Math.abs(aim - TILT) < 4, moving = tiltTo.current !== null

  return (
    <WorldStage id="earth-spin-orbit" label={tx('歪着转的地球')} controls={controls} shade="ends">
      <Scene view={view} live={live} labels={labels} reset={reset} still={still} words={words} onTick={tick} onPick={pick} onState={setStatus} onHand={() => { touched.current = true }} bridge={bridge} />
      <div className="eo-labels" data-mode={mode} data-experience-overlay="true">
        {mode === 'day' && !opening && <span key="spot" className="eo-spot" ref={label('spot', { spot, first: 1 })}><i />{nameOf(spot)}</span>}
        {mode === 'clocks' && CITIES.map(c => { const w = wallClock(epoch, c); return (
          <span key={c.id} className="eo-city" data-night={lookAtSun(c.lat, c.lon, sun).alt < 0 || undefined} data-star={(face === 'west' && c.id === 'kashgar') || (face === 'dates' && (c.id === 'kiritimati' || c.id === 'pagopago')) || undefined}
            ref={label(c.id, { spot: c, first: (c.first ?? 0) + (face === 'west' && c.id === 'kashgar' ? 9 : 0) + (face === 'dates' && c.id === 'pagopago' ? 9 : 0) })}><i />{tx(c.name)} <b>{clockText(w)}</b>{face === 'dates' && <small>{english ? w.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', timeZone: 'UTC' }) : `${w.getUTCDate()} 日`}</small>}</span>
        ) })}
        {mode === 'year' && ([['dec', '一月初，离太阳最近'], ['mar', '三月，春分'], ['jun', '七月初，离太阳最远'], ['sep', '九月，秋分']] as [Season, string][]).map(([id, text]) => (
          <button key={id} type="button" className="eo-season" ref={label(id, { season: id })} onClick={() => { setPlaying(false); const e = extremes(year), s = seasons(year); go(id === 'dec' ? e.near : id === 'jun' ? e.far : s[id]) }}><span>{tx(text)}</span></button>
        ))}
        {mode === 'year' && <Tip tilt={tilt} text={natural && !moving ? tx('拖我') : ''} name={tx('地轴歪多少度')} refer={label('tip')}
          onDrag={(x, y) => { const to = bridge.current?.tiltAt(x, y); if (to === undefined) return; tiltTo.current = null; const snapped = to < 2 ? 0 : Math.abs(to - TILT) < 1 ? TILT : to; live.current.tilt = snapped; setTilt(snapped) }}
          onStep={d => { const to = Math.min(90, Math.max(0, live.current.tilt + d)); live.current.tilt = to; setTilt(to) }} />}
        {mode === 'sky' && !eight && marks.filter(m => latitude !== 'pole' || m.id !== 'dec').map(m => (
          <button key={m.id} type="button" className="eo-arc" aria-pressed={day === m.id} ref={label(`arc-${m.id}`, { sky: m.path })} onClick={() => look(latitude, sky.dates[m.id] + DAY / 2)}>{tx(latitude === 'sydney' && m.id !== 'mar' ? (m.id === 'jun' ? '六月' : '十二月') : m.id === 'jun' ? '夏至' : m.id === 'dec' ? '冬至' : latitude === 'pole' ? '春分' : '春分 · 秋分')}</button>
        ))}
      </div>

      {opening && (
        <WorldTitle opening title={tx('歪着转的地球')} text={tx('夏天热，不是因为离太阳近。一月初，地球反而离太阳最近。')}>
          <Action primary icon={Question} onClick={() => toYear()}>{tx('那为什么热')}</Action>
          <Action icon={ArrowsClockwise} onClick={() => toDay()}>{tx('看它转一天')}</Action>
        </WorldTitle>
      )}
      {mode === 'day' && !opening && dayTitle()}
      {mode === 'year' && (
        <>
          <WorldTitle kicker={say(`${date(new Date(epoch))} · 离太阳 ${(sun.km / 1e8).toFixed(3)} 亿公里`, `${date(new Date(epoch))} · ${(sun.km / 1e6).toFixed(1)} million km from the Sun`)} {...translated(yearLine(latitude, sun.lon, aim))}>
            {natural && <Action primary icon={ArrowUp} onClick={() => lean(0)}>{tx('把地轴扶正')}</Action>}
            {!natural && <Action primary icon={ArrowCounterClockwise} onClick={() => lean(TILT)}>{tx('歪回原来的样子')}</Action>}
            {upright && <Action icon={Planet} onClick={() => lean(90)}>{tx('让它躺着转')}</Action>}
          </WorldTitle>
          <Tabs label={tx('选择地点')} value={latitude} onChange={setLatitude} tabs={LATITUDES.map(id => ({ id, label: tx(spotOf(id).name) }))} />
          <Wave now={wave} real={real} at={at} label={say(`${watched.name}一年里晒到的太阳`, `Sunlight on ${tx(watched.name)} through the year`)} />
        </>
      )}
      {mode === 'clocks' && clockTitle()}
      {mode === 'sky' && (
        <>
          <WorldTitle kicker={eight ? (latitude === 'pole' ? say('北极点 · 每天同一时刻', 'North Pole · same time every day') : say(`${sky.place.name} · 每天 ${clockText(local)}`, `${tx(sky.place.name)} · ${clockText(local)} every day`)) : `${tx(sky.place.name)} · ${date(new Date(dayStart + offsetAt(dayStart, sky.place) * HOUR))}`} {...translated(eight ? eightLine(latitude) : skyLine(latitude, day, sun.dec))}>
            {!eight && latitude !== 'pole' && <Action icon={SunHorizon} onClick={() => look(latitude, sky.dates[other] + DAY / 2)}>{tx(latitude === 'sydney' ? (other === 'jun' ? '看六月' : '看十二月') : other === 'jun' ? '看夏至' : '看冬至')}</Action>}
            {!eight && <Action primary={latitude === 'pole'} icon={Camera} onClick={toEight}>{tx(latitude === 'pole' ? '快进一整年' : '每天同一时刻拍一张')}</Action>}
            {eight && <Action icon={ArrowCounterClockwise} onClick={() => look(latitude)}>{tx('回到这一天')}</Action>}
            {eight && latitude !== 'pole' && <Action primary icon={MapPin} onClick={() => { setLatitude('pole'); const y = new Date(live.current.epoch).getUTCFullYear(); go(Date.UTC(y, 1, 26, 12)); setPlaying(!still) }}>{tx('去北极点看这个 8')}</Action>}
          </WorldTitle>
          <Tabs label={tx('选择地点')} value={latitude} onChange={id => eight ? (setLatitude(id), go(id === 'pole' ? Date.UTC(year, 1, 26, 12) : solarNoon(Date.UTC(year, 0, 1, 12), spotOf(id)))) : look(id)} tabs={LATITUDES.map(id => ({ id, label: tx(spotOf(id).name) }))} />
        </>
      )}
      {!opening && <Transport label={tx(whole ? '一年里的哪一天' : '一天里的钟点')} value={at} step={whole ? .0005 : .0005} onChange={slide} playing={playing} onPlay={play} playLabel={tx(playing ? '暂停' : '播放')}
        readout={whole ? date(new Date(epoch)) : mode === 'clocks' ? `${tx(home.name)} ${clockText(local)}` : clockText(local)} />}
      {mode === 'year' && <p className="eo-note" data-experience-overlay="true">{tx(natural ? '太阳和地球都放大了，距离没有按比例。' : '改动地轴以后，冰雪只是示意。')}</p>}

      {status.failed && <div className="eo-failed" role="status" data-experience-overlay="true">{tx('有几张图没有加载出来')}<Action onClick={() => bridge.current?.retry()}>{tx('重试')}</Action></div>}
      <ModeBar label={tx('选择看法')} value={mode} onChange={enter} modes={[
        { id: 'day', label: tx('转一天'), icon: GlobeHemisphereEast as Icon }, { id: 'year', label: tx('过一年'), icon: CalendarDots }, { id: 'clocks', label: tx('对钟点'), icon: Clock }, { id: 'sky', label: tx('抬头看'), icon: SunHorizon },
      ]} />
      <Hint>{tx(opening ? '拖动转着看 · 点地球选个地方' : mode === 'day' ? '点地球，换个地方' : mode === 'year' ? '抓住地轴上的金点，拖着试试' : mode === 'sky' ? '拖动转头看 · 滚轮或双指放大' : '拖动换个角度 · 滚轮或双指缩放')}</Hint>
      <Tools>
        {(mode === 'day' || mode === 'clocks') && !opening && <Tool icon={GlobeSimple} label={tx('回到现在')} onClick={() => mode === 'day' ? (toDay(spot, Date.now()), setPlaying(false)) : toClocks()} />}
        <Tool icon={ArrowCounterClockwise} label={tx('复位')} onClick={() => { setReset(n => n + 1); lean(TILT) }} />
      </Tools>
    </WorldStage>
  )

  function translated(line: { title: string; text: string }) { return { title: tx(line.title), text: tx(line.text) } }
  function dayTitle() {
    const { rise, set, up } = riseAndSet(dayStart + DAY / 2, spot), { alt } = lookAtSun(spot.lat, spot.lon, sun), km = carriedKm(spot.lat), clock = (t: number) => clockText(wallClock(t, spot))
    const mood = alt > 8 ? '白天' : alt < -8 ? '夜里' : (epoch < solarNoon(epoch, spot)) ? (alt > 0 ? '天刚亮' : '天快亮了') : (alt > 0 ? '太阳快落山了' : '天刚黑')
    const far = english ? `${Math.round(km / 100) * 100 >= 1000 ? (Math.round(km / 100) * 100).toLocaleString('en-US') : Math.round(km)} km` : km >= 1000 ? `${(km / 1e4).toFixed(1).replace('.0', '')} 万公里` : `${Math.round(km)} 公里`
    const light = rise && set ? say(`今天这里 ${clock(rise)} 日出，${clock(set)} 日落。`, `Here the Sun rises at ${clock(rise)} and sets at ${clock(set)}.`) : up ? say('今天这里不天黑。', 'Today it never gets dark here.') : say('今天这里不天亮。', 'Today the Sun never comes up here.')
    const equator = Math.abs(spot.lat) < 6
    return (
      <WorldTitle kicker={`${nameOf(spot)} ${clockText(local)} · ${tx(mood)}`} title={Math.abs(spot.lat) > 88 ? say('站在极点，只是原地转个圈', 'At the pole you only turn on the spot') : say(`坐着不动，一天走\u00a0${far.replace(' ', '\u00a0')}`, `Sit still and travel ${far} a day`)}
        text={<>{equator ? say('赤道上正好一圈四万公里，合八万里。“坐地日行八万里”，说的就是这个。', 'On the equator it is one full lap of the planet, faster than an airliner.') : say('地球带着你往东转。金线是今天已经走过的路。', 'The Earth carries you east. The gold line is how far you have come today.')}<br />{light}{!spot.zone && say('（钟点按经度估算）', ' (Clock time estimated from longitude.)')}</>}>
        {rise && <Action icon={Sun} onClick={() => { setPlaying(false); go(rise) }}>{tx('跳到日出')}</Action>}
      </WorldTitle>
    )
  }
  function clockTitle() {
    const { clocks } = clocksNow(Math.floor(epoch / (15 * MINUTE)) * 15 * MINUTE)
    const high = wallClock(solarNoon(epoch, west), west)
    const line = face === 'west' ? { title: say(`喀什的正午，在下午 ${high.getUTCHours() - 12}:${twoDigits(high.getUTCMinutes())}`, `Noon in Kashgar comes at ${clockText(high)}`), text: say('全国都用北京时间，太阳可不管。它照过北京，还要再走两小时四十分，才到喀什头顶。', 'All of China keeps Beijing time, but the Sun does not. After passing over Beijing it needs another 2 hours 40 minutes to reach Kashgar.') }
      : face === 'dates' ? { title: say('钟只差一小时，日期差两天', 'One hour apart, two days apart'), text: say('帕果帕果和圣诞岛都在太平洋上，隔着两千多公里和一条日期线。每天只有一个小时，地球上同时过着三个日期。', 'Pago Pago and Kiritimati are 2,300 km apart in the Pacific, with the date line between them. For one hour a day, three dates are in use at once.') }
        : { title: say(`此刻，地球上有 ${clocks} 种钟点`, `Right now, Earth keeps ${clocks} different times`), text: say('正对太阳是正午，背过去是半夜。地球在钟盘里转，每个地方轮流过。', 'Facing the Sun it is noon; on the far side, midnight. The Earth turns inside the dial and every place takes its turn.') }
    return (
      <WorldTitle kicker={face === 'now' && ticking.current ? say('现在', 'Now') : `${tx(home.name)} ${date(local)} ${clockText(local)}`} title={line.title} text={line.text}>
        {face !== 'west' && <Action primary={face === 'now'} icon={Sun} onClick={toWest}>{tx('喀什几点是正午')}</Action>}
        {face !== 'dates' && <Action primary={face === 'west'} icon={CalendarDots} onClick={toDates}>{tx('同时过三个日期')}</Action>}
        {face === 'dates' && <Action icon={ArrowCounterClockwise} onClick={toClocks}>{tx('回到现在')}</Action>}
      </WorldTitle>
    )
  }
}

/** The tip of the axis: drag it, or use the arrow keys. */
function Tip({ tilt, text, name, refer, onDrag, onStep }: { tilt: number; text: string; name: string; refer: (el: HTMLElement | null) => void; onDrag: (x: number, y: number) => void; onStep: (d: number) => void }) {
  const held = useRef(false)
  const key = (e: KeyboardEvent) => { const d = { ArrowUp: -2, ArrowLeft: -2, ArrowDown: 2, ArrowRight: 2, Home: -90, End: 90 }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); onStep(d) } }
  const move = (e: PointerEvent) => { if (held.current) onDrag(e.clientX, e.clientY) }
  return (
    <div className="eo-tip" ref={refer}>
      <button type="button" role="slider" aria-label={name} aria-valuemin={0} aria-valuemax={90} aria-valuenow={Math.round(tilt)} onKeyDown={key}
        onPointerDown={e => { held.current = true; e.currentTarget.setPointerCapture(e.pointerId) }} onPointerMove={move} onPointerUp={() => { held.current = false }} onPointerCancel={() => { held.current = false }} />
      <span>{tilt.toFixed(tilt % 1 ? 1 : 0)}°{text && <b>{text}</b>}</span>
    </div>
  )
}
function coordinates({ lat, lon }: Spot, english: boolean) {
  const a = Math.round(Math.abs(lat)), o = Math.round(Math.abs(lon))
  return english ? `${a}° ${lat < 0 ? 'S' : 'N'}, ${o}° ${lon < 0 ? 'W' : 'E'}` : `${lat < 0 ? '南纬' : '北纬'} ${a}°，${lon < 0 ? '西经' : '东经'} ${o}°`
}
export { EarthWorld as worldRenderer }
