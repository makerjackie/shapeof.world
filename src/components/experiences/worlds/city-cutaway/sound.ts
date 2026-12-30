import { useEffect, useState } from 'react'
import { haptic } from '~/lib/app-bridge'
import { getSiteBgmController, useSiteBgm } from '~/lib/site-bgm'
import { isWorldAudioMuted, isWorldPaused, subscribeWorldPlayback } from '~/lib/world-playback'
import { HERO, crossingX } from './car-motion'

export type SoundFrame = {
  scene: string
  distance: number
  /** Normalised rain, discharge, traffic slowdown and proximity to the road. */
  rain?: number
  paused?: boolean
  waterFlow?: number
  barrier?: number
  depth?: number
  pump?: number
  train?: number
  slow?: number
  proximity?: number
  /** Progress of the current action, 0 to 1. */
  action?: number
}
type Cue = 'clear' | 'gate' | 'valve' | 'switch' | 'reset' | 'signal'

const fraction = (x: number) => Math.min(1, Math.max(0, x))
const width = (x: number) => Math.min(1, Math.max(-1, x))
const target = (param: AudioParam, value: number, now: number, time = .085) =>
  param.setTargetAtTime(value, now, time)

/** Short, original field effects. The changing pitch is the speed of a motor,
 * the timbre of a resonant cavity, or air passing a microphone. */
