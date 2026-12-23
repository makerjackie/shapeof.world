import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AirplaneTilt, ArrowCounterClockwise, Knife, Planet, ThermometerHot } from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useArrivedFromShare, useIncomingShareState, useShareableState } from '~/components/experiences/useShareableState'
import { Action, Hint, ModeBar, Tabs, Tool, Tools, Transport, WorldStage, WorldTitle } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { readNumber, readOption } from '~/lib/share-state'
import { getSiteBgmController, useSiteBgm } from '~/lib/site-bgm'
import { worldPrefersReducedMotion } from '~/lib/world-motion'
import { flight, flightPace, flightStageAt, flightStages, flightStops, gradeFor, heatLoop, loopStages, loopStarts, megi, pressureFor, settledWind, waveHeight, windAt, type FlightStage, type LoopStage } from './model'
import { Scene, type Live, type ModeId } from './Scene'
import { StormSound } from './sound'
import './styles/typhoon-eye.css'

const modes = ['look', 'fly', 'cut', 'tune'] as const
const flightSeconds = 58, loopSeconds = 26

const flightWords: Record<FlightStage, { tab: string; title: string; text: string }> = {
  space: { tab: '高空', title: '从太空靠近', text: '云盘有一千多公里宽，却只有十几公里厚，薄得像一张唱片。' },
  bands: { tab: '雨带', title: '穿过雨带', text: '云一条条绕着中心转。越往里，风越急。' },
  sea: { tab: '海面', title: '贴着海面飞', text: '浪有两三层楼高，浪尖被风撕碎，吹成一道道白沫。' },
  wall: { tab: '眼墙', title: '撞进眼墙', text: '最狂的风在这里。空气转得太快，挤不进中心，只好贴着墙冲上天。' },
  eye: { tab: '风眼', title: '进到风眼', text: '几公里外还是狂风，越往中间越静。高处的空气慢慢沉下来，变暖，云散了，露出蓝天。' },
}
const loopWords: Record<LoopStage, { tab: string; title: string; text: string }> = {
  sea: { tab: '海面', title: '从海里吸热', text: '风贴着暖海往里跑，一路带走水汽。海的热，就藏在水汽里。' },
  wall: { tab: '眼墙', title: '冲上去，放出热', text: '空气越升越冷，水汽结成雨，把藏着的热放出来。热又推着空气往上冲，海面的风就更猛。' },
  out: { tab: '云顶', title: '从顶上甩出去', text: '水汽用完了。又冷又干的空气从十几公里高处向四周散开，给后面的让路。' },
  sink: { tab: '风眼', title: '在中心沉下来', text: '一小股空气沉进中心，越压越暖，云就散了。风眼的蓝天是这样来的。' },
}

