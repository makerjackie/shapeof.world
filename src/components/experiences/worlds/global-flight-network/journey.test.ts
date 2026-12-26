import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { decodeShareState, encodeShareState } from '~/lib/share-state'
import { cardText } from './content'
import { flatView, itinerary, makeScene, restore, visit } from './journey'
import { decodeNetwork } from './model'
import { geographic, unit, wrap } from './sphere'
import { frame, project, transition, turn, unproject } from './view'

const net = decodeNetwork(readFileSync(resolve(import.meta.dirname, '../../../../../public/assets/flow/nonstop-2014.bin')))
const text = (s: string) => s

describe('the network as an interactive story', () => {
  it('drives the cards, arcs and statistics from the same historical links', () => {
    expect(new Set(itinerary.map(([id]) => id)).size).toBe(15)
    const sky = makeScene(net, visit('sky'))
    expect(sky.arcs.length).toBe(1162)
    expect(sky.arcs.every(({ a, b }) => a.out.some(x => x.to === b))).toBe(true)
    for (const [id] of itinerary) {
      const scene = makeScene(net, visit(id))
      expect(scene.origin).toBeDefined()
      expect(scene.arcs.length).toBeGreaterThan(0)
      if (['atlanta','london','beijing','singapore'].includes(id)) {
        expect(scene.arcs.filter(arc => arc.ink === 'near')).toHaveLength(scene.info.local)
        expect(scene.arcs.filter(arc => arc.ink === 'far')).toHaveLength(scene.info.other)
      }
      expect(restore({at:id},net).page).toEqual(visit(id))
    }
  })
  it('does not remove a valid leg when a chosen closure misses the actual path', () => {
    const off = makeScene(net,{ ...visit('plan'),cut:'LAX',tried:true })
    expect(off.arcs.map(a => a.ink)).toEqual(['leg','leg'])
    expect(off.route?.km).toBe(off.original?.km)
    const on = makeScene(net,{ ...visit('options'), tried:true })
    expect(on.options).toHaveLength(5)
    expect(on.arcs.filter(a => a.ink === 'lost')).toHaveLength(2)
    expect(on.arcs.filter(a => a.ink === 'leg').map(a => a.b.code)).toEqual(['ICN','JFK'])
    const isolated = makeScene(net,{ ...visit('bridge'), tried:true })
    expect(isolated.route).toBeNull()
    expect(isolated.arcs.every(a => a.ink === 'lost')).toBe(true)
    expect(makeScene(net,{ ...visit('records'),tried:true }).route).toBeNull()
  })
  it('round-trips a chosen airport, exact view, network experiment and selected direction', () => {
    const packed = encodeShareState({at:'plan',a:'JFK',b:'ENH',no:'WUH',done:true,x:172.25,y:4.8,z:.93,map:true,pick:'WUH',via:'ENH'})
    const { page, camera, picked } = restore(decodeShareState(packed), net)
    expect(page).toEqual({ id:'plan',from:'JFK',to:'ENH',cut:'WUH',tried:true })
    expect(camera).toEqual({lon:172.25,lat:4.8,zoom:.93,flat:true})
    expect(picked?.via?.code).toBe('ENH')
    const scene = makeScene(net,page)
    expect(cardText(scene,picked,'',text).summary).toContain('ENH → WUH')
    expect(cardText(scene,null,'',text).question).toContain('移除 WUH')
  })
  it('falls back to a valid route if a link supplies conflicting or truncated choices', () => {
    const invalid = restore({at:'plan',a:'JFK',b:'JFK',no:'WUH',done:'1',x:'',y:'900',z:'NaN',pick:'HKG',via:'ENH'}, net)
    expect(invalid.page).toEqual({ ...visit('plan'), from:'JFK',to:'WUH' })
    expect(invalid.camera.lat).toBe(88)
    expect(invalid.camera.lon).toBe(makeScene(net,invalid.page).home.lon)
    expect(invalid.picked?.via).toBeUndefined()
    expect(restore({at:'no-such-view',a:'HKG',pick:'XYZQ'},net).page).toEqual(visit('sky'))
    expect(restore({at:'ruler',map:'bad'},net).camera.flat).toBe(true)
    expect(restore({at:'bridge',a:'PVG',b:'ATL',no:'PEK'},net).page).toEqual(visit('bridge'))
  })
})

describe('matching projections on screen, pointer input and the card', () => {
  it('recovers visible positions, including near the date line, at either pole and close to the limb', () => {
    for (const flat of [false,true]) for (const lat of [-88,0,39,88]) {
      const view = frame(390,844,{ flat,lat,lon:178,zoom:1.4 })
      for (const dx of [-.99,-.53,0,.2,.99]) for (const dy of [-.5,0,.72]) {
        const x = view.cx+dx*view.radius, y = view.cy+dy*view.radius
        const site = unproject(view,x,y)
        if (!site) continue
        const pixel = project(view,unit(site))
        expect(pixel.visible).toBe(true)
        expect(pixel.x).toBeCloseTo(x,6)
        expect(pixel.y).toBeCloseTo(y,6)
        expect(geographic(unit(site)).lat).toBeCloseTo(site.lat,6)
      }
    }
  })
  it('chooses a continuous map across the Pacific and keeps all stops on narrow phones', () => {
    for (const [a,b] of [['JFK','ENH'],['HKG','JFK'],['NRT','LAX'],['SYD','SFO'],['AKL','NAN'],['SFO','SIN']]) {
      const scene = makeScene(net,{ ...visit('plan'),from:a,to:b })
      const view = flatView(scene,scene.home)
      for (const [w,h] of [[320,568],[568,320],[1440,880],[540,459]]) {
        const camera = frame(w,h,view,w===540)
        for (const port of scene.pins) {
          const p = project(camera,port.point)
          expect(p.x).toBeGreaterThan(5)
          expect(p.x).toBeLessThan(w-5)
          expect(p.y).toBeGreaterThan(5)
          expect(p.y).toBeLessThan(h-5)
        }
      }
    }
  })
  it('takes the short rotation across 180 degrees and bounds pointer latitude', () => {
    const start = { lon:179,lat:80,zoom:1,flat:false }
    const end = { lon:-179,lat:60,zoom:2,flat:false }
    expect(Math.abs(wrap(transition(start,end,.5).lon))).toBe(180)
    expect(turn(start,frame(1360,850,start),0,12000).lat).toBe(88)
    expect(turn(start,frame(1360,850,start),0,-12000).lat).toBe(-88)
  })
})
