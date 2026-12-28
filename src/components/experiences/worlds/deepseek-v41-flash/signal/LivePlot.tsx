import { Range } from '../Controls'
import { rotation,activate } from '../evidence/operations'
import { depthSpec } from '../mini/depth'
import { visible } from '../model'
import { numeric } from '../wire'
import { rowName } from './path'
import type { SignalProps } from './SignalControls'

/** Read values from the displayed operation. We never remap a sign or
 * multiply a non-linear activation by a fictitious edge weight. */
type BarsProps={values:readonly number[];label:string;tags:string[];index:number;pick:(i:number)=>void}
function Bars({values,label,index,tags,pick}:BarsProps) {
  const max=Math.max(1e-12,...values.map(Math.abs))
  return <div role="group" aria-label={label} className="ds-live-bars">
    {values.map((x,i)=><button type="button" key={i} aria-pressed={i===index}
      data-value={x} data-positive={x>=0} aria-label={tags[i]+' = '+numeric(x,7)}
      title={tags[i]+' = '+numeric(x,7)} onClick={()=>pick(i)}>
      <span><i style={{height:Math.abs(x)/max*50+'%'}}/></span>
      {i+1}
    </button>)}
  </div>
}

function Activation({ui,d,q}:SignalProps){
  const {copy:{line},set}=ui
  const e=d.projection, k=q.link.j
  const g=e.clampedGate
  const low=Math.min(-3,Math.floor(Math.min(...g)))
  const high=Math.max(3,Math.ceil(Math.max(...g)))
  const x=(a:number)=>10+130*(a-low)/(high-low)
  const y=(v:number)=>66-58*(v+.42)/(high+.42)
  const path=Array.from({length:100},(_,i)=>{
    const a=low+(high-low)*i/99
    return (i?'L':'M')+x(a).toFixed(2)+' '+y(activate('silu',a)).toFixed(2)
  }).join(' ')
  return <div className="ds-live-gate" data-coordinate={k} data-x={g[k]} data-output={e.silu[k]}>
    <svg viewBox="0 0 151 88" aria-hidden="true">
      <path className="ds-live-axis" d={'M7 '+y(0)+' H143 M'+x(0)+' 5 V70'}/>
      <path className="ds-live-dash" d={'M'+x(g[k])+' '+y(0)+' V'+y(e.silu[k])+' H'+x(0)}/>
      <path d={path} fill="none" stroke="var(--ds-teal)" strokeWidth="1.7"/>
      {g.map((v,i)=><circle key={i} r="2.5" cx={x(v)} cy={y(e.silu[i])} fill="var(--ds-teal)" opacity=".57"/>)}
      <circle r="5" cx={x(g[k])} cy={y(e.silu[k])} fill="var(--wk-accent)" stroke="#3e311f" strokeWidth="1.4"/>
      <text x="9" y="16">SiLU</text>
      <text x="13" y="84" textAnchor="middle">{low}</text>
      <text x={x(0)} y="84" textAnchor="middle">0</text>
      <text x="135" y="84" textAnchor="middle">{high}</text>
    </svg>
    <div>
      <div className="ds-live-label"><span>{line('12 个门值','12 gate values')}</span>
        <b>G{k+1} = {numeric(e.effective[k],4)}</b></div>
      <Bars values={e.effective} tags={g.map((_,i)=>'G'+(i+1))} index={k} label={line('SiLU 后的分量','After SiLU')}
        pick={channel=>set({channel,node:-1,edge:-1})}/>
    </div>
  </div>
}

function Rotary({ui,d,q}:SignalProps){
  const {lab:{input,s},copy:{line},set}=ui
  const a=d.layer.attention
  const p=d.current.position
  return <div className="ds-live-rope">
    <div className="ds-live-pairs" role="group" aria-label={line('选择一对分量','Pick a pair')}>
      {depthSpec.rotaryPairs.map((pair,k)=>{
        const j=6+2*k,[x,y]=a.qRaw.slice(j,j+2)
        const {u,v,radians}=rotation(s.layer,p,pair,x,y)
        const scale=19/Math.max(Math.hypot(x,y),1e-10)
        const scalePower=radians>0&&radians<.001?1e6:radians>0&&radians<1?1e3:1
        const angle=String(+(radians*scalePower).toPrecision(3))
        const units=scalePower===1?'rad':scalePower===1e3?'mrad':'µrad'
        const label='Q'+(j+1)+' · '+(j+2)
        return <button key={pair} type="button" aria-pressed={j===q.link.j||j+1===q.link.j} data-pair={pair}
          data-angle={radians} data-x={x} data-y={y} data-u={u} data-v={v}
          aria-label={label+' · '+angle+' '+units} onClick={()=>set({channel:j,node:-1,edge:-1})}>
          <svg viewBox="0 0 52 52" aria-hidden="true">
            <path d="M1 26 H51 M26 1 V51" className="ds-live-axis"/>
            <circle cx="26" cy="26" r="19" fill="none" className="ds-live-axis"/>
            <line x1="26" y1="26" x2={26+x*scale} y2={26-y*scale} stroke="var(--wk-accent)" strokeWidth="2"/>
            <circle cx={26+x*scale} cy={26-y*scale} r="3.6" fill="var(--wk-accent)"/>
            <line x1="26" y1="26" x2={26+u*scale} y2={26-v*scale} stroke="var(--ds-teal)" strokeWidth="2"/>
            <circle cx={26+u*scale} cy={26-v*scale} r="2.5" fill="var(--ds-teal)"/>
          </svg>
          <span>{label}<small>{angle} {units}</small></span>
        </button>
      })}
    </div>
    {input.tokens.length>1&&<Range name={line('输入位置','Position')} min={0} max={input.tokens.length-1} value={p}
      show={p+' '+visible(input.tokens[p].text)} set={pick=>set({pick,node:-1,edge:-1,keyRow:-1,against:-2,ablate:-2,outputRow:-1,manual:false,choice:-1},'signal-position',pick/(input.tokens.length-1))}/>}
  </div>
}

export function LivePlot(props:SignalProps){
  const {q,ui}=props
  const {line}=ui.copy
  if(q.name==='phase')return <Rotary {...props}/>
  if(q.name==='gate'||q.name==='product')return <Activation {...props}/>
  if(q.siblings.length<2)return null
  const values=q.siblings.map(i=>q.net.edges[i].term)
  const tags=q.siblings.map(i=>{
    const e=q.net.edges[i]
    return rowName(q.net.columns[e.from],e.i)
  })
  return <div className="ds-live-dot">
    <div className="ds-live-label"><span>{line('各条连线的贡献','Individual terms')}</span>
      <b>Σ {values.length} → {q.end} = {numeric(q.y,4)}</b></div>
    <Bars values={values} tags={tags} index={q.siblings.indexOf(q.focus.edge)}
      label={line('选择一项','Select a term')} pick={i=>ui.set({...q.pair(q.siblings[i]),shown:true})}/>
  </div>
}
