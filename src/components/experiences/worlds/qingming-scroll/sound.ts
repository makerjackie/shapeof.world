import { isWorldAudioMuted } from '~/lib/world-playback'
import { footing, halfWidth, RIVER } from './land'
import { ears, heard, REACH, side, speaks, VOICES, type ClipId, type Turn } from './voices'
import type { World } from './world'

type FileId = ClipId | 'crowd'
type Place = { x: number; y: number; z: number }
type Bed = { gain: GainNode; pan: StereoPannerNode }
type Call = { turn: Turn; from: () => Place; gain: GainNode; pan: StereoPannerNode; far: BiquadFilterNode; wet: GainNode; source: AudioBufferSourceNode; /** Not yet given its place. */ fresh: boolean; /** Broken off, because the listener went away. */ left: boolean }
const FILES = import.meta.glob<string>('./sounds/*.mp3', { eager: true, query: '?url', import: 'default' })
/** What people do when they call out, in acts.ts. */
const CALLING = /^(hawk|shout|clear)/
const BEASTS = new Set<string>(['donkey', 'ox', 'camel', 'horse', 'pig'])

/** Makes a clip run on without a gap: its last second fades into its first. */
function seamless(c: AudioContext, from: AudioBuffer): AudioBuffer {
  const rate = from.sampleRate, skip = Math.round(rate * 0.12), blend = Math.round(rate * 1.4), length = from.length - skip * 2 - blend, out = c.createBuffer(1, length, rate), a = from.getChannelData(0), b = out.getChannelData(0)
  for (let i = 0; i < length; i++) { const k = i / blend; b[i] = k < 1 ? a[skip + i]! * Math.sqrt(k) + a[skip + length + i]! * Math.sqrt(1 - k) : a[skip + i]! }
  return out
}
/** Seconds of noise: brown for water, or dying away for the echo off the house fronts. */
function noise(c: AudioContext, seconds: number, channels: number, fade: number): AudioBuffer {
  const out = c.createBuffer(channels, c.sampleRate * seconds, c.sampleRate)
  for (let k = 0; k < channels; k++) { const d = out.getChannelData(k); let low = 0; for (let i = 0; i < d.length; i++) { low = (low + (Math.random() * 2 - 1) * 0.06) / 1.02; d[i] = fade ? (Math.random() * 2 - 1) * Math.exp(-i / d.length * fade) : low * 3 } }
  return out
}

/** The town as one hears it: water, a crowd as thick as the people around, and single voices that stay with whoever is calling. Silent until the first tap or key, as browsers require. */
export class Ambience {
  private c: AudioContext | null = null; private out!: GainNode; private echo!: ConvolverNode; private water!: Bed; private crowd!: Bed
  private asked = new Set<FileId>(); private ready = new Map<FileId, AudioBuffer>(); private turns: Turn[] = VOICES.map(voice => ({ voice, next: 0, d: Infinity })); private calls: Call[] = []
  private muted = false; private closed = false; private drawn = 0; private counted = 0; private people = 0; private next = 0; private gap = 0

  wake = (): void => {
    if (this.muted || this.closed || typeof AudioContext === 'undefined') return
    if (!this.c) {
      const c = this.c = new AudioContext(), limit = c.createDynamicsCompressor(), low = c.createBiquadFilter(); this.out = c.createGain(); this.out.gain.value = 0; this.out.connect(limit).connect(c.destination)
      this.echo = c.createConvolver(); this.echo.buffer = noise(c, 0.6, 2, 7); low.type = 'lowpass'; low.frequency.value = 2600; this.echo.connect(low).connect(this.out)
      const s = c.createBufferSource(), band = c.createBiquadFilter(), sway = c.createOscillator(), depth = c.createGain(); this.water = this.bed(); this.crowd = this.bed(); s.buffer = seamless(c, noise(c, 7, 1, 0)); s.loop = true; band.type = 'bandpass'; band.frequency.value = 520; band.Q.value = 0.7; sway.frequency.value = 0.23; depth.gain.value = 190; sway.connect(depth).connect(band.frequency); s.connect(band).connect(this.water.gain); s.start(); sway.start()
      // The first calls come soon, but not all at once.
      for (const t of this.turns) t.next = 0.8 + Math.random() * Math.min(12, t.voice.rest[0])
    }
    if (this.c.state !== 'running' && !document.hidden) void this.c.resume().catch(() => {})
  }
  mute(next: boolean): void { const before = this.muted; this.muted = next; if (before && !next) this.wake(); if (next && this.c) this.out.gain.setTargetAtTime(0, this.c.currentTime, 0.1) }
  /** Quiet while the tab is out of sight. */
  rest(hidden: boolean): void { if (!this.c) return; if (hidden) void this.c.suspend().catch(() => {}); else this.wake() }
  close(): void { this.closed = true; void this.c?.close().catch(() => {}); this.c = null; this.calls = [] }

