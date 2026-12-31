/** Synthetic listening cues for the model, not recordings from space. */
import { SpeakerHigh, SpeakerSlash } from '@phosphor-icons/react'
import { useEffect, useRef } from 'react'
import { useExperienceI18n } from '~/i18n/experience'
import { useSiteBgm } from '~/lib/site-bgm'
import { isWorldAudioMuted, isWorldPaused, subscribeWorldPlayback } from '~/lib/world-playback'
import { BODIES, PLANET_IDS, type PlanetId } from './bodies'
import { settled } from './gap'
import { keyOf, type View } from './layout'
import { VoyagerScore } from './voyager/score'

export type SoundFrame = {
  scene: View | null
  progress: number
  speed: number
  nearest: PlanetId | null
  moving: boolean
}
type Bus = ReturnType<typeof bus>
function bus(context: AudioContext) {
  const gain = context.createGain()
  gain.gain.value = .0001
  const limiter = context.createDynamicsCompressor()
  limiter.threshold.value = -12; limiter.ratio.value = 4; limiter.attack.value = .007; limiter.release.value = .3
  gain.connect(limiter).connect(context.destination)
  const score = new VoyagerScore(context, gain)
  let key = '', neighbour: PlanetId | null = null, last = -1, stamp = -1, flash = 0
  const cues = new Set<OscillatorNode>()
  function stopCues() {
    for (const osc of cues) { osc.stop(); osc.disconnect() }
    cues.clear()
  }
  const pulse = (frequency: number, velocity: number, seconds: number) => {
    const t = context.currentTime
    if (t - last < .12) return
    last = t
    const osc = context.createOscillator(), amount = context.createGain()
    osc.frequency.setValueAtTime(frequency * 1.16, t)
    osc.frequency.exponentialRampToValueAtTime(frequency, t + .17)
    amount.gain.setValueAtTime(.0001, t)
    amount.gain.linearRampToValueAtTime(velocity, t + .035)
    amount.gain.exponentialRampToValueAtTime(.0001, t + seconds)
    osc.connect(amount).connect(gain); osc.start(t); osc.stop(t + seconds + .02)
    cues.add(osc)
    osc.onended = () => { cues.delete(osc); osc.disconnect(); amount.disconnect() }
  }
  return {
    context, score,
    pause() {
      stopCues(); score.stop()
      void context.suspend().catch(() => {})
    },
    update({ scene, progress, nearest, moving }: SoundFrame) {
      const measuring = scene?.mode === 'real' && scene.step === 'signal'
      if (context.state !== 'running') {
        // Never queue a missed arrival for the next time sound is enabled.
        if (measuring) flash = progress
        neighbour = nearest
        return
      }
      const t = context.currentTime
      if (t - stamp < .065) return
      stamp = t
      const id = scene ? keyOf(scene) + (scene.mode === 'visit' && scene.more ? '-more' : '') : 'voyager'
      const body = scene?.mode === 'visit' ? BODIES[scene.body] : null
      const base = body ? 119 / Math.max(.8, (body.km / 3200) ** .17) : scene?.mode === 'time' ? 87 : 71
      gain.gain.setTargetAtTime(scene ? .71 : .65, t, .2)
      if (key !== id) {
        stopCues(); key = id
        pulse(base * 3.13, .095, 1.8)
        if (scene) score.stop()
      }
      if (measuring) {
        if (progress < flash) stopCues()
        if (moving && progress > 0 && (flash === 0 || progress < flash)) pulse(299, .051, .23)
        if (progress === 1 && flash < 1) pulse(536, .061, .42)
        flash = progress
      } else if (scene?.mode === 'visit' && scene.orbit && scene.body === 'earth') {
        // One soft note for every planet that finds its place.
        const n = settled(progress)
        if (moving && n > flash) pulse(211 + 45 * n, .061, .62)
        flash = n
      } else flash = 0
      if (nearest !== neighbour && nearest && t - last > .5) pulse(211 + 45 * PLANET_IDS.indexOf(nearest), .055, .48)
      neighbour = nearest
    },
    close() {
      stopCues(); score.dispose()
      void context.close().catch(() => {})
    },
  }
}

/** The first user gesture unlocks the bus. Both chapters and spacecraft use one context and the site speaker. */
export function useSolarAudio() {
  const { muted } = useSiteBgm(), ref = useRef<Bus | null>(null), touched = useRef(false)
  useEffect(() => {
    const sync = () => {
      if (muted || document.hidden || isWorldPaused() || isWorldAudioMuted()) {
        ref.current?.pause()
        return
      }
      if (!touched.current || typeof AudioContext === 'undefined') return
      try {
        const { context } = ref.current ??= bus(new AudioContext())
        void context.resume().catch(() => {})
      } catch { /* Web Audio may be disabled by the browser. */ }
    }
    const gesture = () => { touched.current = true; sync() }
    sync()
    const unsubscribe = subscribeWorldPlayback({ onPause: sync, onResume: sync })
    document.addEventListener('pointerup', gesture); document.addEventListener('keydown', gesture)
    document.addEventListener('visibilitychange', sync)
    return () => {
      unsubscribe()
      document.removeEventListener('pointerup', gesture); document.removeEventListener('keydown', gesture)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [muted])
  useEffect(() => () => { ref.current?.close(); ref.current = null }, [])
  return ref
}

/** Solar System owns its soundtrack, so the shell hides its default speaker. */
export function useSoundTool() {
  const tx = useExperienceI18n(), { muted, toggleMuted } = useSiteBgm()
  return { icon: muted ? SpeakerSlash : SpeakerHigh, label: tx(muted ? '开启声音' : '关闭声音'), pressed: !muted, onClick: toggleMuted }
}
