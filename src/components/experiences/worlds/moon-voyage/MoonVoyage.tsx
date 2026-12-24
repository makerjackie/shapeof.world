import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowClockwise, Crosshair, Path, RocketLaunch, Stack } from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useArrivedFromShare, useIncomingShareState, useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import { Action, Hint, ModeBar, Tabs, Tool, Tools, Transport, WorldStage, WorldTitle } from '~/components/experiences/world-kit'
import { useI18n } from '~/i18n'
import { useExperienceI18n } from '~/i18n/experience'
import { readBoolean, readNumber, readOption } from '~/lib/share-state'
import { useWorldReducedMotion, worldPrefersReducedMotion } from '~/lib/world-motion'
import eagle from './art/eagle.bin?url'
import near from './art/near.bin?url'
import plain from './art/plain.bin?url'
import site from './art/site.bin?url'
import { chapterAt, clockAt, flightAt, massAt, startOf } from './mission'
import { still, Theatre, type Live, type ModeId } from './theatre'
import { chapterIds, rideWords } from './words'
import './styles/MoonVoyage.css'

const MODES = ['ride', 'fly', 'apart', 'far'] as const
type Fact = [name: string, value: string | number, unit: string]

export function MoonVoyage({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n(), english = useI18n().locale === 'en', incoming = useIncomingShareState(), arrived = useArrivedFromShare(), calm = useWorldReducedMotion()
  const live = useRef<Live>(null as unknown as Live)
  if (!live.current) {
    const quiet = worldPrefersReducedMotion(), mode = readOption(incoming, 'mode', MODES, 'ride'), ride = readNumber(incoming, 'ride', 0, { min: 0, max: 1 })
    live.current = { mode, open: mode === 'ride' && !ride && !readBoolean(incoming, 'go', false), ride, strip: readNumber(incoming, 'strip', 0, { min: 0, max: 1 }), way: readNumber(incoming, 'way', 0, { min: 0, max: 1 }), hand: still(), playing: !quiet && !arrived, still: quiet, flight: null }
  }
  const [ui, show] = useState<Live>(() => ({ ...live.current }))
  const change = useCallback((patch: Partial<Live>) => { Object.assign(live.current, patch); show({ ...live.current }) }, [])
  useEffect(() => { live.current.still = calm }, [calm])
  const round = (v: number, k = 1000) => Math.round(v * k) / k
  useShareableState({ state: { mode: ui.mode, ...(ui.mode === 'ride' ? (ui.open ? {} : { ride: round(ui.ride), go: true }) : ui.mode === 'apart' ? { strip: round(ui.strip) } : ui.mode === 'far' ? { way: round(ui.way) } : {}) } })

  const host = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), theatre = useRef<Theatre | null>(null)
  const [broken, setBroken] = useState(false)
  useShareCapture(useCallback(() => theatre.current?.snapshot() ?? null, []))

  const told = useRef(0)
  const tick = useCallback((delta: number) => {
    const l = live.current, t = theatre.current
    if (l.playing && !l.still && l.mode === 'ride' && !l.open) { l.ride = Math.min(1, l.ride + delta / (t?.rideSeconds ?? 160)); if (l.ride >= 1) l.playing = false }
    told.current += delta
    if (told.current > 0.1) { told.current = 0; show(old => old.ride === l.ride && old.playing === l.playing ? old : { ...l }) }
  }, [])
  useEffect(() => {
    let t: Theatre
    try { t = theatre.current = new Theatre(canvas.current!, host.current!, { eagle, site, near, plain }, live.current) } catch (e) { console.error(e); setBroken(true); return }
    t.onTick = tick; if (import.meta.env.DEV) (window as unknown as { __moon?: Theatre }).__moon = t
    return () => { t.dispose(); theatre.current = null }
  }, [tick])

  const enter = (mode: ModeId) => {
    if (mode === live.current.mode && mode !== 'ride') return
    change({ mode, hand: still(), playing: !calm, ...(mode === 'ride' ? { open: false, ride: 0 } : mode === 'fly' ? { flight: null } : mode === 'apart' ? { strip: 0 } : { way: 0 }) })
  }
  const playLabel = tx(ui.playing ? '暂停' : '播放'), count = (v: number, digits = 0) => v.toLocaleString(english ? 'en-US' : 'zh-CN', { minimumFractionDigits: digits, maximumFractionDigits: digits })

  return (
    <WorldStage id="moon-voyage" label={tx('四天抵达月球')} controls={controls} shade="side">
      <div ref={host} className="mv-stage" data-mode={ui.mode}><canvas ref={canvas} aria-hidden="true" /></div>
      {broken && <p className="mv-broken" role="status">{tx('这台设备画不出三维画面，换一个新一点的浏览器试试。')}</p>}
      {ui.mode === 'ride' && (ui.open ? opening() : rideView())}
      <ModeBar label={tx('选择体验')} value={ui.mode} onChange={enter} modes={[
        { id: 'ride', label: tx('坐船去'), icon: RocketLaunch }, { id: 'fly', label: tx('亲手落'), icon: Crosshair }, { id: 'apart', label: tx('拆开看'), icon: Stack }, { id: 'far', label: tx('有多远'), icon: Path },
      ]} />
      <Hint>{tx('拖动旋转 · 滚轮或双指缩放')}</Hint>
      <Tools><Tool icon={ArrowClockwise} label={tx('视角复位')} onClick={() => change({ hand: still() })} /></Tools>
    </WorldStage>
  )

  function opening() {
    return (
      <WorldTitle opening kicker={tx('阿波罗 11 号 · 1969 年 7 月')} title={tx('去月球，一路扔')} text={tx('起飞时将近三千吨，最后落回海里的，只有一个不到五吨的小锥子。坐上去，跟着走一趟。')}>
        <Action primary icon={RocketLaunch} onClick={() => change({ open: false, ride: 0, playing: !calm, hand: still() })}>{tx('点火')}</Action>
      </WorldTitle>
    )
  }
  function rideView() {
    const { chapter, seconds } = chapterAt(ui.ride), get = clockAt(ui.ride), own = rideWords[chapter.id], words = [...own.lines].reverse().find(l => seconds >= l.from)!
    return (
      <>
        <Tabs label={tx('走到哪一段')} value={chapter.id} onChange={id => change({ ride: startOf(id), hand: still(), playing: !calm })} tabs={chapterIds.map(id => ({ id, label: tx(rideWords[id].tab) }))} />
        <WorldTitle title={tx(words.title)} text={tx(words.text)}><Facts items={facts(chapter.id, get)} /></WorldTitle>
        <Transport label={tx('走到哪里了')} value={ui.ride} onChange={ride => change({ ride, playing: false })} playing={ui.playing} onPlay={() => change(live.current.ride >= 0.999 ? { ride: 0, playing: true } : { playing: !live.current.playing })} playLabel={playLabel} readout={clock(get)} />
      </>
    )
  }
  function facts(id: string, get: number): Fact[] {
    const f = flightAt(get), above = id === 'moon' ? f.moon : id === 'land' ? f.moon : f.earth, far = above > 1000
    const height: Fact = above < 1 ? [tx(id === 'land' ? '离月面' : '离地'), count(Math.max(0, above * 1000)), tx('米')] : [tx(id === 'land' || id === 'moon' ? '离月面' : '离地'), count(far ? Math.round(above / 100) * 100 : above, above < 20 ? 1 : 0), tx('公里')]
    const speed: Fact = f.speed < 0.2 ? [tx('速度'), count(f.speed * 1000), tx('米/秒')] : [tx('速度'), count(f.speed, f.speed < 10 ? 2 : 1), tx('公里/秒')], left = massAt(get)
    return [height, speed, [tx(id === 'land' ? '登月舱还重' : '还剩'), count(left, left < 100 ? 1 : 0), tx('吨')]]
  }
  function clock(get: number) { const s = Math.abs(Math.round(get)), two = (v: number) => String(v).padStart(2, '0'); return `${get < -0.5 ? '−' : '+'}${two(Math.floor(s / 3600))}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}` }
}

function Facts({ items }: { items: Fact[] }) {
  return <dl className="mv-facts">{items.map(([name, value, unit]) => <div key={name}><dt>{name}</dt><dd>{value}{unit && <small>{unit}</small>}</dd></div>)}</dl>
}