  /** Called every drawn frame; follows where the listener is, who is around and what time it is. */
  frame(w: World | null): void {
    const c = this.c; if (!c || !w || c.state !== 'running') return; const t = c.currentTime; if (t - this.drawn < 0.05) return; this.drawn = t
    // The timbers of the bridge are looked at in peace.
    const on = !this.muted && !isWorldAudioMuted(), lab = w.lab !== 'off'; this.out.gain.setTargetAtTime(on ? 0.9 : 0, t, on ? 0.4 : 0.1); if (!on) return
    const eye = w.camera.position, m = w.camera.matrixWorld.elements, right = [m[0]!, m[2]!] as const, ear = ears([eye.x, eye.y, eye.z], w.foot ? null : [w.focus.x, w.focus.y, w.focus.z]), night = w.look.uNight.value
    const from = (p: Place) => { const x = p.x - ear[0], y = p.y - ear[1], z = p.z - ear[2]; return { d: Math.hypot(x, y, z), pan: side(x, y, z, right) } }, set = (b: Bed, gain: number, pan: number) => { b.gain.gain.setTargetAtTime(gain, t, 0.4); b.pan.pan.setTargetAtTime(pan, t, 0.3) }
    const up = Math.max(0, ear[1] - footing(ear[0], ear[2]) - 1.6), river = RIVER.near(ear[0], ear[2]), mid = RIVER.point(river.s, 0), shore = Math.max(0, river.d - halfWidth(river.s)), high = 20 / (20 + up)
    set(this.water, 0.17 * Math.exp(-shore / 20) * 14 / (14 + up), from({ x: mid.x, y: 0, z: mid.z }).pan * Math.min(1, shore / 8))
    if (t - this.counted > 0.4) {
      this.counted = t; let n = 0; for (const a of w.town.crowd.list) if (a.size && !BEASTS.has(a.kind)) n += Math.max(0, 1 - Math.hypot(a.x - ear[0], a.z - ear[2]) / 36)
      // A few people on a country road are not a crowd.
      this.people = 1 - Math.exp(-((n / 40) ** 1.6)); if (this.people > 0.04) this.load('crowd')
      for (const turn of this.turns) { const p = this.place(w, turn)(), v = turn.voice; turn.d = v.near && Math.hypot(p.x, p.z) > v.near ? Infinity : from(p).d; if (turn.d < REACH * 1.3) this.load(v.clip, v.then) }
    }
    set(this.crowd, this.people * (lab ? 0.12 : 0.3) * (1 - night * 0.35) * 12 / (12 + up), 0)
    if (!lab && t > this.gap) { const busy = this.calls.filter(q => !q.turn.voice.tow).length, turn = speaks(this.turns.filter(q => this.ready.has(q.voice.clip) && !this.calls.some(k => k.turn === q || k.turn.voice.clip === q.voice.clip)), t, w.hour, busy); if (turn) { this.gap = t + 1.4 + Math.random() * 2.4; this.call(turn, turn.voice.clip, this.mouth(w, turn)) } }
    for (const q of this.calls) {
      const p = from(q.from()), v = q.turn.voice, h = heard(p.d, v.carry), loud = v.loud * (lab ? 0 : h.gain) * high, to = (a: AudioParam, value: number) => { if (q.fresh) a.setValueAtTime(value, t); else a.setTargetAtTime(value, t, 0.08) }
      to(q.gain.gain, loud); to(q.pan.pan, p.pan); to(q.far.frequency, h.cut); to(q.wet.gain, Math.sqrt(loud) * 0.16); q.fresh = false; if (p.d > REACH * 1.2 && !q.left) { q.left = true; q.source.stop() }
    }
    if (t < this.next) return; this.next = t + (night > 0.6 ? 0.9 + Math.random() * 1.6 : 1.8 + Math.random() * 5); const soft = 14 / (14 + up)
    if (night > 0.6) for (let i = 0; i < 4; i++) this.tone(4300 + Math.random() * 200, 4300, t + i * 0.07, 0.035, 0.012 * soft); else { const f = 2300 + Math.random() * 1300, n = 2 + Math.random() * 3 | 0; for (let i = 0; i < n; i++) this.tone(f * (1 + Math.random() * 0.2), f * 0.8, t + i * 0.16, 0.09, 0.035 * soft) }
  }
  /** Where a voice belongs: its stall, its boat, or the men on the rope. */
  private place(w: World, { voice: v }: Turn): () => Place {
    if (v.boat !== undefined) { const crew = w.town.vessels[v.boat]!.crew, a = (crew.find(q => q.actor.act?.startsWith('shout')) ?? crew.find(q => /scull|punt/.test(q.actor.act ?? '')) ?? crew[0])?.actor, p = w.boatAt(v.boat); return () => a ? { x: a.x, y: a.y + 1.5, z: a.z } : { x: p.x, y: 3, z: p.z } }
    const lead = v.tow && w.town.vessels.find(b => b.tow)?.tow?.[0]; if (lead) return () => ({ x: lead.x, y: lead.y + 1.5, z: lead.z })
    const p = { x: v.x, y: footing(v.x, v.z) + 1.5, z: v.z }; return () => p
  }
  /** The person who calls: someone seen calling, or else whoever of the right kind is closest to the place just now. */
  private mouth(w: World, turn: Turn): () => Place {
    const { who, x, z } = turn.voice; if (!who) return this.place(w, turn)
    let best = 9, one: Place | null = null; for (const a of w.town.crowd.list) { const away = Math.hypot(a.x - x, a.z - z), d = away - ((a.kind === 'teller' || CALLING.test(a.act ?? '')) ? 9 : 0); if (a.size && away < 9 && d < best && who.includes(a.kind)) { best = d; one = a } }
    const a = one; return a ? () => ({ x: a.x, y: a.y + 1.5, z: a.z }) : this.place(w, turn)
  }
  private call(turn: Turn, clip: ClipId, from: () => Place): void {
    const c = this.c!, buffer = this.ready.get(clip), rest = () => { turn.next = c.currentTime + turn.voice.rest[0] + Math.random() * (turn.voice.rest[1] - turn.voice.rest[0]) }; if (!buffer) { rest(); return }
    const t = c.currentTime, source = c.createBufferSource(), edge = c.createGain(), far = c.createBiquadFilter(), gain = c.createGain(), pan = c.createStereoPanner(), wet = c.createGain(), rate = 0.975 + Math.random() * 0.05, long = buffer.duration / rate
    source.buffer = buffer; source.playbackRate.value = rate; far.type = 'lowpass'; edge.gain.setValueAtTime(0, t); edge.gain.linearRampToValueAtTime(1, t + 0.02); edge.gain.setValueAtTime(1, t + long - 0.2); edge.gain.linearRampToValueAtTime(0, t + long)
    source.connect(edge).connect(far); far.connect(gain).connect(pan).connect(this.out); far.connect(wet).connect(this.echo); source.start()
    const made: Call = { turn, from, gain, pan, far, wet, source, fresh: true, left: false }; this.calls.push(made)
    source.onended = () => { pan.disconnect(); wet.disconnect(); this.calls = this.calls.filter(q => q !== made); if (this.closed) return; if (!made.left && turn.voice.then && clip !== turn.voice.then) this.call(turn, turn.voice.then, from); else rest() }
  }
  /** Fetches a clip the first time someone comes near it. Without it the town simply has one voice less. */
  private load(...ids: (FileId | undefined)[]): void {
    const c = this.c!; for (const id of ids) {
      if (!id || this.asked.has(id)) continue; this.asked.add(id)
      fetch(FILES[`./sounds/${id}.mp3`]!).then(r => { if (!r.ok) throw new Error(`${id} ${r.status}`); return r.arrayBuffer() }).then(b => c.decodeAudioData(b)).then(b => { if (this.closed) return; this.ready.set(id, b); if (id !== 'crowd') return; const s = c.createBufferSource(); s.buffer = seamless(c, b); s.loop = true; s.connect(this.crowd.gain); s.start() }).catch(() => {})
    }
  }
  private bed(): Bed { const gain = this.c!.createGain(), pan = this.c!.createStereoPanner(); gain.gain.value = 0; gain.connect(pan).connect(this.out); return { gain, pan } }
  private tone(from: number, to: number, at: number, long: number, loud: number): void { const c = this.c!, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(from, at); o.frequency.exponentialRampToValueAtTime(to, at + long); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(loud, at + long * 0.3); g.gain.exponentialRampToValueAtTime(0.0001, at + long); o.connect(g).connect(this.out); o.start(at); o.stop(at + long + 0.02); o.onended = () => g.disconnect() }
}
