import { getSiteBgmController } from '~/lib/site-bgm'
import { isWorldAudioMuted, isWorldPaused, subscribeWorldPlayback } from '~/lib/world-playback'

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
      const voice = audio.createBufferSource()
      voice.buffer = buffer
      voice.connect(audio.destination)
      voice.onended = () => {
        voice.disconnect()
        sources.delete(voice)
      }
      sources.add(voice)
      voice.start()
    },
    dispose() {
      paused()
      off()
      silence()
      if (audio) void audio.close().catch(() => {})
    },
  }
}
