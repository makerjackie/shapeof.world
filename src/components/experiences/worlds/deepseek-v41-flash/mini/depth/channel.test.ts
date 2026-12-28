import { isDeepStrictEqual } from 'node:util'
import { expect,it } from 'vitest'
import { examples } from '../../evidence'
import { createDepth, depthExpert, depthFull } from './index'

it('isolates individual SiLU values before the product, with no change to the selection or the prefix',()=>{
  const model=createDepth()
  const base={lang:'zh' as const,ids:examples.zh[0].ids}
  const original=model.run(base)
  const stamps=[0,1,2,14,19,20,21,24,36,39]
  for(const layer of stamps){
    const current=original.layers[layer]
    for(const expert of [384,current.gate.selected[layer%6]]){
      const before=depthExpert(current,expert)
      for(const channel of [0,6,11]){
        const mute={layer,expert,channel}
        const cmd={...base,mute}
        const altered=model.run(cmd)
        const at=altered.layers[layer]
        expect(at.muted).toBeNull()
        expect(at.blocked).toEqual({expert,channel})
        expect(at.attention).toBe(current.attention)
        expect(at.gate).toBe(current.gate)
        const now=depthExpert(at,expert)
        expect(now.effective[channel]).toBe(0)
        expect(now.silu).toEqual(before.silu)
        expect(now.effective.filter((_,i)=>i!==channel)).toEqual(before.silu.filter((_,i)=>i!==channel))
        expect(now.output).toEqual(expert===384?at.shared:at.contributions[current.gate.selected.indexOf(expert)])
        for(let i=0;i<12;i++) {
          const expected=before.projected[i]-before.w2[i][channel]*before.weighted[channel]
          expect(now.output[i]).toBeCloseTo(expected,11)
        }
        const independent=depthFull(cmd)
        if(!isDeepStrictEqual(altered,independent))throw new Error('mismatch '+JSON.stringify(mute))
        expect(model.run(cmd).layers).toBe(altered.layers)
      }
      const whole=model.run({...base,mute:{layer,expert}})
      expect(whole.layers[layer].muted).toBe(expert)
      expect(whole.layers[layer].blocked).toBeUndefined()
    }
  }
  for(const channel of [-1,12,1.5,NaN])expect(()=>model.run({...base,mute:{layer:0,expert:384,channel}})).toThrow()
  expect(model.run(base).layers).toBe(original.layers)
  expect(model.run(base).choices).toEqual(original.choices)
},15000)

if(process.env.DS_UNIT_SWEEP==='1'){
  for(const lang of ['zh','en'] as const)for(const scene of [0,1]){
    it('audits 40 × 7 × 12 individual interventions at '+lang+scene,()=>{
      const model=createDepth()
      const source={lang,ids:examples[lang][scene].ids}
      const original=model.run(source)
      const first=original.choices[0]
      const result=[]
      for(const l of original.layers){
        for(const [slot,expert] of [...l.gate.selected,384].entries()){
          for(let channel=0;channel<12;channel++){
            const mute={layer:l.id,expert,channel}
            const next=model.run({...source,mute})
            const value=next.choices.find(t=>t.id===first.id)!.p
            const winner=next.choices[0]
            const changed=next.layers.filter((a,i)=>a.gate.selected.some(x=>!original.layers[i].gate.selected.includes(x))).length
            const distance=next.choices.reduce((v,t)=>v+Math.abs(t.p-original.choices.find(x=>x.id===t.id)!.p),0)/2
            result.push({...mute,slot,original:first.text,p:first.p,after:value,top:winner.text,lead:winner.p,
              flip:first.id!==winner.id,changed,distance})
          }
        }
      }
      result.sort((a,b)=>b.distance-a.distance)
      expect(result).toHaveLength(3360)
      const example=result.find(r=>r.flip)??result[0]
      const test=model.run({...source,mute:{layer:example.layer,expert:example.expert,channel:example.channel}})
      expect(test.choices[0].text).toBe(example.top)
      console.log(JSON.stringify({lang,scene,total:result.length,flips:result.filter(r=>r.flip).length,example,
        max:result[0],l14:result.find(x=>x.layer===14),entry:result.find(x=>x.layer===(lang==='zh'?[2,0][scene]:[1,3][scene])&&x.slot===(lang==='zh'?[5,1][scene]:[6,1][scene]))}))
      model.clear()
    },120000)
  }
}
