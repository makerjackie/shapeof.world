import { useState, type ReactNode } from 'react'
import { zoomTo } from './signal/order'
import { Range } from './Controls'
import { numeric } from './wire'
import type { Session } from './session'
import type { DepthLens } from './depth'

export type Detail={ui:Session;d:DepthLens}
type Vec=readonly number[]
export const vec=(v:Vec,digits=4)=>v.map(x=>numeric(x,digits)).join('  ')
export const norm2=(v:Vec)=>Math.hypot(...v)

export function CoordinatesTable({names,values,focus}:{names:ReactNode[];values:Vec[];focus?:number}) {
  return <table className="ds-data ds-depth-values">
    <thead><tr><th>i</th>{names.map((name,j)=><th key={j}>{name}</th>)}</tr></thead>
    <tbody>{values[0].map((_,i)=>
      <tr key={i} data-on={i===focus||undefined}>
        <th scope="row">{i+1}</th>
        {values.map((v,j)=><td key={j} data-value={v[i]}>{numeric(v[i],4)}</td>)}
      </tr>)}
    </tbody>
  </table>
}

export function SignedCells({ui,items,tag,select,value}:{
  ui:Session;items:Vec;tag:string;value:number;select:(v:number)=>void
}) {
  const {line}=ui.copy
  const peak=Math.max(...items.map(Math.abs),1e-12)
  return <div className="ds-signed-cells" role="group" aria-label={tag}>
    {items.map((x,i)=>
      <button type="button" key={i} onClick={()=>select(i)} aria-pressed={value===i}
        aria-label={tag+' '+line('第 '+(i+1)+' 维','coordinate '+(i+1))+' '+numeric(x,6)}
        style={{backgroundColor:'rgba('+(x<0?'255,131,109,':'75,232,210,')+(.06+Math.abs(x)/peak*.55)+')'}}>
        {i+1}
      </button>)}
  </div>
}

export function Terms({ui,inputs,weights,terms,tag}:{ui:Session;inputs:Vec;weights:Vec;terms:Vec;tag:string}){
  const {line}=ui.copy
  const total=terms.reduce((a,b)=>a+b,0)
  const [selected,choose]=useState(-1)
  const magnitudes=terms.map(Math.abs)
  const i=selected>=0 && selected<terms.length ? selected:magnitudes.indexOf(Math.max(...magnitudes))
  return <div className="ds-dots">
    <div className="ds-eval"><span>{tag}</span><b>Σ = {numeric(total,6)}</b></div>
    <SignedCells ui={ui} items={terms} tag={tag} select={choose} value={i}/>
    <div className="ds-eval"><span>{line('第 '+(i+1)+' 项','Term '+(i+1))}</span>
      <b>{numeric(inputs[i],4)} × {numeric(weights[i],4)} ≈ {numeric(terms[i],5)}</b></div>
    <small>{line('颜色是单项贡献。青色为正，红色为负，亮度按本组最大绝对值缩放。',
      'Colour encodes each contribution. Teal is positive, red negative. The local absolute maximum sets brightness.')}</small>
    <details><summary>{line('列出全部乘积','List all products')} · {terms.length}</summary>
      <CoordinatesTable names={['x','w','x × w']} values={[inputs,weights,terms]} focus={i}/>
    </details>
  </div>
}

export function LayerControl({ui}:Pick<Detail,'ui'>) {
  const {copy:{line},lab:{s},set}=ui
  return <Range min={0} max={39} value={s.layer} name={line('层号','Layer')} show={'L'+s.layer}
    set={layer=>set({...ui.lab.signal?zoomTo(layer,ui.lab.signal.name):{},layer,shown:true},'inspect-depth',layer/39)}/>
}