function streetAudio(c: AudioContext) {
  const output = c.createGain(), limiter = c.createDynamicsCompressor()
  limiter.threshold.value = -15
  limiter.knee.value = 9
  limiter.ratio.value = 4
  limiter.attack.value = .007
  limiter.release.value = .25
  output.gain.value = 0
  output.gain.setTargetAtTime(.84, c.currentTime, .093)
  output.connect(limiter).connect(c.destination)

  let seed = 1139
  function sample() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const hiss = c.createBuffer(2, Math.ceil(c.sampleRate*3.7), c.sampleRate)
  for (let ch = 0; ch < hiss.numberOfChannels; ch++) {
    const v = hiss.getChannelData(ch)
    for (let i = 0; i < v.length; i++) v[i] = sample()*2-1
  }

  // Every voice starts silent. Reusing steady sources keeps scrubbing free
  // of hard cuts even if many scene changes happen within the same second.
  function voice(hz: number, q: number, tonal = false) {
    const gain = c.createGain(), space = c.createStereoPanner()
    gain.gain.value = 0
    gain.connect(space).connect(output)
    let frequency: AudioParam
    if (tonal) {
      const rotor = c.createOscillator()
      rotor.frequency.value = hz
      frequency = rotor.frequency
      rotor.connect(gain)
      rotor.start()
    } else {
      const gust = c.createBufferSource(), band = c.createBiquadFilter()
      gust.buffer = hiss
      gust.loop = true
      gust.playbackRate.value = .65 + sample()*.55
      band.type = 'bandpass'
      band.frequency.value = hz
      band.Q.value = q
      frequency = band.frequency
      gust.connect(band).connect(gain)
      gust.start(0,sample()*3.2)
    }
    return (volume: number, frequencyHz = hz, pan = 0, response = .11) => {
      const now = c.currentTime
      target(gain.gain, volume, now, response)
      target(frequency, frequencyHz, now, response)
      target(space.pan, width(pan), now, response)
    }
  }
  const air = voice(327, .71), spray = voice(2540,.69), tread = voice(764,.52)
  const water = voice(646,.73), drive = voice(82,1,true), fan = voice(334,3.1)
  const rail = voice(157,1.1), motor = voice(329,1,true), lift = voice(91,1.33)

  /** Filtered impulses with short attacks avoid clicks on headphones.
   * A positive Q uses the shared noise bed. Q=0 excites one resonant mode. */
  function hit(hz: number, end: number, level: number, length: number, pan: number,
    q: number, delay = 0, attack = .008) {
    if (level < .0002) return
    const t = c.currentTime + delay, tail = t+length
    const amp = c.createGain(), space = c.createStereoPanner()
    amp.gain.setValueAtTime(.00001,t)
    amp.gain.exponentialRampToValueAtTime(level,t+attack)
    amp.gain.exponentialRampToValueAtTime(.00001,tail)
    space.pan.value = width(pan)
    amp.connect(space).connect(output)
    let source: AudioScheduledSourceNode
    let filter: BiquadFilterNode | null = null
    let pitch: AudioParam
    if (q > 0) {
      const gust = c.createBufferSource()
      gust.buffer = hiss
      filter = c.createBiquadFilter()
      filter.type = 'bandpass'
      filter.Q.value = q
      pitch = filter.frequency
      gust.connect(filter).connect(amp)
      gust.start(t,sample()*2.1)
      source = gust
    } else {
      const body = c.createOscillator()
      pitch = body.frequency
      body.connect(amp)
      body.start(t)
      source = body
    }
    pitch.setValueAtTime(hz,t)
    pitch.exponentialRampToValueAtTime(end,tail)
    source.stop(tail + .013)
    source.onended = () => {
      source.disconnect()
      filter?.disconnect()
      amp.disconnect()
      space.disconnect()
    }
  }
  function clack(pan: number, power = 1) {
    hit(183,64,.14*power,.29,pan,0,0,.005)
    hit(1720,511,.24*power,.13,pan,1.2,0,.003)
    hit(702,367,.12*power,.23,pan+.09,1.76,.05)
  }
  let lastClick = -1
  function cue(kind: Cue) {
    const now = c.currentTime
    if (now - lastClick < .053) return
    lastClick = now
    switch (kind) {
      case 'clear':
        hit(2100,665,.24,.48,-.3,.67,0,.046)
        hit(520,197,.35,.89,.23,.96,.057,.06)
        hit(417,773,.044,.13,.2,0,.126)
        hit(339,528,.042,.11,.15,0,.21)
        break
      case 'gate':
        hit(231,109,.31,.62,.08,1.37,0,.059)
        clack(-.24,.83)
        break
      case 'valve':
        hit(1831,428,.176,.47,.3,1.51)
        clack(.16,.55)
        break
      case 'switch':
        hit(3154,1169,.21,.087,.12,.84,0,.004)
        hit(395,161,.056,.127,.12,0,.017)
        break
      case 'reset':
        hit(610,130,.17,.42,0,.88,0,.076)
        break
      case 'signal':
        hit(2450,1162,.11,.068,-.3,3)
        hit(3125,1758,.116,.074,.19,3,.071)
        break
    }
  }

  let prevDistance = Number.NaN, prevScene = ''
  let nextDrop = 0, nextJoint = 0, prevTrain = NaN, lastFrame = -1, nextGlug = 0
  let spinning = false, prevGate = 0
  function update(frame: SoundFrame) {
    const now = c.currentTime
    if (now - lastFrame < .03 && frame.scene === prevScene) return
    const { scene, distance, train } = frame
    const rain = fraction(frame.rain ?? 0)
    const slow = fraction(frame.slow || 0), pumping = fraction(frame.pump || 0)
    const street = scene === 'street' || scene === 'return'
    const entrance = scene === 'entrance'
    const storm = scene === 'storm' || scene === 'tide' || entrance
    const drain = scene === 'outfall'
    const action = fraction(frame.action ?? 0)
    const tap = scene === 'tap' ? action : 0
    const metro = scene === 'metro'
    const proximity = fraction(frame.proximity ?? (street ? .9 : storm ? .52 : .093))
    const dt = Math.min(.4,Math.max(.01,now-lastFrame))
    const car = crossingX(distance)
    const streetMix = street || scene === 'storm' ? 1 : entrance ? .16 : scene === 'slice' ? .5 :
      scene === 'tap' || scene === 'lamp' ? .12 : .022
    const pass = proximity*streetMix / (1 + .047*car*car)
    const delta = distance-prevDistance
    const speed = delta >= 0 && delta < 3.5 ? Math.min(14,delta/dt) : 0
    const sky = (street || storm ? 1 : scene === 'slice' ? .63 : .26)
    air((.048+.087*rain)*sky+.023,246+117*rain)
    spray((.033+.083*rain)*sky,2020+1018*rain)
    tread(pass * fraction(speed/.927) * (.063+.185*rain+.045*fraction(speed/7)) * (1-.67*slow), 694 - 195*width(car/5), car/6,.058)
    if (now >= nextDrop && rain > .015) {
      const pitch = 1530+sample()*2830
      hit(pitch,pitch*.66,(.018+.054*sample())*sky*Math.sqrt(rain),.089+sample()*.046, sample()*1.69-.845,1.74,0,.0025)
      nextDrop = now + (.043+.22*sample())/(.63+1.25*rain)
    }
    const depth=frame.depth??.011
    if (pass > .032 && delta > 0 && delta < 3.5 && depth > .0001) {
      for (const axle of [HERO.axle,-HERO.axle]) {
        const p = car + axle + .65
        if (p >= 0 && p < delta) {
          const wet = (.67+.33*rain)*pass*(1-.52*slow)*fraction(depth/.009)
          const pan = axle > 0 ? -.18 : .21
          hit(433,114,.73*wet,.76,pan,.66,0,.025)
          hit(1735,439,.47*wet,.91,pan+.25,.57,.029,.057)
          hit(3764,892,.185*wet,.56,pan+.16,.85,.106,.032)
          hit(127,58,.093*wet,.33,pan,0)
        }
      }
    }

    const uninterrupted = scene === prevScene && now-lastFrame < .32
    const gate = fraction(frame.barrier ?? 0)
    const sliding = (metro || entrance) && uninterrupted ? (gate-prevGate)/dt : 0
    if (sliding > 0 && prevGate <= .041 && gate > .041) clack(.29,.46)
    if ((sliding > 0 && prevGate <= .979 && gate > .979) ||
        (sliding < 0 && prevGate >= .018 && gate < .018)) {
      hit(307,92,.16,.24,.26,.53)
      clack(.24,.54)
    }
    prevGate=gate
    if (Math.abs(sliding)>.014) lift(.263*fraction(Math.abs(sliding)*1.4),129+47*gate,.23,.074)
    else lift(0)
    if (scene !== prevScene && prevScene && scene === 'lamp') cue('switch')

    // Keep the blocked grate, running pump and open outfall audible at
    // distinct levels, including the upper half of the discharge range.
    const liveFlow=Math.sqrt(fraction(frame.waterFlow??1))
    const hydro = drain ? .171 : tap ? .012+.11*tap : storm ? (scene==='tide'?.17:.092)*liveFlow : scene === 'slice' ? .066 : .009
    water(Math.max(0,hydro + .054*pumping + .013*(storm?liveFlow:1)*Math.sin(now*1.855)), tap ? 1523 : drain ? 516 : 261, -.16)
    if (now > nextGlug && (drain || tap > .2 || (storm && liveFlow>.11))) {
      const bubble = 210 + sample()*(tap ? 1100 : 451)
      hit(bubble,bubble*1.86,.018+.018*sample(),.091+.126*sample(),sample()-.5,0)
      nextGlug = now + .19+.617*sample()
    }
    const pump = (drain || scene==='tide' ? 1 : scene==='storm'?.48:scene==='slice'?.64:.1)*pumping
    if (pump > .4 && !spinning && lastFrame >= 0) {
      hit(49,133,.064,.8,.18,0,0,.137)
      clack(.14,.43)
    }
    spinning = pump > .4
    // A transformer hums on the street's own supply, and stops with it.
    const hum = scene === 'lamp' ? .29*(1-action) : .078
    drive(.042*hum + .043*pump, 80 + 4*pump + .35*Math.sin(now*3.83),.09,.158)
    fan(.205*hum + .114*pump, 206 + 11*Math.sin(now*3.3),.24,.19)
    const trainX = Number.isFinite(train) ? train! : 0
    const trainSpeed = Math.min(1,Math.abs(trainX-prevTrain)/dt/8) || 0
    const nearest = (metro ? 1 : .17) / (1 + .0018*trainX*trainX)
    const roll = nearest*(.12+.88*trainSpeed)
    rail(.43*roll,153-36*width(trainX/19),trainX/25)
    motor(.036*roll,236+114*trainSpeed-33*width(trainX/11),trainX/25)
    if (now >= nextJoint && roll > .08) {
      hit(292,155,.38*roll,.154,trainX/21,1.1)
      hit(220,105,.315*roll,.18,trainX/21,.82,.095)
      nextJoint = now+.37+.32*(1-trainSpeed)
    }
    prevDistance = distance
    prevScene = scene
    prevTrain = trainX
    lastFrame = now
  }
  return { c, cue, update }
}

