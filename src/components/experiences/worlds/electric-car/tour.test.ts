import { describe, expect, it } from 'vitest'
import { decodeShareState, encodeShareState } from '~/lib/share-state'
import { CAR, chargePercent, kineticWh, storedEnergyWh } from './model'
import { description, WORDS } from './copy'
import { advance, BAG_KG, commands, experiment, EXTRAS, hasShow, itinerary, MAIN, pedal, publish, RATE, restore, ROUTE, start, visitStop, type Visit } from './tour'

function run(s:Visit,seconds:number,fps=60) {
  for(let i=0;i<Math.round(seconds*fps);i++) advance(s,1/fps)
  return s
}

describe('Electric car • experiments along the guided route',()=>{
  it('keeps coasting forward when the driver takes their foot off and power reverses',()=>{
    const s=start('launch')
    experiment(s)
    run(s,2)
    expect(s.car.power).toBeGreaterThan(0)
    const angle=s.angle, v=s.car.speedKmh
    pedal(s,0)
    expect(s.car.power).toBeLessThan(0)
    run(s,1)
    expect(s.angle).toBeGreaterThan(angle)
    expect(s.car.speedKmh).toBeLessThan(v)
    expect(s.car.recoveredWh).toBeGreaterThan(0)
    expect(s.car.speedKmh).toBeGreaterThan(0)
  })
  it('compares braking at the same speed and pedal position after a battery change',()=>{
    const s=start('brake')
    experiment(s)
    const braking=s.pedal
    run(s,9)
    expect(s.car.speedKmh).toBe(0)
    expect(s.car.recoveredWh).toBeGreaterThan(0)
    const warm=s.car.brakeC
    s.full=true
    experiment(s)
    expect(s.pedal).toBe(braking)
    expect(s.car.speedKmh).toBeCloseTo(100)
    expect(s.car.soc).toBe(1)
    run(s,9)
    expect(s.car.speedKmh).toBe(0)
    expect(s.car.recoveredWh).toBeLessThan(.01)
    expect(s.car.brakeC).toBeGreaterThan(warm)
  })
  it('preserves a driver-selected braking effort through both comparison runs',()=>{
    for(const setting of [0,-.2,-.54,-1]){
      const s=start('brake')
      pedal(s,setting)
      for(const full of [true,false]){
        run(s,.3)
        s.full=full
        experiment(s)
        expect(s.pedal).toBe(setting)
        expect(s.car.speedKmh).toBeCloseTo(100)
        expect(s.car.soc).toBe(full?1:.62)
        expect(s.car.recoveredWh+s.car.frictionWh).toBe(0)
      }
    }
  })
  it('reverses inverter power and torque without reversing rotation on a descent',()=>{
    const s=start('inverter')
    const frequency=s.car.frequency,angle=s.angle
    expect(s.car.dcKW).toBeGreaterThan(0)
    expect(s.car.torque).toBeGreaterThan(0)
    experiment(s)
    run(s,2)
    expect(s.car.speedKmh).toBeCloseTo(24)
    expect(s.angle).toBeGreaterThan(angle)
    expect(s.car.frequency).toBeCloseTo(frequency)
    expect(s.car.power).toBeLessThan(0)
    expect(s.car.current).toBeLessThan(0)
    expect(s.car.torque).toBeLessThan(0)
    const again=restore(decodeShareState(encodeShareState(publish(s))))
    expect(again.generator).toBe(true)
    expect(again.car.current).toBeLessThan(0)
    experiment(again)
    expect(again.car.power).toBeGreaterThan(0)
  })
  it('accounts for the energy at the start of a stop, including the rotating masses',()=>{
    for(const full of [true,false]) {
      const s=start('brake')
      s.full=full;experiment(s)
      const initial=kineticWh(s.car.mass,100)
      expect(initial).toBeCloseTo(215.76,0)
      let last=0
      for(let i=0;i<360;i++) {
        advance(s,1/60)
        const other=initial-kineticWh(s.car.mass,s.car.speedKmh)-s.car.recoveredWh-s.car.frictionWh
        expect(other).toBeGreaterThanOrEqual(last-1e-7)
        last=other
      }
      expect(last).toBeGreaterThan(4)
      expect(last).toBeLessThan(22)
      pedal(s,.1)
      expect(s.trial).toBe(false)
      pedal(s,-.2)
      expect(restore(decodeShareState(encodeShareState(publish(s)))).trial).toBe(false)
      experiment(s)
      expect(s.trial).toBe(true)
    }
  })
  it('ratchets to exactly nine motor turns with the disconnected bench and restores the endpoint',()=>{
    const s=start('gears')
    experiment(s)
    run(s,3.6)
    expect(s.angle).toBeCloseTo(Math.PI)
    expect(s.car.current).toBe(0)
    expect(s.car.rpm).toBe(0)
    run(s,4.1)
    expect(s.paused).toBe(true)
    expect(s.angle*CAR.ratio/(Math.PI*2)).toBeCloseTo(9)
    const endpoint=restore(decodeShareState(encodeShareState(publish(s))))
    expect(endpoint.angle).toBeCloseTo(2*Math.PI,4)
    expect(endpoint.paused).toBe(true)
    expect(endpoint.car.speedKmh).toBe(0)
    experiment(endpoint)
    expect(endpoint.detail).toBe(false)
    expect(endpoint.car.speedKmh).toBeCloseTo(24)
  })
  it('carries three cases and seat position into the next drive, and counts the driver once',()=>{
    const rear=start('rear')
    experiment(rear)
    const cargo=start('cargo',rear)
    experiment(cargo)
    run(cargo,3)
    const up=start('grade',start('whole',cargo)),empty=start('grade')
    const level=up.car.power
    experiment(up);experiment(empty)
    expect(cargo.loading).toBe(3)
    expect(up.slide).toBeCloseTo(.105)
    expect(up.car.mass).toBe(CAR.curbKg+75+3*BAG_KG)
    expect(up.car.mass-empty.car.mass).toBe(54)
    expect(up.car.rpm).toBeCloseTo(empty.car.rpm,8)
    expect(up.car.power).toBeGreaterThan(empty.car.power)
    expect(up.car.power-level).toBeGreaterThan(up.car.gradeKW)
  })
  it('keeps thermal, wheel, motor and road clocks consistent',()=>{
    for(const id of ['heat','motor','frame'] as const) {
      const s=run(start(id),2)
      expect(s.car.elapsed).toBeCloseTo(2*(id==='heat'?RATE.heat:id==='motor'?1/RATE.slow:1),7)
      expect(s.travel).toBeCloseTo(s.car.distance/(id==='heat'?RATE.heat:1),7)
      expect(s.angle*CAR.radius).toBeCloseTo(s.travel,7)
      const frozen=JSON.stringify({...s,paused:true})
      s.paused=true;run(s,1)
      expect(JSON.stringify(s)).toBe(frozen)
    }
  })
  it('does not deliver power until connected, and disconnects immediately',()=>{
    const s=start('plug')
    experiment(s)
    run(s,.9)
    expect(s.car.chargedWh).toBe(0)
    expect(s.lead).toBeLessThan(1)
    expect(s.car.chargeSeconds).toBe(0)
    advance(s,.03)
    expect(s.car.chargeKW).toBeGreaterThan(0)
    const before=s.car.chargedWh, time=s.car.chargeSeconds
    expect(time).toBeCloseTo((.93-1/1.1)*RATE.plug,6)
    experiment(s)
    expect(commands(s).charging).toBe(false)
    run(s,2)
    expect(s.car.chargedWh).toBe(before)
    expect(s.car.chargeSeconds).toBe(time)
    expect(s.lead).toBe(0)
  })
  it('displays only charge points actually reached, including the last slow percent',()=>{
    const s=start('plug')
    s.limit=1
    experiment(s)
    const reached=new Set<number>()
    for(let frame=0;frame<1500;frame++) {
      advance(s,1/60)
      const shown=chargePercent(s.car.soc)
      reached.add(shown)
      if(shown===100) {
        expect(s.car.chargeKW).toBe(0)
        break
      }
      expect(s.car.soc).toBeGreaterThanOrEqual(shown/100-1e-10)
    }
    expect([...reached]).toEqual(Array.from({length:33},(_,i)=>i+68))
    expect(chargePercent(.95-1e-13)).toBe(95)
    expect(chargePercent(.99999)).toBe(99)
  })
  it('splits the plug-in frame and the charge-limit frame at both 10 Hz and 120 Hz',()=>{
    const initial=storedEnergyWh(.68)
    const samples=[10,24,60,120].map(fps=>{
      const s=start('plug')
      s.limit=.88
      experiment(s)
      run(s,2,fps)
      const atTwo=s.car.chargedWh
      run(s,14,fps)
      expect(s.car.soc).toBeCloseTo(.88,7)
      expect(s.car.chargedWh).toBeCloseTo(storedEnergyWh(.88)-initial,3)
      expect(s.car.chargeKW).toBe(0)
      expect(s.car.speedKmh).toBe(0)
      return atTwo
    })
    expect(Math.max(...samples)-Math.min(...samples)).toBeLessThan(.02)
  })
})

