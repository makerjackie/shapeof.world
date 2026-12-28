import { Group, type BufferGeometry, type Mesh, type ShaderMaterial } from 'three'
import { describe, expect, it } from 'vitest'
import { decodeShareState, encodeShareState } from '~/lib/share-state'
import { rainAt } from '~/lib/storm-to-garage/rain'
import { crestSheet } from './campus/crest-sheet'
import { ramps, rampY } from './campus/drive'
import { gardenEventSecond, gardenAt, gardenRetention, peakSample, trialSpeed } from './garden-replay'
import { Journey } from './journey'
import {
  bayDepth, catchment, CREST_MM, options, ROAD_M2, STORM_SECONDS, stormBalance,
  stormStart, stormStep, streetDepth, SUMP_L,
} from './model'
import { CH, garageVisible } from './plan'
import { select } from './selection'
import { restore, save } from './share'

const area = Object.values(catchment).reduce((sum,v) => sum+v,0)
const frame = (j:Journey) => j.frame(0,[0,0,0],[0,0,0],10,false)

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
    const j=restore({step:'storm',t:'480'})
    expect(j.trial).toEqual({spot:'ramp',soil:0})
    expect(j.paused).toBe(true)
    const initial=frame(j), packed=encodeShareState(save(j))
    expect(initial.rain).toBe(156)
    expect(initial.flood).toBeGreaterThan(.05)
    expect(initial.pumpLps).toBe(20)
    expect(initial.crestLps).toBe(55)
    expect(initial.rampLps).toBeCloseTo(55+156*220/3600)
    select(j,'sump')
    expect(j.activeFocus).toBe('sumpWide')
    expect(j.activePlace).toBe('garage')
    expect(j.d.rain.duration).toBe(480)
    j.setTrial({soil:1})
    expect(j.d.rain.duration).toBe(480)
    expect(frame(j).rain).toBe(initial.rain)
    expect(frame(j).rampLps).toBeCloseTo(156*220/3600)
    expect(frame(j).flood).toBe(0)
    expect(frame(j).pumpLps).toBe(10)
    expect(frame(j).crestLps).toBe(0)
    const resume=restore(decodeShareState(encodeShareState(save(j))))
    expect(resume.d.rain).toEqual(j.d.rain)
    expect(resume.activeFocus).toBe('sumpWide')
    expect(resume.paused).toBe(true)
    resume.setTrial({spot:'ramp',soil:0})
    expect(frame(resume)).toEqual(initial)
    expect(encodeShareState(save(resume))).toBe(packed)
    expect(packed.length).toBeLessThan(55)
  })

  it('can scrub, pause, replay and finish on slow or irregular frames without drift', () => {
    const j=new Journey()
    j.setTrial({t:0,hold:false})
    expect(j.timeFactor).toBe(trialSpeed)
    for(let i=0;i<160;i++)j.advance(.1)
    const paused=restore({step:'storm',t:'480'})
    expect(j.d.rain).toEqual(paused.d.rain)
    j.playTrial()
    j.advance(15)
    expect(j.d.rain.duration).toBe(480)
    for(const t of [0,899,177,90,300,457,480])j.setTrial({t})
    expect(j.d.rain).toEqual(paused.d.rain)
    j.playTrial()
    j.advance(14.6)
    expect(j.d.rain.duration).toBe(900)
    expect(j.paused).toBe(true)
    j.playTrial()
    expect(j.d.rain).toEqual(stormStart())
    j.advance(16)
    expect(j.d.rain).toEqual(paused.d.rain)
    j.setTrial({soil:1})
    expect(j.paused).toBe(true)
    expect(bayDepth(j.d.rain)).toBe(0)
    j.d.rain.bay=42
    j.setTrial({t:480})
    expect(j.d.rain.bay).toBe(0)
  })

  it('traces the crest down the real changing ramp grade and hides it with no overtopping', () => {
    const root=new Group()
    const update=crestSheet(root)
    const sheet=root.children[0] as Mesh<BufferGeometry,ShaderMaterial>
    const geometry=sheet.geometry
    const position=geometry.getAttribute('position'), uv=geometry.getAttribute('uv')
    const j=restore({step:'storm',t:'480'})
    update(frame(j))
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
    j.setTrial({soil:1})
    const direct=frame(j)
    expect(direct.rampLps).toBeGreaterThan(0)
    update(direct)
    expect(sheet.visible).toBe(false)
    geometry.dispose()
    sheet.material.dispose()
  })

  it('needs the parking assembly only at relevant views, including cutaways and free orbit', () => {
    const j=restore({step:'storm',t:'480'})
    const ramp=frame(j)
    expect(garageVisible(ramp)).toBe(false)
    expect(garageVisible({...ramp,mask:CH.below})).toBe(true)
    expect(garageVisible({...ramp,rise:.001})).toBe(true)
    expect(garageVisible({...ramp,cut:.001})).toBe(true)
    expect(garageVisible({...ramp,camera:[-33,-3,28]})).toBe(true)
    j.setTrial({spot:'sump'})
    expect(garageVisible(frame(j))).toBe(true)
    j.enter('drive')
    expect(garageVisible(frame(j))).toBe(true)
  })

  it('keeps the free storm and the comparison independent on repeated visits', () => {
    const j=restore({step:'storm'})
    j.perform()
    j.change('rain',115)
    j.advance(.1)
    const original={...j.d.rain}
    j.setTrial({t:537,soil:1,spot:'sump'})
    const comparison={...j.d.rain}
    j.leaveTrial()
    expect(j.trial).toBeUndefined()
    expect(j.o.rain).toBe(115)
    expect(j.d.rain).toEqual(original)
    expect(j.paused).toBe(false)
    j.advance(.1)
    expect(j.d.rain.duration).toBeGreaterThan(original.duration)
    j.setTrial()
    expect(j.trial).toEqual({soil:1,spot:'sump'})
    expect(j.d.rain).toEqual(comparison)
    expect(j.paused).toBe(true)
    j.enter('free')
    expect(j.paused).toBe(false)
    expect(j.advance(.1)).toBeGreaterThan(0)
    j.enter('home')
    j.enter('storm')
    j.setTrial()
    expect(j.trial).toEqual({soil:0,spot:'ramp'})
    expect(j.d.rain.duration).toBe(480)
    const direct=restore({step:'storm',t:'480',hold:'1'})
    direct.leaveTrial()
    expect(direct.shown).toBe(false)
    expect(direct.paused).toBe(false)
    expect(direct.advance(.1)).toBeGreaterThan(0)
  })

  it('clamps strange links and leaves standalone tours and old storm snapshots intact', () => {
    expect(restore({step:'storm',t:'NaN',spot:'__proto__',soil:'-4'}).trial).toEqual({soil:0,spot:'ramp'})
    expect(restore({step:'storm',t:'-99'}).d.rain.duration).toBe(0)
    expect(restore({step:'storm',t:'999999',hold:'0'}).paused).toBe(true)
    expect(restore({step:'storm',t:'899.999'}).d.rain.duration).toBe(899)
    expect(restore({step:'home',t:'480'}).trial).toBeUndefined()
    const j=restore({step:'storm'})
    expect(j.trial).toBeUndefined()
    expect(j.shown).toBe(false)
    j.perform()
    j.advance(.1)
    const snapshot=restore({...decodeShareState(encodeShareState(save(j))),t:'480'})
    expect(snapshot.trial).toBeUndefined()
    expect(snapshot.o.rain).toBe(145)
    expect(snapshot.d.rain.duration).toBeCloseTo(2)
    j.setTrial()
    expect(j.shown).toBe(true)
    j.enter('free')
    expect(j.trial).toBeUndefined()
    expect(j.paused).toBe(false)
    expect(j.d.rain).toEqual(stormStart())
  })
})
