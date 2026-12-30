import { haptic } from '~/lib/app-bridge'
import { SoundBank } from '~/lib/sound-bank'
import { recordings } from './recordings'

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

const LEVEL = 1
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
export function buildSound(context: AudioContext, target: AudioNode) {
  const safety = context.createWaveShaper()
  safety.curve = safetyCurve()
  safety.connect(target)
  const bank = new SoundBank(recordings)
  bank.open(context, safety)
  let inside: boolean | undefined
  const hear = (now: Heard) => {
    const next = now.inside > .5
    if (inside === false && next) bank.play('seal', .92)
    inside = next
    const cabin = clamp(now.inside)
    if (!cabin) { bank.stop(); return }
    const push = clamp(now.engine)
    const pan = .68 * push * Math.max(-1, Math.min(1, now.pan ?? 0))
    bank.bed('cabin', [cabin, push * cabin], 1, 1800, pan)
  }
  return {
    hear,
    wake() { bank.open(context, safety) },
    quiet() { inside = undefined; bank.stop() },
    stop() { bank.close(); safety.disconnect() },
  }
}

export function createFlybyAudio(): FlybyAudio {
  let context: AudioContext | null = null, master: GainNode | null = null, sound: ReturnType<typeof buildSound> | null = null, running = false
  let last: Heard | undefined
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
        sound?.wake()
        if (last) sound?.hear(last)
        fade(LEVEL)
      } else {
        fade(0)
        sound?.quiet()
        void at.suspend().catch(() => {})
      }
      return running
    },
    hear(now) {
      // A silent phone still feels the seal, but opening directly inside is not a crossing.
      if (last && last.inside <= .5 && now.inside > .5) haptic('tap', .62)
      last = now
      if (running) sound?.hear(now)
    },
    dispose() { running = false; sound?.stop(); void context?.close(); context = null; master = null; sound = null },
  }
}
