import { useState } from 'react'
import {
  ArrowCounterClockwise, ArrowRight, ArrowUUpLeft, Cube, CubeTransparent, Flag, Info,
  Pause, Play, Rewind, SkipBack, SkipForward, X,
} from '@phosphor-icons/react'
import { Action, Card, Hint, Slider, Tabs, Tool, Tools, WorldTitle } from '~/components/experiences/world-kit'
import { useI18n } from '~/i18n'
import { useExperienceI18n } from '~/i18n/experience'
import { ui } from './copy'
import { clues, results, traceCopy as c, traceTranslator } from './trace-copy'
import {
  clueAt, lastChange, lastSecond, moleculeAt, offset, reaction, stepAlong, tenth, tracePanel, verdict,
  type Form, type Pace, type Trace,
} from './trace'

function useTraceText() {
  return traceTranslator(useI18n().locale, useExperienceI18n())
}

/** Flat atom counters are a reading key for the magnified 3D molecule.
 * No dependence on color: the tagged carbon is ringed and marked C. */
function Counter({ form }: { form: Form }) {
  const tx = useTraceText()
  const bicarb = form === 'bicarbonate', gas = form === 'gas' || bicarb
  const triple = form === 'pyruvate'
  const width = gas || triple ? 58 : 102
  const x = gas ? 29 : triple ? 44 : 43
  const y = gas ? 17 : 20
  const name = bicarb ? 'HCO₃⁻' : form === 'gas' ? 'CO₂' : tx(c[form])
  return <span className="digestion-counter" data-form={form}>
    <svg aria-hidden="true" width={width} height="36" viewBox={`0 0 ${width} 36`}>
      {gas ? <>
        <path d={bicarb ? 'M13 9L29 17L45 9M29 17V30L39 32' : 'M11 17H47'} stroke="#fcdfb7" strokeWidth="2.8" fill="none"/>
        <circle cx={bicarb ? 13 : 11} cy={bicarb ? 9 : 17} r="6.5" fill="#ff8972"/>
        <circle cx={bicarb ? 45 : 47} cy={bicarb ? 9 : 17} r="6.5" fill="#ff8972"/>
        {bicarb && <><circle cx="29" cy="30" r="5.5" fill="#ff8972"/><circle cx="39" cy="32" r="3.4" fill="#fff"/></>}
      </> : <>
        <path d={triple ? 'M10 20L27 13L44 20' : 'M9 20L26 13L43 20L60 13L77 20L94 13'} stroke="#8cd5c9" strokeWidth="2.5" fill="none"/>
        {Array.from({length:triple ? 3 : 6},(_,i) => i===2 ? null :
          <circle key={i} cx={(triple ? 10 : 9)+17*i} cy={i%2 ? 13 : 20} r="5.7" fill="#95dcd2"/>)}
        {form === 'starch' && <path d="M0 10V6H10M92 27H101V23" stroke="#9acbc8" strokeWidth="2" fill="none"/>}
      </>}
      <circle cx={x} cy={y} r="9.5" fill="#152334" stroke="#ffcf70" strokeWidth="1.2"/>
      <circle cx={x} cy={y} r="7" fill="#ffcc63"/>
      <text x={x} y={y+3.8} fill="#271709" fontSize="10" fontWeight="800" textAnchor="middle">C</text>
    </svg>
    <span>{name}</span>
    {gas && <span className="wk-step-status">{tx(c[form])}</span>}
  </span>
}

