import { describe, expect, it } from 'vitest'
import type { TraceRecord } from './contract'
import { examples } from './evidence'
import { candidates, createMini, sampleTrace } from './mini'
import { traceText } from './trace'

function sample(operation:string, values:number[]):TraceRecord {
  return { order:0, input:'zh/0', position:5, stage:'moe', source:'mini', operation, layer:1, values, unit:'value', scope:'scope' }
}

describe('reader-facing trace', () => {
  it.each(['zh','en'] as const)('covers every forward and sampling operation in %s', lang => {
    const run = createMini().run({lang, ids:examples[lang][0].ids, key: lang + '/0'})
    const next = candidates(lang, run.steps.at(-1)!.logits, 1)
    const sampled = sampleTrace(lang, 5, 0, next, 1, 19)
    const manual = sampleTrace(lang, 5, 0, next, 1, 19, next[3].id)
    const rows = run.trace.filter(row=>row.position===run.steps.length-1 || row.operation==='prefix')
    for (const row of [...rows, ...sampled, ...manual]) {
      const text = traceText(row,lang)
      expect(text.note).not.toBe(row.scope)
      expect(/[\u4e00-\u9fff]/u.test(text.title + text.note)).toBe(lang==='zh')
      expect(text.numbers).not.toMatch(/undefined|NaN|Infinity/)
    }
    const pairs=traceText(sampled[1],lang).numbers.split('\n').map(line=>line.split('  ').map(Number))
    expect(pairs).toHaveLength(6)
    expect(pairs.map(([id])=>id)).toEqual(next.map(row=>row.id))
    expect(pairs.reduce((n,[,p])=>n+p,0)).toBeCloseTo(1,6)
  })
  it('distinguishes layer numbering, empty selections and per-expert tuples', () => {
    expect(traceText(sample('encoder',[0]),'en').level).toBe(' · mL1')
    const gate = sample('workedGate',[83,1.5,-.31,.2,312,1.123456789,0,.15])
    expect(traceText(gate,'zh')).toMatchObject({level:' · L1',numbers:'83  1.5  -0.31  0.2\n312  1.1234568  0  0.15'})
    expect(traceText(sample('sparsePositions',[]),'zh').numbers).toBe('∅')
    expect(traceText(sample('lookupRows',[6457894,911829,123456789]),'zh').numbers).toBe('6457894  911829  123456789')
  })
})
