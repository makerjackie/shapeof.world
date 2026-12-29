import { crossing } from './crossing'
import type { Beat, Frame } from './lens'
import { bindAt, carrierPeriod, cycleSeconds, phaseIndex, pulseAt, releaseAt } from './model'

type Cue = 'pick' | 'cut' | 'focus' | 'jump' | 'effort' | 'seek' | 'mark' | 'found'
type Sound = 'rim' | 'drip' | 'crush' | 'pump' | 'wash' | 'brush' | 'grain'

const TAU = Math.PI * 2
const seconds: Record<Sound, number> = {
  rim: .26, drip: .135, crush: .168, pump: .205, wash: .78, brush: .24, grain: .068,
}

/** Short original Foley impulses. The rim has three inharmonic modes, the drop
 * a rapidly shrinking air pocket. All of them get a little filtered noise. */
function impulse(context: AudioContext, kind: Sound) {
  const hz = Math.min(48000, context.sampleRate)
  const buffer = context.createBuffer(1, Math.ceil(hz * seconds[kind]), hz)
  const channel = buffer.getChannelData(0)
  const filter = (f: number) => 1 - Math.exp(-TAU * f / hz)
  const kLow = filter(155), kMid = filter(690), kAir = filter(4100)
  let low = 0, mid = 0, air = 0
  for (let i = 0; i < channel.length; i++) {
    const t = i / hz, u = i / channel.length, a = TAU * t
    const noise = Math.random() * 2 - 1
    low += (noise - low) * kLow
    mid += (noise - mid) * kMid
    air += (noise - air) * kAir
    const grit = air - mid, body = mid - low
    let s = 0
    switch (kind) {
      case 'rim':
        s = .19 * Math.sin(2013 * a) * Math.exp(-21 * t)
          + .10 * (Math.sin(3449 * a) + Math.sin(4532 * a)) * Math.exp(-48 * t)
          + (grit + 2 * body) * Math.exp(-143 * t)
        break
      case 'drip':
        s = (.46 * Math.sin(a * (446 + t * 2560)) + .16 * Math.sin(a * (874 + t * 2740))
          + 1.2 * body) * Math.exp(-39 * t) + grit * Math.exp(-127 * t)
        break
      case 'crush': {
        const crackle = Math.abs(Math.sin(a * (19 + t * 89)) * Math.sin(a * (32 - t * 27)))
        s = (1.32 * grit * crackle + 1.45 * body + low) * Math.exp(-17 * t)
        break
      }
      case 'pump':
        s = (Math.sin(a * (72 + 50 * Math.exp(-33 * t))) + .35 * Math.sin(a * 162)
          + 1.6 * low + .45 * body) * Math.min(1, t * 68) * Math.exp(-26 * t)
        break
      case 'wash':
        s = (1.66 * low + .76 * body + .125 * grit) * Math.sin(Math.PI * Math.pow(u, .67)) ** 2
        break
      case 'brush':
        s = (body + .39 * grit) * Math.sin(Math.PI * u) ** 2
        break
      case 'grain':
        s = (body + .85 * grit + .45 * Math.sin(a * 739)) * Math.exp(-95 * t)
        break
    }
    channel[i] = s * Math.min(1, i / (hz * .002), (channel.length - 1 - i) / (hz * .008))
  }
  return buffer
}

/** One stereo noise loop feeds two continuously shaped bands. No AudioNodes
 * are created by a frame unless a physical contact actually occurred. */
