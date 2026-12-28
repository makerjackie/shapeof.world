import { expect,it } from 'vitest'
import { examples } from '../evidence'
import { createDepth,depthExpert } from '../mini/depth'
import { probeGates, slots, strongest, unitTotal } from './search'

it('starts each independent channel scan with no mutations and selects actual flips',()=>{
  const model=createDepth()
  const request={lang:'zh' as const,ids:examples.zh[0].ids}
  const original=model.run(request)
  const blocked=model.run({...request,mute:{layer:0,expert:384}})
  const measurements=[...probeGates(blocked,7)]
  expect(unitTotal).toBe(3360)
  expect(measurements.length).toBe(slots)
  const best=measurements[strongest(measurements,true)]
  expect([best.layer,best.expert,best.channel,best.original.text,best.top.text,best.changed]).toEqual([7,384,5,'皮','品牌',25])
  expect(measurements.filter(c=>c.flipped)).toHaveLength(1)
  expect(best.value).toBe(depthExpert(original.layers[7],384).silu[5])
  expect(best.p).toBeCloseTo(.31783807499062294,11)
  const partial=probeGates(blocked,7,true)
  expect(partial.next().value).toMatchObject({layer:0,slot:0,channel:0,original:original.choices[0]})
  partial.return()
  expect(partial.next().done).toBe(true)
  expect(model.run(request).layers).toBe(original.layers)
},15000)
