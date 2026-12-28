import { lexicalRow } from '../mini/features'
import { dot, rmsScale, type Vector } from '../mini/numeric'
import { depthLinear, depthRoute, type DepthHC,type DepthLayer,type DepthLinearOp } from '../mini/depth'
import type { DepthLens } from '../depth'
import { ms, Plot, sum } from './plot'
import type { SignalName } from './order'

function matrix(layer:DepthLayer,name:DepthLinearOp,n:number) {
  return Array.from({length:n},(_,i)=>depthLinear(layer,name,i))
}

/** This picture follows ONE dimension as all four streams are overwritten,
 * then collapsed by pre-prime. No path from the new branch bypasses post. */
function mix(p:Plot,m:DepthHC,branch:Vector,i:number) {
  const prev=p.col('X',ms(m.streams,i))
  const residual=p.col('CX',ms(m.residual,i))
  const write=p.col('F',[branch[i]])
  const next=p.col('X′',ms(m.written,i))
  const read=p.col('x′',[m.nextRead[i]])
  for(let j=0;j<4;j++){
    for(let k=0;k<4;k++)p.join(prev,k,residual,j,m.matrix[k*4+j])
    p.join(residual,j,next,j,1,'residual')
    p.join(write,0,next,j,m.post[j])
    p.join(next,j,read,0,m.next[j])
  }
  p.see(next,Math.min(3,Math.floor(i/3)))
}

function globalWrite(p:Plot,l:DepthLayer,coordinate:number) {
  const s=l.attention.source!
  const x=p.col('RMS',l.attnInput)
  const proj=matrix(l,'globalKV',12)
  const raw=p.col(s.pool?'B':'KVᵍ',s.raw)
  p.dense(x,raw,proj.map(v=>v.weights))
  if(!s.normalized||!s.kv){p.see(raw,coordinate);return}
  let from=raw
  if(s.pool){
    const {first,firstWeight}=s.pool
    const left=p.col('A',first)
    from=p.col('Pool',first.map((v,i)=>v*firstWeight[i]+s.raw[i]*(1-firstWeight[i])))
    p.diag(left,from,firstWeight)
    p.diag(raw,from,firstWeight.map(w=>1-w))
  }
  const normalized=p.col('Norm',s.normalized)
  p.diag(from,normalized,rmsScale(p.values(from)))
  p.rotate(normalized,p.col('KV',s.kv),l.id,s.start)
  p.see(from,coordinate)
}

function indexBank(p:Plot,l:DepthLayer,request:number,layers:readonly DepthLayer[]) {
  const a=l.attention.selection!
  // The look-up has no candidate for the first half of the very first pair.
  if(!a.keys.length) {
    const source=layers[a.layer]
    const maps=matrix(source,'indexQ',12)
    const q=p.col('Qₐ',source.attention.qRank)
    const pre=p.col('Wx',maps.map(row=>row.sum))
    const post=p.col('Qⁱ',a.queries.flat())
    p.dense(q,pre,maps.map(row=>row.weights))
    for(let i=0;i<12;i++){
      const t=maps[i].rotation!
      p.join(pre,i,post,i,t.cos)
      p.join(pre,t.otherRow,post,i,i%2?t.sin:-t.sin)
    }
    return
  }
  const key=a.keys[request]
  const q=p.col('Qⁱ',a.queries.flat())
  const match=p.col('Q·K',a.queries.map(v=>dot(v,key)))
  const relu=p.col('ReLU',p.values(match).map(v=>Math.max(0,v)))
  const w=p.col('Σ',[dot(p.values(relu),a.weights)])
  const scaled=p.col('Index',[a.scores[request]],'score')
  for(let h=0;h<2;h++)key.forEach((k,i)=>p.join(q,h*key.length+i,match,h,k,'product'))
  p.map(match,relu,'ReLU')
  p.reduce(relu,w,a.weights)
  p.diag(w,scaled,1/Math.sqrt(12))
  p.see(match,p.values(match)[0]>p.values(match)[1]?0:1)
}

/** Show the selected position and at most ten nearby reads. For a long
 * prefix we represent the remainder by its real weighted sum. Changing the
 * position moves the window of individually inspectable rows. */
