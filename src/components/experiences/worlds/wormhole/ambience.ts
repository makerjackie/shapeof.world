import { getSiteBgmController } from '~/lib/site-bgm'
import { equation } from './journey'
import { smooth } from './projection'
import { DRIPS } from './weather'
import brick from './sound/wormhole-brick.m4a?url'
import cicada from './sound/wormhole-cicada.m4a?url'
import close from './sound/wormhole-close.m4a?url'
import cloth from './sound/wormhole-cloth.m4a?url'
import drops from './sound/wormhole-drops.m4a?url'
import eaves from './sound/wormhole-eaves.m4a?url'
import snow from './sound/wormhole-snow.m4a?url'
import thaw from './sound/wormhole-thaw.m4a?url'
import wind from './sound/wormhole-wind.m4a?url'

const clips = { brick, cicada, close, cloth, drops, eaves, snow, thaw, wind }
type Name = keyof typeof clips
export type Effect = 'brick' | 'snow' | 'thaw' | 'close'
const random = (min: number, max: number) => min + Math.random() * (max - min)

function build(c: AudioContext) {
  const master = c.createGain(), limiter = c.createDynamicsCompressor()
  limiter.threshold.value = -12
  limiter.ratio.value = 6
  master.gain.value = 0
  master.connect(limiter).connect(c.destination)
  function bus() {
    const node = c.createGain()
    node.gain.value = 0
    node.connect(master)
    return node
  }
  const yard = bus(), mountain = bus(), water = bus(), action = bus()
  const pending = new AbortController()
  const ready = new Map<Name, Promise<AudioBuffer | null>>()
  const loops = new Map<Name, AudioBufferSourceNode>()
  const eaveLevel = c.createGain()
  eaveLevel.connect(yard)
  const loop = (name: Name, out: GainNode, level: number) => {
    void ready.get(name)?.then(buffer => {
      if (!buffer || pending.signal.aborted) return
      const source = c.createBufferSource(), volume = c.createGain()
      source.buffer = buffer
      source.loop = true
      volume.gain.value = level
      source.connect(volume).connect(out)
      source.start(0, random(0, buffer.duration))
      loops.set(name, source)
    })
  }
  for (const name of Object.keys(clips) as Name[]) {
    const decoded = fetch(clips[name], { signal: pending.signal }).then(r => r.arrayBuffer())
      .then(bytes => c.decodeAudioData(bytes)).catch(() => null)
    ready.set(name, decoded)
  }
  loop('eaves', eaveLevel, .49)
  loop('cicada', yard, .037)
  loop('wind', mountain, .22)
  loop('cloth', mountain, .423)

  function play(name: Name, out: GainNode, gain: number, pan: number, rate: number, offset = 0, length = 0) {
    const queued = c.currentTime
    void ready.get(name)?.then(buffer => {
      if (!buffer || pending.signal.aborted || c.state === 'suspended' || c.currentTime - queued > .27) return
      const voice = c.createBufferSource(), volume = c.createGain(), stereo = c.createStereoPanner()
      volume.gain.value = gain
      stereo.pan.value = Math.max(-.93, Math.min(.93, pan))
      voice.buffer = buffer
      voice.playbackRate.value = rate
      voice.connect(volume).connect(stereo).connect(out)
      voice.start(c.currentTime, offset, length || buffer.duration)
    })
  }

  let index = 0, drip = 0, last = -1, end = -1, lastTime = -1, nextGust = 0
  function hit(name: Effect, weight: number, pan: number) {
    if (name === 'snow') {
      const at = c.currentTime
      eaveLevel.gain.cancelScheduledValues(at)
      eaveLevel.gain.setTargetAtTime(.39, at,.016)
      eaveLevel.gain.setTargetAtTime(1, at+.146,.22)
      play(name,action,.654*Math.sqrt(weight),pan,random(.94,1.04),index++%3*.48,.48)
    }
    if (name === 'brick') play(name, action, .41 * weight, pan, random(.92, 1.05), index++ % 2 * .55, .55)
    if (name === 'thaw') play(name, action, .23 * weight, pan, random(.94, 1.07))
    if (name === 'close') play(name, master, .35, 0, 1)
  }

  function mix(area: number, time: number, ending: number) {
    const now = c.currentTime
    if (last !== area || end !== ending) {
      if (end >= 0 && end < 1.94 && ending >= 1.94 && ending < 2.18) {
        play('drops',water,.174,-.34,.96,0,.87)
      }
      last = area
      end = ending
      const near = Math.sqrt(1 - area)
      const quiet = 1 - smooth(.12, 1.34, ending)
      yard.gain.setTargetAtTime(near * quiet, now, .059)
      mountain.gain.setTargetAtTime(area * quiet, now, .069)
      action.gain.setTargetAtTime(quiet, now, .06)
      water.gain.setTargetAtTime(near * (1 - smooth(2.56, 3.21, ending)), now, .056)
    }
    if (area < .99 && lastTime >= 0 && time - lastTime < .2 && ending < 1.24 && c.state === 'running') {
      for (const [x, , rate, phase] of DRIPS) {
        if (Math.floor(time * rate + phase) > Math.floor(lastTime * rate + phase)) {
          play('drops', water, random(.115, .176), x * .205, random(.86, 1.13), drip++ % 2 * .87, .87)
        }
      }
    }
    if (ending >= 3.48) {
      water.gain.value = 0
      yard.gain.value = 0
      mountain.gain.value = 0
      action.gain.value = 0
    }
    if (now >= nextGust && c.state === 'running') {
      // Long, irregular recordings run freely. Vary their speeds independently
      // so the same flick of cloth never marks the start of each gust.
      loops.get('eaves')?.playbackRate.setTargetAtTime(random(.966, 1.071), now, .73)
      loops.get('cloth')?.playbackRate.setTargetAtTime(random(.86, 1.23), now, random(.19, .72))
      loops.get('wind')?.playbackRate.setTargetAtTime(random(.93, 1.048), now, random(.6, 1.75))
      nextGust = now + random(.46, 4.3)
    }
    lastTime = time
  }
  return { mix, hit, master, dispose: () => pending.abort() }
}

