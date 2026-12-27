/** Filtered wind, road hiss, compressor and electrical transients. No samples or music are loaded. */
import type { Live, StepId } from './lab'
import { charging, heating, powerAt } from './model'

function filter(c:AudioContext, type:BiquadFilterType, frequency:number, q:number) {
  const node = c.createBiquadFilter()
  node.type = type
  node.frequency.value = frequency
  node.Q.value = q
  return node
}

function graph(c:AudioContext) {
  const gain = () => {
    const g = c.createGain()
    g.gain.value = 0
    return g
  }
  const master = gain(), high = filter(c,'highpass',39,.7)
  master.connect(high).connect(c.destination)
  const buffer = c.createBuffer(2,c.sampleRate*5,c.sampleRate)
  const blend = Math.round(c.sampleRate*.25)
  for(let ch=0;ch<2;ch++) {
    const d = buffer.getChannelData(ch)
    for (let i=0;i<d.length;i++) d[i] = 2*Math.random()-1
    for (let i=0;i<blend;i++) {
      const t = i / blend
      d[i] = d[d.length-blend+i]*(1-t) + d[i]*t
    }
  }
  const noise = c.createBufferSource()
  noise.buffer = buffer
  noise.loop = true
  noise.loopEnd = (buffer.length-blend)/c.sampleRate
  const band = filter(c,'bandpass',380,.84)
  const wind = gain(), road = gain(), fan = gain(), hum = gain()
  noise.connect(band).connect(wind).connect(master)
  noise.connect(filter(c,'bandpass',1270,.74)).connect(road).connect(master)
  noise.connect(filter(c,'lowpass',598,.55)).connect(fan).connect(master)
  noise.start()
  const harmonics = [1,2.004,4.008,8.01].map((ratio,i)=>{
    const oscillator = c.createOscillator(), layer = gain()
    oscillator.type = 'sine'
    oscillator.frequency.value = 66*ratio
    layer.gain.value = [.8,.42,.236,.102][i]
    oscillator.connect(layer).connect(hum)
    oscillator.start()
    return { oscillator, ratio }
  })
  hum.connect(master)
  return { master, band, wind, road, fan, hum, harmonics, buffer }
}

export class Sound {
  private context?: AudioContext
  private parts?: ReturnType<typeof graph>
  private enabled = false
  private closed = false
  private contacts = new Set<AudioBufferSourceNode>()
  private lastIon = 0
  private lastEvent = 0
  private previous:StepId | '' = ''
  private pedal = false
  private limited = false
  private lastSpeed = 0
  private distance = 0
  private lastDepth = 0
  private lastClock = 0

  start() {
    if (this.closed || typeof window === 'undefined' || !window.AudioContext || document.hidden) return
    try {
      if (!this.context) {
        this.context = new window.AudioContext()
        this.parts = graph(this.context)
      }
      if (this.context.state === 'suspended') void this.context.resume().catch(()=>{})
      this.setOn(true)
    } catch { this.setOn(false) }
  }

  setOn(on:boolean) {
    if (this.enabled === on) return
    this.enabled = on
    const master = this.parts?.master.gain
    if (!this.context || !master) return
    const t = this.context.currentTime
    master.cancelScheduledValues(t)
    if (on) master.setTargetAtTime(.47,t,.069)
    else {
      // A suspended audio clock would otherwise replay a queued limit click
      // when the tab becomes audible again.
      for (const source of this.contacts) source.stop(t)
      this.contacts.clear()
      if (document.hidden || this.context.state !== 'running') master.setValueAtTime(0,t)
      else {
        master.setTargetAtTime(0,t,.012)
        master.setValueAtTime(0,t+.1)
      }
    }
  }

  /** A short filtered noise impulse, with no sustained pitch. */
  private tap(frequency:number,level:number,length:number,pan=0) {
    const c = this.context,p = this.parts
    if (!c || !p || !this.enabled || c.state !== 'running') return
    const now = c.currentTime
    const g = c.createGain(), stereo = c.createStereoPanner(), source = c.createBufferSource()
    source.buffer = p.buffer
    const click = filter(c,'bandpass',frequency,2.9)
    click.frequency.exponentialRampToValueAtTime(frequency*.63,now+length)
    stereo.pan.value = pan
    g.gain.setValueAtTime(.0001,now)
    g.gain.linearRampToValueAtTime(level,now+.004)
    g.gain.exponentialRampToValueAtTime(.0001,now+length)
    source.connect(click).connect(g).connect(stereo).connect(p.master)
    source.start(now,Math.random()*4.1)
    source.stop(now+length+.01)
    this.contacts.add(source)
    source.onended = ()=>{
      this.contacts.delete(source)
      source.disconnect(); click.disconnect(); g.disconnect(); stereo.disconnect()
    }
  }