function attend(p:Plot,l:DepthLayer,k:number,selected:number) {
  const a=l.attention
  const rows=a.rows
  const limit=10
  const from=Math.max(0,Math.min(selected-4,rows.length-limit))
  const visible=rows.slice(from,from+limit)
  const folded=rows.length>limit
  const others=folded?sum(rows.map((r,j)=>j>=from && j<from+limit?0:r.weight*r.kv[k])):0
  const labels=[...visible.map(r=>(r.global?'G':'L')+r.position),'sink',...(folded?['Σ rest']:[])]
  const v=p.col('V',[...visible.map(r=>r.kv[k]),0,...(folded?[others]:[])],'value',{labels})
  const terms=p.col('αV',[...visible.map(r=>r.weight*r.kv[k]),0,...(folded?[others]:[])],'value',{labels})
  p.diag(v,terms,[...visible.map(r=>r.weight),a.sink,...(folded?[1]:[])],'product')
  p.reduce(terms,p.col('Σ',[a.context[k]]))
  p.see(terms,selected-from)
}

function router(p:Plot,l:DepthLayer,r:number){
  const left=l.gate.selected
  const byRank=(i:number)=>l.gate.scores[i]+l.gate.bias[i]
  let missed=-1
  for(let i=0;i<384;i++)if(!left.includes(i)&&(missed<0||byRank(i)>byRank(missed)))missed=i
  const winners=left.concat(missed)
  const routes=winners.map(id=>depthRoute(l,id))
  const labels=winners.map(id=>'#'+id)
  const x=p.col('After',l.afterAttention)
  const rms=p.col('RMS',l.expertInput)
  const z=p.col('Wx',routes.map(row=>row.linear),'score',{labels})
  const s=p.col('s',routes.map(row=>row.score),'score',{labels})
  const corrected=p.col('s+b',winners.map(byRank),'score',{labels})
  const weights=p.col('λ',routes.map(row=>row.weight),'weight',{labels,active:winners.map((_,i)=>i<6)})
  p.diag(x,rms,l.expertHC.scale)
  p.dense(rms,z,routes.map(row=>row.row))
  p.map(z,s,'√softplus')
  p.map(s,corrected,'+ b')
  // Never use the selection bias to compute the mixture weight.
  p.map(s,weights,'Top 6 · λ','selector')
  p.see(z,r)
}

