import { getSiteBgmController } from '~/lib/site-bgm'
import { DRIPS } from './weather'

const random = (min: number, max: number) => min + Math.random() * (max - min)

// All the sound is made here. No recording, music, or periodic wind envelope.
function build(c: AudioContext) {
  const master = c.createGain()
  const court = c.createGain(), pass = c.createGain()
  const guard = c.createDynamicsCompressor()
  guard.threshold.value = -16
  guard.ratio.value = 6
  master.gain.value = 0
  court.connect(master)
  pass.connect(master)
  master.connect(guard).connect(c.destination)

  const noise = c.createBuffer(2, c.sampleRate * 3, c.sampleRate)
  for (let i = 0; i < 2; i++) {
    const data = noise.getChannelData(i)
    for (let j = 0; j < data.length; j++) data[j] = Math.random() * 2 - 1
  }
  function band(bus: AudioNode, hz: number, q: number, gain: number, rate = 1, length = 0) {
    const src = c.createBufferSource(), filter = c.createBiquadFilter(), g = c.createGain()
    src.buffer = noise
    src.loop = !length
    src.playbackRate.value = rate
    filter.type = 'bandpass'
    filter.frequency.value = hz
    filter.Q.value = q
    g.gain.value = gain
    src.connect(filter).connect(g).connect(bus)
    src.start(c.currentTime, random(0, 2))
    if (length) src.stop(c.currentTime + length)
    return { hz: filter.frequency, level: g.gain }
  }

  // Filtered splashes and the short, upward chirp of an entrained bubble.
  function drop(x: number) {
    const t = c.currentTime
    const pan = c.createStereoPanner()
    pan.pan.value = x * .21
    pan.connect(court)
    const splash = band(pan, random(2200, 3700), .8, 0, 1, .09)
    splash.level.linearRampToValueAtTime(random(.043, .109), t + .002)
    splash.level.exponentialRampToValueAtTime(.0001, t + .06)
    const tone = c.createOscillator(), tap = c.createGain()
    const pitch = random(597, 1275)
    tone.frequency.setValueAtTime(pitch, t)
    tone.frequency.exponentialRampToValueAtTime(pitch * random(1.29, 1.82), t + .052)
    tap.gain.setValueAtTime(0, t)
    tap.gain.linearRampToValueAtTime(random(.031, .067), t + .004)
    tap.gain.exponentialRampToValueAtTime(.0001, t + random(.052, .116))
    tone.connect(tap).connect(pan)
    tone.start(t)
    tone.stop(t + .12)
  }

  // The short clicks within each distant cicada call merge into a rasp.
  const insects = c.createGain()
  insects.connect(court)
  band(insects, 4210, 13, .043)
  band(insects, 5360, 33, .036, .88)
  const pulse = c.createOscillator(), depth = c.createGain()
  pulse.frequency.value = 83
  depth.gain.value = .24
  pulse.connect(depth).connect(insects.gain)
  insects.gain.value = .34
  pulse.start()
  band(court, 486, .61, .096, .84)
  const hollow = band(pass, 139, .67, .528, .92)
  const air = band(pass, 491, .68, .147, 1.17)
  const tip = band(pass, 1817, .53, .049, 1.32)
  let gust = 0, insect = 0, cloth = 0
  function vary() {
    if (c.state !== 'running') return
    const t = c.currentTime
    if (t >= insect) {
      pulse.frequency.setTargetAtTime(random(68, 96), t, random(.2, .54))
      insects.gain.setTargetAtTime(random(.27, 1), t, .38)
      insect = t + random(.4, 3.8)
    }
    if (t >= gust) {
      const wind = Math.random()
      hollow.hz.setTargetAtTime(85 + wind * 95, t, random(.65, 2.4))
      air.level.setTargetAtTime(random(.105, .18), t, random(.27, 1.9))
      tip.hz.setTargetAtTime(random(970, 2400), t, random(.13, .89))
      tip.level.setTargetAtTime(.027 + .034 * wind, t, .42)
      gust = t + random(.29, 2.74)
    }
    if (t >= cloth) {
      const flap = band(pass, random(401, 1186), .97, .0001, 1, .36)
      for (let k = 0; k < 3; k++) {
        const when = t + .094 * k
        flap.level.linearRampToValueAtTime(random(.086, .182), when + .012)
        flap.level.exponentialRampToValueAtTime(.0001, when + .09)
      }
      cloth = t + random(.42, 2.96)
    }
  }
  const timer = window.setInterval(vary, 95)
  let last = -1, lastTime = -1
  function mix(area: number, time: number) {
    if (last !== area) {
      last = area
      court.gain.setTargetAtTime(Math.sqrt(1 - area), c.currentTime, .055)
      pass.gain.setTargetAtTime(area, c.currentTime, .055)
    }
    if (area < .99 && lastTime >= 0 && time - lastTime < .2 && c.state === 'running') {
      for (const [x, , rate, phase] of DRIPS) {
        if (Math.floor(time * rate + phase) > Math.floor(lastTime * rate + phase)) drop(x)
      }
    }
    lastTime = time
  }
  return { mix, master, dispose: () => window.clearInterval(timer) }
}

/** The same speaker control owns both places. Wait for a gesture before
 * asking for the device, and release it completely on leaving the world. */
export function ambience() {
  const site = getSiteBgmController()
  let c: AudioContext | undefined, sound: ReturnType<typeof build> | undefined
  let area = 0, time = 0, unlocked = false, sleep = 0
  const mix = (next: number, now: number) => {
    area = next
    time = now
    sound?.mix(area, time)
  }
  const sync = () => {
    if (site.isActive()) site.yieldPlayback()
    const silent = site.isMuted() || document.hidden
    if (!unlocked || !window.AudioContext) return
    if (!silent && !c) {
      try {
        c = new AudioContext()
        sound = build(c)
        sound.mix(area, time)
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
  window.addEventListener('pointerup', wake)
  window.addEventListener('keydown', wake)
  return { mix, dispose() {
    unsubscribe()
    document.removeEventListener('visibilitychange', sync)
    window.removeEventListener('pointerup', wake)
    window.removeEventListener('keydown', wake)
    window.clearTimeout(sleep)
    sound?.dispose()
    void c?.close().catch(() => {})
  } }
}
