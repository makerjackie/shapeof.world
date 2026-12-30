import { extendNoiseLoop, levelAmbience } from '~/lib/ambient-audio'
import { arrivals, smooth, weather, type PlaceId } from './model'
import type { ModeId } from './Scene'
import { along, FALL, FALL_SECONDS, whereIs, type LayerId } from './timeline'
import callUrl from './assets/call.mp3'
import entryUrl from './assets/entry.mp3'
import impactUrl from './assets/impact.mp3'
import riverUrl from './assets/river.mp3'
import shoreUrl from './assets/shore.mp3'
import stonesUrl from './assets/stones.mp3'
import surgeUrl from './assets/surge.mp3'
import windUrl from './assets/wind.mp3'

/** Sounds that run on, and sounds played once. The rumble is made from noise; the other clips are described in SOURCE.md. */
export const LOOPS = ['rumble', 'river', 'shore', 'stones', 'wind'] as const
export type LoopId = (typeof LOOPS)[number]
export type ShotId = 'entry' | 'impact' | 'surge' | 'call'
const FILES: Record<Exclude<LoopId, 'rumble'> | ShotId, string> = { river: riverUrl, shore: shoreUrl, stones: stonesUrl, wind: windUrl, entry: entryUrl, impact: impactUrl, surge: surgeUrl, call: callUrl }

export type Hearing = { mode: ModeId; opening: boolean; playing: boolean; layer: LayerId; place: PlaceId; clear: boolean; /** slider, 0 to 1 */ u: number; /** seconds, minutes or years */ value: number }
/** How loud each running sound is, 0 to 1. */
export function levels({ mode, opening, playing, place, clear, value: t }: Hearing): Record<LoopId, number> {
  const out: Record<LoopId, number> = { rumble: 0, river: 0, shore: 0, stones: 0, wind: 0 }
  if (opening || !playing || mode === 'globe') return out
  if (mode === 'fall' && t >= 0) out.rumble = .72 * (1 - smooth(6, 30, t))
  if (mode === 'hole') out.rumble = .87 * (1 - smooth(260, 520, t))
  if (mode === 'stand') {
    const w = weather(place, t), stonesAt = arrivals(place).find(a => a.id === 'stones')!.at, alive = 1 - smooth(stonesAt, stonesAt + 14, t)
    out.rumble = Math.min(1, w.shake * 1.15 + w.wind * .3)
    out.stones = w.stones * .8; out.wind = w.dark * .5
    if (place === 'tanis') out.river = .2 + .5 * alive
    if (place === 'gulf' || place === 'europe') out.shore = .4 + .25 * alive + .35 * Math.min(1, Math.abs(w.water) / 12)
  }
  if (mode === 'after') { const back = clear ? 1 : smooth(4.5, 22, t); out.wind = clear ? .08 : .75 - .5 * smooth(1.6, 12, t); out.river = .6 * back }
  return out
}
/** Moments that set off a single sound: when, which, how loud, and how much of the high end the distance has taken away. */
export type Cue = { at: number; shot: ShotId; loud: number; cut: number }
/** Length of the roar before it peaks, in seconds. */
const ENTRY_LEAD = 7.2
export function cues(mode: ModeId, place: PlaceId): Cue[] {
  if (mode === 'fall') return [{ at: along(FALL, whereIs(FALL, 0) - ENTRY_LEAD / FALL_SECONDS), shot: 'entry', loud: .75, cut: 20000 }, { at: 0, shot: 'impact', loud: 1, cut: 20000 }]
  if (mode !== 'stand') return []
  const list: Cue[] = place === 'india' ? [] : [{ at: -.3, shot: 'call', loud: place === 'europe' ? .3 : .5, cut: 1800 }]
  for (const { id, at } of arrivals(place)) {
    // India is farther than any place the 2022 Tonga blast was heard, so nothing is played there.
    if (id === 'boom' && place !== 'india') list.push({ at, shot: 'impact', loud: { gulf: .9, tanis: .6, europe: .32 }[place], cut: { gulf: 900, tanis: 420, europe: 260 }[place] })
    if (id === 'surge' || id === 'tsunami') list.push({ at, shot: 'surge', loud: id === 'surge' ? .7 : place === 'gulf' ? 1 : .6, cut: 20000 })
  }
  return list
}

