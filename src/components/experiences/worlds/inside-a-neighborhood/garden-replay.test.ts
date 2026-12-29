import { Group, type BufferGeometry, type Mesh, type ShaderMaterial } from 'three'
import { describe, expect, it } from 'vitest'
import { decodeShareState, encodeShareState } from '~/lib/share-state'
import { rainAt } from '~/lib/storm-to-garage/rain'
import { crestSheet } from './campus/crest-sheet'
import { ramps, rampY } from './campus/drive'
import { gardenEventSecond, gardenAt, gardenRetention, peakSample, trialSpeed } from './garden-replay'
import { Director, type Guide } from './director'
import {
  catchment, CREST_MM, options, ROAD_M2, STORM_SECONDS, stormBalance,
  stormStart, stormStep, streetDepth, SUMP_L,
} from './model'
import { CH, garageVisible } from './plan'
import { describe as write, restore } from './share'

const area = Object.values(catchment).reduce((sum,v) => sum+v,0)
const still = (p:Guide) => { const d=new Director(p,true); d.tick(p,0,0,true); return d }
const frame = (p:Guide) => still(p).f
const link = () => restore({step:'storm',t:'480',spot:'ramp',hold:'1'})

describe('the shared storm in the neighborhood catchment', () => {
  it('receives the same 28.2 mm on 18,480 m² in both trials and closes the balance every second', () => {
    expect(area).toBe(18480)
    expect(gardenRetention(0)).toBe(9)
    expect(gardenRetention(1)).toBe(81)
    for (const soil of [0,1] as const) {
      let error=0, fall=0, maxSpill=0, maxPump=0
      for(let t=0;t<=STORM_SECONDS;t++){
        const sample=gardenAt(soil,t)
        const s=sample.rain
        expect(sample.rate).toBe(rainAt(t))
        expect(s.duration).toBe(t)
        error=Math.max(error,Math.abs(stormBalance(s)),Math.abs(s.fall-fall))
        maxSpill=Math.max(maxSpill,sample.overLps)
        maxPump=Math.max(maxPump,sample.pumpLps)
        expect(Math.min(s.street,s.sump,s.bay,s.pipe,s.lifted,s.outer,SUMP_L-s.sump)).toBeGreaterThanOrEqual(0)
        fall+=sample.rate*area/3600
      }
      expect(error).toBeLessThan(1e-5)
      expect(maxSpill).toBe(soil?0:55)
      expect(maxPump).toBe(soil?10:20)
      expect(fall).toBeCloseTo(28.2*area,6)
    }
    const low=gardenAt(0,STORM_SECONDS).rain,high=gardenAt(1,STORM_SECONDS).rain
    // Only local garden rain is affected. The open ramp receives its own 6.204 m³.
    expect(high.soil-low.soil).toBeCloseTo(28.2*catchment.garden*.72,6)
    expect(high.bay+high.sump+high.lifted).toBeCloseTo(6204,6)
    expect(low.bay+low.sump+low.lifted).toBeGreaterThan(6204)
  })

  it('routes runoff over the crest only after 42 mm and limits the transfer to 55 L/s', () => {
    const o=options(), s=stormStart()
    o.drain=0
    s.street=ROAD_M2*CREST_MM
    expect(streetDepth(s)).toBe(42)
    expect(stormStep(s,o,true,.25)).toBe(0)
    s.street+=1
    expect(stormStep(s,o,true,.25)).toBe(1)
    s.street+=1000
    expect(stormStep(s,o,true,.25)).toBe(13.75)
    expect(s.bay).toBe(14.75)
  })

  it('locates the first spilling and double-pump steps before rounding either level', () => {
    const over=gardenEventSecond('site')!, pumps=gardenEventSecond('sump')!
    expect(gardenEventSecond('ramp')).toBe(over)
    expect([over,pumps]).toEqual([169,263])
    expect(gardenAt(0,peakSample).rate).toBe(156)
    const a=gardenAt(0,over), b=gardenAt(0,pumps)
    expect(streetDepth(a.rain)).toBeLessThan(CREST_MM)
    expect(gardenAt(0,over-1).overLps).toBe(0)
    expect(a.overLps).toBeCloseTo(15.17347,4)
    expect(gardenAt(1,over).overLps).toBe(0)
    expect(b.rain.sump/SUMP_L).toBeLessThan(.75)
    expect(gardenAt(0,pumps-1).pumpLps).toBe(10)
    expect(b.pumpLps).toBe(20)
    expect(gardenAt(1,pumps).pumpLps).toBe(0)
    for (const sample of [a,b]) {
      const s={...sample.rain}, o=options()
      o.porous=.1
      o.rain=sample.rate
      const spill=stormStep(s,o,true,.25)
      expect(spill*4).toBeCloseTo(sample.overLps,8)
      if (sample===a) expect(streetDepth(s)).toBe(CREST_MM)
      else expect((s.sump+s.lifted-b.rain.lifted)/SUMP_L).toBeGreaterThan(.75)
      expect(stormBalance(s)).toBeCloseTo(0,5)
    }
  })

  it('checks hysteresis, the second pump threshold and lost power', () => {
    const o=options(), s=stormStart()
    const flow=(level:number,power=true)=>{
      const before=s.lifted
      s.sump=level*SUMP_L
      stormStep(s,o,power,.25)
      return 4*(s.lifted-before)
    }
    expect(flow(.529)).toBe(0)
    expect(flow(.53)).toBe(10)
    expect(flow(.75)).toBe(10)
    expect(flow(.751)).toBe(20)
    expect(flow(.90,false)).toBe(0)
    expect(flow(.141)).toBe(10)
    expect(flow(.14)).toBe(0)
  })

  it('keeps stored water separate from instantaneous flow across rainfall boundaries', () => {
    for(const t of [0,119,120,299,300,539,540,719,720,899,900]){
      const a=gardenAt(0,t), b=gardenAt(1,t)
      expect(a.rain.fall).toBe(b.rain.fall)
      expect(a.rampLps-a.overLps).toBeCloseTo(rainAt(t)*220/3600,10)
      expect(b.rampLps).toBeCloseTo(rainAt(t)*220/3600,10)
    }
    expect(gardenAt(0,900).overLps).toBeGreaterThan(0)
    expect(gardenAt(1,900).rampLps).toBe(0)
  })

  it('shows the two computed conditions at one instant and feeds the same values to 3D and sound', () => {
    const p=link()
    expect(p).toMatchObject({step:'storm',t:480,spot:'ramp',soil:0,running:false})
    const initial=frame(p), packed=encodeShareState(write(p,p.t))
    expect(initial.rain).toBe(156)
    expect(initial.flood).toBeGreaterThan(.05)
    expect(initial.pumpLps).toBe(20)
    expect(initial.crestLps).toBe(55)
    expect(initial.rampLps).toBeCloseTo(55+156*220/3600)
    const loose=frame({...p,soil:1})
    expect(loose.rain).toBe(initial.rain)
    expect(loose.rampLps).toBeCloseTo(156*220/3600)
    expect(loose.flood).toBe(0)
    expect(loose.pumpLps).toBe(10)
    expect(loose.crestLps).toBe(0)
    const again=restore(decodeShareState(packed))
    expect(again).toEqual(p)
    expect(frame(again)).toEqual(initial)
    expect(packed.length).toBeLessThan(55)
  })

  it('can scrub, pause, replay and finish on slow or irregular frames without drift', () => {
    const p={...link(),t:0,running:true}
    const d=new Director(p,false)
    for(let i=0;i<160;i++)d.tick(p,.1,i*.1,false)
    expect(d.live.t).toBeCloseTo(160*.1*trialSpeed,6)
    const paused=frame(link())
    expect(d.f.street).toBeCloseTo(paused.street,2)
    // Moving the slider back and forth leaves nothing behind.
    let seek=p.seek
    for(const t of [0,899,177,90,300,457,480])d.tick({...p,running:false,t,seek:++seek},0,20,true)
    expect(d.f.street).toBe(paused.street)
    expect(d.f.flood).toBe(paused.flood)
    d.tick({...p,seek},15,40,false)
    expect(d.live.t).toBe(900)
    expect(d.live.done).toBe(true)
  })

  it('traces the crest down the real changing ramp grade and hides it with no overtopping', () => {
    const root=new Group()
    const update=crestSheet(root)
    const sheet=root.children[0] as Mesh<BufferGeometry,ShaderMaterial>
    const geometry=sheet.geometry
    const position=geometry.getAttribute('position'), uv=geometry.getAttribute('uv')
    update(frame(link()))
    expect(sheet.visible).toBe(true)
    expect(sheet.material.uniforms.discharge.value).toBe(1)
    expect(sheet.material.uniforms.seconds.value).toBe(480/trialSpeed)
    expect(position.count).toBeLessThan(250)
    expect(uv.getY(0)).toBeLessThan(0)
    expect(uv.getY(uv.count-1)).toBeCloseTo(37.57)
    for(let i=0;i<position.count;i++){
      const s=uv.getY(i)
      expect(uv.getX(i)).toBeCloseTo(position.getX(i)-ramps[0].x,5)
      expect(position.getY(i)).toBeCloseTo(rampY(s)+.058,5)
      expect(position.getZ(i)).toBeCloseTo(ramps[0].z+ramps[0].sign*s,5)
    }
    const direct=frame({...link(),soil:1})
    expect(direct.rampLps).toBeGreaterThan(0)
    update(direct)
    expect(sheet.visible).toBe(false)
    geometry.dispose()
    sheet.material.dispose()
  })

  it('needs the parking assembly only at relevant views, including cutaways and free orbit', () => {
    const lane={...frame(link()),focus:''}
    expect(garageVisible(lane)).toBe(false)
    expect(garageVisible({...lane,mask:CH.below})).toBe(true)
    expect(garageVisible({...lane,rise:.001})).toBe(true)
    expect(garageVisible({...lane,cut:.001})).toBe(true)
    expect(garageVisible({...lane,camera:[-33,-3,28]})).toBe(true)
    expect(garageVisible(frame({...restore({step:'evening'}),t:.1}))).toBe(true)
  })

  it('clamps strange links and still opens old ones', () => {
    expect(restore({step:'storm',t:'NaN',spot:'__proto__',soil:'-4'})).toMatchObject({soil:0,spot:'site',t:0})
    expect(restore({step:'storm',t:'-99'}).t).toBe(0)
    expect(restore({step:'storm',t:'999999',hold:'0'})).toMatchObject({t:900,running:true})
    expect(restore({step:'storm',t:'899.999'}).t).toBe(899)
    expect(restore({step:'home',t:'480'})).toMatchObject({step:'home',t:0})
    // The free experiment of the first version kept its whole state in one field.
    expect(restore({step:'storm',t:'480',state:'x'})).toMatchObject({step:'storm',t:0,running:true})
  })
})
