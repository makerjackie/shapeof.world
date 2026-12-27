/**
 * Sound for the picture. Nothing can be heard out there: all of it is made up, and the page says so.
 * Everything is worked out here from sine waves and noise; there are no recordings.
 */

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
 * peaks during a cut, even when wind, hull and the cabin seal coincide. */
export function safetyCurve() {
  const curve = new Float32Array(4097)
  for (let i = 0; i < curve.length; i++) {
    const x = 2 * i / (curve.length - 1) - 1, y = Math.abs(x)
    curve[i] = y < KNEE ? x : Math.sign(x) * (KNEE + (CEILING - KNEE) * Math.tanh((y - KNEE) / (CEILING - KNEE)))
  }
  return curve
}
const clamp = (x: number) => Math.min(1, Math.max(0, x))

/** Noise that can run in a loop without a click. `colour` 0: hiss, 1: a deep rumble. */
function noise(context: BaseAudioContext, seconds: number, colour: number) {
  const rate = context.sampleRate, n = Math.floor(rate * seconds), seam = Math.floor(rate * .5), made = context.createBuffer(2, n, rate)
  for (let channel = 0; channel < 2; channel++) {
    const long = new Float32Array(n + seam), out = made.getChannelData(channel), keep = 1 - .02 / (1 + 4 * colour)
    let low = 0, sum = 0
    for (let i = 0; i < long.length; i++) { const white = Math.random() * 2 - 1; low = low * keep + white * .02; long[i] = white * (1 - colour) * .35 + low * colour * 3.2 }
    for (let i = 0; i < n; i++) { const t = i < seam ? i / seam : 1; out[i] = long[i] * Math.sqrt(t) + (i < seam ? long[n + i] * Math.sqrt(1 - t) : 0); sum += out[i] }
    for (let i = 0; i < n; i++) out[i] -= sum / n
  }
  return made
}

/** A large dark room. */
function room(context: BaseAudioContext, seconds: number) {
  const rate = context.sampleRate, n = Math.floor(rate * seconds), made = context.createBuffer(2, n, rate)
  for (let channel = 0; channel < 2; channel++) {
    const out = made.getChannelData(channel)
    let low = 0
    // the highest notes die away first
    for (let i = 0; i < n; i++) { const t = i / n, k = .55 * (1 - t) ** 2 + .04; low += (Math.random() * 2 - 1 - low) * k; out[i] = low * (1 - t) ** 2.6 * Math.min(1, i / (rate * .012)) }
  }
  return made
}

