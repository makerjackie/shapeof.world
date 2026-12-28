import { describe, it, expect } from 'vitest'
import { layers } from './evidence'
import { layerParams, modelParams } from './evidence/anatomy'
import { operators } from './evidence/operators'
import { DRAFT, DRAW, ENTRY, FIRST, HEAD, MERGE, VISION, isBlock, machineIndex, machineModules, machineWeight, nextUnit, stations, unitAt } from './pathway'

describe('the machine, its 40 blocks and the independent side paths', () => {
  it('accounts for every logical scalar exactly once across modules and across stations', () => {
    const units = machineModules(true)
    expect(units).toHaveLength(46)
    expect(units.reduce((sum,_,i)=>sum+machineWeight(i),0)).toBe(modelParams.total)
    for (const l of layers) {
      const index = FIRST+l.id, parts = stations(index)
      expect(machineWeight(index)).toBe(layerParams(l.id).total)
      expect(parts).toHaveLength(9)
      expect(parts[0].ops.includes('engram')).toBe(l.engram)
      expect(parts[3].ops.includes('compress')).toBe(l.kind==='Full' && l.id<20)
      expect(parts[3].ops.includes('candidate')).toBe(l.id===20 || l.kind==='Reindex')
      expect(parts[1].ops.includes('yarn')).toBe(l.id>=2)
      expect(parts[6].ops).toContain('route')
      expect(parts[7].ops).toContain('silu')
      expect(parts[8].ops).toContain('silu')
    }
    expect(stations(VISION)[3].ops).toContain('silu')
    expect(stations(DRAFT)[1].ops).toContain('silu')
    expect(stations(DRAFT)[1].ops).not.toContain('yarn')
    expect(machineWeight(DRAW)).toBe(0)
    expect(machineWeight(DRAFT)).toBe(modelParams.draft)
    expect(machineWeight(VISION)+machineWeight(MERGE)).toBe(modelParams.vision)
  })
  it('never puts speculative drafting or an unused image into the default pass', () => {
    expect(machineModules(true)[MERGE].from).toEqual([ENTRY,VISION])
    expect(machineModules(false)[MERGE].from).toEqual([ENTRY])
    expect(machineModules(true)[DRAFT].from).toEqual([FIRST+36,FIRST+37,FIRST+38])
    for (const image of [false,true]) {
      const order = []
      for (let index=ENTRY;order.length<50;index=nextUnit(index,image)) {
        order.push(index)
        if (index === DRAW) break
      }
      expect(order.includes(DRAFT)).toBe(false)
      expect(order.includes(VISION)).toBe(image)
      expect(order.filter(isBlock).map(index=>index-FIRST)).toEqual(layers.map(l=>l.id))
      expect(order.slice(-2)).toEqual([HEAD,DRAW])
    }
  })
  it('every reference leads to an operator and every connection starts upstream', () => {
    const used = new Set<string>()
    machineModules(true).forEach((unit,i)=>{
      expect(unit.from.every(id=>id>=0 && id<i)).toBe(true)
      expect(machineIndex({layer:20,...unitAt(i)})).toBe(i)
      stations(i).forEach((p,j)=>{
        expect(p.from.every(k=>k>=0 && k<j)).toBe(true)
        expect(p.ops.length).toBeGreaterThan(0)
        expect(new Set(p.ops).size).toBe(p.ops.length)
        for (const key of p.ops) {
          expect(operators[key].source.length).toBeGreaterThan(0)
          used.add(key)
        }
      })
    })
    expect([...used].sort()).toEqual(Object.keys(operators).sort())
  })
})