describe('Electric car • statements track actual power and speed',()=>{
  it('explains the trade in legroom once the seat has moved, including a shared view',()=>{
    const s=start('rear')
    expect(description(s)).toBe(WORDS.rear[0])
    experiment(s)
    expect(s.slide).toBeCloseTo(.105)
    expect(description(s)).toBe(WORDS.rear[1])
    const restored=restore({step:'rear',slide:'-0.08'})
    expect(description(restored)).toContain('多出')
    restored.slide=0
    expect(description(restored)).toBe(WORDS.rear[0])
  })
  it('distinguishes lift-off recovery, a full battery, low-speed friction and a stop',()=>{
    const s=start('brake')
    pedal(s,0)
    expect(s.car.regenKW).toBeGreaterThan(0)
    expect(description(s)).toContain('电机发电')
    s.full=true
    experiment(s)
    expect(s.pedal).toBe(0)
    expect(s.car.regenKW).toBe(0)
    expect(description(s)).toContain('回收受限')
    const crawl=restore({step:'brake',lock:'-1',pedal:'0',speed:'2',done:'1'})
    expect(crawl.car.frictionKW).toBeGreaterThan(0)
    expect(description(crawl)).toContain('不再收到')
    run(crawl,1)
    expect(description(crawl)).toContain('停稳')
  })
  it('holds back the constant-speed comparison until cruise has settled',()=>{
    const s=restore({step:'grade',lock:'60',hill:'8',speed:'34'})
    expect(description(s)).toContain('调回')
    run(s,9)
    expect(description(s)).toBe(WORDS.grade[1])
  })
  it('times the active charge and explains cut-off even with the body removed',()=>{
    const s=start('plug')
    s.limit=.8;s.skin=2
    experiment(s)
    run(s,6)
    expect(description(s)).toContain('上限')
    const early=s.car.chargeSeconds
    expect(early).toBeGreaterThan(200)
    expect(early).toBeLessThan(280)
    s.limit=1
    run(s,30)
    expect(s.car.soc).toBeCloseTo(1,7)
    expect(description(s)).toContain('已满')
    expect(s.car.chargeSeconds-early).toBeGreaterThan(early*2)
    const link=decodeShareState(encodeShareState(publish(s)))
    expect(restore(link).car.chargeSeconds).toBeCloseTo(s.car.chargeSeconds,4)
  })
})