export function signalMath(d:DepthLens,name:SignalName,k:number,row:number,branchRank:number){
  const p=new Plot()
  const {layer:l,projection:e,current}=d
  const a=l.attention
  switch(name){
    case 'entry': {
      if(l.id===0){
        const id=p.col('ID',[current.token],'id')
        const w=p.col('Row',lexicalRow(current.token),'parameter')
        p.map(id,w,'E[ID]','selector')
        p.diag(w,p.col('E',current.embedding),rmsScale(p.values(w)))
        p.see(w,k)
      } else {
        const last=current.layers[l.id-1].expertHC
        const x=p.col('X',ms(last.written,k))
        const t=p.col('pre·X',ms(last.written,k).map((v,i)=>v*last.next[i]))
        p.diag(x,t,last.next)
        p.reduce(t,p.col('x',[l.input[k]]))
      }
      break
    }
    case 'memory': {
      const m=l.memory!
      const x=p.col('X',ms(current.layers[l.id-1].expertHC.written,k))
      const q=p.col('Score',m.scores,'score')
      const gate=p.col('Gate',m.gates,'weight')
      const writes=p.col('Gate V',ms(m.writes,k))
      const y=p.col('X⁺',ms(l.attnHC.streams,k))
      p.map(q,gate,'σ(√±)')
      p.diag(gate,writes,m.value[k],'product')
      p.diag(x,y,1,'residual')
      p.diag(writes,y,1,'residual')
      p.see(gate,k%4)
      break
    }
    case 'prepare': {
      const {read,normalized,scale}=l.attnHC
      const x=p.col('x',read)
      const rms=p.col('RMS',normalized)
      const proj=matrix(l,'qA',6)
      const raw=p.col('Qₐ',proj.map(r=>r.sum))
      p.diag(x,rms,scale)
      p.dense(rms,raw,proj.map(t=>t.weights))
      p.diag(raw,p.col('RMS',a.qRank),proj[0].scale)
      p.see(raw,k%6)
      break
    }
    case 'query': {
      const q=p.col('Qₐ',a.qRank)
      const u=p.col('Q₀',a.qRaw)
      p.dense(q,u,matrix(l,'qB',12).map(v=>v.weights))
      p.see(u,k)
      break
    }
    case 'phase': {
      const q=p.col('Q₀',a.qRaw)
      const t=p.col('Q',a.q)
      p.rotate(q,t,l.id,l.position)
      p.see(t,k<6?k+6:k)
      break
    }
    case 'local': {
      const input=p.col('RMS',l.attnInput)
      const proj=matrix(l,'kv',12)
      const v=p.col('Wkv',proj.map(v=>v.sum))
      const r=p.col('Norm',a.kvRaw)
      const kv=p.col('KV',a.kv)
      p.dense(input,v,proj.map(t=>t.weights))
      p.diag(v,r,proj[0].scale)
      p.rotate(r,kv,l.id,l.position)
      p.see(v,k)
      break
    }
    case 'global': globalWrite(p,l,k); break
    case 'index': indexBank(p,l,row,current.layers); break
    case 'score': {
      const r=a.rows[row]
      const q=p.col('Q',a.q)
      const terms=p.col('Q×K',a.q.map((x,i)=>x*r.kv[i]))
      p.diag(q,terms,r.kv,'product')
      const z=p.col('Σ',[sum(p.values(terms))])
      p.reduce(terms,z)
      const score=p.col('Score',[r.score],'score')
      p.diag(z,score,1/Math.sqrt(12))
      p.map(score,p.col('α',[r.weight],'probability'),'softmax')
      p.see(z,0)
      break
    }
    case 'attend': attend(p,l,k,row); break
    case 'project': {
      const v=p.col('Σ αV',a.context)
      const u=p.col('R⁻¹',a.unrotated)
      p.rotate(v,u,l.id,l.position,true)
      const y=p.col('Out',a.projection)
      p.dense(u,y,matrix(l,'out',12).map(v=>v.weights))
      p.see(y,k)
      break
    }
    case 'carry': mix(p,l.attnHC,a.projection,k); break
    case 'router': router(p,l,branchRank); break
    case 'gate': {
      const x=p.col('RMS',e.input)
      const g=p.col('W₁',e.gate)
      p.dense(x,g,e.w1)
      const upper=p.col('Clip',e.clampedGate)
      p.map(g,upper,'min(10,x)')
      const result=p.col('SiLU',e.silu)
      p.map(upper,result,'SiLU')
      if(e.blocked!==null){
        const off=p.col('Mask',e.effective,'value',{active:e.effective.map((_,j)=>j!==e.blocked)})
        p.muted=true
        p.diag(result,off,e.effective.map((_,j)=>j===e.blocked?0:1))
        p.see(k===e.blocked?off:result,k)
      }else p.see(result,k)
      break
    }
    case 'up': {
      const x=p.col('RMS',e.input)
      const up=p.col('W₃',e.up)
      p.dense(x,up,e.w3)
      p.map(up,p.col('Up',e.clampedUp),'clip')
      p.see(up,k)
      break
    }
    case 'product': {
      const g=p.col(e.blocked===null?'SiLU':'Mask',e.effective,'value',{active:e.effective.map((_,j)=>j!==e.blocked)})
      const u=p.col('g×u',e.product)
      p.diag(g,u,e.clampedUp,'product')
      p.diag(u,p.col('×λ',e.weighted),e.weight)
      p.see(u,k)
      break
    }
    case 'down': {
      const x=p.col('×λ',e.weighted)
      const projected=p.col('W₂',e.projected)
      p.dense(x,projected,e.w2)
      if(e.muted){
        p.muted=true
        const dst=p.col('Off',e.output,'value',{active:e.output.map(()=>false)})
        p.diag(projected,dst,0)
        p.see(dst,k)
      }else p.see(projected,k)
      break
    }
    case 'sum': {
      const labels=d.graph.branches.map(b=>b.id===384?'S':'#'+b.id)
      const terms=p.col('6 + S',d.graph.branches.map(b=>b.contribution[k]),'value',
        {labels,active:d.graph.branches.map(b=>b.id!==l.muted)})
      p.muted=l.muted!==null
      p.reduce(terms,p.col('Σ',[l.ffn[k]]))
      p.see(terms,branchRank)
      break
    }
    case 'mix': mix(p,l.expertHC,l.ffn,k); break
    case 'send': {
      const x=p.col('X′',ms(l.expertHC.written,k))
      const y=p.col('L'+l.id,[l.output[k]])
      p.reduce(x,y,l.expertHC.next)
      const z=l.id===39?p.col('H',[current.hidden[k]]):p.col('L'+(l.id+1),[current.layers[l.id+1].input[k]])
      p.diag(y,z,l.id===39?current.scale:1)
      p.see(y,0)
      break
    }
  }
  return p
}
