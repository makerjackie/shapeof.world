import { ArrowLeft, Play, ArrowUUpLeft, ArrowBendDownRight, CaretRight, Graph, Shuffle } from '@phosphor-icons/react'
import { Tabs, Transport } from '~/components/experiences/world-kit'
import { SignalEntry, SignalControls } from './signal/SignalControls'
import { GapEntry, GapControls } from './MarginPanel'
import { UnitEntry } from './signal/Unit'
import { ContextTabs, Range } from './Controls'
import { expertName, type DepthLens } from './depth'
import { MAX_TAIL, pct, visible } from './model'
import type { Session } from './session'
import { numeric } from './wire'
import './styles/depth.css'

type UI = {ui:Session}
type Detail = UI & {d:DepthLens}

/** These four bookmarks were found by the optional DS_DEPTH_SWEEP audit.
 * Only the initial layer and slot are curated. All effects are computed live. */
export function enterDepth(ui:Session,layer?:number) {
  const {s,lang}=ui.lab
  const [example,slot] = (lang==='en'?[[1,6],[3,1]]:[[2,5],[0,1]])[s.scene]
  const clean=!s.cut&&!s.tail.length&&ui.lab.input.selected===ui.lab.input.end
  const focus=layer??(clean?example:s.layer)
  ui.go('machine',{depth:1,unit:-1,part:0,channel:0,layer:focus,branchRank:clean && focus===example?slot:0})
}

export function DepthEntry({ui}:UI) {
  const {s}=ui.lab
  return <button type="button" className="ds-inline ds-enter-depth" onClick={()=>enterDepth(ui,s.shown&&s.unit===-1?s.layer:undefined)}>
    <Graph/>{ui.copy.line('运行 40 层','Run 40 layers')}<CaretRight/>
  </button>
}

function LayerTrack({ui}:UI) {
  const {lab:{s},copy:{line},running,play,set}=ui
  return <Transport label={line('逐层查看','Inspect layer')} value={s.layer} max={39} step={1}
    onChange={layer=>set({layer,shown:true},'depth-position',layer/39)}
    playing={running} onPlay={play} playLabel={running?line('暂停','Pause'):line('播放 40 层','Play all 40 layers')}
    start={s.layer<20?line('编码','Enc'):line('解码','Dec')} readout={'L'+s.layer+' / 39'}/>
}

function Branches({ui,d}:Detail) {
  const {lab:{s},copy:{line},set}=ui
  const {graph:g,current:r}=d
  return <>
    <div className="ds-branches" role="group" aria-label={line('入选的六个专家和共享专家 S','Six routed experts and shared expert S')}>
      {g.branches.map(({id,weight},rank)=>{
        const active=rank===s.branchRank
        const muted=d.layer.muted===id
        const fresh=d.different && rank<6 && !d.before.layers[s.layer].gate.selected.includes(id)
        return <button type="button" key={rank} aria-pressed={active} data-branch={id} data-incoming={fresh||undefined} data-off={muted||undefined}
          title={fresh?line('本次新入选','New selection'):undefined}
          onClick={()=>active ? s.depth===1 ? set({depth:2,shown:true}) : ui.open() : set({branchRank:rank,shown:true})}>
          <span>{expertName(id)}</span><small>{d.layer.blocked?.expert===id?'G'+(d.layer.blocked.channel+1)+' ×0':muted ? line('已关','Off') : weight.toFixed(3)}</small>
        </button>
      })}
    </div>
    <div className="ds-runline ds-depth-result">
      <button type="button" className="ds-depth-score" onClick={ui.open}>
        <b>{visible(d.winner.text)}</b>
        {d.different && <span>{pct(d.initial.p)} →</span>}
        <strong>{pct(d.winner.p)}</strong><CaretRight/>
      </button>
      {r.muted ? <button type="button" className="ds-inline ds-unmute-expert"
        onClick={()=>set({against:-2,ablate:-2,shown:true})}><ArrowUUpLeft/>
        {line('恢复 ','Restore ')}L{r.muted.layer} {r.muted.channel===undefined?expertName(r.muted.expert):'G'+(r.muted.channel+1)}
      </button> : <button type="button" className="ds-inline ds-mute-expert"
        onClick={()=>set({against:s.layer,ablate:-2,dropRank:s.branchRank,outputRow:-1,shown:true})}>
        {line('关掉 ','Mute ')}{expertName(d.branch.id)}
      </button>}
    </div>
    <p className="ds-support">{d.different ?
      line('本层更换 '+d.switches[s.layer]+' 个专家。点概率看所有候选和层间差值。',
        d.switches[s.layer]+' experts replaced here. Tap the probability for all scores and changes.') :
      line('上排是专家编号，下面是混合系数。S 代表共享专家。','IDs above, mixing coefficients below. S is the shared expert.')}</p>
  </>
}