/** Builds the sound into any audio context and returns what steers it. */
export function buildSound(context: BaseAudioContext, target: AudioNode) {
  const sources: AudioScheduledSourceNode[] = []
  const gain = (value: number, to: AudioNode | AudioParam) => { const g = context.createGain(); g.gain.value = value; g.connect(to as AudioNode); return g }
  const filter = (type: BiquadFilterType, frequency: number, q: number, to: AudioNode) => { const f = context.createBiquadFilter(); f.type = type; f.frequency.value = frequency; f.Q.value = q; f.connect(to); return f }
  const tone = (type: OscillatorType, frequency: number, detune: number, to: AudioNode) => { const o = context.createOscillator(); o.type = type; o.frequency.value = frequency; o.detune.value = detune; o.connect(to); o.start(); sources.push(o); return o }
  const loop = (buffer: AudioBuffer, to: AudioNode, pace = 1) => { const s = context.createBufferSource(); s.buffer = buffer; s.loop = true; s.playbackRate.value = pace; s.connect(to); s.start(0, Math.random() * buffer.duration); sources.push(s) }
  /** A slow swing of a value, as if it breathed. */
  const sway = (frequency: number, depth: number, to: AudioParam) => tone('sine', frequency, 0, gain(depth, to) )

  const limit = context.createDynamicsCompressor()
  limit.threshold.value = -15; limit.ratio.value = 5; limit.attack.value = .006; limit.release.value = .35
  // nothing below what a good pair of headphones can play: it would only make small speakers rattle
  const safety = context.createWaveShaper()
  safety.curve = safetyCurve()
  // Work at the final playback level here, with the last gain reserved for fades.
  safety.connect(gain(1 / LEVEL, target))
  limit.connect(filter('highpass', 38, -3, gain(LEVEL, safety)))
  const hall = context.createConvolver()
  hall.buffer = room(context, 4.5)
  hall.connect(gain(.5, limit))

  // everything from outside goes through the wall of the ship: open in space, dull on board
  const wall = filter('lowpass', 16000, .5, limit), outside = gain(1, wall), echo = gain(.5, hall)
  outside.connect(echo)

  const deep = noise(context, 9, 1), hiss = noise(context, 7, .25)

  // the ground note, with a second one a hair beside it: they beat against each other, faster close to the hole
  const ground = gain(.1, outside)
  tone('sine', 36.71, 0, gain(.6, ground)); tone('sine', 73.42, 0, ground); const beside = tone('sine', 73.42, 6, ground); tone('triangle', 110, 3, gain(.35, ground))
  // rich overtones, so that small speakers have something to play too
  const body = filter('lowpass', 220, .9, gain(.5, outside)), thick = gain(.1, body)
  for (const [frequency, detune] of [[36.71, -7], [55, 8], [73.42, -5], [110, 6], [146.83, -4], [174.61, 5]]) tone('sawtooth', frequency, detune, thick)
  sway(.07, 45, body.frequency); sway(.031, 32, body.frequency)
  // the rumble
  const grit = filter('bandpass', 120, .5, outside), rumble = gain(.1, grit)
  loop(deep, rumble, .7)
  // a far, quiet chord
  const air = gain(.05, outside); air.connect(gain(1.5, hall))
  ;[[146.83, .06], [220, .043], [329.63, .037], [440, .029]].forEach(([frequency, pace], i) => { const swell = gain(.5, air); sway(pace, .45, swell.gain); tone('sine', frequency, i * 3 - 4, swell); tone('triangle', frequency / 2, 5 - i * 3, gain(.35, swell)) })

  // The three overtones sit above a phone speaker's bass cutoff. They
  // breathe independently, with a slow change in pitch as the lens opens.
  const hull = gain(.08, outside)
  const ribs = tone('triangle', 293, -3, gain(.66, hull))
  tone('sine', 367, 4, gain(.32, hull))
  const vents = tone('sine', 441, 3, gain(.34, hull))
  sway(.36, 3.5, ribs.detune)
  sway(.19, 5.2, vents.detune)
  const hissBody = filter('bandpass', 400, 1.5, gain(.85, outside))
  loop(hiss, hissBody, .9)

  // rushing past
  const travel = context.createStereoPanner()
  travel.connect(outside)
  const wind = gain(0, travel), band = filter('bandpass', 420, .8, wind), high = filter('bandpass', 1300, 1.1, gain(.3, wind))
  loop(hiss, band); loop(hiss, high, 1.3); loop(deep, gain(.7, wind), 1.6)
  // the camera swinging over
  const swing = gain(0, outside), swish = filter('bandpass', 260, .9, swing)
  loop(hiss, swish, .8)

  // the engine: a roar outside, a hum through the walls inside
  const roar = gain(0, travel), hot = filter('bandpass', 150, .6, roar)
  loop(deep, hot, 1.9); loop(hiss, filter('bandpass', 620, .5, gain(.22, roar)))
  // An unsteady turbine whine follows throttle, not the pitch of the sky.
  const turbine = tone('triangle', 245, -4, gain(.19, roar))
  tone('sine', 489, 5, gain(.08, roar))
  sway(.53, 4, turbine.detune)
  const shake = gain(0, limit), hum = filter('lowpass', 130, 1.2, shake)
  loop(deep, hum, 1.2); tone('triangle', 48, 0, gain(.35, hum)); tone('triangle', 48.4, 0, gain(.35, hum))
  // the air of the cabin
  const cabin = gain(0, limit)
  loop(hiss, filter('bandpass', 340, .45, gain(.5, cabin)), .6); tone('sine', 120, 0, gain(.03, cabin)); tone('sine', 239, 0, gain(.05, cabin))
  loop(hiss, filter('bandpass', 485, 1.5, gain(.75, cabin)), .7)
  // A short hiss followed by the seal seating. The gate runs only on crossings.
  const seal = gain(0, limit)
  loop(hiss, filter('bandpass', 1420, .8, seal), 1.12)
  loop(deep, filter('bandpass', 325, 2, gain(.8, seal)), 1.28)

  let before = { away: 0, at: -1, inside: false }, coming = .5
  /** `slow`: seconds over which a change is spread. */
  const hear = (now: Heard, slow = .35) => {
    const at = context.currentTime, to = (param: AudioParam, value: number, time = slow) => param.setTargetAtTime(value, at, time)
    const near = clamp(1 - Math.log(Math.max(1.1, now.away) / 1.1) / Math.log(40 / 1.1)), close = near ** 1.35
    if (before.at >= 0 && at > before.at) coming += (clamp((before.away - now.away) / (at - before.at) / 3 + .5) - coming) * .25
    const inside = now.inside > .5
    if (before.at >= 0 && inside !== before.inside) {
      seal.gain.cancelScheduledValues(at)
      seal.gain.setValueAtTime(.001, at)
      seal.gain.linearRampToValueAtTime(.58, at + .03)
      seal.gain.exponentialRampToValueAtTime(.08, at + .12)
      seal.gain.linearRampToValueAtTime(1.2, at + .131)
      seal.gain.exponentialRampToValueAtTime(.00001, at + .45)
    }
    before = { away: now.away, at, inside }
    to(ground.gain, .078 + .082 * close); to(beside.detune, 6 + 44 * close)
    to(body.frequency, 250 + 690 * close); to(thick.gain, .056 + .092 * close)
    to(grit.frequency, 120 + 230 * close); to(rumble.gain, .05 + .48 * close)
    to(air.gain, .055 * (1 - .75 * close))
    const lens = clamp(now.lens ?? 1)
    to(hull.gain, (.075 + .071 * close) * (.57 + .43 * lens))
    to(ribs.frequency, 245 + 48 * lens + 14 * close)
    // Let the same filtered air brighten as the two sky marks separate.
    const shift = clamp((now.offset ?? 0) / 18)
    to(hissBody.frequency, 286 + 160 * lens + 115 * close + 630 * shift, .16)
    to(travel.pan, .68 * Math.max(-1, Math.min(1, now.pan ?? 0)), .16)
    to(turbine.frequency, 231 + 15 * now.engine + 27 * close)
    const past = clamp((now.speed - .12) / .4) * clamp(1.25 - now.away / 34)
    to(wind.gain, .87 * past ** 1.5); to(band.frequency, 240 + 900 * past * (.45 + coming)); to(high.frequency, 900 + 2300 * past * (.35 + coming))
    to(swing.gain, .9 * now.rush ** 1.6, .18); to(swish.frequency, 170 + 330 * now.rush, .2)
    to(roar.gain, .3 * now.engine * (1 - .4 * now.inside))
    to(wall.frequency, 16000 * (310 / 16000) ** clamp(now.inside * 1.15), .2); to(outside.gain, 1 - .35 * now.inside, .2)
    to(shake.gain, now.inside * (.05 + .13 * now.engine), .25); to(cabin.gain, .85 * now.inside, .3)
  }
  return { hear, stop: () => sources.forEach(source => { source.stop(); source.disconnect() }) }
}

export function createFlybyAudio(): FlybyAudio {
  let context: AudioContext | null = null, master: GainNode | null = null, sound: ReturnType<typeof buildSound> | null = null, running = false
  let last: Heard = { away: 34, speed: 0, rush: 0, engine: 0, inside: 0 }
  let release: number | undefined
  const fade = (level: number) => {
    if (!context || !master) return
    const at = context.currentTime
    master.gain.cancelScheduledValues(at)
    master.gain.setTargetAtTime(level, at, level ? .16 : .022)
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
      window.clearTimeout(release)
      if (running) {
        void at.resume()
        sound?.hear(last, .04)
        fade(LEVEL)
      } else {
        fade(0)
        release = window.setTimeout(() => { if (!running && at.state === 'running') void at.suspend() }, 170)
      }
      return running
    },
    hear(now) { last = now; if (running) sound?.hear(now) },
    dispose() { window.clearTimeout(release); running = false; sound?.stop(); void context?.close(); context = null; master = null; sound = null },
  }
}
