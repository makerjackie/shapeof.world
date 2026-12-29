import { ArrowCounterClockwise, ArrowLeft, ArrowUUpLeft, CirclesThree, Flask, Info, Palette, Play, Snowflake } from '@phosphor-icons/react'
import { useCallback, useEffect, useState } from 'react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState } from '~/components/experiences/useShareableState'
import { Action, Hint, Pin, StepBar, Tabs, Tool, Tools, Transport, WorldStage, WorldTitle, type Step as Page } from '~/components/experiences/world-kit'
import { useI18n } from '~/i18n'
import { useExperienceI18n } from '~/i18n/experience'
import { decodeShareState, encodeShareState, SHARE_STATE_PARAM } from '~/lib/share-state'
import { parseWorldPath } from '~/lib/world-urls'
import { Atlas, address } from './Atlas'
import { Reactor, reactorFrom } from './atlas-runner'
import type { ReactionId } from './chemistry/atlas'
import { frameFor, type Viewport } from './layout'
import { tracksFor } from './micro'
import type { Experiment, LabFrame } from './frame'
import { Runner } from './runner'
import { route, step } from './tour'
import { publish } from './share'
import { openSample, useAddress } from './useAddress'
import { describe, ionName, messageText, quantity } from './words'
import { Panels } from './Panels'
import { BottleButtons, Falls, UnderGlass, type Controls } from './Readings'
import { Scene } from './Scene'
import './styles/beaker-lab.css'

/** At most one thing to press beside the words. Pouring is done with the bottles. */
function TryIt({ lab, ui }: Controls) {
  const tx = useExperienceI18n(), last = route[route.length - 1][0]
  if (ui.lens.open) return <Action outline icon={ArrowLeft} onClick={() => lab.zoom(false)}>{tx('回到烧杯')}</Action>
  if (lab.frozen) return <Action outline icon={ArrowLeft} onClick={() => lab.select('A')}>{tx('回到现在这杯')}</Action>
  if (ui.paused) return <Action outline icon={Play} onClick={() => lab.pause()}>{tx('继续')}</Action>
  if (ui.stop === last && ui.shown && !ui.busy)
    return <Action outline icon={Flask} onClick={() => lab.toggle('reactions')}>{tx('另外八种反应')}</Action>
  return null
}

function MicroControls({ ui, lab, frame }: Controls & { frame: LabFrame }) {
  const tx = useExperienceI18n(), lens = ui.lens, tracks = tracksFor(frame.active)
  return <>
    {tracks.length > 1 && <div className="bl-tracks" data-experience-overlay="true">
      <Tabs label={tx('跟住哪一个')} value={lens.track} onChange={t => lab.follow(t)}
        tabs={tracks.map(id => ({ id, label: ionName[id] }))} />
    </div>}
    <Transport label={tx('微观回放')} value={lens.progress} playing={lens.playing} onPlay={() => lab.playFilm()}
      playLabel={tx(lens.playing ? '暂停回放' : '播放回放')} onChange={v => lab.seek(v)}
      start={tx('之前')} end={tx('之后')} note={tx('粒子的大小、数量和快慢都是示意')} />
  </>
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

function BenchStage({ controls, lab, choose }: { controls: ExperienceControls; lab: Runner; choose: (id: ReactionId) => void }) {
  const tx = useExperienceI18n(), { locale } = useI18n()
  const [ui, setUI] = useState(() => lab.view())
  const [viewport, setSize] = useState<Viewport>({ width: 1280, height: 800, dpr: 1, clean: false, quality: 'high', locale })
  const update = useCallback(() => setUI(lab.view()), [lab])
  const frame = frameFor(lab, viewport), a = ui.reading, c = frame.active
  const [title, text] = describe(ui, frame)
  const onLens = ui.lens.open, bench = ui.bench
  const opening = ui.stop === 'snow' && !onLens && !bench.log.length && !ui.busy
  const [name, value] = quantity(ui, a)
  const packed = useShareableState({
    state: publish(ui), summary: [tx(title), tx(name) + ' ' + value].join(' · '),
    question: tx('两杯透明的液体，白色的东西从哪儿来？'),
  })
  useAddress(lab, ui, packed)
  const chapters = [
    { id: 'snow', label: tx('下雪'), icon: Snowflake },
    { id: 'gas', label: tx('冒泡'), icon: CirclesThree },
    { id: 'ph', label: tx('变色'), icon: Palette },
  ] as const
  const steps: Page<Experiment>[] = route.map(([id, chapter, label]) => ({
    id, chapter, title: tx(label), enter: () => lab.enter(id),
    show: id === 'ions' ? undefined : () => lab.show(),
    seconds: id === 'limit' && ui.shown ? 12 : id === 'snow' && !ui.shown ? 4 : 8,
  }))
  const canZoom = !onLens && !ui.busy && !ui.panel && (a.solid > 0 || a.generated > 0 || bench.mode === 'blank' && ui.shown)
  return <WorldStage id="beaker-lab" label={tx('烧杯里下雪了')} controls={controls} shade="none">
    <div className="bl-lab" data-state={ui.stop} data-open={opening || undefined} data-panel={ui.panel ?? undefined}
      data-micro={onLens || undefined} data-busy={ui.busy || undefined} data-cup={ui.cup} data-paired={bench.B ? 'true' : undefined}
      data-paused={ui.paused || undefined} data-dye={ui.indicator} data-lang={locale}>
      <Scene lab={lab} locale={locale} label={tx(onLens ? '放大看粒子，点选或拖动回放' : '实验台。点瓶子倒一份，在杯里划一下搅一搅')}
        onUpdate={update} onSize={setSize} />
      <WorldTitle key={ui.stop + String(onLens) + String(opening)} opening={opening} title={tx(title)} text={tx(text)}
        more={!ui.panel && !onLens && !lab.frozen && (ui.stop === 'supply' || ui.stop === 'limit') ? <Falls ui={ui} /> : undefined}>
        <TryIt ui={ui} lab={lab} />
      </WorldTitle>
      {onLens ? <MicroControls lab={lab} ui={ui} frame={frame} /> : <>
        {!ui.panel && !viewport.clean && <BottleButtons frame={frame} pour={id => { lab.grab(id); lab.tip(); lab.grab(null) }} />}
        {!opening && !ui.panel && !viewport.clean && <UnderGlass lab={lab} ui={ui} frame={frame} />}
        {canZoom && <Pin label={tx('放大看看')} x={c.focus.x + Math.min(c.width * .155, 68)} y={c.focus.y} onClick={() => lab.zoom(true)} />}
        {!opening && <Tools>
          <Tool icon={Info} label={tx('怎么回事')} pressed={ui.panel === 'facts'} onClick={() => lab.toggle('facts')} />
          {(!!bench.log.length || ui.busy) && <Tool icon={ArrowUUpLeft} label={tx('退一步')} onClick={() => lab.undo()} />}
          <Tool icon={ArrowCounterClockwise} label={tx('重来')} onClick={() => lab.reset()} />
        </Tools>}
        {!opening && !ui.panel && <Hint>{tx('点瓶子倒一份，按住一直倒')}</Hint>}
      </>}
      <Panels ui={ui} lab={lab} choose={choose} />
      <div className="bl-alert" data-experience-overlay="true" role="status" aria-atomic="true">
        {ui.message && ui.message !== 'paused' && <span>{tx(messageText[ui.message])}</span>}
      </div>
      <StepBar world="beaker-lab" label={tx('选择实验')} chapters={chapters} steps={steps} now={step(ui.stop)} shown={ui.shown} />
    </div>
  </WorldStage>
}
