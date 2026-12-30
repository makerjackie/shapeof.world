import { markWorldContact } from '~/lib/app-bridge'
import { levelAmbience } from '~/lib/ambient-audio'
import { joinAmbience, loadRecording, tamePeaks } from '~/lib/sound-buffer'
import { isWorldAudioBlocked, subscribeWorldAudio } from '~/lib/world-playback'
import { getSiteBgmController } from '~/lib/site-bgm'
import { equation } from './journey'
import { smooth } from './projection'
import { DRIPS } from './weather'
import brick from './sound/wormhole-brick.m4a?url&no-inline'
import cicada from './sound/wormhole-cicada.m4a?url&no-inline'
import close from './sound/wormhole-close.m4a?url&no-inline'
import cloth from './sound/wormhole-cloth.m4a?url&no-inline'
import drops from './sound/wormhole-drops.m4a?url&no-inline'
import eaves from './sound/wormhole-eaves.m4a?url&no-inline'
import snow from './sound/wormhole-snow.m4a?url&no-inline'
import thaw from './sound/wormhole-thaw.m4a?url&no-inline'
import wind from './sound/wormhole-wind.m4a?url&no-inline'

const clips = { brick, cicada, close, cloth, drops, eaves, snow, thaw, wind }
type Name = keyof typeof clips
export type Effect = 'brick' | 'snow' | 'thaw' | 'close'
const random = (min: number, max: number) => min + Math.random() * (max - min)

function build(c: AudioContext) {
  const master = c.createGain(), limiter = c.createDynamicsCompressor()
  limiter.threshold.value = -4
  limiter.knee.value = 3
  limiter.ratio.value = 12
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
  const ready = new Map<Name, AudioBuffer>()
  const contacts = new Map<AudioBufferSourceNode, number>()
  const loops = new Map<Name, AudioBufferSourceNode>()
  const eaveLevel = c.createGain()
  eaveLevel.connect(yard)
  const rooms = {
    eaves: [eaveLevel, .55], cicada: [yard, .046],
    wind: [mountain, .24], cloth: [mountain, .295],
  } as const
  async function load(name: Name) {
    const buffer = await loadRecording(c, clips[name], pending.signal)
    if (!buffer || pending.signal.aborted) return
    if (name in rooms) {
      const [out, level] = rooms[name as keyof typeof rooms]
      const source = c.createBufferSource(), volume = c.createGain()
      if (name === 'eaves') levelAmbience(buffer, .027, 80)
      if (name === 'cloth') tamePeaks(buffer, .28)
      const { loopStart, loopEnd } = joinAmbience(buffer)
      source.buffer = buffer
      source.loop = true
      source.loopStart = loopStart
      source.loopEnd = loopEnd
      volume.gain.value = level
      source.connect(volume).connect(out)
      source.start(0, random(loopStart, loopEnd))
      loops.set(name, source)
    } else {
      if (name === 'brick') tamePeaks(buffer, .16)
      if (name === 'thaw') tamePeaks(buffer, .135)
      if (name === 'snow') {
        // The three impacts in the reel have different crest factors.
        tamePeaks(buffer, .22, 0, .48)
        tamePeaks(buffer, .18, .48, .96)
        tamePeaks(buffer, .073, .96)
      }
      ready.set(name, buffer)
    }
  }
  for (const name of Object.keys(clips) as Name[]) void load(name)

  function silence() {
    for (const voice of contacts.keys()) {
      voice.stop()
      voice.disconnect()
    }
    contacts.clear()
    lastTime = -1
  }
  function play(name: Name, out: GainNode, gain: number, pan: number, rate: number, offset = 0, length = 0) {
    const buffer = ready.get(name)
    if (!buffer || isWorldAudioBlocked() || pending.signal.aborted || c.state !== 'running' || !gain) return
    const now = c.currentTime
    for (const [v, end] of contacts) if (end <= now) contacts.delete(v)
    // Four perspectives, three contacts, one UI channel. Drops yield to the ball.
    if (contacts.size >= 3) {
      if (name === 'drops') return
      const first = contacts.keys().next().value!
      first.stop()
      first.disconnect()
      contacts.delete(first)
    }
    const voice = c.createBufferSource(), volume = c.createGain(), stereo = c.createStereoPanner()
    // Equal-power panning can add up to 3 dB on the near ear.
    volume.gain.value = gain / (1 + .5 * Math.abs(pan))
    stereo.pan.value = Math.max(-.93, Math.min(.93, pan))
    voice.buffer = buffer
    voice.playbackRate.value = rate
    voice.connect(volume).connect(stereo).connect(out)
    const seconds = length || buffer.duration - offset
    if (seconds <= 0) return
    contacts.set(voice, now + seconds / rate)
    voice.onended = () => { contacts.delete(voice); voice.disconnect(); volume.disconnect(); stereo.disconnect() }
    voice.start(now, offset, seconds)
    if (name !== 'drops') markWorldContact()
  }

  let index = 0, drip = 0, last = -1, end = -1, lastTime = -1, nextGust = 0
  function hit(name: Effect, weight: number, pan: number) {
    if (name === 'snow') {
      const at = c.currentTime
      eaveLevel.gain.cancelScheduledValues(at)
      eaveLevel.gain.setTargetAtTime(.39, at,.016)
      eaveLevel.gain.setTargetAtTime(1, at+.146,.22)
      const take = index++ % 3
      const level = [3.27, 4.12, 10.6][take]
      play(name, action, level * Math.sqrt(weight), pan, random(.94, 1.04), take * .48 + .034, .446)
    }
    if (name === 'brick') play(name, action, 5.24 * Math.cbrt(weight), pan, random(.92, 1.05), index++ % 2 * .55 + .032, .518)
    if (name === 'thaw') play(name, action, 5.68 * weight, pan, random(.94, 1.07), .113)
    if (name === 'close') play(name, master, 1.23, 0, 1, .337)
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
  return { mix, hit, master, silence, dispose() {
    pending.abort()
    silence()
    for (const loop of loops.values()) loop.stop()
    loops.clear()
    ready.clear()
  } }
}

/** The same speaker control owns both places. Wait for a gesture before
 * asking for the device, and release it completely on leaving the world. */
export function ambience() {
  const site = getSiteBgmController()
  let c: AudioContext | undefined, sound: ReturnType<typeof build> | undefined
  let area = 0, time = 0, end = 0, unlocked = false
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
    const silent = isWorldAudioBlocked() || site.isMuted() || document.hidden || end >= equation
    if (!unlocked || !window.AudioContext) return
    if (!silent && !c) {
      try {
        c = new AudioContext()
        sound = build(c)
        sound.mix(area, time, end)
      } catch { return }
    }
    if (!c || !sound) return
    const now = c.currentTime
    sound.master.gain.cancelScheduledValues(now)
    if (silent) {
      sound.silence()
      sound.master.gain.value = 0
      if (c.state === 'running') void c.suspend().catch(() => {})
    } else {
      sound.master.gain.setTargetAtTime(.57, now, .137)
      if (c.state !== 'running') void c.resume().catch(() => {})
    }
  }
  const wake = (event: Event) => {
    if (event.isTrusted && (!unlocked || c?.state !== 'running')) { unlocked = true; sync() }
  }
  const unsubscribe = site.subscribe(sync)
  const detach = subscribeWorldAudio(sync)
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
    detach()
    sound?.dispose()
    void c?.close().catch(() => {})
  } }
}