describe('Electric car • shared discoveries',()=>{
  it('uses the motion preference for missing or malformed pause flags and honors explicit playback',()=>{
    expect(restore({},true).paused).toBe(true)
    expect(restore({hold:'play'},true).paused).toBe(true)
    expect(restore({hold:'0'},true).paused).toBe(false)
    expect(restore({hold:'true'}).paused).toBe(true)
    expect(restore({hold:'?'}).paused).toBe(false)
  })
  it('hands the camera to the viewer only for a valid shared yaw, including zero',()=>{
    for(const yaw of ['NaN','Infinity','',' ','oops']) {
      expect(restore({yaw,zoom:'2'}).view).toEqual(start('car').view)
    }
    expect(restore({yaw:'0',zoom:'2'}).view).toEqual({yaw:0,pitch:0,zoom:2,manual:true})
    expect(restore({yaw:'9',pitch:'9',zoom:'0'}).view).toEqual({yaw:Math.PI,pitch:1.54,zoom:.26,manual:true})
  })
  it('round-trips every step and manual view through the public codec without dropping any key',()=>{
    for(const [id] of ROUTE) {
      const s=start(id)
      if(hasShow(id)) experiment(s)
      run(s,.5)
      s.view={manual:true,yaw:Math.PI-.08,pitch:-.12347,zoom:1.9317}
      s.pins=true;s.paused=true
      const encoded=encodeShareState(publish(s))
      const fields=decodeShareState(encoded)
      expect(Object.keys(fields)).toEqual(Object.keys(publish(s)))
      expect(encodeShareState(publish(restore(fields)))).toBe(encoded)
    }
  })
  it('preserves the automatic lens in a paused opening, motor macro and finale',()=>{
    for(const id of ['car','motor','whole'] as const){
      const s=start(id)
      if(id==='motor')experiment(s)
      s.paused=true
      s.lensTime=36.25
      const encoded=encodeShareState(publish(s))
      const again=restore(decodeShareState(encoded))
      expect(again.lensTime).toBeCloseTo(36.25)
      expect(again.view.manual).toBe(false)
      expect(again.paused).toBe(true)
    }
  })
  it('clamps URL controls and preserves the stationary charging interlock',()=>{
    expect(restore({step:'bogus'}).id).toBe('car')
    const s=restore({step:'plug',plug:'true',speed:'180',lead:'2',limit:'3',soc:'-1',bags:'90',slide:'Infinity',yaw:'NaN'})
    expect(s.car.speedKmh).toBe(0)
    expect(s.lead).toBe(1)
    expect(s.limit).toBe(1)
    expect(s.car.soc).toBe(0)
    expect(s.bags).toBe(3)
    expect(s.slide).toBe(0)
    expect(s.view.yaw).toBe(0)
    const road=restore({step:'grade',hill:'99',pedal:'-8',layer:'40'})
    expect(road.grade).toBe(15)
    expect(road.pedal).toBe(-1)
    expect(road.skin).toBe(2)
  })
})

