import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import { ArrowClockwise, BatteryCharging, CarProfile, Drop, Fire, MagnifyingGlassPlus, Path, Plug, Question, Seat, Thermometer } from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useArrivedFromShare, useIncomingShareState, useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import { Action, Card, Hint, ModeBar, Tabs, Tool, Tools, Transport, WorldStage, WorldTitle } from '~/components/experiences/world-kit'
import { useI18n } from '~/i18n'
import { useExperienceI18n } from '~/i18n/experience'
import { readBoolean, readNumber, readOption, readPattern } from '~/lib/share-state'
import { getSiteBgmController, useSiteBgm } from '~/lib/site-bgm'
import { useWorldReducedMotion, worldPrefersReducedMotion } from '~/lib/world-motion'
import { charge, COLD, CUT_OFF, FULL_KW, PACK_KWH, powerAt, THIEVES, trip, WARM, type Help, type Push, type Thief } from './model'
import { TINTS } from './miles'
import { Sound } from './sound'
import { still, Theatre, type Live, type MarkSet, type ModeId } from './theatre'
import { chargePages, chargeWords, helpNames, insidePages, insideWords, mildWords, milesPages, milesWords, nightWords, thiefNames, thiefPages, type Page } from './words'
import './styles/ev-battery.css'

const MODES = ['night', 'miles', 'inside', 'charge'] as const, WAYS = ['fast', 'city'] as const, HELPS = [['plug', Plug], ['seats', Seat], ['pump', Fire]] as const
/** The dive takes this long, in seconds. */
const DIVE = 17
type Fact = [name: string, value: string | number, unit: string]
type Sheet = { pages: Page[]; at: number } | { thief: Thief } | null
type Reading = { now: Push; volts: number; pack: number; metal: number }

