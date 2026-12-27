import {
  ArrowCounterClockwise, Atom, BowlFood, Clock, Cube, CubeTransparent, Drop, Info, Pause, Play, Waves,
} from '@phosphor-icons/react'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState } from '~/components/experiences/useShareableState'
import { Action, Card, Hint, Pin, StepBar, Tabs, Tool, Tools, Transport, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { readOption } from '~/lib/share-state'
import { useWorldReducedMotion } from '~/lib/world-motion'
import { choices, notes, story, timeline, ui } from './copy'
import type { Live } from './director'
import type { Beat, Nutrient } from './lens'
import { beats, ceiling, chapter, cuttable, endpoints, enter, nutrients, readVisit, roundHour, route, sample, stillVisit, writeVisit, type Chapter } from './model'
import { Scene, type Controls } from './Scene'
import './styles/digestion.css'

type Note = keyof typeof notes
const isNote = (key?: string | null): key is Note => !!key && Object.hasOwn(notes,key)
const isFood = (key?: string | null): key is Nutrient => !!key && Object.hasOwn(choices,key)
const inside: Record<Beat, readonly Note[]> = {
  meal: ['scale'], mouth: ['tooth','saliva','tongue','bolus'],
  swallow: ['esophagus','bolus','stomach'], stomach: ['stomach','chyme','pylorus','liver','bile','pancreas'],
  intestine: ['intestine','chyme','juices','bile','pancreas','liver'], colon: ['colon','ferment','residue','appendix'],
  villus: ['villus','brush','epithelium','capillary','lacteal'],
  blood: ['vessel','redCell','platelet','cargo'], fates: [],
  uptake: ['glut','lipidHead','carbon'],
  cell: ['carbon','cytosol','mitochondrion','membrane','cristae','atp','co2'],
  breath: ['alveolus','capillary','co2','airway'],
}

export function Digestion({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n(), incoming = useIncomingShareState()
  const reduced = useWorldReducedMotion()
  const api = useRef<Controls | null>(null), pins = useRef<HTMLDivElement>(null)
  const [live,setLive] = useState<Live>(() => {
    const visit = stillVisit(readVisit(incoming),reduced)
    const focus = readOption(incoming,'note',Object.keys(notes),'') || null
    return { ...visit, reduced, focus, reset: 0 }
  })
  const [phase,setPhase] = useState(0)
  const { beat, pick, open, exercise, focus, playing, hours, running } = live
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
  const label = tx(day ? dayTitle : stage.title)
  const state = writeVisit(live)
  if (focus) state.note = focus
  useShareableState({
    state,
    summary: [label,tx(ui[sampleFood]),day && `${hours} ${tx(ui.unit)}`,day && tx(exercise ? ui.active : ui.rest)].filter(Boolean).join(' · '),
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
    const next = stillVisit({
      ...enter(live,destination),
      exercise:reset || destination==='meal' ? false : live.exercise,
      pick:destination==='meal' && reset ? 'starch' : live.pick,
    },live.reduced)
    update({...next, focus:null, reset:live.reset+1})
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
  useEffect(() => {
    if (!focus) return
    const escape = (e:KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('dialog[open]')) return
      const card = document.querySelector('.wk:has(.digestion-scene) .wk-card')
      if (!card || card.closest('[inert],[data-overlays-hidden="true"],[data-panel-open="true"]')) return
      e.preventDefault()
      update({focus:null})
    }
    document.addEventListener('keydown',escape,true)
    return () => document.removeEventListener('keydown',escape,true)
  },[focus,update])

  const chapters = [
    {id:'bite',label:tx(ui.mouth),icon:BowlFood}, {id:'gut',label:tx(ui.gut),icon:Waves},
    {id:'absorb',label:tx(ui.absorb),icon:Drop}, {id:'day',label:tx(ui.day),icon:Clock},
    {id:'carbon',label:tx(ui.carbon),icon:Atom},
  ] as const
  const steps: Step<Chapter>[] = beats.map(id=>({
    id, chapter:chapter[id], title:tx(id==='fates'?dayTitle:story[id].title), seconds:story[id].seconds,
    enter:()=>go(id), show:id==='fates' ? demonstrate : undefined,
  }))
  const words = opening ? bite.pick : day ? timeline[route(pick,hours,exercise)] :
    beat==='mouth' || beat==='stomach' || beat==='intestine' || beat==='villus' || beat==='blood' ? bite[beat] :
    beat==='uptake' && exercise ? ui.uptakeRun :
    beat==='cell' && phase===2 ? ui.cellMore : story[beat].line
  const canChoose = opening || beat==='villus' || day
  const canRun = beat==='blood'||beat==='uptake'||(day && (pick==='fat'||pick==='starch'))
  const progress = beat==='uptake' ? [ui.collect,ui.bound,ui.release][phase] :
    beat==='cell' ? [ui.one,ui.two,ui.three][phase] : [ui.bicarb,ui.gas,ui.out][phase]
  const reading = `${hours} ${tx(ui.unit)}`
  return <WorldStage id="digestion" controls={controls} label={tx(story.meal.title)}>
    <Scene live={live} api={api} pins={pins} update={update} select={select} onPhase={setPhase}/>
    {day && <div ref={pins} className="digestion-pins">
      {endpoints[pick].map(id=><div className="digestion-pin" key={id}>
        <Pin label={tx(notes[id].title)} always onClick={()=>inspect(id)} />
      </div>)}
    </div>}
    <div className="digestion-column">
      <WorldTitle key={beat} className="digestion-title" opening={opening}
        kicker={tx(stage.place)} title={opening ? <>{tx(ui.part1)}<br/>{tx(ui.part2)}</> : label}
        text={tx(words)}
        more={carbon && <p className="digestion-trace"><i/>{tx(progress)}</p>}>
        {canChoose && <div className="digestion-food">
          <Tabs label={tx(ui.label)} tabs={nutrients.map(id=>({id,label:tx(choices[id].food)}))}
            value={pick} onChange={choose}/>
        </div>}
        {canRun && <div className="digestion-effort">
          <Tabs label={tx(ui.change)} value={exercise?'active':'rest'} onChange={activity}
            tabs={[{id:'rest',label:tx(ui.rest)},{id:'active',label:tx(ui.active)}]}/>
        </div>}
        {cuttable(beat) && <Action outline icon={open?Cube:CubeTransparent} onClick={section}>{tx(open?ui.close:ui.open)}</Action>}
      </WorldTitle>
      {activeNote && <Card kicker={tx(ui.inspect)} title={tx(notes[activeNote].title)}
        closeLabel={tx(ui.dismiss)} onClose={()=>inspect(null)}
        previousLabel={tx(ui.prev)} nextLabel={tx(ui.next)}
        onPrevious={slot>=0&&list.length>1 ? ()=>showAround(-1) : undefined}
        onNext={slot>=0&&list.length>1 ? ()=>showAround(1) : undefined}>
        <p>{tx(notes[activeNote].line)}</p>
      </Card>}
    </div>
    {day && <Transport label={tx(ui.time)} min={0} max={ceiling} step={.5} value={hours} onChange={seek}
      playing={playing&&running} onPlay={time} playLabel={tx(playing&&running?ui.stop:ui.fast)}
      readout={reading} start={tx(ui.start)} note={tx(ui.note)}/>}
    <Hint><span className="digestion-hint">{tx(ui.hint)}</span><span className="digestion-touch">{tx(ui.touch)}</span></Hint>
    <Tools>
      <Tool icon={playing?Pause:Play} label={tx(playing?ui.pause:ui.resume)} onClick={stop}/>
      <Tool icon={ArrowCounterClockwise} label={tx(ui.reset)} onClick={()=>go(beat,true)}/>
      <Tool icon={Info} label={tx(ui.how)} pressed={focus==='scale'} onClick={()=>inspect(focus==='scale'?null:'scale')}/>
    </Tools>
    <StepBar world="digestion" label={tx(ui.road)} now={beat} chapters={chapters} steps={steps} shown={live.tried}/>
  </WorldStage>
}

export { Digestion as worldRenderer }
