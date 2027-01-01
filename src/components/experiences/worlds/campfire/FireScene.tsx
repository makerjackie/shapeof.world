import { useCollector } from '~/components/cabinet/collect'
import { useEffect, useImperativeHandle, useRef, useState, type RefObject } from 'react'
import { ArrowCounterClockwise, Info, Pause, Play } from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { Action, Hint, Tool, Tools, Transport, WorldTitle } from '~/components/experiences/world-kit'
import { useWorldReducedMotion } from '~/lib/world-motion'
import { useShareableState } from '~/components/experiences/useShareableState'
import { useExperienceI18n } from '~/i18n/experience'
import type { Mood } from './bed'
import { AnatomyCard, AnatomyPins } from './components/AnatomyOverlay'
import { InspectionPanel } from './components/InspectionPanel'
import { LookCloser } from './components/LookCloser'
import { ModelNotes } from './components/ModelNotes'
import { MoleculePanel } from './components/MoleculePanel'
import { PlaneControls } from './components/PlaneControls'
import { PowerCard } from './components/PowerCard'
import { ThermalWindow } from './components/ThermalWindow'
import { INITIAL_SLICE, type Reading, type Slice } from './fields'
import { mainStep, nearest, publishSetup, stationAt, STOPS, type FlameStep, type MainStep, type Setup, type Stop } from './journey'
import { stationForReading } from './molecules'
import type { CampfireRuntime } from './runtime.js'
import { START_NM, type Observation } from './thermal'
import { useFireRuntime } from './useFireRuntime'

/** What the bar at the bottom can ask of the fire. */
export type FireActions = { move(step: FlameStep): void; act(): void }

/** The words at each step: before the visitor has done its one thing, after, and once it is undone again. */
type Words = { text: string; action: string }
const WORDS: Record<Exclude<MainStep, 'watch' | 'water'>, { before: Words; after: Words; back?: Words }> = {
  log: {
    before: { text: '添一根柴，盯着它看。', action: '添一根柴' },
    after: { text: '先冒烟，后起火。热把木头里可燃的气赶了出来，火苗烧的是这些气。真实的木头要等几分钟，这里加快了。', action: '再看一遍' },
  },
  soot: {
    before: { text: '火焰里有无数细小的碳粒，热得发光。拿走它们试试。', action: '拿走碳粒' },
    after: { text: '只剩一点蓝光，四周也黑了。那片金黄，是还没烧完的碳在发亮。（蓝光调亮过，好让你看见）', action: '放回去' },
    back: { text: '碳粒一回来，火又照亮了整片营地。', action: '拿走碳粒' },
  },
  wind: {
    before: { text: '热气往上走，凉空气就从四周补进来。给它扇扇风。', action: '扇风' },
    after: { text: '新鲜空气一到，炭立刻变亮，火星也飞了起来。', action: '再扇一下' },
  },
  cover: {
    before: { text: '木头还在，也还很烫。只把空气关在外面。', action: '盖上' },
    after: { text: '火苗没了，可炭还烫着。掀开看看。', action: '掀开' },
    back: { text: '空气一进去，它又着了。盖住只是憋住，不算灭。', action: '盖上' },
  },
}
const WATER: Record<'before' | Mood, Words> = {
  before: { text: '水烧成蒸汽，要带走很多热。木头凉下来，就不再冒气。', action: '浇一桶水' },
  burning: { text: '水烧成蒸汽，要带走很多热。木头凉下来，就不再冒气。', action: '浇一桶水' },
  red: { text: '火苗没了，炭还红着。等一会儿它又会烧起来，再来一桶。', action: '再浇一桶' },
  out: { text: '气、空气、热，少一样，火就灭。走之前浇透、搅开、再浇，手背靠近也不热，才算灭了。', action: '再点起来' },
}
const DAWN_OF_NIGHT = 1500

type Props = {
  audioGesture: RefObject<boolean>
  step: FlameStep
  done: boolean
  home: RefObject<Setup>
  actions: RefObject<FireActions | null>
  onStep(step: Stop): void
  onDone(done: boolean): void
  controls: ExperienceControls
  onCover(open: boolean): void
}

