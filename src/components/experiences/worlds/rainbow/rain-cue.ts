import { useCallback, useEffect, useRef } from 'react'
import { haptic } from '~/lib/app-bridge'
import { getSiteBgmController } from '~/lib/site-bgm'
import { isWorldAudioMuted, isWorldPaused, subscribeWorldPlayback } from '~/lib/world-playback'

/** One brief, original water-drop sound on entering the marked interval.
 * Nothing is queued for a demo, a shared URL or an unavailable audio device. */
export function useRainCue() {
  const audio = useRef<AudioContext | null>(null)
  const voice = useRef<OscillatorNode | null>(null)
  const stop = useCallback(() => {
    voice.current?.disconnect()
    voice.current = null
  }, [])

  useEffect(() => {
    const bgm = getSiteBgmController()
    const unsubscribe = bgm.subscribe(() => { if (bgm.isMuted()) stop() })
    const pause = subscribeWorldPlayback({ onPause: stop })
    const hide = () => { if (document.hidden) stop() }
    document.addEventListener('visibilitychange', hide)
    return () => {
      document.removeEventListener('visibilitychange', hide)
      unsubscribe()
      pause()
      stop()
      void audio.current?.close().catch(() => {})
      audio.current = null
    }
  }, [stop])

  const play = useCallback((order: number) => {
    haptic('tick')
    if (document.hidden || isWorldPaused() || isWorldAudioMuted() || getSiteBgmController().isMuted() || !window.AudioContext) return
    try {
      if (!audio.current) {
        const fresh = new AudioContext()
        fresh.onstatechange = () => {
          if (fresh === audio.current && fresh.state !== 'running') stop()
        }
        audio.current = fresh
      }
      const context = audio.current
      if (context.state === 'suspended') void context.resume().catch(stop)
      stop()
      const t = context.currentTime, level = context.createGain(), source = context.createOscillator()
      source.frequency.setValueAtTime(order === 1 ? 440 : 660, t)
      source.frequency.exponentialRampToValueAtTime(order === 1 ? 1190 : 1520, t + .06)
      level.gain.setValueAtTime(0, t)
      level.gain.linearRampToValueAtTime(.04, t + .004)
      level.gain.exponentialRampToValueAtTime(.0001, t + .125)
      source.connect(level).connect(context.destination)
      source.onended = () => {
        if (voice.current === source) voice.current = null
        source.disconnect()
        level.disconnect()
      }
      voice.current = source
      source.start(t)
      source.stop(t + .13)
    } catch {
      stop()
    }
  }, [stop])
  return { play, stop }
}
