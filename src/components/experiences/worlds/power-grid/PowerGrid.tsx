import { ArrowCounterClockwise, ArrowRight, Atom, Broadcast, FastForward, Fan, Gauge, HandGrabbing, Lightbulb, MagnetStraight, Metronome, Power, SkipForward } from '@phosphor-icons/react'
import { useCallback, useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState } from '~/components/experiences/useShareableState'
import { Action, Hint, ModeBar, Tabs, Transport, WorldStage, WorldTitle } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { readNumber, readOption } from '~/lib/share-state'
import { Beat, WHEEL_FACTS } from './Beat'
import { Desk } from './Desk'
import { Land } from './Land'
import { HOUSE, currentOf, lineLoss, MAINS_HZ, shake, UNIT } from './model'
import { Plant, type PlaceName, SLOWER, type View } from './Plant'
import { type Cast, type Shown, Stage } from './Stage'
import { fieldAt, type Flow, WATTS, Wire } from './Wire'
import './styles/power-grid.css'

const MODES = ['magnet', 'station', 'line', 'wire', 'beat'] as const
type Mode = (typeof MODES)[number]
const VIEWS = ['whole', 'gap', 'water'] as const, FLOWS = ['kettle', 'lamp', 'walk'] as const
type PlaceId = 'desk' | 'land' | 'plant' | 'wire' | 'beat'
const HOME: Record<Mode, PlaceId> = { magnet: 'desk', station: 'plant', line: 'land', wire: 'wire', beat: 'beat' }
/** The slider of the line: ten thousand volts to 1.6 million, in equal ratios. */
const LOW = 4, HIGH = Math.log10(1.6e6), REAL = 1e6
/** Where the microscope stops by itself: close enough to see the sway, or far enough to watch the walk. */
const NEAR = 0.66, WIDE = 0.05
const voltsAt = (k: number) => 10 ** (LOW + (HIGH - LOW) * k), sliderAt = (volts: number) => (Math.log10(volts) - LOW) / (HIGH - LOW)

class Players implements Cast<PlaceId> {
  private all: Partial<{ desk: Desk; land: Land; plant: Plant; wire: Wire; beat: Beat }> = {}
  get desk() { return this.all.desk ??= new Desk() }
  get land() { return this.all.land ??= new Land(window.innerWidth <= 720 || (navigator.hardwareConcurrency || 8) <= 4) }
  get plant() { return this.all.plant ??= new Plant() }
  get wire() { return this.all.wire ??= new Wire(window.innerWidth / window.innerHeight < 0.9) }
  get beat() { return this.all.beat ??= new Beat(this.plant) }
  get(id: PlaceId) { return this[id] }
  made() { return Object.values(this.all) }
  dispose() { for (const p of this.made()) p.dispose() }
}
type Seen = { hertz: number; lit: number; held: boolean; rpm: number; watts: number; pushed: boolean; showing: PlaceId; open: boolean; hz: number; late: number; since: number; waiting: boolean }
const START: Seen = { hertz: 0, lit: 0, held: false, rpm: 0, watts: 0, pushed: false, showing: 'desk', open: false, hz: MAINS_HZ, late: 0, since: -1, waiting: false }