export class CitySound {
  private bus: ReturnType<typeof streetAudio> | null = null
  private touched = false
  private framePaused = false

  private sync = () => {
    if (this.framePaused || document.hidden || isWorldPaused() || getSiteBgmController().isMuted() || isWorldAudioMuted()) {
      if (this.bus) void this.bus.c.suspend().catch(() => {})
      return
    }
    if (!this.touched || typeof AudioContext === 'undefined') return
    try {
      const { c } = this.bus ??= streetAudio(new AudioContext({latencyHint:'interactive'}))
      // Explicitly set intent even when a previous suspend has not settled.
      void c.resume().catch(() => {})
    } catch {
      // Web Audio is optional on browsers with restricted playback.
    }
  }

  listen() {
    const unlock = (event: Event) => {
      if (!event.isTrusted) return
      this.touched = true
      this.sync()
    }
    const unsubscribe = subscribeWorldPlayback({onResume:this.sync, onPause:this.sync})
    const stop = getSiteBgmController().subscribe(this.sync)
    document.addEventListener('pointerdown',unlock,true)
    document.addEventListener('pointerup',unlock,true)
    document.addEventListener('keydown',unlock,true)
    document.addEventListener('click',unlock)
    document.addEventListener('visibilitychange',this.sync)
    return () => {
      unsubscribe()
      stop()
      document.removeEventListener('pointerdown',unlock,true)
      document.removeEventListener('pointerup',unlock,true)
      document.removeEventListener('keydown',unlock,true)
      document.removeEventListener('click',unlock)
      document.removeEventListener('visibilitychange',this.sync)
      if (this.bus) void this.bus.c.close().catch(() => {})
      this.bus = null
      this.touched = false
    }
  }

  muteUntilNextFrame() {
    this.framePaused=true
    this.sync()
  }
  update(frame: SoundFrame) {
    if (this.framePaused !== !!frame.paused) {
      this.framePaused=!!frame.paused
      this.sync()
    }
    if (this.framePaused || getSiteBgmController().isMuted()) return
    if (this.bus?.c.state === 'running' && !document.hidden && !isWorldPaused() && !isWorldAudioMuted()) this.bus.update(frame)
  }
  cue(kind: Cue) {
    if (kind !== 'reset') haptic(kind === 'gate' || kind === 'valve' ? 'tap' : 'tick')
    if (this.framePaused || getSiteBgmController().isMuted()) return
    if (this.bus?.c.state === 'running' && !document.hidden && !isWorldPaused() && !isWorldAudioMuted()) this.bus.cue(kind)
  }
}

export function useCitySound() {
  const { muted, toggleMuted } = useSiteBgm()
  const [audio] = useState(() => new CitySound())
  useEffect(() => audio.listen(), [audio])
  return { audio, sound: !muted, toggleSound: toggleMuted }
}