  update(l:Live, step:StepId, delta:number, amps:number, limited:boolean, arrived:number, blocked:number) {
    const c = this.context,p = this.parts
    if (!c || !p || !this.enabled || c.state !== 'running') return
    const t = c.currentTime
    const night = l.mode === 'night', road = l.mode === 'miles', heat = l.mode === 'heat'
    const charge = l.mode === 'charge', inside = l.mode === 'inside'
    const probe = l.recovery?.selected.peak
    const cell = inside && l.deep >= .87
    const cold = Math.max(0, Math.min(1,(25-l.temp)/45))
    const gust = .56+.24*Math.sin(t*.46)+.14*Math.sin(t*1.12)
    const moving = road && (l.playing || !l.still && Math.abs(this.distance-l.road) > .0002)
    this.distance = l.road
    this.lastSpeed = moving ? (l.way === 'fast' ? 1 : .29+.1*Math.sin(t*2.63)) : l.still ? 0 : Math.max(0,this.lastSpeed-delta*1.8)
    const speed = road ? this.lastSpeed : 0
    const warmth = heat ? heating(l.temp,l.help) : null
    const blower = warmth ? Math.min(1,warmth.heat/3) : 0
    const flow = Math.min(1,amps/16)
    const compressor = heat && l.help.pump ? Math.min(1,(warmth?.input ?? 0)/2.1) : 0
    const outside = night ? 1 : road || heat ? .59 : inside ? 1-l.deep : 0
    const wind = outside*(.12+.48*cold*gust)
    p.wind.gain.setTargetAtTime(wind,t,.19)
    p.band.frequency.setTargetAtTime(236 + 358*gust*cold + 110*speed,t,.18)
    p.fan.gain.setTargetAtTime(blower*.31 + (charge && l.warmed && !l.chargeHeld && l.chargingTemp<35 ? .16 : 0),t,.18)
    const friction = probe && probe.brakeKW>0 ? probe.frictionKW/probe.brakeKW : 0
    p.road.gain.setTargetAtTime(speed*(.18+.06*cold)+.021*outside+.135*friction,t,.11)
    // Retain some midrange on small speakers when the motor drops below 100 Hz.
    const work = probe ? .092*flow : charge || cell ? .021+.05*flow : inside ? .014+.014*l.deep : .03*compressor+.036*speed
    p.hum.gain.setTargetAtTime(work,t,.071)
    const hz = charge ? 99+17*flow : cell ? 61+81*flow : inside ? 59+21*l.deep : heat ? 76+44*compressor : 52+104*speed
    for (const { oscillator,ratio } of p.harmonics) oscillator.frequency.setTargetAtTime(hz*ratio,t,.074)
    const cut = probe ? probe.limited : charge ? charging(powerAt(l.power),l.chargingTemp,l.limit).capped : cell && limited
    if (this.previous && this.previous !== step) this.tap(heat ? 578 : 851,.29,.122)
    if (cut !== this.limited || this.pedal !== l.pedal) this.tap(cut ? 393 : 760,.53,.145,-.15)
    if (t-this.lastEvent>.12) {
      if (inside && Math.abs(l.deep-this.lastDepth)>.001) {
        this.tap(470+1640*l.deep,.113,.119)
        this.lastEvent = t
      } else if (night && Math.floor(l.hours)!==Math.floor(this.lastClock)) {
        this.tap(1326,.14,.071,.18)
        this.lastEvent = t
      }
    }
    if ((cell || charge) && (arrived || blocked) && t-this.lastIon>.116) {
      this.tap(blocked ? 556 : 1745 + Math.random()*390,blocked ? .23 : .113,.092,(Math.random()-.5)*.81)
      this.lastIon = t
    }
    this.previous = step
    this.lastDepth = l.deep
    this.lastClock = l.hours
    this.pedal = l.pedal
    this.limited = cut
  }

  dispose() {
    this.closed = true
    this.setOn(false)
    this.parts?.master.disconnect()
    if (this.context) void this.context.close().catch(()=>{})
    this.context = undefined
    this.parts = undefined
  }
}
