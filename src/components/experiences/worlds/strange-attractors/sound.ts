import { useEffect } from 'react'
import { getSiteBgmController } from '~/lib/site-bgm'
import { useWorldSounds } from '~/lib/use-world-sounds'

// A single impact, with each resonance dying away at a different rate.
// Nothing loops. The only timing for the brass is the sign change in x.
function strike(wood: boolean) {
  return (clock: AudioContext) => {
    const rate = clock.sampleRate, length = wood ? .38 : 1.9
    const sound = clock.createBuffer(1, Math.ceil(rate * length), rate)
    const wave = sound.getChannelData(0)
    const partials = wood
      ? [[182, .56, 34], [358, .35, 43], [477, .26, 32], [1278, .15, 94]]
      : [[925, .5, 3.3], [928.4, .3, 3.8], [2052, .17, 6.3], [3186, .078, 9.5], [4669, .04, 19]]
    for (const [hz, gain, decay] of partials) {
      const angle = 2 * Math.PI * hz / rate, damp = Math.exp(-decay / rate)
      let amplitude = gain
      for (let i = 0; i < wave.length; i++, amplitude *= damp) {
        wave[i] += Math.sin(i * angle) * amplitude * Math.min(1, i / (rate * .003))
      }
    }
    return sound
  }
}

const sounds = { brass: strike(false), wood: strike(true) }
export function useObservatorySound() {
  const bank = useWorldSounds(sounds)
  useEffect(() => {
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
    return () => { off(); window.clearTimeout(timer) }
  }, [bank])
  return bank
}
