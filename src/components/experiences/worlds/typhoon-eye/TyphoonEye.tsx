import { useCollector } from '~/components/cabinet/collect'
import { markWorldContact } from '~/lib/app-bridge'
import { useCallback, useEffect, useRef, useState } from 'react'
import { AirplaneTilt, ArrowCounterClockwise, ArrowDown, ArrowUp, GlobeHemisphereEast, Knife, Pause, Planet, Play, ThermometerHot, Wind } from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useArrivedFromShare, useShareableState } from '~/components/experiences/useShareableState'
import { Action, Hint, StepBar, Tool, Tools, Transport, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { readBoolean, readNumber, readOption, type ShareState } from '~/lib/share-state'
import { useIncomingShareState, useStormJourney } from '~/lib/storm-to-garage/journey'
import { useSiteBgm, useSoundTurnedOn } from '~/lib/site-bgm'
import { useWorldReducedMotion } from '~/lib/world-motion'
import { flight, flightEntries, flightPace, flightStageAt, flightStages, flightStops, gradeFor, heatLoop, loopStages, loopStarts, megi, pressureFor, probeReach, probeStart, readProbe, settledWind, waveHeight, windAt, type FlightStage, type LoopStage, type Probe } from './model'
import { Scene, type Live, type ModeId } from './Scene'
import { advance, orbitAt } from './orbit'
import { Ruler } from './Ruler'
import { StormSound } from './sound'
import { WindProbe, WindProfile } from './WindMap'
import './styles/typhoon-eye.css'

const modes = ['globe', 'look', 'fly', 'wind', 'cut', 'tune'] as const
const flightSeconds = 58, loopSeconds = 26

const flightWords: Record<FlightStage, { title: string; text: string }> = {
  space: { title: '从太空靠近', text: '从太空看，云带沿着螺旋卷向中心。中间那一小点，就是我们要去的风眼。' },
  bands: { title: '穿过雨带', text: '一阵暴雨过后，云缝里又透出亮光。越靠近中心，风越急。' },
  sea: { title: '贴着海面飞', text: '浪有两三层楼高，浪尖被风撕碎，吹成一道道白沫。' },
  wall: { title: '穿过眼墙', text: '暖湿空气沿着眼墙急速上升，水汽凝结成云，暴雨随之落下。' },
  eye: { title: '进到风眼', text: '外面还在下暴雨，这里却能看见蓝天。风眼里的空气缓缓下沉，逐渐变暖，云也就散开了。' },
}
const loopWords: Record<LoopStage, { title: string; text: string }> = {
  sea: { title: '从海里吸热', text: '在海面附近，空气一边旋转一边向中心靠拢，从暖海水中吸收热量和水汽。' },
  wall: { title: '沿着眼墙上升', text: '暖湿空气沿眼墙抬升，温度降低。水汽凝结成云滴，释放的热量又助推空气上升。' },
  out: { title: '从云顶散开', text: '升到十几公里高处，空气又冷又干，沿着云顶向外流去。' },
  sink: { title: '在中心沉下来', text: '再看风眼里的另一团空气。它缓慢下沉，受到压缩而变暖，云滴逐渐蒸发。' },
}

/** Starting winds make the effect visible even when entering directly from a link or another chapter. */
const temperatures = [
  { id: 'warm', sea: 29, wind: 20, title: '暖海上长出台风' },
  { id: 'cool', sea: 26.5, wind: 75, title: '把海水降到 26.5 °C' },
  { id: 'cold', sea: 22, wind: 55, title: '降到 22 °C' },
  { id: 'hot', sea: 30, wind: 18, title: '再把海水加热' },
] as const
const atTemperature = (v: number) => temperatures[v < 24.5 ? 2 : v < 27.8 ? 1 : v < 29.5 ? 0 : 3]

export function TyphoonEye({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n()
  const incoming = useIncomingShareState()
  const arrived = useArrivedFromShare()
  const calm = useWorldReducedMotion()
  const [mode, setMode] = useState<ModeId>(() => readOption(incoming, 'mode', modes, readNumber(incoming, 'close', 0, { min: 0, max: 1 }) ? 'look' : 'globe'))
  const [dive, setDive] = useState(() => mode === 'globe' ? readNumber(incoming, 'dive', 0, { min: 0, max: 1 }) : 0)
  const [orbit] = useState(() => orbitAt(dive))
  const [observed, setObserved] = useState(false)
  const [sky, setSky] = useState(() => mode === 'fly' && readBoolean(incoming, 'up', false))
  const [close, setClose] = useState(() => readNumber(incoming, 'close', 0, { min: 0, max: 1 }) === 1)
  const [at, setAt] = useState(() => readNumber(incoming, 'at', 0, { min: 0, max: 1 }))
  const [loop, setLoop] = useState(() => readNumber(incoming, 'air', 0.04, { min: 0, max: 1 }))
  const [sea, setSea] = useState(() => readNumber(incoming, 'sea', megi.sea, { min: 20, max: 30 }))
  const [wind, setWind] = useState(() => readNumber(incoming, 'wind', megi.wind, { min: 8, max: 110 }))
  const [probe, setProbe] = useState(() => readProbe(incoming))
  const [found, setFound] = useState(() => probe.radius === megi.windRadius || readBoolean(incoming, 'found', false))
  const [playing, setPlaying] = useState(() => !calm && (!arrived || mode === 'globe' || mode === 'look' || mode === 'wind'))
  const [view, setView] = useState(0)
  const [trace, setTrace] = useState<number[]>([])
  const windState: ShareState = {
    mode,
    ...(mode === 'globe' && dive ? { dive: Math.round(dive * 1000) / 1000 } : {}),
    ...(mode === 'look' && close ? { close: 1 }
      : mode === 'fly' ? { at: Math.round(at * 1000) / 1000, ...(sky ? { up: 1 } : {}) }
        : mode === 'wind' ? { r: probe.radius, a: Number(probe.angle.toFixed(3)), ...(found && probe.radius !== megi.windRadius && { found: 1 }) }
          : mode === 'cut' ? { air: Math.round(loop * 1000) / 1000 }
            : mode === 'tune' ? { sea, wind: Math.round(wind) } : {}),
  }
  const trail = useStormJourney('eye', windState, incoming)
  useShareableState({ state: trail.state ?? windState })

  const live = useRef<Live>({ mode, orbit, ambient: !calm, close, sky, flight: at, loop, sea, wind, hours: 0, probe, playing, seek: 0, wait: false })
  const told = useRef({ clock: 0, traced: 0 })
  // Unlock only on a real gesture. The site preference is shared, but the
  // sound here is entirely the storm, including at a selected, still view.
  const { muted } = useSiteBgm()
  const sound = useRef<StormSound | null>(null)
  const unlocked = useRef(false)
  // Clouds that stand still make no wind.
  const [pausedAudio, setPausedAudio] = useState(false)
  const silence = muted || pausedAudio
  useSoundTurnedOn(() => { unlocked.current = true; setPausedAudio(false) })
  useEffect(() => {
    const player = sound.current = new StormSound()
    return () => { player.dispose(); sound.current = null }
  }, [])
  useEffect(() => {
    const player = sound.current!
    const sync = () => {
      if (silence || document.hidden) player.setOn(false)
      else if (unlocked.current) {
        player.start()
        if (mode === 'wind') player.probe(live.current.probe.radius, live.current.probe.angle)
      }
    }
    const wake = () => { unlocked.current = true; sync() }
    sync()
    document.addEventListener('visibilitychange', sync)
    // Mouse users should hear the first sweep while still dragging.
    // Touch browsers may only unlock on release, so retry there too.
    const press = (event: PointerEvent) => {
      if (event.isPrimary && event.target instanceof Element && event.target.closest('.typhoon-probe, .wk-slider, .typhoon-canvas')) wake()
    }
    window.addEventListener('pointerdown', press)
    window.addEventListener('pointerup', wake)
    window.addEventListener('keydown', wake)
    return () => {
      document.removeEventListener('visibilitychange', sync)
      window.removeEventListener('pointerdown', press)
      window.removeEventListener('pointerup', wake)
      window.removeEventListener('keydown', wake)
    }
  }, [silence, mode])
  useEffect(() => {
    if (!calm) return
    live.current.playing = false
    live.current.ambient = false
    setPlaying(false)
  }, [calm])

  const run = (next: boolean) => {
    live.current.playing = next
    live.current.ambient = next
    setPlaying(next)
  }
  const collector = useCollector()
  const reached = useRef(false)
  // Crossing the circle between samples still counts for the lesson. The
  // paper instrument waits for an actual reading at the wind maximum.
  useEffect(() => {
    if (mode === 'wind' && probe.radius === megi.windRadius && reached.current) {
      reached.current = false
      void collector.give({ id: 'typhoon-eye' })
    }
  }, [collector, mode, probe])
  const measure = (next: Probe, crossed = false) => {
    reached.current = next.radius === megi.windRadius && live.current.probe.radius !== next.radius && collector.manual
    live.current.probe = next
    setProbe(next)
    if (crossed || next.radius === megi.windRadius) setFound(true)
  }
  const resetProbe = () => {
    setFound(false)
    measure(probeStart)
  }
  const lookUp = (next: boolean) => {
    live.current.sky = next
    setSky(next)
  }
  const enter = (next: ModeId, where = 0, toSky = false) => {
    if (mode === 'globe' && next === 'globe') {
      orbit.auto = -1
      return
    }
    if (mode === 'globe' && next === 'look' && !where && !calm) {
      orbit.auto = orbit.at > 0 && !orbit.auto ? 1 : 'jump'
      return
    }
    const back = next === 'globe' && mode === 'look' && !close && !calm
    if (next === 'globe') {
      Object.assign(orbit, orbitAt(back ? 1 : 0))
      if (back) orbit.auto = -1
      setDive(orbit.at)
    }
    if (!calm && next === 'fly' && where === flightEntries.eye) markWorldContact()
    live.current.mode = next
    lookUp(toSky)
    sound.current?.cancelShots()
    if (!back) live.current.seek++
    live.current.wait = false
    live.current.close = next === 'look' && where === 1
    setClose(live.current.close)
    if (next === 'fly') { live.current.flight = where; setAt(where) }
    if (next === 'cut') { live.current.loop = where; setLoop(where) }
    if (next === 'wind') resetProbe()
    if (next === 'tune') {
      const { sea, wind } = atTemperature(where)
      Object.assign(live.current, { sea, wind, hours: 0 })
      told.current.traced = 0
      setSea(sea); setWind(wind); setTrace([])
    }
    setPausedAudio(false)
    run(!calm)
    setMode(next)
    setView(count => count + 1)
  }

  const onTick = useCallback((delta: number) => {
    if (live.current.mode !== mode) return
    const now = live.current
    if (mode === 'globe' && advance(orbit, delta, calm)) {
      now.mode = 'look'
      now.close = false
      setClose(false)
      setMode('look')
    }
    if ((mode === 'fly' || mode === 'cut') && now.playing) {
      if (mode === 'fly') {
        if (!now.wait) now.flight += (delta * flightPace(now.flight)) / flightSeconds
        if (now.flight >= 1) { now.flight = 1; now.playing = false; setAt(1); setPlaying(false) }
      } else {
        if (!now.wait) now.loop += delta / loopSeconds
        if (now.loop >= 1) { now.loop = 1; now.playing = false; setLoop(1); setPlaying(false) }
      }
    }
    const clock = told.current
    clock.clock += delta
    if (clock.clock < 0.08) return
    clock.clock = 0
    if (mode === 'globe') setDive(orbit.at)
    if (mode === 'fly') setAt(now.flight)
    if (mode === 'cut') setLoop(now.loop)
    if (mode === 'tune') {
      setWind(now.wind)
      if (now.hours >= clock.traced) { clock.traced += 3; setTrace(list => [...list, now.wind].slice(-81)) }
    }
  }, [mode, orbit, calm])

  const slide = (value: number) => {
    sound.current?.cancelShots()
    run(false)
    live.current.ambient = !calm
    setPausedAudio(false)
    live.current.seek++
    if (mode === 'fly') { live.current.flight = value; setAt(value) }
    else { live.current.loop = value; setLoop(value) }
  }
  const play = () => {
    if (mode === 'fly' && live.current.flight >= 0.999) slide(0)
    if (mode === 'cut' && live.current.loop >= 0.999) slide(loopStarts.sea)
    setPausedAudio(playing)
    run(!playing)
  }
  const heat = (value: number) => { live.current.sea = value; setSea(value); setPausedAudio(false); run(true) }

  const place = flight(at), stage = flightStageAt(at), air = heatLoop(loop)
  const settled = settledWind(sea)
  const probeTitle = found ? '最强的风在眼墙' : '哪里风最大？'
  const probeText = !found
    ? '拖动云图上的橙点，比一比各处的风速。'
    : probe.radius === 0 ? '模型里，风眼正中的水平风速为零。最强的风围着它转。'
      : probe.radius > megi.windRadius ? '离中心约 14 公里处风最强。外围仍有强风暴雨。'
        : '橙圈离中心约 14 公里。往里或往外，风都变小了。'
  const trend = settled > wind + 1.5 ? 'up' : wind < 10.8 ? 'gone' : settled < wind - 1.5 ? 'down' : 'even'
  // Four steps change the water; each says what is new about it.
  const water = atTemperature(sea).id
  const trendWords = {
    gone: { title: '台风散掉了', text: '冷海水供给的水汽少，眼墙已经散开。试试把水温升回 29 °C。' },
    up: water === 'hot' ? { title: '海水更热，长得更强', text: '水汽给得更足，风速还能往上走。' }
      : { title: '暖海上长出台风', text: '暖海水不断补充水汽。随着风速上升，原本分散的云团逐渐围出风眼。' },
    down: water === 'cold' ? { title: '海水太凉，台风撑不住', text: '供给的水汽所剩不多，风一路慢下来，眼墙也会散开。' }
      : { title: '海水凉几度，风就弱了', text: '海水变凉，供给的水汽减少。风速下降时，留意风眼怎样被云填满。' },
    even: { title: '风速趋于稳定', text: '在这个模型里，风速已接近当前水温能维持的水平。换个水温，看它怎样变化。' },
  }[trend]

  const steps: Step<ModeId>[] = [
    { chapter: 'globe', id: 'globe', title: tx('台风有多大？'), enter: () => enter('globe'), show: () => { orbit.auto = 1 } },
    { chapter: 'look', id: 'orbit', title: tx('飞进台风眼'), enter: () => enter('look') },
    { chapter: 'look', id: 'opening', title: tx('风眼有多大？'), enter: () => enter('look', 1) },
    ...flightStages.map(id => ({ chapter: 'fly' as const, id: 'fly-' + id, title: tx(flightWords[id].title), enter: () => enter('fly', (calm ? flightStops : flightEntries)[id]), seconds: 21 })),
    { chapter: 'wind', id: 'peak', title: tx('哪里风最大？'), enter: () => enter('wind'), seconds: 12 },
    ...loopStages.map(id => ({ chapter: 'cut' as const, id: 'cut-' + id, title: tx(loopWords[id].title), enter: () => enter('cut', loopStarts[id]), seconds: 11 })),
    ...temperatures.map(point => ({ chapter: 'tune' as const, id: point.id, title: tx(point.title), enter: () => enter('tune', point.sea), seconds: 9 })),
  ]
  const now = mode === 'globe' ? 'globe' : mode === 'look' ? (close ? 'opening' : 'orbit') : mode === 'fly' ? 'fly-' + stage
    : mode === 'wind' ? 'peak' : mode === 'cut' ? 'cut-' + air.stage : atTemperature(sea).id

  return (
    <WorldStage id="typhoon-eye" label={tx('飞进台风眼')} controls={controls}>
      <Scene mode={mode} live={live} view={view} sound={sound} onAtlas={setObserved} onTick={onTick} />

      {mode === 'globe' && (
        <>
          <Ruler orbit={orbit} calm={calm} />
          {dive < 0.64 && (
            <WorldTitle opening className="typhoon-intro" kicker={tx('台风鲇鱼 · 2010 年 10 月 17 日')} title={tx('台风有多大？')}
              text={<>{tx('它的云能盖住直径约 900 公里的海面。')}<br />{tx('把京沪线拖到台风上比一比。')}</>}
              more={<small>{tx('风眼放大示意')}</small>} />
          )}
        </>
      )}

      {((mode === 'look' && !close) || (mode === 'globe' && dive >= 0.64)) && (
        <WorldTitle opening kicker={observed ? tx('台风鲇鱼 · 2010 年 10 月 17 日') : tx('台风鲇鱼 · 示意云层')} title={tx('飞进台风眼')} text={tx('从太空一路飞到海面。穿过这圈云，里面还下雨吗？')}>
          <Action outline icon={AirplaneTilt} onClick={() => enter('fly')}>{tx('飞进去')}</Action>
          {trail.links}
        </WorldTitle>
      )}

      {mode === 'look' && close && (
        <WorldTitle key={now} title={tx('风眼有多大？')} text={tx('鲇鱼的风眼直径约 26 公里。拖动视角，看看围住它的云墙有多陡。')}>
          <Facts items={[[tx('风眼直径'), megi.eyeRadius * 2, tx('公里')]]} />
          {trail.links}
        </WorldTitle>
      )}

      {mode === 'fly' && (
        <>
          <WorldTitle key={now} title={tx(flightWords[stage].title)} text={tx(flightWords[stage].text)}>
            <Facts items={[
              [tx('海面风速'), Math.round(windAt(place.radius)), tx('米/秒')],
              [tx('离中心'), place.radius < 10 ? place.radius.toFixed(1) : Math.round(place.radius), tx('公里')],
              stage === 'sea'
                ? [tx('浪高'), Math.round(waveHeight(windAt(place.radius))), tx('米')]
                : place.height < 1 ? [tx('飞行高度'), Math.round(place.height * 100) * 10, tx('米')] : [tx('飞行高度'), place.height < 10 ? place.height.toFixed(1) : Math.round(place.height), tx('公里')],
            ]} />
            {stage === 'eye' && at >= 0.86 && (
              <Action outline icon={sky ? ArrowDown : ArrowUp} onClick={() => { lookUp(!sky); setView(count => count + 1) }}>
                {sky ? tx('看回眼墙') : tx('抬头看天')}
              </Action>
            )}
            {trail.links}
          </WorldTitle>
          <Transport label={tx('飞行进度')} value={at} onChange={slide} playing={playing} onPlay={play} playLabel={playing ? tx('暂停') : at >= 0.999 ? tx('重新飞行') : tx('继续飞')} start={tx('太空')} end={tx('风眼')} />
        </>
      )}

      {mode === 'wind' && (
        <>
          <WindProbe probe={probe} found={found} unit={tx('米/秒')} onMove={measure} />
          <WorldTitle key={now} className="typhoon-gauge" kicker={observed ? tx('鲇鱼 2010 · 卫星云图与模拟风场') : tx('鲇鱼 · 示意云层与模拟风场')}
            title={<span aria-live="polite">{tx(probeTitle)}</span>} text={tx(probeText)}>
            <Facts items={[
              [tx('模拟风速'), Math.round(windAt(probe.radius)), tx('米/秒')],
              [tx('换算时速'), Math.round(windAt(probe.radius) * 3.6), tx('公里/时')],
            ]} />
            <WindProfile radius={probe.radius} />
            <Action outline icon={AirplaneTilt} onClick={() => enter('fly', calm ? 1 : 0.778, true)}>{tx('飞进风眼')}</Action>
            {trail.links}
          </WorldTitle>
          <Transport label={tx('距中心的距离')} value={probe.radius} min={0} max={probeReach} step={0.5}
            onChange={radius => measure({ ...probe, radius })} start={tx('离中心')} readout={`${probe.radius} ${tx('公里')}`} />
        </>
      )}

      {mode === 'cut' && (
        <>
          <WorldTitle key={now} title={tx(loopWords[air.stage].title)} text={tx(loopWords[air.stage].text)}>
            <Facts items={[
              [tx('这团空气'), Math.round(air.temperature), '°C'],
              [tx('每公斤含水汽'), air.water < 1 ? air.water.toFixed(1) : Math.round(air.water), tx('克')],
              [tx('高度'), air.height < 10 ? air.height.toFixed(1) : Math.round(air.height), tx('公里')],
            ]} />
            {trail.links}
          </WorldTitle>
          <Transport label={tx('跟着一团空气走')} value={loop} onChange={slide} playing={playing} onPlay={play} playLabel={playing ? tx('暂停') : loop >= 0.999 ? tx('重新跟随') : tx('继续走')} start={tx('跟着一团空气走')} note={tx('拿掉了南边一半 · 高度没有放大')} />
        </>
      )}

      {mode === 'tune' && (
        <>
          <WorldTitle key={now} title={tx(trendWords.title)} text={tx(trendWords.text)}>
            <Facts items={[
              [tx(gradeFor(wind)), Math.round(wind), tx('米/秒')],
              [tx('中心气压'), Math.round(pressureFor(wind)), tx('百帕')],
            ]} />
            <Trace values={trace} label={tx('风速变化')} timeUnit={tx('小时')} />
            {trail.links}
          </WorldTitle>
          <Transport label={tx('海水温度')} playing={playing} onPlay={play} playLabel={playing ? tx('暂停') : tx('继续模拟')} value={sea} min={20} max={30} step={0.1} onChange={heat} start={tx('海水温度')} readout={`${sea.toFixed(1)} °C`} note={tx('1 秒约等于半天')} />
        </>
      )}

      <StepBar world="typhoon-eye" label={tx('选择体验')} steps={steps} now={now} shown={mode === 'globe' && dive > 0} chapters={[
        { id: 'globe', label: tx('地球'), icon: GlobeHemisphereEast },
        { id: 'look', label: tx('俯瞰'), icon: Planet },
        { id: 'fly', label: tx('飞进去'), icon: AirplaneTilt },
        { id: 'wind', label: tx('测风'), icon: Wind },
        { id: 'cut', label: tx('切开'), icon: Knife },
        { id: 'tune', label: tx('调海温'), icon: ThermometerHot },
      ]} />
      <Hint>{mode === 'globe' ? dive > 0.25 ? tx('上推靠近 · 下拉返回') : tx('上推靠近 · 左右转动地球') : mode === 'wind' ? tx('拖动测点 · 听风声变化') : mode === 'fly' ? tx('拖动，朝四周看') : tx('拖动旋转 · 滚轮或双指缩放')}</Hint>
      <Tools>
        {(mode === 'look' || mode === 'globe') && <Tool icon={playing ? Pause : Play} label={playing ? tx('暂停云层运动') : tx('继续云层运动')} onClick={play} />}
        <Tool icon={ArrowCounterClockwise} label={mode === 'wind' ? tx('测点复位') : tx('视角复位')}
          onClick={() => {
            if (mode === 'wind') resetProbe()
            else if (mode === 'globe') enter('globe')
            else { lookUp(false); setView(count => count + 1) }
          }} />
      </Tools>
    </WorldStage>
  )
}

function Facts({ items }: { items: Array<[string, string | number, string]> }) {
  return (
    <dl className="typhoon-facts">
      {items.map(([name, value, unit]) => <div key={name}><dt>{name}</dt><dd>{value}<small>{unit}</small></dd></div>)}
    </dl>
  )
}

/** A sample every three simulated hours. Keep up to ten days. */
function Trace({ values, label, timeUnit }: { values: number[]; label: string; timeUnit: string }) {
  const hours = Math.max(0, (values.length - 1) * 3)
  const points = values.map((wind, index) => `${index / Math.max(values.length - 1, 1) * 214},${52 - wind * 0.46}`)
  return (
    <figure className="typhoon-trace">
      <svg viewBox="0 0 214 54" role="img" aria-label={label}>
        <path d="M0 6H214 M0 29H214 M0 52H214" />
        {values.length > 1 && <>
          <polygon points={`0,52 ${points.join(' ')} 214,52`} />
          <polyline points={points.join(' ')} />
          <circle cx="214" cy={52 - values[values.length - 1] * 0.46} r="3" />
        </>}
      </svg>
      <figcaption>{label} · {hours} {timeUnit}</figcaption>
    </figure>
  )
}