/** Makes a recording run on without a gap: its last second fades into its first. */
function seamless(context: AudioContext, source: AudioBuffer) {
  const rate = source.sampleRate, skip = Math.round(rate * .12), blend = Math.round(rate * 1.4), length = source.length - skip * 2 - blend
  const out = context.createBuffer(source.numberOfChannels, length, rate)
  for (let c = 0; c < source.numberOfChannels; c++) {
    const from = source.getChannelData(c), to = out.getChannelData(c)
    for (let i = 0; i < length; i++) { const k = i / blend; to[i] = k < 1 ? from[skip + i] * Math.sqrt(k) + from[skip + length + i] * Math.sqrt(1 - k) : from[skip + i] }
  }
  return out
}
function brownNoise(context: AudioContext) {
  const buffer = context.createBuffer(1, 16000 * 16, 16000), data = buffer.getChannelData(0); let last = 0
  for (let i = 0; i < data.length; i++) { last = (last + .06 * (Math.random() * 2 - 1)) / 1.06; data[i] = last * 3.2 }
  return buffer
}

/** Plays the last day. Silent until the visitor's first click or key, as browsers require. */
export class Sound {
  private context: AudioContext | null = null
  private master: GainNode | null = null
  private gains = new Map<LoopId, GainNode>()
  private buffers = new Map<string, Promise<AudioBuffer>>()
  private shots = new Map<ShotId, { source: AudioBufferSourceNode; gain: GainNode }>()
  private last = { key: '', value: 0, u: 0 }
  private muted = false
  private paused = false
  private epoch = 0
  private blow?: OscillatorNode
  private closed = false

  wake = () => {
    if (this.closed || typeof AudioContext === 'undefined') return
    if (!this.context) {
      const c = this.context = new AudioContext(), limit = c.createDynamicsCompressor()
      this.master = c.createGain(); this.master.gain.value = this.muted || this.paused ? 0 : .8; this.master.connect(limit).connect(c.destination)
    }
    if (this.context.state !== 'running' && !document.hidden) void this.context.resume().catch(() => {})
  }
  private sync() {
    const c = this.context, master = this.master
    if (!c || !master) return
    master.gain.cancelScheduledValues(c.currentTime)
    if (this.muted || this.paused || document.hidden) {
      master.gain.setValueAtTime(0, c.currentTime)
      this.hush()
    } else master.gain.setTargetAtTime(.8, c.currentTime, .025)
  }
  mute(next: boolean) { this.muted = next; this.sync() }
  rest(hidden: boolean) {
    this.sync()
    if (hidden) void this.context?.suspend().catch(() => {})
    else if (this.context) this.wake()
  }
  /** Call every frame. */
  update(now: Hearing) {
    const key = `${now.mode}${now.place}${now.layer}${now.opening}`, before = this.last, jumped = key !== before.key || Math.abs(now.u - before.u) > .02 || now.u < before.u
    if (key !== before.key || now.u < before.u) this.hush()
    this.last = { key, value: now.value, u: now.u }
    const c = this.context
    if (this.paused !== !now.playing) {
      this.paused = !now.playing
      this.sync()
    }
    if (!c || c.state !== 'running' || this.muted || this.paused || document.hidden) return
    const level = levels(now)
    for (const id of LOOPS) {
      if (!this.gains.has(id) && level[id] > .01) this.run(id)
      this.gains.get(id)?.gain.setTargetAtTime(level[id], c.currentTime, .25)
    }
    if (now.opening) return
    // Fetch what is coming, then play whatever the clock has just passed.
    const from = jumped ? now.value - 1e-3 : before.value
    for (const cue of cues(now.mode, now.place)) { void this.load(cue.shot).catch(() => {}); if (cue.at > from && cue.at <= now.value) void this.play(cue) }
  }
  close() { this.closed = true; this.hush(); void this.context?.close().catch(() => {}); this.context = null }