function createMix(c: AudioContext) {
  const output = c.createGain(), bed = c.createGain(), flow = c.createGain()
  output.gain.value = .77
  bed.gain.value = 0
  flow.connect(bed).connect(output).connect(c.destination)
  const source = c.createBufferSource()
  const room = c.createBuffer(2, Math.round(c.sampleRate * 2.43), c.sampleRate)
  const left = room.getChannelData(0), right = room.getChannelData(1)
  for (let i = 0; i < room.length; i++) {
    left[i] = Math.random() * 2 - 1
    right[i] = .72 * left[i] + .69 * (Math.random() * 2 - 1)
  }
  source.buffer = room
  source.loop = true
  function band() {
    const tone = c.createBiquadFilter(), level = c.createGain()
    tone.type = 'bandpass'
    tone.Q.value = .84
    level.gain.value = 0
    source.connect(tone).connect(level).connect(flow)
    return (hz: number, volume: number) => {
      tone.frequency.setTargetAtTime(hz, c.currentTime, .095)
      level.gain.setTargetAtTime(volume, c.currentTime, .075)
    }
  }
  const low = band(), air = band()

  // A quiet, damped reflection gives the final breath a little depth.
  const cavity = c.createBiquadFilter(), echo = c.createDelay(.1), send = c.createGain()
  cavity.type = 'bandpass'
  cavity.frequency.value = 760
  echo.delayTime.value = .079
  send.gain.value = 0
  flow.connect(cavity).connect(echo).connect(send).connect(bed)
  source.start()

  const clips = new Map<Sound, AudioBuffer>(), voices = new Set<AudioBufferSourceNode>()
  function hit(sound: Sound, volume: number, rate = 1) {
    if (voices.size >= 6) return
    let clip = clips.get(sound)
    if (!clip) {
      clip = impulse(c, sound)
      clips.set(sound, clip)
    }
    const voice = c.createBufferSource(), level = c.createGain()
    voice.buffer = clip
    voice.playbackRate.value = rate * (.96 + Math.random() * .08)
    level.gain.value = volume
    voice.connect(level).connect(output)
    voice.onended = () => { voice.disconnect(); level.disconnect(); voices.delete(voice) }
    voices.add(voice)
    voice.start()
  }

  let running = false, lastTune = -1, beat: Beat | undefined, age = 0, pulse = 0, stage = 0
  function quiet() {
    if (running) bed.gain.setTargetAtTime(0, c.currentTime, .018)
    running = false
    for (const voice of voices) voice.stop()
    voices.clear()
  }

  function frame(f: Frame) {
    if (!(f.dt > 0)) { if (running) quiet(); return }
    const t = f.age, effort = f.effort
    const moved = f.beat !== beat || t < age
    if (moved) {
      if (running) quiet()
      pulse = 0
      send.gain.setTargetAtTime(f.beat === 'breath' ? .205 : 0, c.currentTime, .08)
    }
    // Never replay a backlog of hits after scrubbing, pausing or skipping.
    const before = moved || !running || t - age > .25 ? t : age
    const crosses = (period: number, when: number) =>
      Math.floor((t - when) / period) !== Math.floor((before - when) / period)
    beat = f.beat
    age = t
    const tune = moved || !running || c.currentTime - lastTune > 1 / 30
    if (!running) bed.gain.setTargetAtTime(1, c.currentTime, .045)
    running = true
    if (tune) lastTune = c.currentTime
    const shape = (base: number, depth: number, top: number, mist: number) => {
      if (!tune) return
      low(base * (1 + .055 * Math.sin(t * 2.2)), depth * (1 + .07 * Math.sin(t * 3.7 + 1)))
      air(top, mist * (1 + .12 * Math.sin(t * 1.45)))
    }

    switch (beat) {
      case 'meal':
        shape(555, .057, 3350 + 300 * Math.sin(t * 1.2), .035)
        if (!f.reduced && crosses(4.8, 2.65)) hit('drip', .24, 1.65)
        break
      case 'mouth':
        shape(315, .085, 1570, .021)
        if (crosses(1.3, .58)) hit('crush', .21, .95 + .11 * Math.sin(t))
        break
      case 'swallow': {
        const x = Math.max(0, Math.min(1, ((t % 7.6) - .35) / 6))
        shape(465 - 285 * x, .088 + .092 * Math.sin(x * Math.PI), 1480 - 520 * x, .029)
        if (crosses(7.6, .35)) hit('brush', .23, .73)
        if (crosses(7.6, 6.35)) hit('drip', .19, .57)
        break
      }
      case 'stomach': {
        const mix = swell(t % 5, 3.2, 4.96)
        shape(185 + 148 * mix, .143 + .152 * mix, 890 + 320 * mix, .017 + .03 * mix)
        if (crosses(5, 4.3)) hit('wash', .13, 1.24)
        break
      }
      case 'intestine': {
        const squeeze = .5 + .5 * Math.cos(TAU * t / 6)
        shape(216 + 102 * squeeze, .155 + .045 * squeeze, 1080, .021)
        if (crosses(13, .3)) hit('drip', .165, .74)
        if (crosses(13, 1.6)) hit('brush', .19, .61)
        break
      }
      case 'colon':
        shape(165, .17, 730, .021)
        if (crosses(16, 4.6) || crosses(16, 9)) hit('wash', .115, .86)
        break
      case 'villus':
        shape(378 + 50 * f.cut, .12, 1960, .029)
        if (crosses(5.7, 1.72)) hit('drip', .105, 1.47)
        break
      case 'uptake':
        shape(347, .088 + .04 * effort, 2400, .025)
        if (crosses(carrierPeriod, bindAt)) hit('brush', .172, 1.37)
        if (crosses(carrierPeriod, releaseAt)) hit('drip', .147, 1.29)
        break
      case 'cell':
        shape(282, .119 + .05 * effort, 2010 + 570 * effort, .021)
        if (crosses(cycleSeconds, 2)) hit('grain', .145, 1.55)
        if (crosses(cycleSeconds, 5.85)) hit('drip', .135, 1.86)
        break
      case 'blood':
        if (!f.returning) {
          // A soft tap at each membrane, then the stream takes over.
          const flow = swell(t % crossing.period, crossing.base, crossing.gone)
          shape(286 - 74 * flow, .118 + .07 * flow, 1720 - 420 * flow, .024)
          if (crosses(crossing.period, crossing.touch)) hit('drip', .15, 1.47)
          if (crosses(crossing.period, crossing.stream)) hit('drip', .17, .86)
          break
        }
      // falls through: the vein keeps the pulse of the heart
      case 'fates': {
        if (beat === 'fates') {
          const current = phaseIndex(f.nutrient, f.hours)
          if (current !== stage && before < t) hit('brush', .14, 1.26)
          stage = current
        }
        const next = pulseAt(t,f.work)
        const level = (beat === 'blood' ? .22 : .135) + .065 * effort
        if (before < t && next-pulse < .5) {
          if (Math.floor(next)>Math.floor(pulse)) hit('pump',level)
          else if (Math.floor(pulse-.34)<Math.floor(next-.34)) hit('pump',level*.64,1.22)
        }
        pulse = next
        shape(194 + 96 * effort, .165 + .082 * effort, 1180, .016 + .012 * effort)
        break
      }
      case 'breath': {
        const inhale = swell(t % 6, .32, 2.8), exhale = swell(t % 6, 3, 5.6)
        shape(405 + 221 * inhale, .061 + .092 * inhale + .175 * exhale,
          1740 + 510 * inhale - 460 * exhale, .016 + .034 * inhale + .055 * exhale)
        break
      }
    }
  }

  let lastCue = -1
  function cue(name: Cue, current: Beat) {
    if (name !== 'mark' && name !== 'found' && c.currentTime - lastCue < (name === 'seek' ? .095 : .035)) return
    lastCue = c.currentTime
    switch (name) {
      case 'mark': hit('grain', .19, .8); break
      case 'found': hit('drip', .23, 1.55); break
      case 'pick':
        if (current === 'meal') hit('rim', .26)
        else hit('drip', .19, 1.6)
        break
      case 'cut': hit('brush', .25, .7); break
      case 'focus': hit('grain', .18); break
      case 'jump': hit('wash', .235); break
      case 'effort': hit('pump', .27, 1.28); break
      case 'seek': hit('grain', .13, .74); break
    }
  }

  return {
    c, quiet, frame, cue,
    close() {
      quiet()
      source.stop()
      output.disconnect()
      void c.close().catch(() => {})
    },
  }
}

