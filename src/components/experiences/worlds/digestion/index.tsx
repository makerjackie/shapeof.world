import { useWorldCue } from '~/components/experiences/world-kit/feedback'
import {
  ArrowCounterClockwise, ArrowRight, Atom, BowlFood, Clock, Cube, CubeTransparent, Drop, Info, Pause, Play, Rewind, Waves,
} from '@phosphor-icons/react'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState } from '~/components/experiences/useShareableState'
import { Action, Card, Hint, Pin, StepBar, Tabs, Tool, Tools, Transport, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { useI18n } from '~/i18n'
import { useExperienceI18n } from '~/i18n/experience'
import { encodeShareState, readOption, SHARE_STATE_PARAM } from '~/lib/share-state'
import { worldPath } from '~/lib/world-urls'
import { useWorldReducedMotion } from '~/lib/world-motion'
import { choices, notes, story, timeline, ui } from './copy'
import { CarbonTrace } from './CarbonTrace'
import { traceCopy as c, traceTranslator } from './trace-copy'
import { enterTrace, frameAt, lastSecond, readTrace, reaction, tenth, verdict, writeTrace, type Pace, type Trace } from './trace'
import type { Live } from './director'
import type { Beat, Nutrient } from './lens'
import { beats, ceiling, chapter, cuttable, endpoints, enter, nutrients, readVisit, roundHour, route, sample, stillVisit, writeVisit, type Chapter } from './model'
import { Scene, type Controls } from './Scene'
import './styles/digestion.css'
import './styles/trace.css'

type Note = keyof typeof notes
const isNote = (key?: string | null): key is Note => !!key && Object.hasOwn(notes,key)
const isFood = (key?: string | null): key is Nutrient => !!key && Object.hasOwn(choices,key)
const inside: Record<Beat, readonly Note[]> = {
  meal: ['scale'], mouth: ['tooth','saliva','tongue','bolus'],
  swallow: ['esophagus','bolus','stomach'], stomach: ['stomach','chyme','pylorus','liver','bile','pancreas'],
  intestine: ['intestine','chyme','juices','bile','pancreas','liver'], colon: ['colon','ferment','residue','appendix'],
  villus: ['villus','brush','epithelium','capillary','lacteal'],
  blood: ['brush','epithelium','capillary','redCell','vessel','lacteal','cargo'], fates: [],
  uptake: ['glut','lipidHead','carbon'],
  cell: ['carbon','cytosol','mitochondrion','membrane','cristae','atp','co2'],
  breath: ['alveolus','capillary','co2','airway'],
}

export function Digestion({ controls }: { controls: ExperienceControls }) {
  const { locale } = useI18n()
  const cue = useWorldCue()
  const tx = traceTranslator(locale, useExperienceI18n()), incoming = useIncomingShareState()
  function connection(world: 'teeth' | 'heartbeat') {
    // A new subject starts in the other world. Do not forward the result,
    // camera, tracking parameters or arbitrary query data from this visit.
    const packed = world === 'teeth' ? encodeShareState({shot:'predict'}) : encodeShareState({mode:'follow',trip:0})
    const query = new URLSearchParams({[SHARE_STATE_PARAM]:packed})
    if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('qa') === '1') query.set('qa','1')
    return worldPath(world,locale)+'?'+query
  }
  const reduced = useWorldReducedMotion()
  const api = useRef<Controls | null>(null), pins = useRef<HTMLDivElement>(null)
  const marker = useRef<HTMLDivElement>(null)
  const source = useRef<Live | null>(null)
  const returnFocus = useRef(false)
  const [live,setLive] = useState<Live>(() => {
    const linked = readTrace(incoming)
    if (linked) return { ...linked, reduced, reset: 0 }
    const visit = stillVisit(readVisit(incoming),reduced)
    const focus = readOption(incoming,'note',Object.keys(notes),'') || null
    return { ...visit, reduced, focus, reset: 0 }
  })
  const [phase,setPhase] = useState(0)
  const [failed,setFailed] = useState(false)
  const { beat, pick, open, exercise, focus, playing, hours, running, trace } = live
  const opening = beat === 'meal', day = beat === 'fates', carbon = chapter[beat] === 'carbon'
  const sampleFood = sample(beat,pick)
  const stage = story[beat], bite = choices[pick]
  const update = useCallback((changes: Partial<Live>)=>setLive(previous=>({...previous,...changes})),[])
  useEffect(() => {
    if (reduced !== live.reduced) {
      if (reduced) update({reduced,playing:false,...api.current?.eye.timecode()})
      else update({reduced})
    }
  },[live.reduced,reduced,update])

  const dayTitle = pick==='fibre' ? ui.ferment : pick==='protein' ? ui.proteinUse : story.fates.title
  const label = tx(trace ? c.ask : day ? dayTitle : stage.title)
  const state = trace ? writeTrace(live,trace) : writeVisit(live)
  if (focus && !trace) state.note = focus
  useShareableState({
    state,
    summary: [label,tx(ui[sampleFood]),trace && tenth(trace.time)+' s',day && `${hours} ${tx(ui.unit)}`,day && tx(exercise ? ui.active : ui.rest)].filter(Boolean).join(' · '),
  })
  const inspect = (key: Note | null) => {
    if (key) api.current?.sound.cue('focus')
    update({focus:key})
  }
  const choose = (food: Nutrient) => {
    api.current?.sound.cue('pick')
    update({ pick:food, focus:null })
  }
  const select = (key: string | null) => {
    if (trace) {
      if (focus) inspect(null)
      else if (key==='carbon' || key==='co2' || key==='cargo') leaveMark()
      return
    }
    if (isFood(key)) choose(key)
    else if (isNote(key)) inspect(key)
    else if (focus) inspect(null)
  }
  const activity = (mode: string) => {
    api.current?.sound.cue('effort')
    update({ exercise: mode==='active', tried:day || live.tried, focus:null })
  }
  const section = () => {
    api.current?.sound.cue('cut')
    update({open:!open, focus:null})
  }
  const go = (destination: Beat, reset = false) => {
    api.current?.sound.cue('jump')
    setPhase(0)
    // The carbon example always uses starch. Returning to the guide must
    // restore the visitor's food and activity rather than the example's.
    const previous = trace && source.current ? source.current : live
    const next = stillVisit({
      ...enter(previous,destination),
      exercise:reset || destination==='meal' ? false : previous.exercise,
      pick:destination==='meal' && reset ? 'starch' : previous.pick,
    },live.reduced)
    source.current = null
    update({...next, trace:undefined, focus:null, reset:live.reset+1})
  }

  // This is one StepBar stop with its own seekable clock. The original
  // meal, local loops and 24-hour comparison remain freely accessible.
  function beginTrace(time = 0) {
    returnFocus.current = false
    if (!trace) source.current = { ...live, ...api.current?.eye.timecode(), focus:null }
    api.current?.sound.cue('pick')
    setPhase(0)
    update({ ...enterTrace(live,{ time, pace:1 }), reset:live.reset+1 })
  }
  function exitTrace(byKey = false) {
    returnFocus.current = byKey
    const previous = source.current
    if (!previous) return go('meal')
    source.current = null
    api.current?.sound.cue('jump')
    update({ ...stillVisit(previous,live.reduced), reduced:live.reduced, trace:undefined, reset:live.reset+1 })
  }
  function change(next: Trace, play = false, reset = false) {
    const time = tenth(next.time)
    const frame = frameAt(live,time,reset)
    update({ ...frame, trace:{...next,time}, playing:play && (failed || !!api.current) && time<lastSecond,
      reset:live.reset+1, focus:null })
  }
  function currentSecond() {
    return tenth(api.current?.position() ?? trace?.time ?? 0)
  }
  function scrub(time: number) {
    if (!trace) return
    if (playing) api.current?.sound.stop()
    api.current?.sound.cue('seek')
    change({...trace, time, preview:false, dismissed:false})
  }
  function playTrace() {
    if (!trace) return
    const time = currentSecond()
    if (playing) api.current?.sound.stop()
    change({...trace, time:time===lastSecond && !playing ? 0 : time, preview:false, dismissed:false},!playing)
  }
  function paceTrace(pace: Pace) {
    if (!trace) return
    change({...trace, pace, time:currentSecond(), preview:false},playing)
  }
  function leaveMark() {
    if (!trace) return
    const time = currentSecond()
    if (verdict(time) === 'formed') cue('correct')
    else api.current?.sound.cue('mark')
    change({time,mark:time,pace:trace.pace})
  }
  function demonstrateTrace() {
    const preview = !failed && !!api.current && !live.reduced
    api.current?.sound.cue('jump')
    change({time:preview ? reaction.start : reaction.example, pace:1, mark:reaction.example, demo:true, preview},preview,true)
  }
  function followTrace() {
    if (!trace) return
    const animate = !live.reduced && (failed || !!api.current)
    change({ ...trace, preview:false, time:animate ? reaction.end : 33.6 },animate,true)
  }
  function dismissTrace() {
    if (trace) change({...trace, time:currentSecond(), dismissed:true, preview:false})
  }
  function traceInfo() {
    if (!trace) return
    if (focus) inspect(null)
    else {
      api.current?.sound.stop()
      change({...trace, time:currentSecond(), preview:false})
      inspect('scale')
    }
  }
  const stop = () => update(playing ? {...api.current?.eye.timecode(),playing:false} : {playing:true})
  const time = () => {
    api.current?.sound.cue('jump')
    update({running:!running || !playing,hours:hours>=ceiling ? 0 : hours,playing:true,tried:true,focus:null})
  }
  const seek = (h: number) => {
    api.current?.sound.cue('seek')
    update({running:false,hours:roundHour(h),tried:true,focus:null})
  }
  const demonstrate = () => {
    const moving = pick==='starch'||pick==='fat'
    api.current?.sound.cue(moving?'effort':'jump')
    const advance = !live.reduced && playing
    update({exercise:moving,focus:null,hours:pick==='fibre'?10:4,running:advance,tried:true})
  }
  const list: readonly Note[] = opening ? inside.meal : [...(day ? endpoints[pick] : inside[beat]),'scale']
  const activeNote = isNote(focus) ? focus : null
  const slot = activeNote ? list.indexOf(activeNote) : -1
  const showAround = (diff:number) => inspect(list[(slot+diff+list.length)%list.length])
  const escapeTrace = useRef<() => void>(()=>{})
  escapeTrace.current = () => {
    if (focus) update({focus:null})
    else if (trace && !trace.dismissed && (trace.preview || !playing && trace.mark === tenth(trace.time))) dismissTrace()
    else if (trace) exitTrace(true)
  }
  // The marker becomes focusable only after projecting it onto the new
  // lens. Restore the keyboard's starting point unless the visitor has
  // already moved elsewhere while the scene was loading.
  const tracing = !!trace
  useEffect(() => {
    if (tracing || !returnFocus.current) return
    const stage = document.querySelector('.wk:has(.digestion-scene)')
    const surface = stage?.querySelector<HTMLElement>('.digestion-scene')
    const pin = marker.current
    const target = pin?.querySelector('button') ?? stage?.querySelector<HTMLButtonElement>(
      opening || beat==='breath' ? '.digestion-title .wk-action' : '.wk-next',
    )
    if (!target || !surface) return
    const restore = () => {
      if (document.activeElement !== document.body) return true
      if (pin && surface.dataset.beat !== beat) return false
      target.focus({preventScroll:true})
      return document.activeElement === target
    }
    if (restore()) { returnFocus.current = false; return }
    const observer = new MutationObserver(() => {
      if (restore()) { returnFocus.current = false; observer.disconnect() }
    })
    observer.observe(surface,{attributes:true,attributeFilter:['data-beat']})
    if (pin) observer.observe(pin,{attributes:true,attributeFilter:['style']})
    return () => observer.disconnect()
  },[tracing, opening, beat, failed])
  const canEscape = !!focus || tracing
  useEffect(() => {
    if (!canEscape) return
    const escape = (e:KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('dialog[open]')) return
      const stage = document.querySelector('.wk:has(.digestion-scene)')
      if (!stage || stage.closest('[inert],[data-overlays-hidden="true"],[data-panel-open="true"]')) return
      e.preventDefault()
      escapeTrace.current()
    }
    document.addEventListener('keydown',escape,true)
    return () => document.removeEventListener('keydown',escape,true)
  },[canEscape])

  const chapters = [
    {id:'bite',label:tx(ui.mouth),icon:BowlFood}, {id:'gut',label:tx(ui.gut),icon:Waves},
    {id:'absorb',label:tx(ui.absorb),icon:Drop}, {id:'day',label:tx(ui.day),icon:Clock},
    {id:'carbon',label:tx(ui.carbon),icon:Atom},
  ] as const
  const steps: Step<Chapter>[] = beats.map(id=>({
    id, chapter:chapter[id], title:tx(id==='fates'?dayTitle:story[id].title), seconds:story[id].seconds,
    enter:()=>go(id), show:id==='fates' ? demonstrate : undefined,
  }))
  steps.splice(steps.findIndex(step=>step.id==='breath'),0,{
    id:'trace', chapter:'carbon', title:tx(c.ask), seconds:8,
    enter:()=>beginTrace(24), show:demonstrateTrace,
  })
  const goal = failed ? c.textGoal : c.goal
  const words = opening ? (pick==='starch' ? goal : bite.pick) : day ? timeline[route(pick,hours,exercise)] :
    beat==='mouth' || beat==='stomach' || beat==='intestine' || beat==='villus' || beat==='blood' ? bite[beat] :
    beat==='uptake' && exercise ? ui.uptakeRun :
    beat==='cell' && phase===2 ? ui.cellMore : story[beat].line
  const canChoose = opening || chapter[beat]==='absorb' || day
  const canRun = beat==='uptake'||(day && (pick==='fat'||pick==='starch'))
  const progress = beat==='uptake' ? [ui.collect,ui.bound,ui.release][phase] :
    beat==='cell' ? [ui.one,ui.two,ui.three][phase] : [ui.bicarb,ui.gas,ui.out][phase]
  const reading = `${hours} ${tx(ui.unit)}`
  return <WorldStage id="digestion" controls={controls} label={tx(story.meal.title)}>
    <Scene live={live} api={api} pins={pins} marker={marker} update={update} select={select} onPhase={setPhase} onFailure={setFailed}/>
    {!failed && (trace || (opening && pick==='starch')) && <div ref={marker} data-experience-overlay="true"
        className="digestion-target" data-kind={trace?'trace':'start'}>
      {trace && <ArrowRight className="digestion-direction" size={20} weight="bold" aria-hidden="true"/>}
      <Pin label={tx(trace ? c.mark : c.tag)} always={!trace} onClick={trace ? leaveMark : ()=>beginTrace()}/>
    </div>}
    {trace ? <CarbonTrace textOnly={failed} trace={trace} playing={playing} open={open} canCut={!failed && cuttable(beat)} info={!!focus}
      toggleInfo={traceInfo} cut={section} mark={leaveMark} seek={scrub} play={playTrace} speed={paceTrace}
      retry={()=>change({time:trace.mark ?? currentSecond(),pace:trace.pace,tried:true})}
      dismiss={dismissTrace}
      exit={()=>exitTrace(document.activeElement?.matches(':focus-visible'))} follow={followTrace}/> : <>
    {!failed && day && <div ref={pins} className="digestion-pins">
      {endpoints[pick].map(id=><div className="digestion-pin" key={id}>
        <Pin label={tx(notes[id].title)} always onClick={()=>inspect(id)} />
      </div>)}
    </div>}
    <div className="digestion-column">
      <WorldTitle key={beat} className="digestion-title" opening={opening}
        kicker={tx(stage.place)} title={opening ? <>{tx(ui.part1)}<br/>{tx(ui.part2)}</> : label}
        text={tx(words)}
        more={!failed && carbon && <p className="digestion-trace"><i/>{tx(progress)}</p>}>
        {failed && opening && pick==='starch' && <Action outline icon={Atom} onClick={()=>beginTrace()}>{tx(c.tag)}</Action>}
        {canChoose && <div className="digestion-food">
          <Tabs label={tx(ui.label)} tabs={nutrients.map(id=>({id,label:tx(choices[id].food)}))}
            value={pick} onChange={choose}/>
        </div>}
        {canRun && <div className="digestion-effort">
          <Tabs label={tx(ui.change)} value={exercise?'active':'rest'} onChange={activity}
            tabs={[{id:'rest',label:tx(ui.rest)},{id:'active',label:tx(ui.active)}]}/>
        </div>}
        {beat==='breath'
          ? <>
              <Action outline icon={Rewind} onClick={()=>beginTrace(lastSecond)}>{tx(c.fromEnd)}</Action>
              <a className="digestion-related" href={connection('heartbeat')}>{tx(c.toHeart)} →</a>
            </>
          : !failed && cuttable(beat) && <Action outline icon={open?Cube:CubeTransparent} onClick={section}>{tx(open?ui.close:ui.open)}</Action>}
      </WorldTitle>
      {activeNote && <Card kicker={tx(ui.inspect)} title={tx(notes[activeNote].title)}
        closeLabel={tx(ui.dismiss)} onClose={()=>inspect(null)}
        previousLabel={tx(ui.prev)} nextLabel={tx(ui.next)}
        onPrevious={slot>=0&&list.length>1 ? ()=>showAround(-1) : undefined}
        onNext={slot>=0&&list.length>1 ? ()=>showAround(1) : undefined}>
        <p>{tx(notes[activeNote].line)}</p>
        {activeNote==='tooth' && <a className="digestion-related" href={connection('teeth')}>{tx(c.toTooth)} →</a>}
      </Card>}
    </div>
    {day && <Transport label={tx(ui.time)} min={0} max={ceiling} step={.5} value={hours} onChange={seek}
      playing={playing&&running} onPlay={time} playLabel={tx(playing&&running?ui.stop:ui.fast)}
      readout={reading} start={tx(ui.start)} note={tx(ui.note)}/>}
    {!failed && <Hint><span className="digestion-hint">{tx(ui.hint)}</span><span className="digestion-touch">{tx(ui.touch)}</span></Hint>}
    <Tools>
      {!failed && beat==='breath' && <Tool icon={open?Cube:CubeTransparent} label={tx(open?ui.close:ui.open)} onClick={section}/>}
      {!failed && <Tool icon={playing?Pause:Play} label={tx(playing?ui.pause:ui.resume)} onClick={stop}/>}
      <Tool icon={ArrowCounterClockwise} label={tx(ui.reset)} onClick={()=>go(beat,true)}/>
      <Tool icon={Info} label={tx(ui.how)} pressed={focus==='scale'} onClick={()=>inspect(focus==='scale'?null:'scale')}/>
    </Tools>
    </>}
    <StepBar world="digestion" label={tx(ui.road)} now={trace?'trace':beat} chapters={chapters} steps={steps}
      shown={trace ? trace.mark !== undefined || !!trace.tried : live.tried}/>
  </WorldStage>
}

export { Digestion as worldRenderer }
