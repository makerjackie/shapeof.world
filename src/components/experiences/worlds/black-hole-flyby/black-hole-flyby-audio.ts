import { airBuffer } from '~/lib/ambient-audio'

/** What the ear is told, a few times a second. */
export type Heard = {
  /** Distance to the hole in black-hole radii, and speed as a share of light speed. */
  away: number; speed: number
  /** 0 to 1: the camera swings to another view, the engine burns, the walls of the ship are round the ear. */
  rush: number; engine: number; inside: number
  /** Where the engine sits in the picture, and whether the lens brings the sky into a ring. */
  pan?: number; lens?: number
  /** Optional teaching cue: separation from the straight sightline in degrees. */
  offset?: number
}
export type FlybyAudio = { readonly running: boolean; toggle: () => boolean; hear: (now: Heard) => void; dispose: () => void }

export const LEVEL = .5
const KNEE = .47, CEILING = .745
/** The compressor has an attack time. A smooth final ceiling catches isolated
 * peaks when the engine and the cabin seal coincide. */
export function safetyCurve() {
  const curve = new Float32Array(4097)
  for (let i = 0; i < curve.length; i++) {
    const x = 2 * i / (curve.length - 1) - 1, y = Math.abs(x)
    curve[i] = y < KNEE ? x : Math.sign(x) * (KNEE + (CEILING - KNEE) * Math.tanh((y - KNEE) / (CEILING - KNEE)))
  }
  return curve
}
const clamp = (x: number) => Math.min(1, Math.max(0, x))

/** Only the ship has a sound source. The lens and the black hole are silent.
 * The seal is a single event on crossing the cabin boundary. */
export function buildSound(context: BaseAudioContext, target: AudioNode) {
  const safety = context.createWaveShaper()
  safety.curve = safetyCurve()
  safety.connect(target)
  const cabin = context.createGain(), engine = context.createGain()
  cabin.gain.value = engine.gain.value = 0
  const pan = context.createStereoPanner()
  const source = context.createBufferSource()
  source.buffer = airBuffer(context, 1100)
  source.loop = true
  source.connect(cabin).connect(safety)
  const low = context.createBiquadFilter()
  low.type = 'lowpass'
  low.frequency.value = 410
  source.connect(low).connect(engine).connect(pan).connect(safety)
  source.start()
  let inside: boolean | undefined
  const hear = (now: Heard, slow = .16) => {
    const t = context.currentTime
    const next = now.inside > .5
    if (inside !== undefined && next !== inside) {
      const seal = context.createGain()
      seal.gain.setValueAtTime(0, t)
      seal.gain.linearRampToValueAtTime(22, t + .032)
      seal.gain.exponentialRampToValueAtTime(.0001, t + .46)
      const air = context.createBufferSource()
      air.buffer = source.buffer
      air.connect(seal).connect(safety)
      air.start(t, .81, .47)
    }
    inside = next
    cabin.gain.setTargetAtTime(.46 * clamp(now.inside), t, slow)
    engine.gain.setTargetAtTime(.64 * clamp(now.engine), t, slow)
    pan.pan.setTargetAtTime(.68 * Math.max(-1, Math.min(1, now.pan ?? 0)), t, slow)
  }
  return { hear, stop() { source.stop(); source.disconnect(); safety.disconnect() } }
}

export function createFlybyAudio(): FlybyAudio {
  let context: AudioContext | null = null, master: GainNode | null = null, sound: ReturnType<typeof buildSound> | null = null, running = false
  let last: Heard = { away: 34, speed: 0, rush: 0, engine: 0, inside: 0 }
  const fade = (level: number) => {
    if (!context || !master) return
    const at = context.currentTime
    master.gain.cancelScheduledValues(at)
    if (level) master.gain.setTargetAtTime(level, at, .16)
    else master.gain.setValueAtTime(0, at)
  }
  return {
    get running() { return running },
    toggle() {
      if (!context) {
        const Kind = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
        if (!Kind) return false
        try {
          context = new Kind()
          master = context.createGain()
          master.gain.value = 0
          master.connect(context.destination)
          sound = buildSound(context, master)
          sound.hear(last, .01)
        } catch (error) {
          console.warn('flight audio', error)
          void context?.close()
          context = null
          return false
        }
      }
      const at = context
      running = !running
      if (running) {
        void at.resume()
        sound?.hear(last, .04)
        fade(LEVEL)
      } else {
        fade(0)
        void at.suspend().catch(() => {})
      }
      return running
    },
    hear(now) { last = now; if (running) sound?.hear(now) },
    dispose() { running = false; sound?.stop(); void context?.close(); context = null; master = null; sound = null },
  }
}