export function EvBattery({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n(), english = useI18n().locale === 'en', incoming = useIncomingShareState(), arrived = useArrivedFromShare(), calm = useWorldReducedMotion()
  const live = useRef<Live>(null as unknown as Live)
  if (!live.current) {
    const quiet = worldPrefersReducedMotion(), mode = readOption(incoming, 'mode', MODES, 'night'), deep = readNumber(incoming, 'deep', -1, { min: -1, max: 1 }), help = readPattern(incoming, 'help', /^[01]{3}$/, '000')
    live.current = { mode, temp: Math.round(readNumber(incoming, 'temp', COLD, { min: COLD, max: WARM })), way: readOption(incoming, 'way', WAYS, 'fast'), help: { plug: help[0] === '1', seats: help[1] === '1', pump: help[2] === '1' }, deep: mode !== 'inside' ? 0 : deep >= 0 ? deep : quiet ? 1 : 0, playing: mode === 'inside' && deep < 0 && !quiet, pedal: false, power: readNumber(incoming, 'power', 0, { min: 0, max: 1 }), warmed: readBoolean(incoming, 'warmed', false), hand: still(), still: quiet }
  }
  const [ui, show] = useState<Live>(() => ({ ...live.current })), [opening, setOpening] = useState(ui.mode === 'night' && !arrived), [sheet, setSheet] = useState<Sheet>(null), [names, setNames] = useState<MarkSet>(''), [reading, setReading] = useState<Reading | null>(null)
  const change = useCallback((patch: Partial<Live>) => { Object.assign(live.current, patch); show({ ...live.current }) }, [])
  useEffect(() => { live.current.still = calm }, [calm])
  const helped = `${+ui.help.plug}${+ui.help.seats}${+ui.help.pump}`
  useShareableState({ state: { mode: ui.mode, ...(ui.mode !== 'charge' ? { temp: ui.temp } : { power: Math.round(ui.power * 100) / 100, ...(ui.warmed ? { warmed: true } : {}) }), ...(ui.mode === 'miles' ? { way: ui.way, ...(helped !== '000' ? { help: helped } : {}) } : {}), ...(ui.mode === 'inside' && !ui.playing ? { deep: Math.round(ui.deep * 100) / 100 } : {}) } })

  const host = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), scope = useRef<HTMLCanvasElement>(null), theatre = useRef<Theatre | null>(null), marks = useRef<HTMLDivElement>(null), [broken, setBroken] = useState(false)
  useShareCapture(useCallback(() => theatre.current?.snapshot() ?? null, []))
  useEffect(() => { if (theatre.current) { theatre.current.opening = opening; theatre.current.carded = !!sheet } }, [opening, sheet])

  // The speaker button in the top bar also works for this world's sound, which takes the place of the site's music.
  const { muted } = useSiteBgm(), sound = useRef<Sound | null>(null), quiet = useRef(muted)
  useEffect(() => { quiet.current = muted; if (muted) sound.current?.setOn(false); else sound.current?.start() }, [muted])
  useEffect(() => { const music = getSiteBgmController(), hush = () => { if (music.isActive()) music.yieldPlayback() }; hush(); return music.subscribe(hush) }, [])
  useEffect(() => {
    const player = sound.current = new Sound(), wake = () => { if (!quiet.current) player.start() }
    window.addEventListener('pointerup', wake); window.addEventListener('keydown', wake)
    return () => { window.removeEventListener('pointerup', wake); window.removeEventListener('keydown', wake); player.dispose(); sound.current = null }
  }, [])

  const told = useRef(0), felt = useRef(3.7), trace = useRef<number[]>([]), pressed = useRef(0)
  const tick = useCallback((delta: number) => {
    const l = live.current, t = theatre.current; if (!t) return
    if (l.mode === 'inside' && l.playing) { l.deep = Math.min(1, l.deep + delta / DIVE); if (l.deep >= 1) l.playing = false }
    const cold = (WARM - t.temp) / (WARM - COLD), near = l.mode === 'charge' ? 1 : l.mode === 'inside' ? Math.max(0, (l.deep - 0.86) / 0.14) : 0, m = t.micro
    felt.current += (t.now.volts - felt.current) * Math.min(1, delta * 9); trace.current.push(felt.current); if (trace.current.length > 260) trace.current.shift(); if (scope.current) draw(scope.current, trace.current)
    sound.current?.update({ cold, wind: l.mode === 'inside' ? Math.max(0, 0.6 - l.deep) : l.mode === 'charge' ? 0 : 0.6, fan: l.mode === 'night' ? cold : 0, work: l.mode === 'charge' ? Math.min(1, m.amps / 14) : Math.min(1, m.amps / 17), charging: l.mode === 'charge', inside: near })
    if (near > 0.4) { if (m.blocked) sound.current?.home(0, true); else if (m.arrived) sound.current?.home(m.celsius > 5 ? 1 : 0) } m.arrived = 0; m.blocked = 0
    told.current += delta; if (told.current < 0.1) return; told.current = 0
    show(old => (old.deep === l.deep && old.playing === l.playing ? old : { ...l })); if (l.mode === 'inside' || l.mode === 'charge') setReading({ now: t.now, volts: felt.current, pack: t.packTemp, metal: m.metal })
  }, [])

  useEffect(() => {
    let t: Theatre
    try { t = theatre.current = new Theatre(canvas.current!, host.current!, live.current) } catch (error) { console.error(error); setBroken(true); return }
    t.opening = live.current.mode === 'night' && !arrived; t.onTick = tick; let shown: MarkSet = ''
    t.onPlace = (set, spots) => {
      if (set !== shown) { shown = set; setNames(set) } const box = marks.current; if (!box || box.dataset.set !== set) return; const floor = box.clientHeight < 510 ? 104 : 166
      const list = [...box.children] as HTMLElement[], taken: number[][] = [], head = box.parentElement?.querySelector('.wk-title')?.getBoundingClientRect(), at = box.getBoundingClientRect(), wideness = box.clientWidth > 720 ? 30 : 17
      if (head) taken.push([(head.left + head.right) / 2 - at.left, (head.top + head.bottom) / 2 - at.top, head.width / 2, head.height / 2])
      // Laid in this order; a name that would cover another goes below the road, or higher up, or stays away.
      for (const k of set === 'road' ? [5, 4, 0, 1, 3, 2] : list.keys()) {
        const e = list[k], p = spots[k]; if (!e) continue; let seen = !!p?.[2] && p[1] > 60 && p[1] < box.clientHeight - floor && p[0] > 14 && p[0] < box.clientWidth - 14
        if (seen && head && set !== 'road' && p[0] - e.offsetWidth / 2 < head.right - at.left && p[1] - e.offsetHeight / 2 < head.bottom - at.top) seen = false
        if (seen && set === 'road') {
          const w = e.offsetWidth / 2 + 2, h = e.offsetHeight, wide = e.dataset.tone === 'flag', x = p[0] + (wide ? w + wideness : 0), free = (y: number) => y > 74 && x - w > 4 && x + w < box.clientWidth - 4 && !taken.some(([a, b, c, d]) => Math.abs(a - x) < c + w && Math.abs(b - y) < h / 2 + d + 3)
          const y = (wide ? [p[1]] : [p[1] - 11 - h / 2, ...(e.dataset.tone ? [] : [p[1] + 11 + h / 2, p[1] - 15 - h * 1.5])]).find(free); seen = y !== undefined
          if (seen) { taken.push([x, y!, w, h / 2]); e.dataset.under = y! > p[1] ? 'true' : 'false'; e.style.setProperty('--rise', `${Math.max(11, p[1] - h / 2 - y!)}px`) }
        }
        e.dataset.off = seen ? 'false' : 'true'; const edge = set === 'road' ? 0 : e.offsetWidth / 2 + 8, x = Math.min(box.clientWidth - edge, Math.max(edge, p?.[0] ?? 0)); if (seen) e.style.transform = `translate(${x.toFixed(1)}px, ${p[1].toFixed(1)}px)`
      }
    }
    return () => { t.dispose(); theatre.current = null }
  }, [tick, arrived])

  const enter = (mode: ModeId) => { setSheet(null); setOpening(false); if (mode === live.current.mode && mode !== 'inside') return; trace.current = []; change({ mode, hand: still(), pedal: false, ...(mode === 'inside' ? { deep: calm ? 1 : 0, playing: !calm } : { playing: false }) }) }
  /** The pedal goes down while it is held; a short tap still gives a good push. */
  const down = () => { clearTimeout(pressed.current); pressed.current = 0; change({ pedal: true }) }, up = (soon: boolean) => { if (!live.current.pedal) return; clearTimeout(pressed.current); pressed.current = window.setTimeout(() => change({ pedal: false }), soon ? 2600 : 250) }, since = useRef(0)
  useEffect(() => () => clearTimeout(pressed.current), [])
  const degrees = (t: number) => (english ? `${t < 0 ? '−' : ''}${Math.abs(Math.round(t))} °C` : fill(t < 0 ? '零下 {n} 度' : '{n} 度', Math.abs(Math.round(t)))), fill = (words: string, n: string | number) => tx(words).replace(' {n} ', `\u00a0${n}\u00a0`).replace('{n}', String(n))
  const warmth = <Transport label={tx('外面的温度')} value={ui.temp} min={COLD} max={WARM} step={1} onChange={temp => { setOpening(false); change({ temp }) }} start={tx('冷')} end={tx('暖')} readout={degrees(ui.temp)} note={ui.mode === 'inside' ? tx('原子的大小和远近是示意，快慢和电压是现算的') : tx(ui.way === 'city' && ui.mode === 'miles' ? '虚构的车，76 度电，在城里走走停停，车在外面冻了一夜' : '虚构的车，76 度电，时速 100 公里，车在外面冻了一夜')} />

  return (
    <WorldStage id="ev-battery" label={tx('冬天，电动车为什么跑不远？')} controls={controls} shade="side">
      <div ref={host} className="ev-stage" data-mode={ui.mode}><canvas ref={canvas} aria-hidden="true" /></div>
      {broken && <p className="ev-broken" role="status">{tx('这台设备画不出三维画面，换一个新一点的浏览器试试。')}</p>}
      {names && <div ref={marks} className="ev-marks" data-set={names} data-experience-overlay="true">{markNames()}</div>}
      {ui.mode === 'night' && nightView()}
      {ui.mode === 'miles' && milesView()}
      {ui.mode === 'inside' && insideView()}
      {ui.mode === 'charge' && chargeView()}
      {sheet && sheetView(sheet)}
      <ModeBar label={tx('选择体验')} value={ui.mode} onChange={enter} modes={[
        { id: 'night', label: tx('雪夜'), icon: CarProfile }, { id: 'miles', label: tx('里程'), icon: Path }, { id: 'inside', label: tx('钻进去'), icon: MagnifyingGlassPlus }, { id: 'charge', label: tx('快充'), icon: BatteryCharging },
      ]} />
      <Hint>{tx('拖动转一转 · 滚轮放大')}</Hint>
      <Tools><Tool icon={ArrowClockwise} label={tx('视角复位')} onClick={() => change({ hand: still() })} /></Tools>
    </WorldStage>
  )

  function markNames() {
    const plain = (list: Array<[string, string?]>) => list.map(([name, tone]) => <span key={name} data-off="true" data-tone={tone}>{tx(name)}</span>)
    if (names === 'layers') return plain([['铜箔'], ['石墨'], ['隔膜'], ['正极'], ['铝箔']])
    if (names === 'gap') return plain([['石墨'], ['隔膜'], ['正极'], ['电子走外面', 'electron'], ['锂离子走里面', 'ion']])
    if (names === 'fill') return plain([['石墨'], ['隔膜'], ['正极'], [''], ['金属霜', 'frost']])
    const t = trip(ui.temp, ui.way, ui.help)
    return (
      <>
        {THIEVES.map(k => <button key={k} type="button" data-off="true" style={{ '--tint': TINTS[k] } as CSSProperties} onClick={() => setSheet({ thief: k })}><b>{tx(thiefNames[k])}</b> {Math.round(Math.max(0, t.lost[k]))} {tx('公里')}</button>)}
        <span data-off="true" data-tone="flag">{fill('夏天能到这儿，{n} 公里', Math.round(t.full))}</span>
        <span data-off="true" data-tone="here">{Math.round(t.left)} {tx('公里')}</span>
      </>
    )
  }

  function nightView() {
    if (opening) return (
      <>
        <WorldTitle opening kicker={tx('零下二十度的晚上')} title={tx('冬天，电动车为什么跑不远？').replace('为什么', '\u200b为什么')} text={tx('电没有少，是冻得出不来。车里也没有发动机的余热，暖气一样要吃电。')}>
          <Action primary icon={Path} onClick={() => enter('miles')}>{tx('看少掉的路去哪了')}</Action>
          <Action icon={MagnifyingGlassPlus} onClick={() => enter('inside')}>{tx('钻进电池里看')}</Action>
        </WorldTitle>
        {warmth}
      </>
    )
    const t = trip(ui.temp, 'fast'), w = nightWords(ui.temp), less = Math.round((1 - t.left / t.full) * 100)
    return (
      <>
        <WorldTitle title={tx(w.title)} text={tx(w.text)}>
          <Facts items={[[tx('充满能跑'), Math.round(t.left), tx('公里')], [tx('比夏天少'), Math.max(0, less), '%']]} />
          <Action icon={Path} onClick={() => enter('miles')}>{tx('少掉的路去哪了')}</Action>
          <Action icon={Question} onClick={() => setSheet({ pages: milesPages, at: 0 })}>{tx('真车也这样吗？')}</Action>
        </WorldTitle>
        {warmth}
      </>
    )
  }

  function milesView() {
    const t = trip(ui.temp, ui.way, ui.help), lost = Math.round(t.full - t.left), mild = lost / t.full < 0.06, w = mild ? mildWords : milesWords[ui.way]
    return (
      <>
        <Tabs label={tx('在哪儿开')} value={ui.way} onChange={way => change({ way })} tabs={[{ id: 'fast', label: tx('跑高速') }, { id: 'city', label: tx('城里堵着') }]} />
        <WorldTitle title={fill(w.title, lost)} text={tx(w.text)}>
          <Facts items={[[tx('充满能跑'), Math.round(t.left), tx('公里')], [tx('比夏天少'), Math.round((lost / t.full) * 100), '%']]} />
          <div className="ev-helps" role="group" aria-label={tx('把路找回来')}>
            <p>{tx('把路找回来')}</p>
            {HELPS.map(([k, Icon]) => { const back = Math.round(trip(ui.temp, ui.way, { ...ui.help, [k]: true }).left - trip(ui.temp, ui.way, { ...ui.help, [k]: false }).left); return <button key={k} type="button" aria-pressed={ui.help[k]} onClick={() => change({ help: { ...ui.help, [k]: !ui.help[k] } as Help })}><Icon aria-hidden="true" /><span>{tx(helpNames[k])}</span>{back > 0 && <small>+{back}</small>}</button> })}
          </div>
          <Action icon={Question} onClick={() => setSheet({ pages: milesPages, at: 0 })}>{tx('真车也这样吗？')}</Action>
        </WorldTitle>
        {warmth}
      </>
    )
  }

  function insideView() {
    const now = reading?.now, end = ui.deep > 0.93, w = insideWords(ui.deep, ui.temp, ui.pedal, !!now?.held)
    return (
      <>
        <WorldTitle title={tx(w.title)} text={fill(w.text, Math.round(now?.kilowatts ?? 0))}>
          {end && <Action icon={MagnifyingGlassPlus} onClick={() => enter('inside')}>{tx('从车外再钻一次')}</Action>}
          <Action icon={Question} onClick={() => setSheet({ pages: insidePages, at: 0 })}>{tx(end ? '搬了多少锂？' : '哪些是真的？')}</Action>
        </WorldTitle>
        {end ? (
          <>
            <div className="ev-drive wk-glass" data-experience-overlay="true">
              <div className="ev-scope"><canvas ref={scope} aria-hidden="true" /><span>{tx('一节电芯的电压')}</span><em>{tx('红线：再低就得收手')}</em></div>
              <dl><div><dt>{tx('电压')}</dt><dd>{(reading?.volts ?? 3.7).toFixed(2)}<small>{tx('伏')}</small></dd></div><div data-short={ui.pedal && now?.held}><dt>{tx('给出')}</dt><dd>{Math.round(now?.kilowatts ?? 18)}<small>{ui.pedal ? `/ ${FULL_KW} ` : ''}{tx('千瓦')}</small></dd></div></dl>
              <button type="button" className="ev-pedal" aria-pressed={ui.pedal} onPointerDown={e => { since.current = performance.now(); e.currentTarget.setPointerCapture(e.pointerId); down() }} onPointerUp={() => up(performance.now() - since.current < 350)} onPointerCancel={() => up(false)} onKeyDown={e => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); since.current = performance.now(); down() } }} onKeyUp={() => up(performance.now() - since.current < 350)} onBlur={() => up(false)} onContextMenu={e => e.preventDefault()}>{tx(ui.pedal ? '松开' : '踩住油门')}</button>
            </div>
            {warmth}
          </>
        ) : <Transport label={tx('往里钻')} value={ui.deep} onChange={deep => change({ deep, playing: false })} playing={ui.playing} onPlay={() => change(ui.deep >= 1 ? { deep: 0, playing: true } : { playing: !ui.playing })} playLabel={tx(ui.playing ? '暂停' : '播放')} start={tx('一辆车')} end={tx('两层之间')} />}
      </>
    )
  }

  function chargeView() {
    const kw = powerAt(ui.power), c = charge(kw, ui.warmed ? 35 : COLD + 10), pack = reading?.pack ?? COLD + 10, w = chargeWords(c.stuck, ui.warmed, reading?.metal ?? 0, ui.power), minutes = c.hours * 60, long = minutes >= 90
    return (
      <>
        <WorldTitle title={tx(w.title)} text={tx(w.text)}>
          <Facts items={[[tx('电池温度'), degrees(pack), ''], [tx('从 10% 充到 80%'), long ? (Math.round(c.hours * 10) / 10).toString() : Math.round(minutes), tx(long ? '小时' : '分钟')], [tx('不结霜最多充'), Math.round(c.limit * PACK_KWH), tx('千瓦')]]} />
          <div className="ev-helps"><button type="button" aria-pressed={ui.warmed} onClick={() => change({ warmed: !ui.warmed })}><Thermometer aria-hidden="true" /><span>{tx('先给电池暖身')}</span></button></div>
          <Action icon={Question} onClick={() => setSheet({ pages: chargePages, at: 0 })}>{tx('真车会这样吗？')}</Action>
        </WorldTitle>
        <Transport label={tx('充电功率')} value={ui.power} step={0.01} onChange={power => change({ power })} start={tx('慢充')} end={tx('快充')} readout={`${kw < 10 ? kw.toFixed(0) : Math.round(kw)} ${tx('千瓦')}`} note={tx('真车的电脑会拦住，不让它结霜。这里把保护关掉了')} />
      </>
    )
  }

  function sheetView(s: NonNullable<Sheet>) {
    const page = 'thief' in s ? thiefPages[s.thief] : s.pages[s.at], many = 'thief' in s ? 0 : s.pages.length, turn = (by: number) => { if (!('thief' in s)) setSheet({ pages: s.pages, at: (s.at + by + many) % many }); else setSheet({ thief: THIEVES[(THIEVES.indexOf(s.thief) + by + 4) % 4] }) }
    return (
      <Card kicker={'thief' in s ? `${Math.round(Math.max(0, trip(ui.temp, ui.way, ui.help).lost[s.thief]))} ${tx('公里')}` : `${s.at + 1} / ${many}`} title={tx(page.title)} onClose={() => setSheet(null)} closeLabel={tx('关闭')} onPrevious={() => turn(-1)} onNext={() => turn(1)} previousLabel={tx('上一个')} nextLabel={tx('下一个')}>
        <p>{tx(page.text)}</p>{page.url && <a href={page.url} target="_blank" rel="noreferrer">{tx(page.source!)}</a>}
      </Card>
    )
  }
}