export function PowerGrid({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n(), incoming = useIncomingShareState()
  const [mode, setMode] = useState<Mode>(() => readOption(incoming, 'mode', MODES, 'magnet')), [view, setView] = useState<View>(() => readOption(incoming, 'view', VIEWS, 'whole')), [flow, setFlow] = useState<Flow>(() => readOption(incoming, 'flow', FLOWS, 'kettle'))
  const [gate, setGate] = useState(() => readNumber(incoming, 'gate', 1, { min: 0, max: 1 })), [volt, setVolt] = useState(() => readNumber(incoming, 'volt', 0, { min: 0, max: 1 })), [zoom, setZoom] = useState(() => readNumber(incoming, 'zoom', 0, { min: 0, max: 1 }))
  const [flying, setFlying] = useState(false), [real, setReal] = useState(false), [strobe, setStrobe] = useState(() => readOption(incoming, 'lamp', ['off', 'on'] as const, 'off') === 'on'), [seen, setSeen] = useState(START), [best, setBest] = useState(0)
  const [cast] = useState(() => { const players = new Players(), glow = readOption(incoming, 'glow', ['none', 'left', 'right'] as const, 'none'); if (glow !== 'none') players.desk.hold = glow; return players }), [touch] = useState(() => window.matchMedia('(pointer: coarse)').matches), clock = useRef(0), blank = useRef(0), zoomed = useRef(zoom > 0), aim = useRef(NEAR), warm = useRef(0)
  const labels = useRef<Partial<Record<PlaceName, HTMLElement | null>>>({}), knob = useRef<HTMLSpanElement>(null), hair = useRef<HTMLSpanElement>(null), needles = useRef<(SVGLineElement | null)[]>([]), wheels = useRef<(HTMLElement | null)[]>([]), trace = useRef<SVGPolylineElement>(null)
  const place: PlaceId = flying ? 'land' : HOME[mode], shown = useRef<Shown<PlaceId>>({ place, onFrame: () => {} }); shown.current.place = place
  useEffect(() => () => cast.dispose(), [cast])
  useShareableState({ state: mode === 'station' ? { mode, view, gate: round(gate) } : mode === 'line' ? { mode, volt: round(volt) } : mode === 'wire' ? { mode, flow, zoom: round(zoom) } : mode === 'beat' ? { mode, lamp: strobe ? 'on' : 'off' } : { mode } })

  useEffect(() => { if (mode === 'station') { cast.plant.show(view); cast.plant.gate = gate } }, [cast, mode, view, gate])
  useEffect(() => { if (mode === 'line') { cast.land.mode = 'line'; cast.land.volts = voltsAt(volt); setBest(b => Math.max(b, volt)) } }, [cast, mode, volt])
  useEffect(() => { if (mode === 'wire') { cast.wire.choose(flow); aim.current = flow === 'walk' ? WIDE : NEAR } }, [cast, mode, flow])
  useEffect(() => { if (mode === 'wire' && zoomed.current) cast.wire.zoom = zoom }, [cast, mode, zoom])
  useEffect(() => { if (mode === 'beat') cast.beat.strobe = strobe }, [cast, mode, strobe])
  useEffect(() => { if (import.meta.env.DEV) (window as unknown as { __grid: unknown }).__grid = cast }, [cast])

  shown.current.onFrame = (dt, showing, open) => {
    clock.current += dt; warm.current += dt; blank.current = showing === place && open ? 0 : blank.current + dt
    // The big model starts loading once the desk has had time to appear.
    if (warm.current > 2.5 && showing === 'desk') cast.plant.ready()
    if (flying && showing === 'land' && cast.land.flown >= 1 && cast.plant.ready()) { cast.plant.enter(); setFlying(false) }
    if (showing === 'desk' && knob.current) { const [x, y] = cast.desk.now.knob; knob.current.style.transform = `translate(${x}px, ${y}px)` }
    if (showing === 'plant') {
      for (const [name, el] of Object.entries(labels.current)) if (el) { const p = cast.plant.where(name as PlaceName); el.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`; el.style.opacity = open && p.seen ? '1' : '0' }
      cast.plant.now.volts.forEach((v, i) => needles.current[i]?.setAttribute('transform', `rotate(${(v * 46).toFixed(1)} 22 30)`))
    }
    if (showing === 'beat') wheels.current.forEach((el, i) => { if (el) { const p = cast.beat.where(i); el.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`; el.style.opacity = open && p.seen ? '1' : '0' } })
    if (showing === 'wire') {
      const w = cast.wire.now; if (hair.current) { hair.current.style.transform = `translate(${w.hair[0]}px, ${w.hair[1]}px)`; hair.current.style.opacity = open ? '1' : '0' }
      if (!zoomed.current && open && dt > 0) { const to = aim.current, from = cast.wire.zoom, by = dt * (to > from ? 0.11 : 0.24); if (Math.abs(to - from) <= by) { cast.wire.zoom = to; zoomed.current = true; setZoom(to) } else cast.wire.zoom = from + Math.sign(to - from) * by }
    }
    if (clock.current > 0.1) {
      clock.current = 0; if (showing === 'wire' && !zoomed.current) setZoom(cast.wire.zoom)
      const next: Seen = { hertz: showing === 'desk' ? Math.round(cast.desk.now.hertz * 10) / 10 : 0, lit: showing === 'desk' ? Math.min(8, cast.desk.now.lit) : 8, held: showing === 'desk' && cast.desk.now.held, rpm: showing === 'plant' ? Math.round(cast.plant.now.rpm) : 0, watts: showing === 'wire' ? Math.round(cast.wire.now.watts / 5) * 5 : 0, pushed: showing === 'wire' && cast.wire.now.pushed, showing, open, hz: showing === 'beat' ? Math.round(cast.beat.now.hz * 100) / 100 : MAINS_HZ, late: showing === 'beat' ? Math.round(cast.beat.now.late * 1000) / 1000 : 0, since: showing === 'beat' ? Math.min(30, Math.floor(cast.beat.now.t)) : -1, waiting: blank.current > 1.6 }
      if (showing === 'beat' && trace.current) { const { run, now } = cast.beat; trace.current.setAttribute('points', now.t < 0 ? '0,15 160,15' : run.filter((b, i) => b.t <= now.t && i % 4 === 0).map(b => `${(b.t / 60 * 160).toFixed(1)},${(15 + (MAINS_HZ - b.hz) * 130).toFixed(1)}`).join(' ')) }
      setSeen(old => (Object.keys(next) as (keyof Seen)[]).every(k => old[k] === next[k]) ? old : next)
    }
  }

  // ---------- hands
  const fingers = useRef(new Map<number, { x: number; y: number }>()), spread = useRef(0)
  const down = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect(), x = e.clientX - box.left, y = e.clientY - box.top; fingers.current.set(e.pointerId, { x, y }); e.currentTarget.setPointerCapture(e.pointerId)
    if (fingers.current.size === 2) { const [a, b] = [...fingers.current.values()]; spread.current = Math.hypot(a.x - b.x, a.y - b.y); cast.wire.release(); return }
    if (place === 'desk') cast.desk.grab(y); if (place === 'wire') { zoomed.current = true; cast.wire.grab(x) }
  }
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect(), x = e.clientX - box.left, y = e.clientY - box.top, p = fingers.current.get(e.pointerId), nx = x / box.width * 2 - 1, ny = 1 - y / box.height * 2
    if (e.pointerType === 'mouse' && place !== 'desk') cast[place].point(nx, ny); if (place === 'desk' && e.pointerType === 'mouse') cast.desk.point(nx, ny)
    if (!p) return
    const dx = x - p.x, dy = y - p.y; p.x = x; p.y = y
    if (fingers.current.size === 2) { const [a, b] = [...fingers.current.values()], d = Math.hypot(a.x - b.x, a.y - b.y), by = Math.log(d / Math.max(1, spread.current)); spread.current = d; closer(by); return }
    if (place === 'desk') cast.desk.drag(y); if (place === 'wire') cast.wire.drag(x)
    if (place === 'plant') cast.plant.turn(-dx * 0.0052, dy * 0.0045); if (place === 'land' && !flying) cast.land.turn(dx * 0.0016, dy * 0.0013); if (place === 'beat') cast.beat.turn(-dx * 0.0045, dy * 0.004)
  }
  const up = (e: PointerEvent<HTMLDivElement>) => { fingers.current.delete(e.pointerId); if (fingers.current.size === 0) { if (place === 'desk') cast.desk.release(); if (place === 'wire') cast.wire.release() } }
  const closer = useCallback((by: number) => {
    if (place === 'plant') cast.plant.closer(by); else if (place === 'land') cast.land.closer(by); else if (place === 'beat') cast.beat.closer(by)
    else if (place === 'wire') { zoomed.current = true; setZoom(z => Math.max(0, Math.min(1, (cast.wire.zoom || z) + by * 0.3))) }
  }, [cast, place])
  const board = useRef<HTMLDivElement>(null)
  useEffect(() => { const el = board.current; if (!el) return; const wheel = (e: WheelEvent) => { e.preventDefault(); closer(-e.deltaY * (e.deltaMode === 1 ? 0.04 : 0.0014)) }; el.addEventListener('wheel', wheel, { passive: false }); return () => el.removeEventListener('wheel', wheel) }, [closer])
  const pump = useCallback(() => cast.desk.push(cast.desk.inside ? 'out' : 'in'), [cast])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (place !== 'desk' || (e.target as HTMLElement)?.closest('input,button,a,textarea,[role=dialog]')) return
      if (e.code === 'Space' || e.code === 'ArrowDown' || e.code === 'ArrowUp') { e.preventDefault(); if (e.code === 'Space') { if (!e.repeat) pump() } else cast.desk.push(e.code === 'ArrowDown' ? 'in' : 'out') }
    }
    window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key)
  }, [cast, place, pump])

  // ---------- going places
  const enter = (next: Mode) => { setFlying(false); setReal(false); cast.plant.trueSpeed = false; if (next === 'wire' && mode !== 'wire') { zoomed.current = false; setZoom(0); cast.wire.zoom = 0 } if (next === 'line') { cast.land.reset(); if (mode !== 'line') { setVolt(0); setBest(0) } } if (next === 'beat') { cast.beat.settle(); setStrobe(false) } setMode(next) }
  const travel = () => { cast.plant.ready(); cast.land.fly(); setMode('station'); setView('whole'); setGate(1); setFlying(true) }
  const look = (next: View) => { setReal(false); setView(next) }
  const pour = (next: Flow) => { zoomed.current = false; setFlow(next) }
  const skip = () => { cast.land.flown = 1 }
  const speed = () => { cast.plant.trueSpeed = !real; setReal(!real) }

  const loss = lineLoss(voltsAt(volt)), arrives = 1 - loss, hz = seen.rpm / 60 * UNIT.polePairs, reached = best >= sliderAt(9e5)
  const label = (name: PlaceName, text: ReactNode) => <span key={name} className="pg-label" data-experience-overlay="true" data-name={name} ref={el => { labels.current[name] = el }}><b>{text}</b></span>
  return (
    <WorldStage id="power-grid" label={tx('插座里的电从哪来？')} controls={controls} shade="side">
      <div ref={board} className="pg-board" data-place={place} data-held={seen.held || undefined} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}><Stage cast={cast} shown={shown} /></div>

      {mode === 'magnet' && (seen.lit < 4 ? (
        <WorldTitle opening kicker={tx('一块磁铁，一圈铜线')} title={tx('插座里的电从哪来？')} text={tx('抓住木把手，上下推。手快，灯就亮；手一停，灯就灭。这里没有电池。')}>
          <Action primary icon={HandGrabbing} onClick={pump}>{tx('推一下')}</Action>
        </WorldTitle>
      ) : (
        <WorldTitle kicker={tx('你刚才发电了')} title={tx('推进去亮左边，拔出来亮右边')} text={tx('磁铁换个方向动，电就换个方向跑。一来一回，这就是交流电。插座里的电也一样，只是一秒来回 50 次，日夜不停。那是谁在推？')}>
          <Action primary icon={ArrowRight} onClick={travel}>{tx('顺着电线去看看')}</Action>
          <Action icon={HandGrabbing} onClick={pump}>{tx('推一下')}</Action>
        </WorldTitle>
      ))}
      {mode === 'magnet' && seen.showing === 'desk' && seen.open && <span ref={knob} className="pg-knob" data-experience-overlay="true" data-gone={seen.lit > 0 || seen.held || undefined} aria-hidden="true"><i /></span>}
      {mode === 'magnet' && seen.lit > 0 && <div className="pg-beat wk-glass" data-experience-overlay="true"><span>{tx('你一秒来回')} <b>{seen.hertz.toFixed(1)}</b> {tx('次')}</span><i><em style={{ width: `${Math.min(100, seen.hertz / MAINS_HZ * 100)}%` }} /></i><span>{tx('插座')} <b>{MAINS_HZ}</b> {tx('次')}</span></div>}

      {mode === 'station' && flying && (
        <WorldTitle kicker={tx('顺着电线往回走')} title={tx('到三峡大坝，一千公里')} text={tx('电走完这段路，用不到百分之一秒。')}>
          <Action icon={SkipForward} onClick={skip}>{tx('直接到')}</Action>
        </WorldTitle>
      )}
      {mode === 'station' && !flying && (
        <>
          <Tabs label={tx('看发电机的哪里')} value={view} onChange={look} tabs={[{ id: 'whole', label: tx('整台') }, { id: 'gap', label: tx('那道缝') }, { id: 'water', label: tx('水在推') }]} />
          {view === 'whole' && <WorldTitle kicker={tx('三峡，左岸 5 号机，切开一半')} title={tx('有人替你推，推的是它')} text={tx('转子重 1780 吨，边上装着 80 块磁铁，贴着一圈铜线扫过去。跟你刚才做的，是同一件事。')}>
            <Action primary icon={ArrowRight} onClick={() => look('gap')}>{tx('凑近看')}</Action><Action icon={real ? Gauge : FastForward} onClick={speed}>{tx(real ? '放慢' : '看真实速度')}</Action>
          </WorldTitle>}
          {view === 'gap' && <WorldTitle kicker={tx('磁铁和铜线之间')} title={tx('只隔 3 厘米')} text={tx('磁铁跑得跟高铁一样快，每小时 265 公里，离铜线只有 3 厘米。铜线分成三组，磁铁轮流扫过，所以路边的高压线多半是三根一组。')}>
            <Action primary icon={ArrowRight} onClick={() => look('water')}>{tx('谁在推磁铁？')}</Action>
          </WorldTitle>}
          {view === 'water' && <WorldTitle kicker={tx('同一根轴的下面')} title={tx('推它的是水')} text={tx('每秒 940 吨水，从 80 米高的地方压下来。一个标准泳池，不到 3 秒就流完。')}>
            <Action primary icon={ArrowRight} onClick={() => enter('line')}>{tx('电怎么送到家')}</Action>
          </WorldTitle>}
          {view === 'whole' && label('man', tx('这是一个人'))}{view === 'whole' && label('guard', tx('这是一个人'))}
          {view === 'gap' && label('gapAt', tx('3 厘米'))}
          {view === 'gap' && <div className="pg-three wk-glass" data-experience-overlay="true" aria-label={tx('三根线上的电压')}>{['L1', 'L2', 'L3'].map((name, i) => <svg key={name} viewBox="0 0 44 36" data-line={i} aria-hidden="true"><path d="M5.7 13.7a23 23 0 0 1 32.6 0" /><line ref={el => { needles.current[i] = el }} x1="22" y1="30" x2="22" y2="9" /><text x="22" y="36">{name}</text></svg>)}</div>}
          <Transport label={tx('水门开多大')} value={gate} step={0.01} start={tx('关水')} end={tx('开水')} onChange={setGate} readout={`${tx('每秒')} ${hz.toFixed(0)} ${tx('次')}`} note={`${seen.rpm} ${tx('圈/分')} × 40 ${tx('对磁铁')} ÷ 60 ${tx('秒')}${real ? ` · ${tx('真实速度')}` : ` · ${tx('画面放慢')} ${SLOWER[view]} ${tx('倍')}`}`} />
        </>
      )}

      {mode === 'line' && (
        <>
          <WorldTitle kicker={tx('三峡到上海，1000 多公里')} title={tx(reached ? '电压越高，路上丢得越少' : '为什么要用高压？')} text={tx(reached ? '电压高 10 倍，电流就小 10 倍，路上丢的少 100 倍。高压也得离地面更远，所以铁塔这么高。' : '送的是同样多的电。电压太低，电全在路上变成了热，小镇一片黑。把电压往上拖。')}>
            {reached && <Action primary icon={ArrowRight} onClick={() => enter('wire')}>{tx('电线里有什么在跑？')}</Action>}
          </WorldTitle>
          <div className="pg-share" data-experience-overlay="true"><span><em>{tx('丢在路上')}</em><b>{percent(loss)}</b></span><i><u style={{ width: `${loss * 100}%` }} /></i><span><em>{tx('送到小镇')}</em><b>{percent(arrives)}</b></span></div>
          <Transport label={tx('两根线之间的电压')} value={volt} step={0.002} start={tx('低')} end={tx('高')} onChange={v => setVolt(Math.abs(v - sliderAt(REAL)) < 0.012 ? sliderAt(REAL) : v)} readout={kilovolts(voltsAt(volt), tx)} note={tx(Math.abs(volt - sliderAt(REAL)) < 0.002 ? '真的线路就用这个电压，送的是直流电。' : '按真实线路的长度和粗细计算。电线发红、铁塔变样为示意。')} />
        </>
      )}

      {mode === 'wire' && (
        <>
          <Tabs label={tx('电线那头接着什么')} value={flow} onChange={pour} tabs={[{ id: 'kettle', label: tx('烧水壶') }, { id: 'lamp', label: tx('台灯') }, { id: 'walk', label: tx('一直往前走') }]} />
          {seen.pushed ? <WorldTitle kicker={tx('你在推电子')} title={tx('一推，那头就亮')} text={tx('整根线里的电子像自行车链条，一动全都动。灯亮不用等哪颗电子从电厂走过来。')}><Action icon={ArrowCounterClockwise} onClick={() => cast.wire.choose(flow)}>{tx('松手，看它自己晃')}</Action></WorldTitle>
            : flow === 'walk' ? <WorldTitle kicker={tx('如果电子一直往前')} title={tx('一小时，走不到 1 米')} text={tx('三峡到上海那条线，电子就是一直往前的。从大坝走到上海，要 930 年左右。苏轼在世时出发的那颗，今天刚到。')}><Action primary icon={ArrowRight} onClick={() => enter('beat')}>{tx('谁在打拍子？')}</Action></WorldTitle>
            : flow === 'lamp' ? <WorldTitle kicker={tx('10 瓦的灯')} title={tx('晃得更小了')} text={tx('来回只有 12 纳米，放到最大也看不出来。灯照样亮。')}><Action primary icon={ArrowRight} onClick={() => pour('walk')}>{tx('让它一直往前走')}</Action></WorldTitle>
            : <WorldTitle kicker={tx('家里的电线，磨平了放大看')} title={tx('电子几乎没动')} text={tx('水壶正在烧水。染成蓝色的这一排电子，只是原地来回晃，晃动只有头发丝的三十分之一。拖一下，你来推。')}><Action primary icon={ArrowRight} onClick={() => pour('walk')}>{tx('让它一直往前走')}</Action></WorldTitle>}
          <span ref={hair} className="pg-label pg-hair"><b>{tx('一根头发')}</b></span>
          <span className="pg-lens" data-experience-overlay="true" data-off={!seen.open || undefined}>{seen.watts} W</span>
          <Transport label={tx('放大')} value={zoom} step={0.002} start={tx('远')} end={tx('近')} onChange={v => { zoomed.current = true; setZoom(v) }} readout={field(fieldAt(zoom), tx)} note={flow === 'walk' ? tx('真实速度。电子的样子为示意。') : `${tx('来回')} ${shakeText(flow)} · ${tx('放慢 50 倍，大小没有放大')}`} />
        </>
      )}

      {mode === 'beat' && (
        <>
          {!strobe ? <WorldTitle kicker={tx('同一张电网里的发电机')} title={tx('有快有慢，看不清')} text={tx('最大的一分钟转 75 圈，最小的转 500 圈。来，打开一盏每秒闪 50 次的灯。')}>
            <Action primary icon={Lightbulb} onClick={() => setStrobe(true)}>{tx('打开频闪灯')}</Action>
          </WorldTitle> : seen.since < 0 ? <WorldTitle kicker={tx('其实都还在转')} title={tx('一下子全停住了')} text={tx('不管大小，每台每秒都正好扫过 50 对磁铁。灯每闪一次，磁铁都回到原来的样子。整张电网，踩着同一个拍子。')}>
            <Action primary icon={Power} onClick={() => cast.beat.trip()}>{tx('让一座大电站突然停下')}</Action><Action icon={Lightbulb} onClick={() => setStrobe(false)}>{tx('关掉频闪灯')}</Action>
          </WorldTitle> : seen.since < 22 ? <WorldTitle kicker={tx('少了 300 万千瓦')} title={tx('所有机器一起慢了')} text={tx('盯着红蓝两色的磁铁：每一台都在往后退，退得一样多。不到 3 秒，别的电站就把缺的电补上了。')} />
          : <WorldTitle kicker={tx('谁在替你推磁铁')} title={tx('它们一起替你推')} text={tx('你每开一盏灯，所有机器都会慢一点点，小到量不出来，再一起补上。2018 年初，欧洲的电网一直慢了一点，靠它走的钟慢了将近 6 分钟。')}>
            <Action primary icon={MagnetStraight} onClick={() => enter('magnet')}>{tx('再推一次磁铁')}</Action><Action icon={ArrowCounterClockwise} onClick={() => cast.beat.trip()}>{tx('再停一次')}</Action>
          </WorldTitle>}
          {!strobe && WHEEL_FACTS.map((w, i) => <span key={w.poles} className="pg-label" ref={el => { wheels.current[i] = el }}><b>{w.rpm} {tx('圈/分')}</b></span>)}
          {strobe && <div className="pg-pulse wk-glass" data-experience-overlay="true"><span><b>{seen.hz.toFixed(2)}</b> {tx('次/秒')}</span><svg viewBox="0 0 160 46" preserveAspectRatio="none" aria-hidden="true"><path d="M0 15H160" /><polyline ref={trace} points="0,15 160,15" /></svg><span>{tx('插电的钟慢了')} {seen.late.toFixed(3)} {tx('秒')}</span><small>{tx('按 1 亿千瓦的电网计算，反应快慢为教学假设。机器大小为示意。')}</small></div>}
        </>
      )}

      {seen.waiting && <p className="pg-wait" role="status">{tx(cast.plant.failed ? '网络不太顺，正在重试' : '马上就好')}</p>}

      <ModeBar label={tx('选择看哪里')} value={mode} onChange={enter} modes={[{ id: 'magnet', label: tx('磁铁'), icon: MagnetStraight }, { id: 'station', label: tx('发电机'), icon: Fan }, { id: 'line', label: tx('高压线'), icon: Broadcast }, { id: 'wire', label: tx('电子'), icon: Atom }, { id: 'beat', label: tx('同一拍'), icon: Metronome }]} />
      {mode === 'magnet' && <Hint>{tx(touch ? '上下拖动' : '上下拖动 · 或按空格键')}</Hint>}
      {(mode === 'station' && !flying || mode === 'beat') && <Hint>{tx('拖动转一圈 · 滚轮或双指缩放')}</Hint>}
    </WorldStage>
  )
}
const round = (x: number) => Math.round(x * 1000) / 1000
const percent = (x: number) => x > 0.0995 && x < 0.995 || x === 0 || x === 1 ? `${Math.round(x * 100)}%` : `${(x * 100).toFixed(1)}%`
const kilovolts = (v: number, tx: (s: string) => string) => { const k = v / 1000; return `${k < 100 ? k.toFixed(0) : k < 995 ? Math.round(k / 5) * 5 : Math.round(k / 10) * 10} ${tx('千伏')}` }
const field = (um: number, tx: (s: string) => string) => `${tx('画面高')} ${um >= 1000 ? `${(um / 1000).toFixed(1)} mm` : `${um.toFixed(0)} µm`}`
const shakeText = (flow: Flow) => { const m = shake(currentOf(WATTS[flow]), HOUSE.wire); return m > 1e-7 ? `${(m * 1e6).toFixed(1)} µm` : `${(m * 1e9).toFixed(0)} nm` }
