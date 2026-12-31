import { haptic } from '~/lib/app-bridge'
import { SoundBank } from '~/lib/sound-bank'
import { recordings } from './recordings'
/** Mix short recordings in real time. Only the two archive voices have an
 * absolute tape position. The three beds can run at their natural speed even
 * at quarter speed. */
import { extendNoiseLoop, levelAmbience } from '~/lib/ambient-audio'
import { generateEffect, type ReturnBed } from './return-sound'
import { continuous, cuesBetween, hardware, launchEnd, lunarApproach, type Cue, type Mix, type Voice } from './soundscape'

type Recorded = 'cabin' | 'ascent' | 'engine'
type Bed = Recorded | ReturnBed
type Clip = Recorded | Voice['id'] | 'hardware'
type Track = { source: AudioBufferSourceNode; level: GainNode }
type Loop = Track & { volume: number; rate: number }
type Bus = { ctx: AudioContext; master: GainNode }

export class VoyageSound {
  private bank = new SoundBank(recordings, {}, 2)
  private bus: Bus | null = null
  private clips = new Map<Clip, AudioBuffer>()
  private making = new Map<ReturnBed, ReturnType<typeof generateEffect>>()
  private effects = new Map<ReturnBed, AudioBuffer>()
  private fetching = new Set<Clip>()
  private retry = new Map<Clip, number>()
  private cancel = new AbortController()
  private loops = new Map<Bed, Loop>()
  private shots = new Set<Track>()
  private voice: (Track & { id: Voice['id']; begun: number }) | null = null
  private last: Mix | null = null
  private enabled = false
  private lastTap = -1
  private reported = false
  private replay = false

  /** A new attempt silences the old radio immediately. The contact report
   * is heard once per visit, even if several retries end successfully. */
  pilotSession(retry: boolean) {
    this.pause()
    this.lastTap = -1
    if (!retry) this.reported = false
    this.replay = retry && this.reported
  }

  constructor(private files: Record<Clip, string>) {}

  /** Called from a real gesture. A denied or interrupted audio context should
   * never stop the 3D scene, and the next gesture can unlock it again. */
  start() {
    if (this.cancel.signal.aborted || document.hidden || !window.AudioContext) return
    if (!this.bus) {
      try {
        const ctx = new window.AudioContext(), master = ctx.createGain(), guard = ctx.createDynamicsCompressor()
        guard.threshold.value = -9
        guard.knee.value = 7
        guard.ratio.value = 6
        guard.attack.value = 0.003
        guard.release.value = 0.17
        master.connect(guard).connect(ctx.destination)
        this.bus = { ctx, master }
      } catch { return }
    }
    const { ctx } = this.bus
    this.bank.open(ctx)
    this.enabled = true
    if (ctx.state !== 'running') void ctx.resume().catch(() => {})
    this.prepare('hardware')
    this.prepare('cabin')
  }

  private cache(id: Clip, buffer: AudioBuffer) {
    if (id === 'engine' && this.bus) buffer = extendNoiseLoop(this.bus.ctx, buffer)
    if (id === 'cabin') levelAmbience(buffer, .0039)
    if (id === 'engine' || id === 'ascent') levelAmbience(buffer, .0016, 115)
    this.clips.set(id, buffer)
  }

  private prepare(id: Clip) {
    if (!this.bus || this.clips.has(id) || this.fetching.has(id) || (this.retry.get(id) ?? 0) > performance.now()) return
    const { ctx } = this.bus, { signal } = this.cancel
    this.fetching.add(id)
    void fetch(this.files[id], { signal })
      .then(response => {
        if (!response.ok) throw new Error(String(response.status))
        return response.arrayBuffer()
      })
      .then(bytes => ctx.decodeAudioData(bytes))
      .then(buffer => { if (!signal.aborted) this.cache(id, buffer) })
      .catch(() => { if (!signal.aborted) this.retry.set(id, performance.now() + 8000) })
      .finally(() => this.fetching.delete(id))
  }

  private track(data: AudioBuffer, volume: number, pan = 0): Track {
    const { ctx, master } = this.bus!, source = ctx.createBufferSource(), level = ctx.createGain()
    source.buffer = data
    level.gain.value = volume
    source.connect(level)
    if (pan && ctx.createStereoPanner) {
      const panner = ctx.createStereoPanner()
      panner.pan.value = pan
      level.connect(panner).connect(master)
    } else level.connect(master)
    return { source, level }
  }

