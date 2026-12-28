import { useMemo, useState } from 'react'
import { CoordinatesTable, type Detail } from './DepthCells'
import { routeCrossing } from './routerRanks'
import { numeric } from './wire'

export function RouteChange({ui,d}:Detail) {
  const {line}=ui.copy
  const layer=d.layer
  const prior=d.before.layers[layer.id]
  const plot=useMemo(()=>routeCrossing(prior,layer),[prior,layer])
  const {a,b,lines}=plot
  const [id,pick]=useState(d.projection.shared?lines.find(l=>l.motion==='in')?.id??b.order[0]:d.projection.id)
  const step=plot.inspect(id)
  const old=step.prior, now=step.now
  const labels=(left:boolean)=>{
    const ranks=left?a:b
    return <div className="ds-ranks">{(left?plot.left:plot.right).map(n=>
      <button type="button" key={n} aria-pressed={id===n} onClick={()=>pick(n)}
        aria-label={(left?line('原来','Before'):line('现在','Now'))+' #'+n+line(' 第 ',' rank ')+ranks.place[n]}
        data-rank={ranks.place[n]} data-expert={n} data-motion={lines.find(x=>x.id===n)!.motion}>
        <span>{ranks.place[n]}</span> <b>#{n}</b>
      </button>)}
    </div>
  }
  const points=lines.filter(l=>l.id!==id).concat(lines.filter(l=>l.id===id))
  const chosen=points[points.length-1]
  const shown=[
    [line('线性分数','Linear'),old.linear,now.linear],
    ['s',old.score,now.score],
    ['b',old.bias,now.bias],
    ['s + b',old.corrected,now.corrected],
    [line('第 6 名','6th'),a.boundary,b.boundary],
    [line('系数 λ','Weight λ'),old.weight,now.weight],
  ] as const
  return <section className="ds-route-change" data-selected={id}>
    <div className="ds-eval"><span>{line('原来','Before')}</span>
      <b>#{id}　{a.place[id]} → {b.place[id]}</b><span>{line('现在','Now')}</span></div>
    <div className="ds-crossing">
      {labels(true)}
      <div className="ds-rank-paths"><svg preserveAspectRatio="none" viewBox={'0 0 100 '+(lines.length*30)} aria-hidden="true">
        <rect x="0" y="0" width="100" height="180" fill="#a6f4ff06"/>
        <line x1="0" x2="100" y1="180" y2="180" vectorEffect="non-scaling-stroke" stroke="#e8f6ff68" strokeDasharray="3,3"/>
        {points.map(({id:n,from,to,motion})=>{
          const x=from*30+15,y=to*30+15
          return <path key={n} vectorEffect="non-scaling-stroke" fill="none" data-link={n}
            d={'M 0 '+x+' C 43 '+x+' 57 '+y+' 100 '+y} strokeWidth={id===n?3:1.5}
            stroke={id===n?'var(--wk-accent)':motion==='in'?'#59e5c9':motion==='out'?'#fa967e':'#68899d'}
            opacity={id===n?1:.8}/>
        })}
      </svg></div>
      {labels(false)}
    </div>
    <small>{line('两列都按 384 名专家的实际名次排列，只列至少一次入选的编号。虚线上方是前六名。点两侧编号，沿金线看同一位专家。',
      'Ranks are out of 384. Only experts selected at least once appear. The top six sit above the dashed line. Pick an ID to follow it in gold.')}</small>
    <p>{chosen.motion==='in'?line('#'+id+' 进入前六，开始参与加权。','#'+id+' entered the top six and now contributes.'):
      chosen.motion==='out'?line('#'+id+' 掉出前六，混合系数降为零。','#'+id+' left the top six. Its mixing weight is now zero.'):
      line('#'+id+' 两次都入选。比较它的混合系数。','#'+id+' made both lists. Compare its mixing weights.')}</p>
    <table className="ds-data ds-rank-cost">
      <thead><tr><th>#{id}</th><th>{line('原来','Before')}</th><th>{line('现在','Now')}</th></tr></thead>
      <tbody>{shown.map(([label,x,y],i)=><tr key={i} data-on={i===3||undefined}><th scope="row">{label}</th>
        <td data-value={x}>{numeric(x,5)}</td><td data-value={y}>{numeric(y,5)}</td></tr>)}</tbody>
    </table>
    <small>{line('s = √softplus(x)。用 s + b 排名，同分时微型网络优先选较小的编号。六个系数按原始 s 分配，总和为 1.5。共享专家另算。',
      'Rank by s + b, where s = √softplus(x). The miniature breaks ties by lower ID. Only s allocates the total weight 1.5. The shared expert bypasses this ranking.')}</small>
    <details className="ds-rank-products"><summary>{line('哪一维改变了路由分数？','What changed the linear score?')}</summary>
      <code>{'Δx = W · Δh ≈ '+numeric(step.sum,7)+'\n'+numeric(old.linear,6)+' + ('+numeric(step.sum,6)+') ≈ '+numeric(now.linear,6)}</code>
      <CoordinatesTable names={['Δh','W','W × Δh']} values={[step.change,now.row,step.terms]}/>
      <small>{line('h 是归一化后送进路由器的 12 个数。这里只拆开线性分数，其他 383 位的变化也会影响名次。',
        'h is the normalized 12-number router input. This sum explains the linear score. All 383 other scores can also affect rank.')}</small>
    </details>
  </section>
}
