import { describe, expect, it } from 'vitest'
import { candidateTokens } from '../evidence'
import { assemble } from './assemble'
import { attentionMass } from './flow'
import { lensFixture } from './lens-fixture'
import { piece } from './parts'
import { fit, project, rayPick } from './space'

describe('complete miniature forward path', () => {
  it('keeps 13 selectable stations and the exact 19 links in both languages', () => {
    for (const lang of ['zh','en'] as const) {
      const p = lensFixture('flow', 'head', lang)
      const graph = p.explore!.flow!
      const m = assemble(p,1.31)
      const ids = new Set(m.blocks.filter(b => b.pick?.[0] === 'module').map(b => b.pick![1]))
      expect(Array.from(ids).sort((a,b) => a-b)).toEqual(graph.points.map((_,i) => i))
      expect(m.paths.filter(line => !!line.interval && line.opacity! > .5)).toHaveLength(graph.links.length)
      const words = m.blocks.filter(b => b.pick?.[1] === 11 && b.mark && b.mark.title !== 'z')
      expect(words.map(b => b.mark!.title)).toEqual(candidateTokens[lang].map(t => piece(t.text)))
      const winner = m.blocks.find(b => b.pick?.[1] === 12 && b.mark?.detail)
      expect(winner?.mark?.detail).toBe(String(graph.points[12].value[0]))
    }
  })
  it('shows two selected rank scores and includes the independent shared contribution', () => {
    const p = lensFixture('flow')
    const m = assemble(p,1.4)
    const scores = m.blocks.filter(b => b.surface === 'orb' && b.pick?.[1] === 6)
    expect(scores).toHaveLength(8)
    expect(scores.map(b => !!b.hot)).toEqual(p.explore!.flow!.points[6].active)
    const shared = m.blocks.filter(b => b.surface === 'orb' && b.pick?.[1] === 9)
    expect(shared).toHaveLength(12)
  })
  it('keeps duplicate local and global positions separate and preserves probability mass', () => {
    const p = lensFixture('flow')
    const data = p.explore!.flow!.points[4].attention!
    expect(new Set(data.positions).size).toBeLessThan(data.positions.length)
    expect(attentionMass(data).map(b => b.mass)).toEqual(data.p)
    const long = { ...data, p:Array.from({length:136}, () => 1 / 136), localCount:128 }
    const folded = attentionMass(long)
    expect(folded).toHaveLength(24)
    expect(folded[15].end).toBe(128)
    expect(folded[16].start).toBe(128)
    expect(folded[16].local).toBe(false)
    expect(folded.reduce((sum,b) => sum + b.mass,0)).toBeCloseTo(1,13)
  })
  it('separates the state headers from the attention labels and routes the residual over the experts', () => {
    const p = lensFixture('flow')
    for (const [w,h] of [[900,700],[390,365],[375,200]]) {
      const m = assemble(p,w/h)
      const f = fit(m,w,h)
      const header = (tag: string) => m.blocks.find(b => b.mark?.title === tag)!
      for (const [a,b] of [['X','C0'],['Enc','C1'],['Dec','C1']]) {
        const top = header(a), bottom = header(b)
        const [,u] = project(f,top.at), [,v] = project(f,bottom.at)
        expect(u-v).toBeGreaterThan(.5 * (top.size[1] + bottom.size[1]) * f.scale)
      }
      const residual = m.paths.find(l => l.interval?.[0] === .5 && l.interval[1] === .8 && l.opacity! > .5)!
      const ranks = m.blocks.filter(b => b.surface === 'orb' && b.pick?.[1] === 7)
      for (const b of ranks) {
        const [x,y] = project(f,b.at)
        const nearest = Math.min(...residual.points.map(v => {
          const [u,w] = project(f,v)
          return Math.hypot(x-u,y-w)
        }))
        expect(nearest).toBeGreaterThan(.5 * b.size[0] * f.scale)
      }
    }
  })
  it('keeps each station directly selectable on short and full viewports', () => {
    const p = lensFixture('flow')
    for (const [w,h] of [[900,700],[390,365],[375,200]]) {
      const m = assemble(p,w/h)
      const f = fit(m,w,h)
      const reachable = new Set<number>()
      for (const block of m.blocks.filter(b => b.pick?.[0] === 'module')) {
        const [x,y] = project(f,block.at)
        const hit = rayPick(f,m.blocks,x,y,m.paths,true)
        if (hit?.[0] === 'module' && hit[1] === block.pick![1]) reachable.add(hit[1])
      }
      expect(reachable.size).toBe(13)
    }
  })
})
