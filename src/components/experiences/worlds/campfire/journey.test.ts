import { describe, expect, it } from 'vitest'
import { decodeShareState, encodeShareState } from '~/lib/share-state'
import { isCandle, publishSetup, readHistorySetup, readSetup, STOPS } from './journey'

describe('shareable campfire experiment', () => {
  it('restores all chapters, including the old candle link and an explicit choice from the new bar', () => {
    expect(readSetup({},true,false).at).toBe('whole')
    expect(readSetup({ at:'gravity' },false,false).gravity).toBe(.2)
    expect(readSetup({ at:'gravity', g:'0' },false,false).gravity).toBe(0)
    expect(readSetup({ at:'watch' },true,false).at).toBe('watch')
    expect(new Set(STOPS.map(s => s.id)).size).toBe(STOPS.length)
    for (const { id, chapter } of STOPS) {
      const url = encodeShareState(publishSetup(readSetup({ at:id },false,false)))
      expect(isCandle(id)).toBe(chapter === 'candle')
      expect(readSetup(decodeShareState(url),false,false).at).toBe(id)
    }
  })
  it('recovers conditions and the horizontal cut, including a probe and a rotated view', () => {
    const s = readSetup({ at: 'section', fuel:'1.5', g:'.2', h:'1', field:'age', offset:'.72', alpha:'.48',
      yaw:'-.67', p:'.12', d:'1.32', y:'.61', px:'.24',py:'1',pz:'-.23',hold:'1',blue:'1',rate:'.3' }, false,false)
    expect(s.probe).toEqual([.24,.72,-.23])
    expect(readSetup(decodeShareState(encodeShareState(publishSetup(s))),false,false)).toEqual(s)
  })
  it('restores a same-page history entry without retaining a previous slice', () => {
    const cut = readHistorySetup('?s=at:section,fuel:0,field:soot',false)
    expect(cut).toMatchObject({ at:'section', fuel:0, slice:{ enabled:true,field:'soot' } })
    const view = readHistorySetup('?qa=1&scene=candle&s=at%3Aspectrum%2Cnm%3A620%2Cseen%3A1',true)
    expect(view).toMatchObject({ at:'spectrum', fuel:1, paused:true, slice:{ enabled:false },
      observation:{ nm:620, via:'link' } })
    expect(readHistorySetup('?scene=candle',false).at).toBe('whole')
  })
  it('clamps corrupted links and respects reduced motion', () => {
    const s = readSetup({ at:'section', field:'nan', yaw:'NaN', p:'', alpha:'Infinity', h:'1', offset:'0',
      fuel:'3', g:'',px:'-',py:'1',pz:'0',hold:'0' }, false,true)
    expect(s).toMatchObject({ pose:undefined, probe:undefined, fuel:2, gravity:1, paused:true,
      slice:{ enabled:true, field:'temperature', opacity:1, offset:.03 } })
  })
})