export function TyphoonEye({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n()
  const incoming = useIncomingShareState()
  const arrived = useArrivedFromShare()
  const calm = useMemo(() => worldPrefersReducedMotion(), [])
  const [mode, setMode] = useState<ModeId>(() => readOption(incoming, 'mode', modes, 'look'))
  const [at, setAt] = useState(() => readNumber(incoming, 'at', 0, { min: 0, max: 1 }))
  const [loop, setLoop] = useState(() => readNumber(incoming, 'air', 0.04, { min: 0, max: 1 }))
  const [sea, setSea] = useState(() => readNumber(incoming, 'sea', megi.sea, { min: 20, max: 30 }))
  const [wind, setWind] = useState(() => readNumber(incoming, 'wind', megi.wind, { min: 8, max: 110 }))
  const [playing, setPlaying] = useState(() => !calm && !arrived)
  const [view, setView] = useState(0)
  const [trace, setTrace] = useState<number[]>([])
  useShareableState({ state: { mode, ...(mode === 'fly' ? { at: Math.round(at * 200) / 200 } : mode === 'cut' ? { air: Math.round(loop * 200) / 200 } : mode === 'tune' ? { sea, wind: Math.round(wind) } : {}) } })

  // The speaker button in the top bar also works for the storm.
  const { muted } = useSiteBgm()
  const sound = useRef<StormSound | null>(null)
  const quiet = useRef(muted)
  useEffect(() => { quiet.current = muted; if (muted) sound.current?.setOn(false); else sound.current?.start() }, [muted])
  useEffect(() => {
    // Wind and rain take the place of the site's music while this world is open.
    const music = getSiteBgmController()
    const hush = () => { if (music.isActive()) music.yieldPlayback() }
    hush()
    return music.subscribe(hush)
  }, [])
  useEffect(() => {
    const player = sound.current = new StormSound()
    const wake = () => { if (!quiet.current) { player.start(); player.prepare() } }
    window.addEventListener('pointerup', wake); window.addEventListener('keydown', wake)
    return () => { window.removeEventListener('pointerup', wake); window.removeEventListener('keydown', wake); player.dispose(); sound.current = null }
  }, [])

  const live = useRef<Live>({ flight: at, loop, sea, wind, hours: 0 })
  /** Where a tapped stop or a dragged slider wants to be; the scene travels there. */
  const goal = useRef<number | null>(null)
  const told = useRef({ clock: 0, traced: 0 })

  const enter = (next: ModeId) => {
    if (next === mode) return
    if (next === 'fly') { live.current.flight = 0; setAt(0) }
    if (next === 'cut') { live.current.loop = 0.04; setLoop(0.04) }
    if (next === 'tune') { live.current.sea = megi.sea; live.current.wind = 20; live.current.hours = 0; told.current.traced = 0; setSea(megi.sea); setTrace([]) }
    goal.current = null
    setPlaying(!calm)
    setMode(next)
  }

  const onTick = useCallback((delta: number) => {
    const now = live.current
    if (mode === 'fly' || mode === 'cut') {
      const key = mode === 'fly' ? 'flight' : 'loop'
      if (goal.current !== null) {
        const gap = goal.current - now[key]
        const step = Math.max(Math.abs(gap) * 2.6, 0.03) * delta
        if (Math.abs(gap) <= step) { now[key] = goal.current; goal.current = null } else now[key] += Math.sign(gap) * step
      } else if (playing) {
        const hurry = mode === 'fly' ? flightPace(now.flight) : 1
        now[key] += (delta * hurry) / (mode === 'fly' ? flightSeconds : loopSeconds)
        if (now[key] >= 1) { if (mode === 'fly') { now.flight = 1; setPlaying(false) } else now.loop = 0 }
      }
    }
    const clock = told.current
    clock.clock += delta
    if (clock.clock < 0.08) return
    clock.clock = 0
    if (mode === 'fly') setAt(now.flight)
    if (mode === 'cut') setLoop(now.loop)
    if (mode === 'tune') {
      setWind(now.wind)
      if (now.hours >= clock.traced) { clock.traced += 3; setTrace(list => [...list, now.wind].slice(-81)) }
    }
  }, [mode, playing])

  const jump = (value: number) => { goal.current = value; setPlaying(false) }
  const slide = (value: number) => {
    setPlaying(false)
    goal.current = value
    if (mode === 'fly') setAt(value)
    else { live.current.loop = value; goal.current = null; setLoop(value) }
  }
  const play = () => {
    if (mode === 'fly' && live.current.flight >= 0.995) { live.current.flight = 0; setAt(0); setView(count => count + 1) }
    goal.current = null
    setPlaying(value => !value)
  }
  const heat = (value: number) => { live.current.sea = value; setSea(value) }

  const place = flight(at), stage = flightStageAt(at), air = heatLoop(loop)
  const settled = settledWind(sea)
  const trend = wind < 10.8 ? 'gone' : settled > wind + 1.5 ? 'up' : settled < wind - 1.5 ? 'down' : 'even'
  const trendWords = {
    gone: { title: '台风散掉了', text: '海水太凉，雷雨云撑不起来，只剩零散的云。把海水调暖，它又会慢慢长起来。' },
    up: { title: '台风在变强', text: '海水更暖，空气带走的水汽更多，放出的热也更多。风眼会越来越圆、越来越清楚。' },
    down: { title: '台风在变弱', text: '海水变凉，水汽跟不上，风慢下来。眼墙先松开，风眼被云填上。' },
    even: { title: '吃饱了，不再长', text: '海面给的热，刚好被风和海浪的摩擦耗掉。拖动滑块，给它换一片海。' },
  }[trend]

  return (
    <WorldStage id="typhoon-eye" label={tx('飞进台风眼')} controls={controls}>
      <Scene mode={mode} live={live} view={view} sound={sound} onTick={onTick} />

      {mode === 'look' && (
        <WorldTitle opening kicker={tx('台风鲇鱼 · 2010 年 10 月 17 日')} title={tx('飞进台风眼')} text={tx('最狂的风，绕着一个安静的圆孔打转。穿过那堵云墙，就能看见蓝天。戴上耳机，更像在里面。')}>
          <Action primary icon={AirplaneTilt} onClick={() => enter('fly')}>{tx('飞进去')}</Action>
        </WorldTitle>
      )}

      {mode === 'fly' && (
        <>
          <WorldTitle title={tx(flightWords[stage].title)} text={tx(flightWords[stage].text)}>
            <Facts items={[
              [tx('海面风速'), Math.round(windAt(place.radius)), tx('米/秒')],
              [tx('离中心'), place.radius < 10 ? place.radius.toFixed(1) : Math.round(place.radius), tx('公里')],
              stage === 'sea'
                ? [tx('浪高'), Math.round(waveHeight(windAt(place.radius))), tx('米')]
                : place.height < 1 ? [tx('飞行高度'), Math.round(place.height * 100) * 10, tx('米')] : [tx('飞行高度'), place.height < 10 ? place.height.toFixed(1) : Math.round(place.height), tx('公里')],
            ]} />
          </WorldTitle>
          <Tabs label={tx('飞到哪里')} value={stage} onChange={id => jump(flightStops[id])} tabs={flightStages.map(id => ({ id, label: tx(flightWords[id].tab) }))} />
          <Transport label={tx('飞行进度')} value={at} onChange={slide} playing={playing} onPlay={play} playLabel={playing ? tx('暂停') : tx('继续飞')} start={tx('太空')} end={tx('风眼')} />
        </>
      )}

      {mode === 'cut' && (
        <>
          <WorldTitle title={tx(loopWords[air.stage].title)} text={tx(loopWords[air.stage].text)}>
            <Facts items={[
              [tx('这团空气'), Math.round(air.temperature), '°C'],
              [tx('每公斤含水汽'), air.water < 1 ? air.water.toFixed(1) : Math.round(air.water), tx('克')],
              [tx('高度'), air.height < 10 ? air.height.toFixed(1) : Math.round(air.height), tx('公里')],
            ]} />
          </WorldTitle>
          <Tabs label={tx('空气走到哪里')} value={air.stage} onChange={id => jump(loopStarts[id])} tabs={loopStages.map(id => ({ id, label: tx(loopWords[id].tab) }))} />
          <Transport label={tx('跟着一团空气走')} value={loop} onChange={slide} playing={playing} onPlay={play} playLabel={playing ? tx('暂停') : tx('继续走')} start={tx('跟着一团空气走')} note={tx('高度放大 3 倍 · 橙色暖，蓝色冷')} />
        </>
      )}

      {mode === 'tune' && (
        <>
          <WorldTitle title={tx(trendWords.title)} text={tx(trendWords.text)}>
            <Facts items={[
              [tx(gradeFor(wind)), Math.round(wind), tx('米/秒')],
              [tx('中心气压'), Math.round(pressureFor(wind)), tx('百帕')],
            ]} />
            <Trace values={trace} label={tx('最近十天的风速')} />
          </WorldTitle>
          <Transport label={tx('海水温度')} value={sea} min={20} max={30} step={0.1} onChange={heat} start={tx('海水温度')} readout={`${sea.toFixed(1)} °C`} note={tx('画面里 1 秒约等于半天')} />
        </>
      )}

      <ModeBar label={tx('选择体验')} value={mode} onChange={enter} modes={[
        { id: 'look', label: tx('俯瞰'), icon: Planet },
        { id: 'fly', label: tx('飞进去'), icon: AirplaneTilt },
        { id: 'cut', label: tx('切开'), icon: Knife },
        { id: 'tune', label: tx('调海温'), icon: ThermometerHot },
      ]} />
      <Hint>{mode === 'fly' ? tx('拖动，朝四周看') : tx('拖动旋转 · 滚轮或双指缩放')}</Hint>
      <Tools><Tool icon={ArrowCounterClockwise} label={tx('视角复位')} onClick={() => setView(count => count + 1)} /></Tools>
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

/** Wind over the last ten days, 0 to 100 m/s. */
function Trace({ values, label }: { values: number[]; label: string }) {
  if (values.length < 3) return null
  const points = values.map((value, i) => `${((i + 80 - values.length + 1) / 80) * 200},${44 - value * 0.42}`)
  return (
    <figure className="typhoon-trace">
      <svg viewBox="0 0 200 46" role="img" aria-label={label}><path d="M0 44H200" /><polyline points={points.join(' ')} /></svg>
      <figcaption>{label}</figcaption>
    </figure>
  )
}
