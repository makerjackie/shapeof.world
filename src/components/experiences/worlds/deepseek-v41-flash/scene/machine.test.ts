import { describe, expect, it } from 'vitest'
import { text, vision } from '../evidence/manifest'
import { DRAFT, DRAW, ENTRY, FIRST, HEAD, MERGE, VISION } from '../pathway'
import { assemble } from './assemble'
import { lensFixture } from './lens-fixture'
import { fit, project, rayPick } from './space'

function build(index = FIRST + 25) {
  const p = lensFixture('machine')
  return assemble({ ...p, explore: { ...p.explore!, module: index } }, 1.3)
}

describe('physical inventory and independent readout', () => {
  it('keeps the three towers separate, with all physical stations reachable', () => {
    const m = build()
    const ids = m.blocks.filter(b => b.surface === 'board').map(b => b.pick!)
    expect(ids.filter(([what]) => what === 'layer').map(([,id]) => id))
      .toEqual(Array.from({ length: text.num_hidden_layers }, (_, i) => i))
    expect(ids.filter(([what,id]) => what === 'module' && id === VISION)).toHaveLength(vision.num_hidden_layers)
    expect(ids.filter(([what,id]) => what === 'module' && id === DRAFT)).toHaveLength(text.num_nextn_predict_layers)
    const idsOutside = [...new Set(m.blocks.filter(b => b.pick?.[0] === 'module').map(b => b.pick![1]))]
    expect(idsOutside.sort((a,b) => a-b)).toEqual([ENTRY,VISION,MERGE,HEAD,DRAW,DRAFT])
  })
  it('extracts the right plate and does not apply the backbone routing size to DSpark', () => {
    for (const layer of [0,1,8,14,19,20,24,25,39]) {
      const m = build(layer + FIRST)
      const plate = m.blocks.find(b => b.surface === 'board' && b.pick?.[0] === 'layer' && b.pick[1] === layer)
      expect(plate?.at[2]).toBeGreaterThan(.5)
      expect(m.blocks.find(b => b.mark?.title === 'L' + layer)?.pick).toEqual(['layer',layer])
      expect(m.blocks.find(b => b.mark?.title === 'Gate 384×5120')).toBeDefined()
    }
    expect(build(DRAFT).blocks.find(b => b.mark?.title === 'Gate 128×5120')).toBeDefined()
  })
  it('keeps physical station labels within the unzoomed camera', () => {
    for (let module = 0; module <= DRAFT; module++) {
      const m = build(module)
      const f = fit(m, 375,200)
      for (const b of m.blocks.filter(b => b.mark)) {
        const [x,y] = project(f,b.at)
        expect(x > 1 && x < 374 && y > 1 && y < 199, String(module)).toBe(true)
      }
    }
  })
  it('shows only the real miniature readout connections in front of the machine', () => {
    const p = lensFixture('tokens')
    for (const [w,h] of [[900,700],[390,365],[375,200]]) {
      const m = assemble(p, w / h), frame = fit(m,w,h)
      const balls = m.blocks.filter(b => b.surface === 'orb')
      expect(balls).toHaveLength(13+6)
      expect(m.paths.filter(v => v.pick?.[0] === 'edge')).toHaveLength(13*6)
      for (const b of balls) {
        const [x,y] = project(frame, b.at)
        expect(rayPick(frame,m.blocks,x,y,m.paths)).toEqual(b.pick)
      }
    }
  })
})