function Readout({ui,d}:Detail) {
  const {lab:{s,input},copy:{line},set}=ui
  const i=s.channel, row=d.index, r=d.current
  const id=s.outputRow>=0?d.winner:r.draw
  const append=()=>set({tail:[...s.tail,id.id],pick:-1,layer:0,depth:1,outputRow:-1,choice:-1,
    manual:false,against:-2,ablate:-2,branchRank:0,shown:true,focus:false,split:0})
  return <>
    <div className="ds-deep-words" role="group" aria-label={line('选择候选词','Choose a candidate')}>
      {d.head.map(({candidate:c},j)=><button type="button" key={c.id} aria-pressed={row===j} data-word={j}
        onClick={()=>set({outputRow:j,shown:true})}>
        <span>{visible(c.text)}</span><small>{pct(c.p)}</small>
      </button>)}
    </div>
    <Range name={line('输入分量','Input')} min={1} max={12} value={i+1}
      set={n=>set({channel:n-1,shown:true},'depth-channel',(n-1)/11)} show={'H'+(i+1)}/>
    <button type="button" className="ds-assembly ds-depth-term" onClick={ui.open}>
      <span>{numeric(r.hidden[i])} × {numeric(r.readout[row][i])} ≈ {numeric(r.terms[row][i])}</span>
      <CaretRight/>
    </button>
    <div className="ds-runline ds-depth-result">
      <button type="button" className="ds-quiet ds-draw-mode" onClick={()=>set({outputRow:-1,seed:(s.seed+1)>>>0,shown:true})}>
        <Shuffle/>{line('换种子','New seed')}
      </button>
      {input.selected===input.tokens.length-1 && s.tail.length<MAX_TAIL?
        <button type="button" className="ds-inline ds-depth-append" onClick={append}>
          <ArrowBendDownRight/>{s.outputRow>=0?line('手选接回 ','Append '):s.temp?line('抽中接回 ','Draw '):line('首选接回 ','Append ')}
          {visible(id.text)}
        </button>:
        <button type="button" className="ds-inline ds-depth-end" onClick={()=>set({pick:-1,tail:[],manual:false,choice:-1,
          against:-2,ablate:-2,outputRow:-1,depth:1,layer:0})}>{line('回到句尾','Original end')}</button>}
    </div>
    <p className="ds-support">T = {s.temp} · {line('种子 ','Seed ')}{s.seed} · {line('下一轮恢复全部专家。','All experts return on the next pass.')}</p>
  </>
}

export function DepthControls({ui,d}:Detail) {
  const {lab:{s,input},copy:{line},set,go}=ui
  const view=s.depth
  const unit=view===1&&!d.other&&(!d.current.muted?d.canCompare:d.current.muted.channel!==undefined)
  const gap=d.graph.comparison
  const crossing=view===2&&d.canCompare&&d.switches[s.layer]>0
  if(ui.lab.signal)return <SignalControls ui={ui} d={d} q={ui.lab.signal}/>
  return <>
    <div className="ds-runline ds-depth-views">
      <button type="button" className="ds-quiet ds-end-depth" onClick={()=>go('machine',{unit:-1,shown:true})}>
        <ArrowLeft/>{line('公开结构','Model')}
      </button>
      {view===1&&<button type="button" className="ds-inline ds-launch-guide" onClick={ui.guide}
        aria-label={line('播放精简导览，跟一个词到最终读出','Play the guided path from one token to the readout')}>
        <Play weight="fill"/>{line('导览','Tour')}
      </button>}
      <Tabs label={line('画面','Diagram')} value={String(view)} tabs={[
        {id:'1',label:line('全网','All')},{id:'2',label:line('层内','Layer')},{id:'3',label:line('读出','Head')},
      ]} onChange={next=>set({depth:Number(next) as 1|2|3,margin:false,shown:true})}/>
    </div>
    <div className="ds-runline ds-depth-context">
      <ContextTabs ui={ui}/>
      {view===2&&d.canCompare?<SignalEntry ui={ui}/>:unit?<UnitEntry ui={ui} d={d}/>:
        d.gap&&!gap&&view!==2?<GapEntry ui={ui} d={d}/>:<span className="ds-depth-token">{visible(input.tokens[input.selected].text)}</span>}
      {crossing?<button type="button" className="ds-inline ds-why-switch" onClick={ui.open}>
        {line('看排名','Ranks')}<CaretRight/>
      </button>:view===2&&!d.canCompare?<SignalEntry ui={ui}/>:unit&&d.gap?<GapEntry ui={ui} d={d}/>:view!==3 && d.canCompare ?
        <button type="button" className="ds-inline ds-other-sentence" aria-pressed={d.other}
          onClick={()=>set({against:d.other?-2:-1,ablate:-2,depth:1,shown:true,outputRow:-1})}>
          {d.other?line('看原值','Raw values'):line('对比两句','Compare')}
        </button> :
        <button type="button" className="ds-inline ds-read-settings" onClick={ui.open}>
          {view===3?'T = '+s.temp.toFixed(2):line('文字位置','Position')+' '+(d.current.position+1)} <CaretRight/>
        </button>}
    </div>
    {gap?<GapControls ui={ui} d={d} g={gap}/>:view===3 ? <Readout ui={ui} d={d}/> : <>
      <LayerTrack ui={ui}/>
      <Branches ui={ui} d={d}/>
    </>}
  </>
}
