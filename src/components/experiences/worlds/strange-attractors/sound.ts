import { useEffect } from 'react'
import { getSiteBgmController } from '~/lib/site-bgm'
import { useWorldSounds } from '~/lib/use-world-sounds'

// Generate short, mono contacts without opening an audio device. The site
// bank alone unlocks Web Audio, applies the mute gate, and schedules voices.
const rate = 24000
function sample(seconds: number, fill: (samples: Float32Array) => void) {
  let wave: Float32Array<ArrayBuffer> | undefined
  function prepare() {
    if (!wave) { wave = new Float32Array(Math.ceil(rate * seconds)); fill(wave) }
    return wave
  }
  function copy(clock: AudioContext) {
    const buffer = clock.createBuffer(1, prepare().length, rate)
    buffer.copyToChannel(prepare(), 0)
    return buffer
  }
  return { prepare, copy }
}

// Step a damped sinusoid by rotating a pair of amplitudes. No repeated
// calls to sin() or exp() per sample when a first gesture comes in early.
function resonate(data: Float32Array, hz: number, gain: number, decay: number, delay = 0, friction = false) {
  const angle = 2 * Math.PI * hz / rate, damp = Math.exp(-decay / rate)
  const c = Math.cos(angle) * damp, s = Math.sin(angle) * damp
  const end = Math.min(data.length - delay, Math.ceil(9 * rate / decay))
  let x = gain, y = 0, rough = gain * .73
  for (let i = 0; i < end; i++) {
    data[delay + i] += friction ? y + rough * (Math.random() - .5) : y * Math.min(1, i / (rate * .003))
    const a = c * x - s * y
    y = s * x + c * y
    x = a
    rough *= damp
  }
}

const brass = sample(1.9, wave => {
  for (const [hz, level, decay] of [[925, .5, 3.3], [928.4, .3, 3.8], [2052, .17, 6.3], [3186, .078, 9.5], [4669, .04, 19]]) {
    resonate(wave, hz, level, decay)
  }
})
const wood = sample(.38, wave => {
  for (const [hz, level, decay] of [[182, .56, 34], [358, .35, 43], [477, .26, 32], [1278, .15, 94]]) {
    resonate(wave, hz, level, decay)
  }
})

// A brief scatter of contacts on glass or a wooden runner. No loop or
// periodic amplitude envelope.
function contacts(glass: boolean) {
  return sample(glass ? .16 : .43, wave => {
    for (let j = 0; j < (glass ? 35 : 215); j++) {
      const start = Math.random() ** (glass ? 2 : 1) * .82
      const offset = Math.round(start * wave.length)
      const tone = (glass ? 3200 : 181) + Math.random() * (glass ? 6100 : 562)
      const level = (glass ? .25 : .087) * Math.random() * (1 - start)
      resonate(wave, tone, level, glass ? 490 : 157, offset, true)
    }
  })
}

const sand = contacts(true), runner = contacts(false)
const sounds = { brass: brass.copy, wood: wood.copy, sand: sand.copy, runner: runner.copy }

export function useObservatorySound() {
  const bank = useWorldSounds(sounds)
  useEffect(() => {
    const ready = () => { for (const clip of [brass, wood, sand, runner]) clip.prepare() }
    const idle = window.requestIdleCallback?.(ready)
    const bgm = getSiteBgmController()
    const hush = () => { if (bgm.isActive()) bgm.yieldPlayback() }
    hush()
    const off = bgm.subscribe(hush)
    let timer = 0
    function distant() {
      if (!document.hidden) {
        if (Math.random() < .46) bank.play('wood', .044, .68, 0, 'event', { pan: -.72, hz: 1300 })
        else bank.play('brass', .019, 1.67, 0, 'event', { pan: .68, hz: 2350 })
      }
      timer = window.setTimeout(distant, 13000 + Math.random() * 22000)
    }
    timer = window.setTimeout(distant, 21600)
    return () => {
      if (idle !== undefined) window.cancelIdleCallback(idle)
      off(); window.clearTimeout(timer)
    }
  }, [bank])
  return bank
}
