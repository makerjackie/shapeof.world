import {
  ArrowCounterClockwise, ArrowLeft, ArrowUUpLeft, Drop, Eyedropper, Flask,
  Gauge, Info, MagnifyingGlassPlus, Palette, Pause, Play, Scales, Snowflake, Wind,
} from '@phosphor-icons/react'
import { useCallback, useEffect, useState } from 'react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState } from '~/components/experiences/useShareableState'
import { Action, Hint, Pin, StepBar, Tabs, Tool, Tools, Transport, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { useI18n } from '~/i18n'
import { useExperienceI18n } from '~/i18n/experience'
import { decodeShareState, encodeShareState, SHARE_STATE_PARAM } from '~/lib/share-state'
import { parseWorldPath } from '~/lib/world-urls'
import { Atlas, address } from './Atlas'
import { Reactor, reactorFrom } from './atlas-runner'
import type { ReactionId } from './chemistry/atlas'
import { scarcePartner } from './bench'
import { frameFor, type Viewport } from './layout'
import { tracksFor } from './micro'
import type { Experiment, LabFrame } from './frame'
import { Runner } from './runner'
import { featured, route } from './tour'
import { publish } from './share'
import { openSample, useAddress } from './useAddress'
import { describe, formulas, ionName, messageText, quantity } from './words'
import { Panels } from './Panels'
import { Indicator, UnderGlass, Weigh, YieldCurve, type Controls } from './Readings'
import { Scene } from './Scene'
import './styles/beaker-lab.css'

function TryIt({ lab, ui }: Controls) {
  const tx = useExperienceI18n(), { stop, shown, lens } = ui
  if (lens.open) return <Action outline icon={ArrowLeft} onClick={() => {
    if (lab.frozen) lab.zoom(false)
    else if (stop === 'ions' && !ui.focus && ui.reading.solid > 0) lab.enter('limit')
    else if (stop === 'carbon' && !ui.focus && ui.reading.generated > 0) lab.enter('balance', true)
    else lab.zoom(false)
  }}>{tx('回到烧杯')}</Action>
  if (lab.frozen) return <Action outline icon={ArrowLeft} onClick={() => lab.select('A')}>{tx('切回 A 杯')}</Action>
  if (ui.flowing || ui.busy) return <Action outline icon={ui.paused ? Play : Pause} onClick={() => lab.pause()}>{tx(ui.paused ? '继续' : '暂停')}</Action>
  if (stop === 'balance') return null
  if (stop === 'snow') {
    const partner = scarcePartner(ui.bench[ui.cup]?.changes.at(-1))
    if (partner) {
      if (lab.invalid({ reagent: partner, ml: ui.amount, x: ui.aim }))
        return <Action outline icon={Info} onClick={() => lab.toggle('facts')}>{tx('看懂读数')}</Action>
      return <Action outline icon={ui.bench.B ? Eyedropper : Scales} onClick={() => lab.replenish()}>
        {partner === 'calcium' ? tx(ui.bench.B ? '补一点钙' : '留样，再补钙') :
          tx(ui.bench.B ? '补碳酸根' : '留样，再补碳酸根')}
      </Action>
    }
  }
  if ((stop === 'snow' && ui.reading.solid > 0) || (stop === 'gas' && ui.reading.generated > 0) || (stop === 'blank' && shown))
    return <Action outline icon={MagnifyingGlassPlus} onClick={() => lab.zoom(true)}>
      {tx(stop === 'snow' ? '钻进白云' : stop === 'gas' ? '跟住一个碳' : '看水里的盐')}</Action>
  if (stop === 'limit' && shown) return <Action outline icon={Eyedropper} onClick={() => { lab.enter('supply'); lab.show() }}>{tx('补一点钙')}</Action>
  if (stop === 'supply' && shown) return <Action outline icon={Scales} onClick={() => lab.toggle('compare')}>{tx('改变起始用量')}</Action>
  if (stop === 'ph' && shown) return <Action outline icon={Drop} onClick={() => lab.drop('base')}>{tx('再加一滴碱')}</Action>
  if (stop === 'dilute' && shown) return <Action outline icon={Info} onClick={() => lab.toggle('facts')}>{tx('看懂读数')}</Action>
  if (!shown && (ui.reagent !== featured(stop) || ui.amount !== 1))
    return <Action outline icon={Drop} onClick={() => lab.drop()}>{tx('滴一滴')} · {formulas[ui.reagent]}</Action>
  const label = stop === 'limit' ? '连续滴加' : stop === 'supply' ? '补一点钙' : stop === 'dilute' || stop === 'blank' ? '加清水'
    : stop === 'ph' ? '逐滴加碱' : stop === 'gas' ? '滴加醋酸' : '滴一滴'
  return <Action outline icon={Drop} onClick={() => lab.show()}>{tx(label)}</Action>
}

function MicroControls({ ui, lab, frame }: Controls & { frame: LabFrame }) {
  const tx = useExperienceI18n()
  const lens = ui.lens
  const tracks = tracksFor(frame.active)
  return <>
    <div className="bl-tracks" data-experience-overlay="true">
      <Tabs label={tx('选择追踪对象')} value={lens.track} onChange={t => lab.follow(t, false)}
        tabs={tracks.map(id => ({ id, label: ionName[id] }))} />
      <Tool icon={Info} label={tx('查看粒子读数')} onClick={() => lab.toggle('particle')} pressed={ui.panel === 'particle'} />
    </div>
    <Transport label={tx('微观回放')} value={lens.progress} playing={lens.playing} onPlay={() => lab.playFilm()}
      playLabel={tx(lens.playing ? '暂停回放' : '播放回放')} onChange={v => lab.seek(v)}
      start={tx('之前')} end={tx('之后')} note={tx('整杯已暂停 · 粒子数量、尺度和速度为示意')} />
  </>
}

function ToolsForCup({ ui, lab, opening }: Controls & { opening: boolean }) {
  const tx = useExperienceI18n()
  return <Tools>
    <Tool icon={Flask} label={tx('自由加料')} pressed={ui.panel === 'bench'} onClick={() => lab.toggle('bench')} />
    <Tool icon={ui.paused ? Play : Pause} label={tx(ui.paused ? '继续' : '暂停')} onClick={() => lab.pause()} />
    {!opening && <>
      <Tool icon={Gauge} label={tx(ui.slow ? '恢复原速' : '四分之一速')} pressed={ui.slow} onClick={() => lab.speed()} />
      <Tool icon={Scales} label={tx('留样与分杯')} pressed={ui.panel === 'compare'} onClick={() => lab.toggle('compare')} />
      <Tool icon={Info} label={tx('看懂读数')} pressed={ui.panel === 'facts'} onClick={() => lab.toggle('facts')} />
      {(!!ui.bench.log.length || ui.busy) && <Tool icon={ArrowUUpLeft} label={tx('撤销上次操作')} onClick={() => lab.undo()} />}
      <Tool icon={ArrowCounterClockwise} label={tx('复位')} onClick={() => lab.reset()} />
    </>}
  </Tools>
}

export function BeakerLab({ controls }: { controls: ExperienceControls }) {
  const incoming = useIncomingShareState()
  const [lab] = useState(() => new Runner(openSample(incoming)))
  const [book, setBook] = useState(() => reactorFrom(incoming))
  useEffect(() => {
    const restore = () => {
      if (parseWorldPath(location.pathname)?.worldId !== 'beaker-lab') return
      const data = decodeShareState(new URL(location.href).searchParams.get(SHARE_STATE_PARAM))
      const rx = reactorFrom(data)
      if (book && !rx) lab.restore(openSample(data))
      setBook(rx)
    }
    window.addEventListener('popstate', restore)
    return () => window.removeEventListener('popstate', restore)
  }, [book, lab])
  const choose = (id: ReactionId) => {
    if (book?.reactionId === id) { book.toggle(null); return }
    lab.toggle(null)
    const next = new Reactor(id)
    address(encodeShareState(next.share()), true)
    setBook(next)
  }
  const leave = () => {
    address(encodeShareState(publish(lab.state)), true)
    setBook(null)
  }
  return book ? <Atlas controls={controls} lab={book} choose={choose} leave={leave}/> :
    <BenchStage controls={controls} lab={lab} choose={choose}/>
}

function BenchStage({ controls, lab, choose }: { controls: ExperienceControls; lab: Runner; choose: (id:ReactionId) => void }) {
  const tx = useExperienceI18n(), { locale } = useI18n()
  const [ui, setUI] = useState(() => lab.view())
  const [viewport, setSize] = useState<Viewport>({ width: 1280, height: 800, dpr: 1, clean: false, quality: 'high', locale })
  const update = useCallback(() => setUI(lab.view()), [lab])
  const frame = frameFor(lab, viewport), a = ui.reading, c = frame.active
  const [title, text] = describe(ui, frame)
  const opening = ui.stop === 'snow' && !ui.lens.open && !ui.bench.log.length && !ui.busy
  const packed = useShareableState({
    state: publish(ui), summary: [tx(title), quantity(ui, a)].join(' · '),
    question: tx('两杯透明的液体，白色的东西从哪儿来？'),
  })
  useAddress(lab, ui, packed)
  const chapters = [
    { id: 'snow', label: tx('沉淀'), icon: Snowflake },
    { id: 'gas', label: tx('放气'), icon: Wind },
    { id: 'ph', label: tx('变色'), icon: Palette },
    { id: 'blank', label: tx('对照'), icon: Scales },
  ] as const
  const steps: Step<Experiment>[] = route.map(([id, chapter, name]) => ({
    id, chapter, title: tx(name), enter: () => lab.enter(id),
    show: id === 'ions' || id === 'carbon' ? undefined : () => lab.show(),
    seconds: id === 'limit' ? 9 : id === 'snow' && !ui.shown ? 4 : 7,
  }))
  const onLens = ui.lens.open
  const canZoom = !onLens && !ui.busy && !ui.panel && !opening &&
    (a.solid > 0 || a.generated > 0 || ui.stop === 'blank' && ui.shown)
  const pin = ui.bench.mode === 'snow' ? '追踪白云里的离子' : ui.bench.mode === 'gas' ? '追踪气泡里的碳' : '观察盐离子'
  return <WorldStage id="beaker-lab" label={tx('烧杯里下雪了')} controls={controls} shade="none">
    <div className="bl-lab" data-state={ui.stop} data-open={opening || undefined} data-panel={ui.panel ?? undefined}
      data-micro={onLens || undefined} data-busy={ui.busy || undefined} data-cup={ui.cup} data-paired={ui.bench.B ? frame.cups.length : undefined} data-paused={ui.paused || undefined}
      data-slow={ui.slow || undefined} data-dye={ui.indicator} data-lang={locale}>
      <Scene lab={lab} locale={locale} label={tx(onLens ? '微观粒子，点选或拖动回放' : '实验台，轻点或拖动滴管，划动杯中液体来轻搅')}
        onUpdate={update} onSize={setSize} />
      <WorldTitle key={ui.stop + String(onLens) + String(opening)} opening={opening} title={tx(title)} text={tx(text)}
        kicker={onLens ? tx('粒子数量、尺度和速度为示意') : undefined}
        more={!ui.panel && !onLens && !lab.frozen ? <>
          {(ui.stop === 'supply' || ui.stop === 'limit') && <YieldCurve ui={ui} />}
          {ui.stop === 'balance' && <Weigh ui={ui} lab={lab} />}
          {(ui.stop === 'ph' || ui.stop === 'dilute') && <Indicator ui={ui} lab={lab} />}
        </> : undefined}>
        <TryIt ui={ui} lab={lab} />
        {opening && <Action icon={Flask} onClick={() => lab.toggle('reactions')}>{tx('常见反应')}</Action>}
      </WorldTitle>
      {onLens ? <MicroControls lab={lab} ui={ui} frame={frame} /> : <>
        {!opening && !ui.panel && !viewport.clean && <UnderGlass lab={lab} ui={ui} frame={frame} />}
        {canZoom && <Pin label={tx(pin)} x={c.focus.x + Math.min(c.width * .155, 68)} y={c.focus.y} onClick={() => lab.zoom(true)} />}
        <ToolsForCup lab={lab} ui={ui} opening={opening} />
        {opening && <Hint>{tx('拖动滴管选落点 · 长按连续滴加')}</Hint>}
        {!opening && !ui.panel && <div className="bl-state" data-experience-overlay="true" aria-live="polite">
          {ui.paused && <span><Pause weight="fill" aria-hidden="true"/>{tx('已暂停')}</span>}{ui.slow && <span>0.25×</span>}
          {a.ph == null && !lab.frozen && <span>{tx('滴管')} · {formulas[ui.reagent]} · {ui.amount} mL</span>}
        </div>}
      </>}
      <Panels ui={ui} lab={lab} choose={choose} />
      <div className="bl-alert" data-experience-overlay="true" role="status" aria-atomic="true">
        {ui.message && <span>{tx(messageText[ui.message])}</span>}
      </div>
      <StepBar world="beaker-lab" label={tx('选择实验')} chapters={chapters} steps={steps} now={ui.stop} shown={ui.shown} />
    </div>
  </WorldStage>
}