function Facts({ items }: { items: Fact[] }) {
  return <dl className="ev-facts">{items.map(([name, value, unit]) => <div key={name}><dt>{name}</dt><dd>{value}{unit && <small>{unit}</small>}</dd></div>)}</dl>
}

/** The voltage of the last few seconds, with the line it may not cross. */
function draw(canvas: HTMLCanvasElement, values: number[]) {
  const w = canvas.clientWidth, h = canvas.clientHeight, k = Math.min(2, window.devicePixelRatio || 1), g = canvas.getContext('2d'); if (!g || !w) return
  if (canvas.width !== Math.round(w * k) || canvas.height !== Math.round(h * k)) { canvas.width = Math.round(w * k); canvas.height = Math.round(h * k) }
  const y = (v: number) => h - 8 - ((v - 2.3) / (4.5 - 2.3)) * (h - 14); g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, w, h); const floor = y(CUT_OFF)
  g.strokeStyle = '#ff5a4c'; g.lineWidth = 1.5; g.setLineDash([5, 4]); g.beginPath(); g.moveTo(0, floor); g.lineTo(w, floor); g.stroke(); g.setLineDash([])
  const low = values.length > 0 && values[values.length - 1] < CUT_OFF + 0.06; g.strokeStyle = low ? '#ff8f7d' : '#9be8ff'; g.lineWidth = 2; g.lineJoin = 'round'; g.beginPath(); values.forEach((v, i) => { const x = w - (values.length - 1 - i) * (w / 260); if (i) g.lineTo(x, y(v)); else g.moveTo(x, y(v)) }); g.stroke()
}
