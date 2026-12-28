import { describe, expect, it } from 'vitest'
import { assemble } from './assemble'
import { fixture } from './fixture'
import { fit, guided, project, type V } from './space'

describe.each(['zh','en'] as const)('%s · counterfactual tick marks', lang => {
  it('uses the same signed ruler for the other sentence and for a matching reference', () => {
    const selected = fixture('context',lang,1)
    for (const reference of [fixture('context',lang,0), selected]) {
      const both = assemble({ ...selected, reference }, 1.1)
      const marks = both.blocks.filter(b => b.color === 0xffcf72)
      expect(marks).toHaveLength(24)
      const bars = assemble(reference,1.1).blocks.filter(b => b.size[2] === .15 && !b.pick && !b.mark)
      expect(bars).toHaveLength(marks.length)
      bars.forEach((bar,i) => {
        const mark = marks[i]
        const sign = Math.sign([...reference.embedding, ...reference.hidden][i])
        expect(mark.at[0]).toBeCloseTo(bar.at[0], 12)
        expect(mark.at[1]).toBeCloseTo(bar.at[1] + sign * bar.size[1] / 2, 12)
        expect(mark.at[2]).toBeGreaterThan(bar.at[2] + bar.size[2] / 2)
      })
      expect(fit(both,700,600)).toEqual(fit(assemble(selected,1.1),700,600))
    }
  })

  it('shows zero explicitly and never invents ticks with no matching endpoint', () => {
    const selected = fixture('context',lang)
    const zero = Array(12).fill(0)
    const both = assemble({ ...selected, reference: {embedding: zero, hidden: zero} },2.4)
    const marks = both.blocks.filter(b => b.color === 0xffcf72)
    expect(marks.map(b => b.at[1])).toEqual(Array(24).fill(1.26))
    expect(assemble(selected,2.4).blocks.some(b => b.color === 0xffcf72)).toBe(false)
  })

  it('widens the rows on a shallow canvas without clipping the chip, ticks or token labels', () => {
    const selected = fixture('context',lang)
    for (const [w,h] of [[320,112],[375,168],[606,165],[360,340],[900,660]]) {
      const m = assemble({ ...selected, focus:true, reference: selected }, w/h)
      const frame = guided(fit(m,w,h),m.magnify,0,0)
      const ticks = m.blocks.filter(b=>b.color === 0xffcf72)
      if (w/h > 2) expect(ticks[1].at[0]-ticks[0].at[0]).toBeGreaterThan(.36)
      for (const b of m.blocks.filter(b=>b.mark || b.color === 0xffcf72)) {
        for (const dx of [-.5,.5]) for (const dy of [-.5,.5]) {
          const pos:V = [b.at[0]+dx*b.size[0], b.at[1]+dy*b.size[1], b.at[2]+b.size[2]/2]
          const [x,y] = project(frame,pos)
          expect(x).toBeGreaterThanOrEqual(0)
          expect(x).toBeLessThanOrEqual(w)
          expect(y).toBeGreaterThanOrEqual(0)
          expect(y).toBeLessThanOrEqual(h)
        }
      }
    }
  })
})
