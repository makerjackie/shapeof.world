import { useEffect, useImperativeHandle, useRef, useState, type RefObject } from 'react'
import { ArrowCounterClockwise, Pause, Play } from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { Action, Slider, WorldTitle } from '~/components/experiences/world-kit'
import { useWorldReducedMotion } from '~/lib/world-motion'
import { useShareableState } from '~/components/experiences/useShareableState'
import { useExperienceI18n } from '~/i18n/experience'
import type { Observation } from './thermal'
import { ThermalWindow } from './components/ThermalWindow'
import { AnatomyCard, AnatomyPins } from './components/AnatomyOverlay'
import { ExperimentPanel, type Experiment } from './components/ExperimentPanel'
import { InspectionPanel } from './components/InspectionPanel'
import { InstrumentPanel } from './components/InstrumentPanel'
import { ModelNotes } from './components/ModelNotes'
import { MoleculePanel } from './components/MoleculePanel'
import { PlaneControls } from './components/PlaneControls'
import { INITIAL_SLICE, type Reading, type Slice } from './fields'
import { STOPS, labAt, publishSetup, stationAt, type FlameStep, type Setup } from './journey'
import { stationForReading } from './molecules'
import type { CampfireRuntime } from './runtime.js'
import { useFireRuntime, type Quality } from './useFireRuntime'

type Props = {
  audioGesture: RefObject<boolean>
  step: FlameStep
  observation: Observation
  onRead(nm: number): void
  onReset(): void
  home: RefObject<Setup>
  navigate: RefObject<((next: FlameStep) => void) | null>
  onStep(step: FlameStep): void
  controls: ExperienceControls
  onCover(open: boolean): void
}

