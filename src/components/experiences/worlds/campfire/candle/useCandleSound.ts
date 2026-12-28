import { useEffect, useRef, type RefObject } from 'react'
import { useSiteBgm } from '~/lib/site-bgm'
import type { CandleStep } from '../journey'

// An illustrative quiet air bed, with a short breath when the view changes.
// A small still flame should never have the pops of a burning log.
function air(ctx: AudioContext) {
  const buffer = ctx.createBuffer(2, Math.ceil(5.37 * ctx.sampleRate), ctx.sampleRate)
  let seed = 1127
  for (let c = 0; c < 2; c++) {
    const samples = buffer.getChannelData(c)
    for (let n = 0; n < samples.length; n++) {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
      samples[n] = seed / 2147483648 - 1
    }
  }
  const bed = ctx.createBufferSource()
  bed.buffer = buffer
  bed.loop = true
  const color = ctx.createBiquadFilter()
  color.type = 'bandpass'
  color.Q.value = .64
  const volume = ctx.createGain()
  volume.gain.value = 0
  bed.connect(color).connect(volume).connect(ctx.destination)
  bed.start()
  const centers = { whole: 440, core: 270, luminous: 580, outer: 880, micro: 210 }
  let last: CandleStep | undefined
  return {
    sync(step: CandleStep, active: boolean) {
      if (ctx.state === 'closed') return
      if (!active) {
        last = undefined
        volume.gain.cancelScheduledValues(ctx.currentTime)
        volume.gain.setValueAtTime(0, ctx.currentTime)
        void ctx.suspend().catch(() => {})
        return
      }
      void ctx.resume().catch(() => {})
      if (step === last) return
      const t = ctx.currentTime
      // The dome is a separate optical illustration. A longer crossfade
      // accompanies the slow visual transition into and out of that view.
      const dome = step === 'micro' || last === 'micro'
      const rise = dome ? .21 : .048
      const value = step === 'micro' ? .039 : .048
      color.frequency.setTargetAtTime(centers[step], t, dome ? .25 : .06)
      volume.gain.cancelScheduledValues(t)
      volume.gain.setTargetAtTime(last ? .15 : .083, t, rise * .4)
      volume.gain.setTargetAtTime(value, t + rise, dome ? .33 : .09)
      last = step
    },
    dispose() {
      bed.stop()
      bed.disconnect()
      color.disconnect()
      volume.disconnect()
      if (ctx.state !== 'closed') void ctx.close().catch(() => {})
    },
  }
}

export function useCandleSound(step: CandleStep, paused: boolean, interacted: RefObject<boolean>) {
  const { muted } = useSiteBgm()
  const sound = useRef<ReturnType<typeof air> | null>(null)
  useEffect(() => () => {
    sound.current?.dispose()
    sound.current = null
  }, [])
  useEffect(() => {
    const sync = () => {
      const active = !document.hidden && !muted && !paused
      if (active && !sound.current && interacted.current) {
        try { sound.current = air(new AudioContext()) } catch { return }
      }
      sound.current?.sync(step, active)
    }
    const wake = (event: Event) => {
      if (!event.isTrusted || document.hidden) return
      interacted.current = true
      sync()
    }
    sync()
    window.addEventListener('pointerdown', wake, { capture:true, passive:true })
    window.addEventListener('keydown', wake, true)
    document.addEventListener('visibilitychange', sync)
    return () => {
      window.removeEventListener('pointerdown', wake, true)
      window.removeEventListener('keydown', wake, true)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [step, paused, muted, interacted])
}
