import { useEffect, useRef, type RefObject } from 'react'
import { useSiteBgm } from '~/lib/site-bgm'

export function useAmbience(canvas: RefObject<HTMLCanvasElement | null>, night: boolean) {
  const { muted } = useSiteBgm()
  const startAudio = useRef<(() => void) | undefined>(undefined)
  const previouslyMuted = useRef(muted)
  const audio = useRef<{ ctx: AudioContext; out: GainNode; wind?: AudioBufferSourceNode } | undefined>(undefined)
  const state = useRef({ muted, night })
  state.current = { muted, night }
  const sync = () => {
    const current = audio.current
    if (!current) return
    const { ctx, out } = current
    if (document.hidden || state.current.muted) {
      out.gain.cancelScheduledValues(ctx.currentTime)
      out.gain.setValueAtTime(0, ctx.currentTime)
      void ctx.suspend().catch(() => {})
      return
    }
    if (ctx.state === 'suspended') void ctx.resume().catch(() => {})
    out.gain.setTargetAtTime(state.current.night ? 0.78 : 0.19, ctx.currentTime, 0.86)
  }
  useEffect(() => {
    const start = () => {
      if (document.hidden || !window.AudioContext) return
      if (!audio.current && !state.current.muted) {
        try {
          const ctx = new AudioContext(),
            out = ctx.createGain()
          out.gain.value = 0
          out.connect(ctx.destination)
          // Keep the context inside the user's gesture. Download and
          // synthesise the loop only after the visitor has opted into sound.
          audio.current = { ctx, out }
          import('./outdoors')
            .then(({ outdoors }) => {
              if (audio.current?.ctx !== ctx) return
              const rate = 22050,
                tracks = outdoors(rate, 19.73)
              const buffer = ctx.createBuffer(2, tracks[0].length, rate)
              tracks.forEach((track, i) => buffer.getChannelData(i).set(track))
              const wind = ctx.createBufferSource()
              wind.buffer = buffer
              wind.loop = true
              wind.connect(out)
              wind.start()
              audio.current.wind = wind
            })
            .catch(() => {
              if (audio.current?.ctx === ctx) audio.current = undefined
              void ctx.close().catch(() => {})
            })
        } catch {
          return
        }
      }
      sync()
    }
    startAudio.current = start
    const stage = canvas.current?.parentElement
    stage?.addEventListener('pointerdown', start)
    stage?.addEventListener('keydown', start)
    document.addEventListener('visibilitychange', sync)
    return () => {
      startAudio.current = undefined
      stage?.removeEventListener('pointerdown', start)
      stage?.removeEventListener('keydown', start)
      document.removeEventListener('visibilitychange', sync)
      if (audio.current) {
        audio.current.wind?.stop()
        void audio.current.ctx.close().catch(() => {})
        audio.current = undefined
      }
    }
  }, [canvas])
  useEffect(() => {
    if (!muted && previouslyMuted.current) startAudio.current?.()
    else sync()
    previouslyMuted.current = muted
  }, [muted, night])
}
