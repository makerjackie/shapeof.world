import { useEffect, useRef } from 'react'
import { useSiteBgm } from '~/lib/site-bgm'
import { isWorldAudioMuted, isWorldPaused, subscribeWorldPlayback } from '~/lib/world-playback'

// Brief mechanical relay and decaying ballast buzz. No loop or audio download.
export function useRelay() {
  const { muted } = useSiteBgm()
  const audio = useRef<AudioContext | null>(null)
  const voice = useRef<OscillatorNode | null>(null)
  function stop() {
    voice.current?.stop()
    voice.current = null
  }
  useEffect(() => {
    const close = () => {
      stop()
      void audio.current?.close().catch(() => {})
      audio.current = null
    }
    const hide = () => { if (document.hidden) close() }
    if (muted) close()
    const unsubscribe = subscribeWorldPlayback({ onPause: close })
    document.addEventListener('visibilitychange', hide)
    return () => {
      document.removeEventListener('visibilitychange', hide)
      unsubscribe()
      close()
    }
  }, [muted])
  function play(kind: 'test' | 'off' | 'open' | 'lit') {
    if (muted || isWorldAudioMuted() || isWorldPaused() || document.hidden) return
    try {
      stop()
      const ctx = audio.current ??= new AudioContext()
      void ctx.resume().catch(() => {})
      const node = voice.current = ctx.createOscillator()
      const gain = ctx.createGain()
      const now = ctx.currentTime
      const duration = { off: .055, test: .12, open: .16, lit: .48 }[kind]
      node.type = 'triangle'
      node.frequency.setValueAtTime(kind === 'open' ? 180 : 800, now)
      node.frequency.exponentialRampToValueAtTime(kind === 'open' ? 40 : 100, now + .035)
      gain.gain.setValueAtTime(.0001, now)
      gain.gain.exponentialRampToValueAtTime(.08, now + .003)
      gain.gain.exponentialRampToValueAtTime(.0001, now + duration)
      node.connect(gain).connect(ctx.destination)
      node.onended = () => {
        node.disconnect()
        gain.disconnect()
        if (voice.current === node) voice.current = null
      }
      node.start(now)
      node.stop(now + duration)
    } catch { /* The lamp and readout do not require audio support. */ }
  }
  return { play, stop }
}