  private fade(track: Track, seconds = 0.055) {
    const { ctx } = this.bus!
    // The site's audio controller can suspend the clock on visibilitychange.
    // Do not leave a fade scheduled to play on top of the next attempt.
    if (!seconds || document.hidden || ctx.state !== 'running') {
      track.level.gain.value = 0
      track.source.stop()
      return
    }
    const now = ctx.currentTime
    track.level.gain.setTargetAtTime(0, now, seconds / 5)
    track.source.stop(now + seconds)
  }

  private effect(id: ReturnBed, warm = false) {
    const made = this.effects.get(id)
    if (made) return made
    if (!this.bus || !this.bus.ctx.createBuffer) return
    try {
      let build = this.making.get(id)
      if (!build) {
        build = generateEffect(this.bus.ctx, id)
        this.making.set(id, build)
      }
      let next = build.next()
      if (warm && !next.done) return
      while (!next.done) next = build.next()
      this.making.delete(id)
      levelAmbience(next.value, .0018)
      this.effects.set(id, next.value)
      return next.value
    } catch { return }
  }

  private bed(id: Bed, volume: number, rate: number) {
    const { ctx } = this.bus!, now = ctx.currentTime
    let loop = this.loops.get(id)
    if (!volume) {
      if (loop) { this.fade(loop, 0.19); this.loops.delete(id) }
      return
    }
    if (!loop) {
      const recorded = id === 'cabin' || id === 'ascent' || id === 'engine'
      const data = recorded ? this.clips.get(id) : this.effect(id)
      if (!data) { if (recorded) this.prepare(id); return }
      loop = { ...this.track(data, 0), volume: 0, rate }
      loop.source.loop = true
      loop.source.playbackRate.value = rate
      loop.source.start(now, now % data.duration)
      this.loops.set(id, loop)
    }
    if (Math.abs(loop.volume - volume) > 0.001) {
      // Keep the cabin distinct from the thrust transmitted through the hull.
      const trim = id === 'cabin' ? 7.1 : id === 'wind' ? 17 : 28
      loop.level.gain.setTargetAtTime(volume * trim, now, id === 'cabin' ? 0.12 : 0.065)
      loop.volume = volume
    }
    if (Math.abs(loop.rate - rate) > 0.002) {
      loop.source.playbackRate.setTargetAtTime(rate, now, 0.085)
      loop.rate = rate
    }
  }

  private shot = ([cue, volume, rate = 1, pan]: Cue) => {
    if (cue === 'cloth' || cue === 'water' || cue === 'latch' || cue === 'switch' || cue === 'contact') {
      if (cue === 'contact' || cue === 'latch') haptic(cue === 'contact' ? 'thud' : 'tap', volume + .3)
      else haptic(cue === 'water' ? 'thud' : 'tap', volume)
      if (!this.enabled || !this.bus) return
      const kind = cue === 'water' ? 'water' : cue === 'cloth' ? 'chute' : 'hatch'
      const level = cue === 'switch' ? .76 : Math.min(1.03, .74 + volume * .31)
      this.bank.play(kind, level, rate, 0, kind === 'water' ? 'event' : 'action', { pan: pan ?? 0, hz: 12400 })
      return
    }
    const data = this.clips.get('hardware')
    if (!data || !this.enabled || !this.bus) return
    const now = this.bus.ctx.currentTime
    if (this.last?.scene === 'fly' && (cue === 'valve' || cue === 'puff')) {
      if (now - this.lastTap < 0.11) return
      this.lastTap = now
    }
    if (this.shots.size >= 2) {
      const first = this.shots.values().next().value!
      this.fade(first, 0)
      this.shots.delete(first)
    }
    const [at, length] = hardware[cue]
    const trim = cue === 'puff' || cue === 'close' ? 1.65 : cue === 'jet' || cue === 'light' ? .44 : .7
    const t = this.track(data, volume * trim, pan)
    this.shots.add(t)
    t.source.onended = () => { this.shots.delete(t) }
    t.source.playbackRate.value = rate
    t.source.start(now, at, length)
  }