function swell(t: number, start: number, end: number) {
  return t <= start || t >= end ? 0 : Math.sin(Math.PI * (t - start) / (end - start)) ** 2
}

/** Call enable(true) in a trusted pointer or keyboard gesture. Let the site's
 * AudioContext guard own global playback and mute. Never open audio on load. */
export function makeFoley() {
  let mix: ReturnType<typeof createMix> | undefined
  let hidden = false, enabled = false, current: Beat = 'meal'

  function sync() {
    if (!mix) return
    if (hidden || !enabled) {
      mix.quiet()
      void mix.c.suspend().catch(() => {})
    } else void mix.c.resume().catch(() => {})
  }

  return {
    enable(on: boolean) {
      enabled = on
      if (!mix && enabled && !hidden && typeof AudioContext !== 'undefined') {
        let context: AudioContext | undefined
        try {
          context = new AudioContext({ latencyHint: 'interactive' })
          mix = createMix(context)
        } catch {
          // Audio is optional on devices with no free output or context slots.
          void context?.close().catch(() => {})
        }
      }
      sync()
    },
    hide(suspended: boolean) {
      hidden = suspended
      sync()
    },
    update(f: Frame) {
      current = f.beat
      if (enabled && !hidden && mix?.c.state === 'running') mix.frame(f)
    },
    stop() { mix?.quiet() },
    cue(name: Cue) {
      if (name === 'jump' || name === 'mark' || name === 'found') mix?.quiet()
      if (enabled && !hidden) mix?.cue(name, current)
    },
    dispose() {
      enabled = false
      mix?.close()
      mix = undefined
    },
  }
}
