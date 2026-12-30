import { useCallback, useEffect, useRef } from 'react'
import { useSiteBgm } from '~/lib/site-bgm'
import { isWorldAudioMuted, isWorldPaused, subscribeWorldPlayback } from '~/lib/world-playback'
import type { Scene } from './journey'

/** A short pressure change on a route change. No fan or repeating flybys. */
function wind(context: AudioContext) {
  const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * .42), context.sampleRate)
  const samples = buffer.getChannelData(0)
  let seed = 711
  for (let i = 0; i < samples.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    samples[i] = seed / 2147483648 - 1
  }
  let key = ''
  return {
    context,
    update(scene: Scene) {
      const next = [scene.page.id, scene.origin.code, scene.end.code, scene.page.tried, scene.closed?.code].join('/')
      const changed = key && key !== next
      key = next
      if (!changed || context.state !== 'running') return
      const t = context.currentTime
      const low = scene.closed || (scene.page.id === 'records' && scene.page.tried)
      const source = context.createBufferSource(), veil = context.createBiquadFilter(), accent = context.createGain()
      source.buffer = buffer
      veil.type = 'bandpass'
      veil.Q.value = .85
      veil.frequency.setValueAtTime(low ? 430 : 1600, t)
      veil.frequency.exponentialRampToValueAtTime(low ? 92 : 555, t + .29)
      accent.gain.setValueAtTime(0, t)
      accent.gain.linearRampToValueAtTime(low ? .63 : .34, t + .017)
      accent.gain.exponentialRampToValueAtTime(.0001, t + .39)
      source.connect(veil).connect(accent).connect(context.destination)
      source.start()
    },
    dispose() { void context.close().catch(() => {}) },
  }
}

export function useFlightSound(paused: boolean) {
  const { muted } = useSiteBgm()
  const bus = useRef<ReturnType<typeof wind> | null>(null)
  const unlocked = useRef(false)
  useEffect(() => {
    function sync() {
      if (paused || document.hidden || muted || isWorldPaused() || isWorldAudioMuted()) {
        if (bus.current?.context.state === 'running') void bus.current.context.suspend().catch(() => {})
        return
      }
      if (typeof AudioContext === 'undefined' || !unlocked.current) return
      try {
        const { context } = bus.current ??= wind(new AudioContext())
        if (context.state === 'suspended') void context.resume().catch(() => {})
      } catch { /* The network remains usable when no audio device is available. */ }
    }
    function unlock(event: Event) { if (event.isTrusted) { unlocked.current = true; sync() } }
    sync()
    const unsubscribe = subscribeWorldPlayback({ onPause:sync, onResume:sync })
    document.addEventListener('pointerup', unlock, true)
    document.addEventListener('keydown', unlock, true)
    document.addEventListener('visibilitychange', sync)
    return () => {
      unsubscribe()
      document.removeEventListener('pointerup', unlock, true)
      document.removeEventListener('keydown', unlock, true)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [muted, paused])
  useEffect(() => () => { bus.current?.dispose(); bus.current = null }, [])
  return useCallback((_time: number, scene: Scene) => {
    bus.current?.update(scene)
  }, [])
}