  private load(id: keyof typeof FILES) {
    const had = this.buffers.get(id); if (had) return had
    const c = this.context!, got = fetch(FILES[id]).then(r => { if (!r.ok) throw new Error(`${id} ${r.status}`); return r.arrayBuffer() }).then(b => c.decodeAudioData(b))
    this.buffers.set(id, got); return got
  }
  private run(id: LoopId) {
    const c = this.context!, gain = c.createGain(); gain.gain.value = 0; gain.connect(this.master!); this.gains.set(id, gain)
    const begin = (buffer: AudioBuffer, into: AudioNode) => { if (this.closed) return; const s = c.createBufferSource(); s.buffer = buffer; s.loop = true; s.connect(into); s.start() }
    if (id === 'rumble') { const low = c.createBiquadFilter(); low.type = 'lowpass'; low.frequency.value = 265; low.connect(gain); begin(levelAmbience(seamless(c, brownNoise(c)), .00158), low) }
    else this.load(id).then(buffer => {
      if (this.closed) return
      const loop = id === 'river' ? extendNoiseLoop(c, buffer) : seamless(c, buffer)
      begin(levelAmbience(loop, id === 'stones' ? .00084 : .00109, id === 'river' || id === 'shore' ? 230 : 65), gain)
    }).catch(() => { /* The world works without sound. */ })
  }
  private async play({ shot, loud, cut }: Cue) {
    const c = this.context!, asked = c.currentTime, epoch = this.epoch
    const buffer = await this.load(shot).catch(() => null)
    if (!buffer || this.closed || this.paused || this.muted || document.hidden || c.state !== 'running'
      || epoch !== this.epoch || c.currentTime - asked > .6) return
    loud *= shot === 'call' ? .62 : .39
    if (shot === 'impact') this.fade('entry', .05)
    const source = c.createBufferSource(), gain = c.createGain(), far = c.createBiquadFilter()
    source.buffer = buffer; gain.gain.value = loud; far.type = 'lowpass'; far.frequency.value = Math.min(cut, c.sampleRate / 2)
    source.connect(far).connect(gain).connect(this.master!); source.start()
    if (shot === 'impact') { gain.gain.setTargetAtTime(loud * .5, c.currentTime + 2.5, 2.5); this.thump(loud, cut) }
    this.shots.set(shot, { source, gain }); source.onended = () => { gain.disconnect(); if (this.shots.get(shot)?.source === source) this.shots.delete(shot) }
  }
  /** The first blow, below what the recording holds: a tone that drops from 95 to 26 Hz. */
  private thump(loud: number, cut: number) {
    const c = this.context!, t = c.currentTime, tone = c.createOscillator(), gain = c.createGain(), near = cut > 2000
    tone.type = 'triangle'; tone.frequency.setValueAtTime(near ? 95 : 60, t); tone.frequency.exponentialRampToValueAtTime(26, t + 1.1)
    gain.gain.setValueAtTime(0, t); gain.gain.linearRampToValueAtTime(loud * .55, t + (near ? .012 : .12)); gain.gain.exponentialRampToValueAtTime(.001, t + 2.6)
    this.blow?.stop()
    this.blow = tone
    tone.connect(gain).connect(this.master!); tone.start(t); tone.stop(t + 2.7); tone.onended = () => gain.disconnect()
  }
  private fade(id: ShotId, seconds: number) { const s = this.shots.get(id), c = this.context; if (!s || !c) return; s.gain.gain.setTargetAtTime(0, c.currentTime, seconds); s.source.stop(c.currentTime + seconds * 6); this.shots.delete(id) }
  private hush() {
    this.epoch++
    this.blow?.stop()
    this.blow = undefined
    for (const { source, gain } of this.shots.values()) {
      gain.disconnect()
      source.stop()
    }
    this.shots.clear()
  }
}
