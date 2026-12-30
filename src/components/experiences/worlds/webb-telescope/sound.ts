import { haptic } from '~/lib/app-bridge'
import { getSiteBgmController } from '~/lib/site-bgm'
import { isWorldAudioMuted, isWorldPaused, subscribeWorldPlayback } from '~/lib/world-playback'

// A pawl takes the load, bottoms out, then the frame rings very briefly.
// Render both contacts in one buffer, including on devices with a large
// audio quantum. The site mute can cut off the entire decay in one go.
function lockImpact(samples: Float32Array, rate: number) {
  let slow = 0,
    contact = 0
  for (let i = 0; i < samples.length; i++) {
    const t = i / rate, hit = Math.max(t - 0.024, 0)
    const noise = Math.random() * 2 - 1
    slow += (noise - slow) * (1 - Math.exp(-5100 / rate))
    contact += (noise - contact) * (1 - Math.exp(-21200 / rate))
    const phase = hit * 2 * Math.PI
    const snap = (contact - slow) * 0.31 * Math.exp(-t * 232)
    const body = 0.32 * Math.sin(112 * phase + 1.6 * (1 - Math.exp(-hit * 120))) * Math.exp(-hit * 31)
      + 0.22 * Math.sin(246 * phase) * Math.exp(-hit * 47)
      + 0.09 * Math.sin(543 * phase) * Math.exp(-hit * 72)
    const strike = slow * 0.47 * Math.exp(-hit * 75) + contact * 0.17 * Math.exp(-hit * 290)
    samples[i] = Math.tanh(snap + body + strike * Math.min(hit * 4500, 1))
  }
}

/** A short, damped mechanical contact, with no loop or music. Only arm it
 * on a user gesture, and respect both the page and site playback controls. */
export function ratchet() {
  let audio: AudioContext | undefined,
    previous = -Infinity
  const sources = new Set<AudioBufferSourceNode>()
  function silence() {
    for (const voice of sources) voice.stop()
    sources.clear()
  }
  const paused = subscribeWorldPlayback({ onPause: silence })
  const site = getSiteBgmController()
  const off = site.subscribe(() => {
    if (site.isMuted()) silence()
  })
  const silent = () => document.hidden || site.isMuted() || isWorldPaused() || isWorldAudioMuted()
  function play(buffer: AudioBuffer) {
    if (!audio) return
    const voice = audio.createBufferSource()
    voice.buffer = buffer
    voice.connect(audio.destination)
    voice.onended = () => {
      voice.disconnect()
      sources.delete(voice)
    }
    sources.add(voice)
    voice.start()
  }
  return {
    arm() {
      if (silent() || typeof AudioContext === 'undefined') return
      try {
        audio ??= new AudioContext()
        if (audio.state === 'suspended') void audio.resume().catch(() => {})
      } catch {
        // A restricted audio device must never block the hand control.
      }
    },
    click(latch = false) {
      haptic(latch ? 'tap' : 'tick')
      if (!audio || audio.state !== 'running' || silent()) return
      const now = audio.currentTime
      if (!latch && now - previous < 0.036) return
      previous = now
      const length = latch ? 0.073 : 0.041
      const buffer = audio.createBuffer(1, Math.ceil(audio.sampleRate * length), audio.sampleRate)
      const samples = buffer.getChannelData(0)
      let slow = 0,
        smooth = 0
      for (let i = 0; i < samples.length; i++) {
        const t = i / audio.sampleRate
        const noise = Math.random() * 2 - 1
        slow += (noise - slow) * 0.148
        smooth += (noise - smooth) * 0.714
        const contact = Math.exp(-t * 470) + 0.48 * Math.exp(-Math.abs(t - 0.0072) * 845)
        samples[i] = ((smooth - slow) * contact * 0.28 + slow * Math.exp((-t * 10) / length) * 0.424) * (latch ? 1.18 : 0.782)
      }
      play(buffer)
    },
    lock() {
      haptic('thud')
      if (!audio || audio.state !== 'running' || silent()) return
      const buffer = audio.createBuffer(1, Math.ceil(audio.sampleRate * 0.254), audio.sampleRate)
      lockImpact(buffer.getChannelData(0), audio.sampleRate)
      play(buffer)
    },
    dispose() {
      paused()
      off()
      silence()
      if (audio) void audio.close().catch(() => {})
    },
  }
}
