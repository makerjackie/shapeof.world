import { useCallback, useEffect, useRef, useState } from 'react'
import { useShareCapture } from '~/components/experiences/useShareableState'
import { useSiteBgm } from '~/lib/site-bgm'
import type { Reading } from './fields'
import type { Instruments } from './measurements'
import type { Pose, Setup } from './journey'
import type { CampfireOptions, CampfireRuntime, CampfireStats } from './runtime.js'

export type Quality = 'standard' | 'fine' | 'low' | 'med'

function requestedQuality(): Quality {
  if (typeof location === 'undefined') return 'standard'
  const query = new URLSearchParams(location.search)
  const name = query.get('quality')
  // Keep the WebGPU links and calibration tools used by the original scene.
  if (name === 'low' || name === 'med' || name === 'fine') return name
  if (import.meta.env.DEV && ['candidate','profile'].some(k => query.has(k))) return 'low'
  return 'standard'
}

type Input = {
  setup: Setup
  covered: boolean
  onInteract(): void
  onReading(next: Reading | null): void
  onReady(engine: CampfireRuntime): void
}

export function useFireRuntime(input: Input) {
  const { muted } = useSiteBgm()
  const canvas = useRef<HTMLCanvasElement>(null)
  const runtime = useRef<CampfireRuntime | null>(null)
  const latest = useRef(input)
  latest.current = input
  const [quality,setQuality] = useState<Quality>(requestedQuality)
  const [stage,setStage] = useState(0)
  const [retries,retry] = useState(0)
  const [failure,setFailure] = useState(false)
  const [unavailable,setUnavailable] = useState(false)
  const [audioError,setAudioError] = useState(false)
  const [pose,setPose] = useState<Pose>()
  const [meters,setMeters] = useState<Instruments | null>(null)
  const [stats,setStats] = useState<CampfireStats>({ fps:0, time:0, grid:'', pixelScale:1 })
  const { paused, speed } = input.setup
  const key = quality + '/' + retries
  const gpu = quality === 'med' || quality === 'low'
  useEffect(() => {
    const abort = new AbortController(), { signal } = abort
    const el = canvas.current!
    setStage(0)
    setFailure(false)
    setMeters(null)
    setAudioError(false)
    latest.current.onReading(null)
    const recover = () => {
      if (signal.aborted) return
      abort.abort()
      runtime.current?.dispose()
      runtime.current = null
      if (gpu) { setUnavailable(true); setQuality('standard') }
      else setFailure(true)
    }
    const { fuel, gravity, paused, speed } = latest.current.setup
    const options: CampfireOptions = {
      signal, quality: quality === 'fine' || quality === 'med' ? 'med' : 'low',
      initial: { fuel, gravity, paused, speed },
      onProgress(n) { if (!signal.aborted && n < 3) setStage(n) },
      onMetrics(m) { if (!signal.aborted) setMeters(m) },
      onReading(r) { if (!signal.aborted) latest.current.onReading(r) },
      onInteract: () => latest.current.onInteract(), onError: recover,
      onPose(p) { if (!signal.aborted) setPose(p) },
      onStats(s) { if (!signal.aborted) setStats(s) },
    }
    const start = async () => {
      const create = gpu ? (await import('./runtime.js')).createCampfire : (await import('./portable/runtime')).createPortable
      if (signal.aborted) return
      const engine = await create(el, options)
      if (signal.aborted) { engine.dispose(); return }
      runtime.current = engine
      const { setup, covered, onReady } = latest.current
      engine.setPlayback(setup.paused,setup.speed)
      engine.setOccluded(covered)
      engine.setBlue(setup.blue)
      engine.setFuel(setup.fuel)
      engine.setGravity(setup.gravity)
      onReady(engine)
      if (import.meta.env.DEV) Object.assign(window, { __campfire:engine })
      setStage(3)
    }
    void start().catch(recover)
    return () => {
      abort.abort()
      runtime.current?.dispose()
      runtime.current = null
      if (import.meta.env.DEV) delete (window as Window & { __campfire?:unknown }).__campfire
    }
  },[key,quality,gpu])

  useEffect(() => { runtime.current?.setPlayback(paused,speed) },[paused,speed])
  useEffect(() => { runtime.current?.setOccluded(input.covered) },[input.covered])
  useEffect(() => {
    const engine = runtime.current
    if (stage !== 3 || !engine) return
    if (muted) { void engine.setSound(false); setAudioError(false); return }
    const unlock = () => {
      void engine.setSound(true).then(() => {
        if (runtime.current === engine) setAudioError(false)
      }).catch(() => {
        if (runtime.current === engine) setAudioError(true)
      })
    }
    // A header unmute also reaches this effect inside its trusted click.
    // Never start an unsolicited AudioContext on a cold, untouched page.
    if (navigator.userActivation?.hasBeenActive) unlock()
    window.addEventListener('pointerdown',unlock,{ capture:true, passive:true })
    window.addEventListener('keydown',unlock,true)
    return () => {
      window.removeEventListener('pointerdown',unlock,true)
      window.removeEventListener('keydown',unlock,true)
    }
  },[muted,stage,key])

  useShareCapture(useCallback(() => runtime.current?.capture() ?? null,[]))
  return {
    canvas, runtime, key, gpu, stage, meters, stats, pose, quality, setQuality,
    unavailable, failure, audioError, restart: () => retry(n => n+1),
  }
}
