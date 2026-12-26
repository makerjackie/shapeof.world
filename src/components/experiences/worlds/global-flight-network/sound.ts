import { useCallback, useEffect, useRef } from 'react'
import { useSiteBgm } from '~/lib/site-bgm'
import { isWorldAudioMuted, isWorldPaused, subscribeWorldPlayback } from '~/lib/world-playback'
import type { Scene } from './journey'

/** Interior airflow, a distant fan and a short pressure pulse on each
 * transition. These are synthesized cues, independent of the airline data. */
function wind(context: AudioContext) {
  const master = context.createGain()
  master.gain.value = .46
  const compressor = context.createDynamicsCompressor()
  compressor.threshold.value = -14
  compressor.attack.value = .006
  compressor.release.value = .25
  master.connect(compressor).connect(context.destination)
  const source = context.createBufferSource()
  const buffer = context.createBuffer(2, Math.floor(context.sampleRate * 3.37), context.sampleRate)
  let seed = 711
  for (const channel of [0,1]) {
    const samples = buffer.getChannelData(channel)
    for (let i = 0; i < samples.length; i++) {
      seed = (Math.imul(seed,1664525)+1013904223) >>> 0
      samples[i] = seed / 2147483648 - 1
    }
  }
  source.buffer = buffer
  source.loop = true
  const body = context.createBiquadFilter(), rumble = context.createGain()
  body.type = 'lowpass'; body.frequency.value = 224; body.Q.value = 1
  rumble.gain.value = .35
  source.connect(body).connect(rumble).connect(master)
  const air = context.createBiquadFilter(), gust = context.createGain(), pan = context.createStereoPanner()
  air.type = 'bandpass'; air.frequency.value = 740; air.Q.value = 1.1
  gust.gain.value = .022
  source.connect(air).connect(gust).connect(pan).connect(master)
  const fan = context.createOscillator(), volume = context.createGain()
  fan.frequency.value = 97; volume.gain.value = .022
  fan.connect(volume).connect(pan)
  const veil = context.createBiquadFilter(), accent = context.createGain()
  veil.type = 'bandpass'; veil.frequency.value = 1300; veil.Q.value = .85
  accent.gain.value = 0
  source.connect(veil).connect(accent).connect(master)
  source.start(); fan.start()
  let last = -1, key = ''
  return {
    context,
    update(seconds: number, scene: Scene, turning: boolean) {
      const t = context.currentTime
      if (t === last) return
      last = t
      const n = Math.max(1,(scene.route?.stops.length ?? 2)-1)
      const travel = (seconds/(n === 1 ? 4.2 : 2.27)) % (n+.32)
      const along = travel < n ? travel % 1 : 1
      const pass = Math.sin(Math.PI * along) ** 3
      const power = scene.closed && !scene.route ? 0 : scene.overview ? .53 : 1
      pan.pan.setTargetAtTime((2*along-1)*.61,t,.13)
      fan.frequency.setTargetAtTime(87 + 21*(1-along) + (turning ? 12 : 0),t,.085)
      volume.gain.setTargetAtTime(.016+.041*pass*power,t,.12)
      body.frequency.setTargetAtTime(174+202*pass*power+(turning ? 230 : 0),t,.19)
      air.frequency.setTargetAtTime(420+870*(1-along),t,.14)
      gust.gain.setTargetAtTime(.022 + .104*power*pass + (turning ? .09 : 0),t,.15)
      const next = [scene.page.id,scene.origin.code,scene.end.code,scene.page.tried,scene.closed?.code].join('/')
      if (key === next) return
      key = next
      const low = scene.closed || (scene.page.id === 'records' && scene.page.tried)
      veil.frequency.cancelScheduledValues(t)
      veil.frequency.setValueAtTime(low ? 430 : 1600,t)
      veil.frequency.exponentialRampToValueAtTime(low ? 92 : 555,t+.29)
      accent.gain.cancelScheduledValues(t)
      accent.gain.setValueAtTime(0,t)
      accent.gain.linearRampToValueAtTime(.26,t+.017)
      accent.gain.exponentialRampToValueAtTime(.0001,t+.39)
    },
    dispose() {
      fan.stop(); source.stop()
      master.disconnect()
      void context.close().catch(() => {})
    },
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
  return useCallback((time: number, scene: Scene, rotating: boolean) => {
    bus.current?.update(time,scene,rotating)
  }, [])
}