describe('The short drive and its side trips',()=>{
  it('follows the power to the wheels and back with just one braking pair',()=>{
    expect(MAIN).toEqual(['car','layers','frame','pack','inverter','motor','rotor','gears','launch','descent','compare','whole'])
    for(const id of MAIN) expect(itinerary(id)).toBe(MAIN)
    expect(visitStop('rotor').open).toBe(1)
    expect(visitStop('gears').detail).toBe(true)
    expect(visitStop('launch').pedal).toBeGreaterThan(0)
    expect(visitStop('gears',undefined,true)).toMatchObject({angle:2*Math.PI,paused:true})
  })
  it('keeps each former stop in the picker and opens its original link in place',()=>{
    const old=['grade','lift','brake','heat','plug','front','rear','cargo']
    expect(EXTRAS.map(([id])=>id)).toEqual(old)
    for(const step of old) {
      const s=restore(decodeShareState('step:'+step+',done:1,hold:1,bags:2,slide:0.05'))
      expect(s).toMatchObject({id:step,tried:true,paused:true,bags:2,slide:.05})
      expect(publish(s).step).toBe(step)
      const path=itinerary(s.id), at=path.indexOf(s.id)
      expect(at).toBeGreaterThan(0)
      expect(MAIN).toContain(path[at+1])
      expect(path.filter(id=>id!==s.id)).toEqual(MAIN)
    }
  })
})