const before: Record<Form,Form> = {
  starch:'starch', glucose:'starch', pyruvate:'glucose', gas:'pyruvate', bicarbonate:'gas',
}
function Change({ time, compare }: { time:number; compare?:(time:number)=>void }) {
  const tx = useTraceText()
  // Show the reaction pair throughout the accepted transition, even
  // during the first second when the bonds are just starting to break.
  const now = verdict(time)==='formed' ? 'gas' : moleculeAt(time)
  // Inspect the two sides in the real cell with the mark kept on the rail.
  if (compare) return <div className="digestion-change digestion-compare" role="group" aria-label={tx(c.compare)}>
    <button type="button" title={tx(c.cBefore)} onClick={()=>compare(24)}>
      <Counter form="pyruvate"/><small>{tx(c.before)}</small>
    </button>
    <ArrowRight aria-hidden="true" size={18}/>
    <button type="button" title={tx(c.cAfter)} onClick={()=>compare(30)}>
      <Counter form="gas"/><small>{tx(c.after)}</small>
    </button>
  </div>
  const prior = now==='gas' && time>=36.5 ? 'bicarbonate' : before[now]
  return <div className="digestion-change" role="group" aria-label={tx(c.bond)}>
    {prior !== now && <><Counter form={prior}/><ArrowRight aria-hidden="true" size={18}/></>}
    <Counter form={now}/>
  </div>
}

type Props = {
  trace: Trace
  playing: boolean
  open: boolean
  canCut: boolean
  textOnly: boolean
  info: boolean
  toggleInfo: () => void
  cut: () => void
  mark: () => void
  seek: (time: number) => void
  play: () => void
  speed: (pace: Pace) => void
  retry: () => void
  dismiss: () => void
  exit: () => void
  follow: () => void
}
function Result({ trace, retry, dismiss, follow, seek }: Pick<Props,'trace'|'retry'|'dismiss'|'follow'|'seek'>) {
  const tx = useTraceText()
  const marked = trace.mark!
  const type = verdict(marked), [heading, line] = results[type]
  const difference = offset(marked)
  const readout = `${marked.toFixed(1)} s`
  const caught = type === 'formed'
  return <Card kicker={tx(trace.demo ? c.demo : trace.received ? c.received : c.mine)+' · '+readout} title={tx(heading)}
    onClose={dismiss} closeLabel={tx(ui.dismiss)}>
    <div className="digestion-result" data-result={type} data-by={trace.demo?'demo':trace.received?'shared':'player'} role="status">
      <Change time={marked} compare={caught ? seek : undefined}/>
      <p>{tx(line)}</p>
      {caught && <strong>{tx(c.releaseProof)}</strong>}
      {!caught && <strong>{tx(difference < 0 ? '比生成阶段早 {n} 演示秒' : '比生成阶段晚 {n} 演示秒')
        .replace('{n}', Math.abs(difference).toFixed(1))}</strong>}
    </div>
    <div className="digestion-verdict-actions">
      {caught
        ? <Action outline icon={ArrowRight} onClick={follow}>{tx(c.continue)}</Action>
        : difference < 0
          ? <Action outline icon={SkipForward} onClick={()=>seek(marked < 22 ? 24 : reaction.example)}>{tx(marked < 22 ? c.trio : c.ahead)}</Action>
          : <Action outline icon={Rewind} onClick={()=>seek(lastChange(marked))}>{tx(c.view)}</Action>}
      <Action icon={ArrowCounterClockwise} onClick={retry}>{tx(c.retry)}</Action>
    </div>
  </Card>
}