  /** The output device can drift a little relative to animation frames. Keep
   * speech at native speed and gently steer the picture towards its position.
   * Called only for the ride and the post-landing reply, never the physics. */
  spokenStep(delta: number) {
    const tape = this.last?.voice
    if (!tape || !this.voice || this.bus?.ctx.state !== 'running') return delta
    const drift = this.bus.ctx.currentTime - this.voice.begun - (tape.at + delta)
    const limit = delta * 0.08
    return delta + Math.max(-limit, Math.min(limit, drift * 0.2))
  }

  private archive(v?: Voice) {
    const now = this.bus!.ctx.currentTime
    if (this.voice && v && this.voice.id === v.id) {
      const elapsed = now - this.voice.begun
      // A slow frame can put the audio clock ahead. Never rewind the last
      // syllable when the recording has already finished or is about to end.
      if (elapsed >= this.voice.source.buffer!.duration - 0.25 || Math.abs(elapsed - v.at) < 0.25) return
    }
    if (this.voice) { this.fade(this.voice); this.voice = null }
    if (!v) return
    const data = this.clips.get(v.id)
    if (!data) { this.prepare(v.id); return }
    if (v.at < 0 || v.at >= data.duration - 0.2) return
    const track = this.track(data, 0)
    track.level.gain.setTargetAtTime(.195, now, 0.012)
    track.source.start(now, v.at)
    this.voice = { ...track, id: v.id, begun: now - v.at }
  }

  update(m: Mix | null) {
    if (!this.enabled || !this.bus) return
    if (!m || this.bus.ctx.state !== 'running') { if (this.last) this.pause(); return }
    if (this.last && !continuous(this.last, m)) this.pause()

    this.prepare('hardware')
    if (m.scene === 'open' || (m.scene === 'ride' && m.time < launchEnd)) {
      this.prepare('launch')
      this.prepare('ascent')
    }
    if (m.scene === 'fly' || (m.scene === 'ride' && m.time >= lunarApproach)) this.prepare('landing')
    if (m.scene !== 'open') this.prepare('engine')

    // Prepare short slices on the coast. A deep link directly into
    // reentry still gets its active sound immediately.
    if (m.scene === 'ride' && m.time >= 244) {
      for (const id of ['pressure', 'wind'] as const) {
        if (!this.effects.has(id)) { this.effect(id, true); break }
      }
    }
    this.archive(m.scene === 'fly' && this.replay ? undefined : m.voice)
    if (m.scene === 'fly' && this.voice) this.reported = true
    // Duck only while the archive is audible. Without the archive, the beds
    // also carry quarter-speed playback and a slow or failed recording fetch.
    const duck = this.voice ? 0.44 : 1
    this.bed('cabin', m.cabin * (this.voice ? 0.63 : 1), m.scene === 'apart' ? 0.78 : 1)
    this.bed('ascent', m.ascent * duck, 0.95)
    this.bed('engine', m.engine * duck, m.rpm)
    this.bed('pressure', m.pressure ?? 0, .87 + (m.pressure ?? 0) * .25)
    this.bed('wind', m.wind ?? 0, .74 + (m.wind ?? 0) * .64)
    this.bank.bed('ocean', (m.ocean ?? 0) * 1.85, 1, 4700)
    cuesBetween(this.last, m, this.shot)
    this.last = m
  }

  /** The caller has already parked the timeline on the selected part. */
  selectPart(index: number) {
    this.shot(['latch', 0.32, 0.82 + 0.06 * index])
  }

  pause() {
    this.bank.stop()
    if (!this.last && !this.voice && !this.shots.size && !this.loops.size) return
    for (const track of this.loops.values()) this.fade(track, 0)
    for (const track of this.shots) this.fade(track, 0)
    if (this.voice) this.fade(this.voice, 0)
    this.loops.clear()
    this.shots.clear()
    this.voice = null
    this.last = null
  }

  mute() {
    this.enabled = false
    this.pause()
  }

  dispose() {
    this.mute()
    this.bank.close()
    this.cancel.abort()
    this.clips.clear()
    this.effects.clear()
    this.making.clear()
    void this.bus?.ctx.close().catch(() => {})
    this.bus = null
  }
}