/** The same speaker control owns both places. Wait for a gesture before
 * asking for the device, and release it completely on leaving the world. */
export function ambience() {
  const site = getSiteBgmController()
  let c: AudioContext | undefined, sound: ReturnType<typeof build> | undefined
  let area = 0, time = 0, end = 0, unlocked = false, sleep = 0
  const mix = (next: number, now: number, ending = 0) => {
    const changed = (end >= equation) !== (ending >= equation)
    end = ending
    area = next
    time = now
    if (end < equation || changed) sound?.mix(area, time, end)
    // Stop the loop sources' audio clock along with the final still frame.
    if (changed) sync()
  }
  const sync = () => {
    if (site.isActive()) site.yieldPlayback()
    const silent = site.isMuted() || document.hidden || end >= equation
    if (!unlocked || !window.AudioContext) return
    if (!silent && !c) {
      try {
        c = new AudioContext()
        sound = build(c)
        sound.mix(area, time, end)
      } catch { return }
    }
    if (!c || !sound) return
    window.clearTimeout(sleep)
    sound.master.gain.setTargetAtTime(silent ? 0 : .57, c.currentTime, silent ? .009 : .137)
    if (silent) sleep = window.setTimeout(() => { void c?.suspend().catch(() => {}) }, 85)
    else if (c.state !== 'running') void c.resume().catch(() => {})
  }
  const wake = () => {
    if (!unlocked || c?.state !== 'running') { unlocked = true; sync() }
  }
  const unsubscribe = site.subscribe(sync)
  sync()
  document.addEventListener('visibilitychange', sync)
  window.addEventListener('pointerdown', wake, true)
  window.addEventListener('pointerup', wake, true)
  window.addEventListener('keydown', wake)
  function hit(name: Effect, weight = 1, pan = 0) {
    if (!site.isMuted() && !document.hidden) sound?.hit(name, weight, pan)
  }
  return { mix, hit, dispose() {
    unsubscribe()
    document.removeEventListener('visibilitychange', sync)
    window.removeEventListener('pointerdown', wake, true)
    window.removeEventListener('pointerup', wake, true)
    window.removeEventListener('keydown', wake)
    window.clearTimeout(sleep)
    sound?.dispose()
    void c?.close().catch(() => {})
  } }
}
