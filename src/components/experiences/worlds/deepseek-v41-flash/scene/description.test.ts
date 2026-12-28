import { describe, expect, it } from 'vitest'
import type { Stage } from '../contract'
import { sceneLabel } from './description'
import { depthFixture } from './depth-fixture'
import { entranceFixture, lensFixture } from './lens-fixture'

describe('keyboard and screen-reader guidance',()=>{
  it('names all views in each language without repeating changing numbers',()=>{
    const stages:Stage[]=['tokens','context','vision','ced','sparse','moe','engram','sample','machine','board','flow','neurons']
    for (const lang of ['zh','en'] as const) {
      const base=lensFixture('tokens','head',lang)
      const views=[...stages.map(stage=>({...base,stage})),entranceFixture(lang),
        ...([1,2,3] as const).map(view=>depthFixture(view,lang).props)]
      const labels=views.map(sceneLabel)
      expect(new Set(labels).size).toBe(views.length)
      for (const [i,v] of views.entries()) {
        expect(labels[i]).toContain('WASD')
        expect(labels[i]).toContain('Home')
        const changed={...v,layer:39,selected:0,tokens:[{id:1,text:'PRIVATE'}],patch:97,focus:true}
        expect(sceneLabel(changed)).toBe(labels[i])
        expect(sceneLabel(changed)).not.toContain('PRIVATE')
      }
    }
  })
})