export function FireScene({ step, done, home, actions, onStep, onDone, controls, onCover, audioGesture }: Props) {
  const tx = useExperienceI18n()
  const [entry] = useState(() => home.current)
  const calm = useWorldReducedMotion()
  const [paused,setPaused] = useState(entry.paused || calm)
  const heldBefore = useRef(entry.paused || calm)
  useEffect(() => { if (calm) { setPaused(true); heldBefore.current = true } },[calm])
  const [enhance,setBlue] = useState(entry.blue)
  const blue = enhance || step === 'root'
  const [slice,setSlice] = useState(entry.at === step ? entry.slice : { ...INITIAL_SLICE })
  const [conditions,setConditions] = useState({ fuel: entry.fuel, gravity: entry.gravity })
  const [observation,setObservation] = useState<Observation>(entry.observation ?? { nm: START_NM, via: 'ready' })
  const [reading,setReading] = useState<Reading | null>(null)
  const [molecule,setMolecule] = useState<Reading | null>(null)
  const [saved,setSaved] = useState<Reading | null>(null)
  const [pair,setPair] = useState<{ yellow: Reading; base: Reading } | null>(null)
  const [notes,setNotes] = useState(false)
  const [closer,setCloser] = useState(false)
  // `undone` is the second half of a pair: the soot is back, the cover is off again.
  const [undone,setUndone] = useState(false)
  const [mood,setMood] = useState<Mood>('burning')
  const revision = useRef(0)
  const first = useRef(true)
  const main = mainStep(step), station = stationAt(step), pins = step === 'pins' || !!station
  const covered = !!molecule || notes
  const interact = controls.registerInteraction
  const setup: Setup = {
    at: step, paused, speed: entry.speed, done, blue: enhance, slice, ...conditions,
    probe: reading?.position, observation: step === 'spectrum' ? observation : undefined,
  }
  const tap = useRef(() => {})
  const fire = useFireRuntime({ setup, covered, audioGesture, onInteract: interact, onReading: setReading,
    onTap: () => tap.current(), onMood: setMood, onReady(engine) {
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
      else if (step === 'pins') engine.setAnnotations(true)
      else if (step === 'section') inspect(engine)
      else if (main) {
        engine.settle({ log: main === 'log' && done, soot: !(main === 'soot' && done), lid: main === 'cover' && done }, 9)
        if (main === 'water' && done) engine.pour(2)
        engine.look(main)
      }
      if (restoring && entry.pose) engine.setPose(entry.pose)
    } })
  const { runtime, meters, stage, failure } = fire
  setup.pose = fire.pose ?? (entry.at === step ? entry.pose : undefined)
  home.current = setup
  useShareableState({ state: publishSetup(setup), summary: tx(STOPS.find(s => s.id === step)!.title) })
  useEffect(() => { onCover(covered) },[covered,onCover])
  useEffect(() => { runtime.current?.setBlue(blue) },[blue,runtime])
  // Once the last coal is dark, look up.
  const dark = step === 'water' && mood === 'out'
  useEffect(() => {
    if (!dark || stage !== 3) return
    const timer = window.setTimeout(() => runtime.current?.look('night'),DAWN_OF_NIGHT)
    return () => window.clearTimeout(timer)
  },[dark,stage,runtime])

  const play = (hold: boolean) => {
    setPaused(hold)
    runtime.current?.setPlayback(hold,entry.speed)
  }
  const update = (patch: Partial<Slice>) => {
    interact()
    if (patch.offset !== undefined || patch.horizontal !== undefined) revision.current++
    runtime.current?.setSlice(patch)
    setSlice(prev => ({ ...prev,...patch }))
  }
  function inspect(engine: CampfireRuntime) {
    const result = engine.selectAnnotation('yellow',true)
    const plane = { ...(result?.slice ?? INITIAL_SLICE), enabled: true, field: 'temperature' as const }
    if (result) engine.setSlice({ field: plane.field })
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
      engine.setSlice({ field: 'temperature' })
      setSlice({ ...two.slice, field: 'temperature' })
      if (!two.available || !mark || mark.solid) return
      const base = await engine.probeAt(two.position)
      if (base && !base.solid && mark.time === base.time && revision.current === ticket && runtime.current === engine) {
        setPair({ yellow: mark, base })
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
    runtime.current?.setSlice({ field: slice.field })
    setSlice({ ...result.slice, field: slice.field })
  }

  /** Sets up a step from anywhere: whatever the last one left behind goes first. */
  function move(next: FlameStep) {
    interact()
    revision.current++
    setCloser(false)
    setUndone(false)
    setPair(null)
    setReading(null)
    setSaved(null)
    const engine = runtime.current, nextMain = mainStep(next)
    if (next === 'compare' && step !== 'compare') heldBefore.current = paused
    if (step === 'compare' && next !== 'compare') play(heldBefore.current)
    engine?.stopWind()
    engine?.setAnnotations(false)
    engine?.setSlice({ enabled: false })
    setSlice({ ...INITIAL_SLICE, enabled: next === 'section' || next === 'compare' })
    const gravity = next === 'gravity' ? .2 : 1
    engine?.setFuel(1)
    engine?.setGravity(gravity)
    setConditions({ fuel: 1, gravity })
    // The birch log keeps burning once it is on, until its own step or the start is opened again.
    engine?.settle({ log: !!nextMain && next !== 'watch' && next !== 'log' && (step === 'log' && done || step !== 'watch' && !!engine.bed?.log) })
    setMood('burning')
    const nextStation = stationAt(next)
    if (nextStation) engine?.selectAnnotation(nextStation)
    else if (next === 'pins') engine?.setAnnotations(true)
    else if (next === 'section' && engine) inspect(engine)
    else if (next === 'compare' && engine) void compare(engine)
    else engine?.look(nextMain ?? 'watch')
  }
  /** The one thing to do at this step. The button under the title, a tap on the fire and 「下一步」 all come here. */
  const collector = useCollector()
  function act(byBar = false) {
    const engine = runtime.current
    if (!engine || stage !== 3) return
    interact()
    if (step === 'watch') { engine.poke(); return }
    if (!main) return
    play(false)
    if (step === 'log') { engine.settle({}); engine.hold({ log: true }) }
    else if (step === 'soot' || step === 'cover') {
      const on = !done || undone
      engine.hold(step === 'soot' ? { soot: !on } : { lid: on })
      setUndone(!on)
    } else if (step === 'wind') {
      engine.gust()
      if (!byBar && collector.manual) void collector.give({ id: 'campfire' })
    }
    else if (step === 'water') {
      if (mood === 'out') { engine.relight(); engine.look('water'); onDone(false); return }
      engine.pour(byBar ? 2 : 1)
      if (!byBar && mood !== 'red') return
    }
    onDone(true)
  }
  useImperativeHandle(actions,() => ({ move, act: () => act(true) }))
  tap.current = () => { if (main) act() }

  const words = step === 'water' ? WATER[done || mood !== 'burning' ? mood : 'before']
    : step === 'watch' || !main ? null : WORDS[main as keyof typeof WORDS][undone ? 'back' : done ? 'after' : 'before'] ?? WORDS[main as keyof typeof WORDS].before
  const card = closer || slice.enabled || !!station || step === 'spectrum' || step === 'meters'
  const leave = () => onStep(nearest(step))
  const playLabel = tx(paused ? '继续燃烧' : '暂停燃烧')
  return <div className="cf-world cf-fire" data-section={slice.enabled} data-molecular={!!molecule} data-main={!!main}
    data-card={card && !closer} data-anatomy={pins} data-ready={stage === 3 && !failure} data-step={step} data-mood={mood}>
    <div className="cf-viewport" inert={covered}>
      <canvas key={fire.key} ref={fire.canvas} className="cf-canvas" tabIndex={0}
        aria-label={tx('篝火三维场景；拖动旋转，方向键转动，加减键缩放')}/>
      <PlaneControls slice={slice} move={offset => update({ offset })}/>
      {pins && <AnatomyPins active={station} onSelect={onStep}/>}
    </div>
    {!covered && (step === 'watch'
      ? <WorldTitle opening title={tx('火苗烧的，到底是什么？')} text={tx('坐下来，看一会儿。它烧的，其实不是木头。')}/>
      : main && words ? <WorldTitle key={step + words.text} title={tx(STOPS.find(s => s.id === step)!.title)} text={tx(words.text)}>
        <Action outline onClick={() => act()}>{tx(words.action)}</Action>
      </WorldTitle>
      : <WorldTitle key={pins ? 'pins' : step} title={tx(pins ? '点开火中的八个位置' : STOPS.find(s => s.id === step)!.title)}
        text={step === 'gravity' ? tx('重力小了，热气升得慢，火苗变得又胖又懒。真正失重的火苗，去看那支蜡烛。') : undefined}>
        <Action outline onClick={leave}>{tx('回到火边')}</Action>
      </WorldTitle>)}
    {!covered && stage === 3 && <Tools>
      <Tool icon={Info} label={tx('再凑近一点')} pressed={closer} onClick={() => setCloser(!closer)}/>
      <Tool icon={paused ? Play : Pause} label={playLabel} onClick={() => { interact(); play(!paused) }}/>
      <Tool icon={ArrowCounterClockwise} label={tx('重来')} onClick={() => { play(false); setBlue(false); onStep(step) }}/>
    </Tools>}
    {failure ? <aside className="cf-loading" role="alert">{tx('点火未完成')}<button type="button" onClick={fire.restart}>{tx('再试一次')}</button></aside>
      : stage < 3 && <p className="cf-loading" role="status">{tx('正在点火')}</p>}
    {closer && !covered && <LookCloser go={onStep} notes={() => { setCloser(false); setNotes(true) }} close={() => setCloser(false)}/>}
    {!closer && !covered && step === 'spectrum' && <ThermalWindow observation={observation} sparkK={meters?.spark.temperature}
      onRead={nm => setObservation({ nm, via: 'manual' })} onReset={() => setObservation({ nm: START_NM, via: 'ready' })} onClose={leave}/>}
    {!closer && !covered && slice.enabled && <InspectionPanel slice={slice} reading={reading} saved={saved} blue={blue} onSlice={update}
      onSave={save} onClear={() => setSaved(null)} onBlue={() => setBlue(!enhance)} pair={step === 'compare' ? pair : null}
      onCompare={position} onModel={() => setNotes(true)} onMolecules={() => { interact(); if (reading) setMolecule({ ...reading }) }} onClose={leave}/>}
    {!closer && !covered && station && <AnatomyCard id={station} onClose={() => onStep('pins')} onMove={onStep} onSection={() => {
      const at = runtime.current?.selectAnnotation(station,true)
      onStep('section')
      if (at) { runtime.current?.selectAnnotation(station,true); setSlice(at.slice) }
    }}/>}
    {!closer && !covered && step === 'meters' && <PowerCard data={meters} onClose={leave}/>}
    {step === 'gravity' && !covered && <Transport label={tx('重力')} min={0} max={1} step={.1} value={conditions.gravity}
      start={tx('失重')} end={tx('地球')} readout={conditions.gravity.toFixed(1) + ' g'}
      onChange={gravity => { interact(); runtime.current?.setGravity(gravity); setConditions(c => ({ ...c, gravity })); play(false) }}/>}
    {blue && !covered && !main && <p className="cf-blue-badge">{tx('蓝光增强显示')} ×40</p>}
    {notes && <ModelNotes gpu={fire.gpu} onClose={() => setNotes(false)}/>}
    {molecule && <MoleculePanel initial={stationForReading(molecule)} reading={molecule} onClose={() => setMolecule(null)}/>}
    {step === 'watch' && stage === 3 && <Hint>{tx('拖动看四周，点一下火')}</Hint>}
    {fire.audioError && <p className="cf-audio-error" role="status">{tx('声音未能开启，请再点一次。')}</p>}
  </div>
}