function CarbonRail({ trace, playing, seek, play, speed }: Pick<Props,'trace'|'playing'|'seek'|'play'|'speed'>) {
  const tx = useTraceText()
  const t = tenth(trace.time), { mark, pace } = trace
  const readout = t.toFixed(1)+' s'
  const isEnd = t === lastSecond
  // Speeds and the way back to the last change are for whoever is checking a guess. A first ride only needs play and the line.
  const [used, setUsed] = useState(false)
  const checking = used || mark !== undefined || trace.tried || pace !== 1 || isEnd
  return <div className="digestion-rail" data-experience-overlay="true" data-trace-time={t}
      data-mark={mark} data-motion={playing ? 'play' : 'pause'}>
    {checking && <div className="digestion-rail-head">
      <Action icon={Rewind} onClick={()=>{ setUsed(true); seek(t ? lastChange(t) : lastSecond) }}>{tx(t ? c.view : c.fromEnd)}</Action>
      <Tabs label={tx(c.speed)} value={String(pace)} onChange={id=>{ setUsed(true); speed(Number(id) as Pace) }}
        tabs={[{id:'0.5',label:'0.5×'},{id:'1',label:'1×'},{id:'2',label:'2×'}]}/>
    </div>}
    <div className="digestion-track wk-glass">
      <Tool icon={SkipBack} label={tx(t ? c.prior : c.fromEnd)} onClick={()=>seek(t ? stepAlong(t,-1) : lastSecond)}/>
      <Tool icon={playing ? Pause : isEnd ? ArrowCounterClockwise : Play}
        label={tx(playing ? c.pause : isEnd ? c.replay : c.play)} onClick={play}/>
      <Tool icon={SkipForward} label={tx(isEnd ? c.start : c.next)} onClick={()=>seek(isEnd ? 0 : stepAlong(t,1))}/>
      <div className="digestion-track-line">
        <Slider label={tx(c.timeline)} min={0} max={lastSecond} value={t} step={.1}
          onChange={seek} readout={readout+' · '+tx(clues[clueAt(t)][0])}/>
        <div aria-hidden="true" className="digestion-ticks">
          {mark!==undefined && verdict(mark)==='formed' && <b style={{
            left:(reaction.start/lastSecond*100)+'%', width:((reaction.end-reaction.start)/lastSecond*100)+'%',
          }}/>}
          {[7.5,13,20,31,35].map(a=><i key={a} style={{left:(a/lastSecond*100)+'%'}}/>)}
          {mark !== undefined && <Flag weight="fill" style={{left:(mark/lastSecond*100)+'%'}}/>}
        </div>
      </div>
      <output aria-live="off"><small>{tx(c.clock)}</small>{readout}</output>
    </div>
  </div>
}

export function CarbonTrace(p: Props) {
  const { trace, playing, info, toggleInfo, cut, canCut, open, mark, exit, seek } = p
  const tx = useTraceText()
  const t = tenth(trace.time)
  const [title, line] = clues[clueAt(t)]
  const panel = tracePanel(trace,playing)
  const reveal = panel === 'result', choose = panel === 'choose'
  return <>
    <div className="digestion-record" data-experience-overlay="true" data-clue={clueAt(t)}>
      {!info && !reveal && <WorldTitle className="digestion-title digestion-check"
        kicker={tx(canCut && !open ? c.wall : choose || trace.mark !== undefined ? c.key : c.task)}
        title={tx(choose ? c.ask : title)}
        text={tx(choose ? c.intro : line)}
        more={!choose && <Change time={t}/>}>
        {choose ? <Tabs label={tx(c.choose)} value="" tabs={[
          {id:'gut',label:tx(c.gut)},{id:'cell',label:tx(c.cell)},{id:'lung',label:tx(c.lung)},
        ]} onChange={id=>seek(id==='gut'?8.9:id==='cell'?24:38.5)}/> :
          <Action outline icon={Flag} onClick={mark}>{tx(trace.mark === undefined ? c.mark : c.tagAgain)}</Action>}
        {trace.mark !== undefined && <Action icon={ArrowUUpLeft} onClick={()=>seek(trace.mark!)}>{tx(c.look)}</Action>}
      </WorldTitle>}
      {!info && reveal && <Result {...p}/>}
      {info && <Card title={tx(c.how)} kicker={tx(c.trajectory)} onClose={toggleInfo} closeLabel={tx(ui.dismiss)}>
        <p>{tx(c.method)}</p><p>{tx(c.timeScale)}</p>
      </Card>}
    </div>
    <CarbonRail {...p}/>
    <Tools>
      {canCut && <Tool icon={open ? Cube : CubeTransparent} label={tx(open ? ui.close : ui.open)} onClick={cut}/>}
      <Tool icon={Info} label={tx(c.how)} pressed={info} onClick={toggleInfo}/>
      <Tool icon={X} label={tx(c.back)} onClick={exit}/>
    </Tools>
    <Hint>{tx(p.textOnly ? c.textGuide : c.guide)}</Hint>
  </>
}