export function FireScene({ step, home, navigate, onStep, controls, onCover, observation, onRead, onReset, audioGesture }: Props) {
  const tx = useExperienceI18n()
  const [entry] = useState(() => home.current)
  const heldBeforeComparison = useRef(entry.paused)
  const [speed,setSpeed] = useState(entry.speed)
  const calm = useWorldReducedMotion()
  const [paused,setPaused] = useState(entry.paused || calm)
  useEffect(() => {
    if (calm) {
      setPaused(true)
      heldBeforeComparison.current = true
    }
  },[calm])
  const [enhance,setBlue] = useState(entry.blue)
  const blue = enhance || step === 'root'
  const [slice,setSlice] = useState(entry.at === step ? entry.slice : { ...INITIAL_SLICE })
  const [experiment,setExperiment] = useState<Experiment>({ fuel:entry.fuel, gravity:entry.gravity, event:'none' })
  const [reading,setReading] = useState<Reading | null>(null)
  const [molecule,setMolecule] = useState<Reading | null>(null)
  const [saved,setSaved] = useState<Reading | null>(null)
  const [pair,setPair] = useState<{ yellow: Reading; base: Reading } | null>(null)
  const [notes,setNotes] = useState(false)
  const menu = useRef<HTMLDetailsElement>(null)
  const revision = useRef(0)
  const first = useRef(true)
  const station = stationAt(step)
  const pins = step === 'pins' || !!station
  const lab = labAt(step)
  const spectrum = step === 'spectrum'
  const metersOpen = step === 'meters'
  const covered = !!molecule || notes
  const interact = controls.registerInteraction
  const setup: Setup = {
    at:step, paused, speed, blue:enhance, slice, fuel:experiment.fuel, gravity:experiment.gravity,
    probe:reading?.position, observation:spectrum ? observation : undefined,
  }
  const fire = useFireRuntime({ setup, covered, audioGesture, onInteract:interact, onReading:setReading, onReady(engine) {
    // Never compare two readings from different simulation instances.
    revision.current++
    setPair(null)
    setSaved(null)
    const restoring = first.current && entry.at === step
    first.current = false
    engine.setBlue(blue)
    if (step === 'compare') void compare(engine)
    else if (slice.enabled) {
      engine.setSlice(slice)
      if (restoring && entry.probe) void engine.probeAt(entry.probe)
    } else if (station) engine.selectAnnotation(station)
    else if (pins) engine.setAnnotations(true)
    else if (step === 'section') inspect(engine)
    if (step === 'wind' && !paused) startWind(engine)
    else stopWind()
    if (restoring && entry.pose) engine.setPose(entry.pose)
  } })
  const { runtime, meters, stage, failure } = fire
  setup.pose = fire.pose ?? (entry.at === step ? entry.pose : undefined)
  home.current = setup
  useShareableState({ state:publishSetup(setup), summary:tx(STOPS.find(s => s.id === step)!.title) })
  useEffect(() => { onCover(covered) },[covered,onCover])
  useEffect(() => { runtime.current?.setBlue(blue) },[blue,runtime])
  const close = () => { if (menu.current) menu.current.open = false }
  const play = (hold: boolean) => {
    setPaused(hold)
    runtime.current?.setPlayback(hold,speed)
  }
  const fuel = (amount: number) => {
    interact()
    runtime.current?.setFuel(amount)
    setExperiment(e => ({ ...e, fuel:amount, event:amount ? 'fuel' : 'off' }))
    play(false)
  }
  const gravity = (value: number, resume = true) => {
    interact()
    stopWind()
    runtime.current?.setGravity(value)
    setExperiment(e => ({ ...e, gravity:value, event:'gravity' }))
    if (resume) play(false)
  }
  const update = (patch: Partial<Slice>) => {
    interact()
    if (patch.enabled === false && !lab) { move('watch'); return }
    if (patch.offset !== undefined || patch.horizontal !== undefined) revision.current++
    runtime.current?.setSlice(patch)
    setSlice(prev => ({ ...prev,...patch }))
  }
  function inspect(engine: CampfireRuntime) {
    const result = engine.selectAnnotation('yellow',true)
    const plane = { ...(result?.slice ?? INITIAL_SLICE), enabled:true, field:'temperature' as const }
    if (result) engine.setSlice({ field:plane.field })
    else engine.setSlice(plane)
    setSlice(plane)
  }
  async function compare(engine: CampfireRuntime) {
    const ticket = ++revision.current
    play(true)
    const one = engine.selectAnnotation('yellow',true)
    setPair(null)
    if (!one?.available) { inspect(engine); return }
    const mark = await engine.probeAt(one.position)
    if (revision.current !== ticket || runtime.current !== engine) return
    setSaved(mark && !mark.solid ? mark : null)
    const two = engine.selectAnnotation('root',true)
    if (two) {
      engine.setSlice({ field:'temperature' })
      setSlice({ ...two.slice, field:'temperature' })
      if (!two.available || !mark || mark.solid) return
      const base = await engine.probeAt(two.position)
      if (base && !base.solid && mark.time === base.time && revision.current === ticket && runtime.current === engine) {
        setPair({ yellow:mark, base })
      }
    }
  }
  const save = async () => {
    const engine = runtime.current
    if (!engine || !reading) return
    interact()
    play(true)
    const ticket = ++revision.current
    const mark = await engine.probeAt(reading.position)
    if (mark && !mark.solid && revision.current === ticket && runtime.current === engine) {
      setSaved(mark)
      setReading(mark)
    }
  }
  const position = (where: 'yellow' | 'root') => {
    const result = runtime.current?.selectAnnotation(where,true)
    if (!result) return
    interact()
    revision.current++
    runtime.current?.setSlice({ field:slice.field })
    setSlice({ ...result.slice, field:slice.field })
  }
  const section = () => {
    if (!station) return
    interact()
    const result = runtime.current?.selectAnnotation(station,true)
    if (result) { setSlice(result.slice); onStep('section') }
  }
  function startWind(engine: CampfireRuntime) {
    const windUntil = engine.gust()
    setExperiment(e => ({ ...e, event:'wind', windUntil }))
  }
  function stopWind() {
    runtime.current?.stopWind()
    setExperiment(e => e.windUntil ? { ...e, windUntil:0, event:'none' } : e)
  }
  const gust = () => {
    interact()
    play(false)
    if (runtime.current) startWind(runtime.current)
  }

  function move(next: FlameStep) {
    close()
    interact()
    revision.current++
    const engine = runtime.current
    if (step !== next || next === 'supply') stopWind()
    const nextStation = stationAt(next)
    const section = next === 'section' || next === 'compare'
    onStep(next)
    setPair(null)
    setReading(null)
    if (!section) setSaved(null)
    if (next === 'compare' && step !== 'compare') heldBeforeComparison.current = paused
    if (step === 'compare' && next !== 'compare') play(heldBeforeComparison.current)
    engine?.setAnnotations(false)
    engine?.setSlice({ enabled:false })
    setSlice({ ...INITIAL_SLICE, enabled:section })
    if (nextStation) engine?.selectAnnotation(nextStation)
    else if (next === 'pins') engine?.setAnnotations(true)
    else if (next === 'section' && engine) inspect(engine)
    else if (next === 'compare' && engine) void compare(engine)
    else if (next === 'wind' && engine && !paused) startWind(engine)
    else if (next === 'gravity') gravity(.2,false)
    else if (next === 'supply') {
      setExperiment(e => ({ ...e, event:'none' }))
    }
    else if (next === 'watch') engine?.resetCamera()
  }
  useImperativeHandle(navigate,() => move)
  const compact = spectrum || slice.enabled || !!station || metersOpen || lab
  const toggle = () => { interact(); play(!paused) }
  const playLabel = tx(paused ? '继续燃烧' : '暂停燃烧')
  const playButton = <button type="button" className="wk-round cf-play" aria-label={playLabel} title={playLabel} onClick={toggle}>
    {paused ? <Play weight="fill"/> : <Pause weight="fill"/>}
  </button>
  const modeTitle = tx(['准备点火','建立燃烧网格','让火烧起来'][Math.min(stage,2)])
  return <div className="cf-world cf-fire" data-section={slice.enabled} data-hands={lab} data-molecular={!!molecule}
    data-card={compact} data-anatomy={pins} data-ready={stage===3 && !failure} data-step={step}>
    <div className="cf-viewport" inert={covered}>
      <canvas key={fire.key} ref={fire.canvas} className="cf-canvas" tabIndex={0}
        aria-label={tx('篝火三维场景；拖动旋转，方向键转动，加减键缩放')}/>
      <PlaneControls slice={slice} move={offset => update({ offset })}/>
      {pins && <AnatomyPins active={station} onSelect={move}/>}
    </div>
    {!molecule && <WorldTitle key={'title-' + step} title={tx('篝火')} text={spectrum ? undefined : tx('最亮的地方一定最热吗？')}>
      {step === 'watch' && <Action outline onClick={() => move('spectrum')}>{tx('看火星的光谱')}</Action>}
      {playButton}
      <label className="cf-speed">{tx('时间')}<Slider label={tx('时间')} min={.1} step={.1} value={speed}
        onChange={v => { interact(); setSpeed(v) }}/><output>{speed.toFixed(1)}×</output></label>
    </WorldTitle>}
    <div className="cf-more-row" data-experience-overlay="true" inert={covered}>
      {(compact || pins) && <div className="cf-mini-play">{playButton}</div>}
      <details ref={menu} className="cf-more" onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) close() }}
        onKeyDown={e => { if (e.key==='Escape') close() }}>
        <summary>{tx('更多')}</summary><div>
          <button onClick={() => move('meters')} disabled={failure || stage !== 3}>{tx('仪器面板')}</button>
          <button onClick={() => { setNotes(true); close() }}>{tx('模型与读数')}</button>
          <button onClick={() => { move('watch'); fuel(1); gravity(1); setSpeed(1); setBlue(false); runtime.current?.setBlue(false) }}>
            <ArrowCounterClockwise size={15}/> {tx('还原篝火')}</button>
          <label htmlFor="cf-quality">{tx('画质')}</label>
          <select id="cf-quality" value={fire.quality} onChange={e => { fire.setQuality(e.target.value as Quality); close() }}>
            <option value="standard">{tx('流畅（默认）')}</option>
            <option value="fine">{tx('更多火焰细节')}</option>
            {!fire.unavailable && typeof navigator !== 'undefined' && 'gpu' in navigator && !!navigator.gpu && <>
              <option value="low">WebGPU · 64 × 96 × 64</option>
              <option value="med">WebGPU · 80 × 120 × 80</option>
            </>}
          </select>
          <small>{tx('更改画质会重新点火')}</small>
          {fire.unavailable && <small>{tx('已切换到兼容的实时网格。')}</small>}
          <small>{fire.stats.grid && fire.stats.grid + ' · '}{fire.stats.fps.toFixed(0)} fps</small>
        </div>
      </details>
    </div>
    {failure ? <aside className="cf-loading" role="alert">{tx('点火未完成')}<button onClick={fire.restart}>{tx('再试一次')}</button></aside>
      : stage<3 && <div className="cf-loading" role="status"><span>{modeTitle}</span><progress max={3} value={stage}/><small>{stage} / 3</small></div>}
    {spectrum && !covered && <ThermalWindow observation={observation} sparkK={meters?.spark.temperature}
      onRead={onRead} onReset={onReset} onClose={() => move('watch')}/>}
    {slice.enabled && !lab && !molecule && <InspectionPanel key={step} slice={slice} reading={reading} saved={saved}
      paused={paused} blue={blue} onSlice={update} onSave={save} onClear={() => setSaved(null)}
      onBlue={() => setBlue(!enhance)}
      pair={step === 'compare' ? pair : null} onCompare={position} onModel={() => setNotes(true)} onMolecules={() => { interact(); if (reading) setMolecule({ ...reading }) }}/>}
    {station && <AnatomyCard id={station} reading={reading} data={meters} onClose={() => move('pins')} onSection={section}/>}
    {lab && stage === 3 && !failure && <ExperimentPanel key={step} step={step} airVisible={slice.enabled} value={experiment} data={meters} reading={reading}
      onFuel={fuel} onGust={gust} onStill={stopWind} onGravity={gravity} onAir={() => {
        update({ ...INITIAL_SLICE, enabled:!slice.enabled, field:'air', horizontal:true, offset:.3 })
        setExperiment(e => ({ ...e,event:'wind' }))
      }} onMeters={() => move('meters')}/>}
    {metersOpen && <InstrumentPanel data={meters} onClose={() => move('watch')}/>}
    {blue && !covered && <p className="cf-blue-badge">{tx('蓝光增强显示')} ×40</p>}
    {notes && <ModelNotes gpu={fire.gpu} onClose={() => setNotes(false)}/>}
    {molecule && <MoleculePanel initial={stationForReading(molecule)} reading={molecule} onClose={() => setMolecule(null)}/>}
    {!pins && !lab && !spectrum && !metersOpen && !covered && <p className="cf-gesture" data-experience-overlay="true">
      {tx(slice.enabled ? '点剖面读数 · 拖动旋转 · 双指缩放' : '拖动旋转 · 滚动或双指缩放')}</p>}
    {fire.audioError && <p className="cf-audio-error" role="status">{tx('声音未能开启，请再点一次。')}</p>}
    <span className="cf-time" data-experience-overlay="true">t {(meters?.time ?? fire.stats.time).toFixed(1)} s</span>
  </div>
}
