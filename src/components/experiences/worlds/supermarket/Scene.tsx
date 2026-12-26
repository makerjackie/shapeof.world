import { useCallback, useEffect, useRef, useState } from 'react'
import { Action } from '~/components/experiences/world-kit'
import { useShareCapture } from '~/components/experiences/useShareableState'
import { cancelWorldFrame, requestWorldFrame, subscribeWorldPlayback } from '~/lib/world-playback'
import { observeWorldReducedMotion, worldPrefersReducedMotion } from '~/lib/world-motion'
import { useExperienceI18n } from '~/i18n/experience'
import { createMarket } from './market'
import type { MarketSession, ScenePin } from './tour'
import type { MarketSound } from './sound'

export function Scene({
  session,
  audio,
  en,
  notify,
  pins,
}: {
  session: MarketSession
  audio: MarketSound
  en: boolean
  notify: () => void
  pins: (next: ScenePin[]) => void
}) {
  const tx = useExperienceI18n()
  const ref = useRef<HTMLCanvasElement>(null)
  const app = useRef<ReturnType<typeof createMarket> | null>(null)
  const [lost, setLost] = useState<number | null>(null)
  const [version, refresh] = useState(0)
  useShareCapture(useCallback(() => app.current?.capture() ?? null, []))
  useEffect(() => {
    const el = ref.current
    if (!el) return
    let previous = 0,
      frame = 0,
      dead = false
    let reduced = worldPrefersReducedMotion()
    const screen = () => {
      reduced = worldPrefersReducedMotion()
    }
    const stopMotion = observeWorldReducedMotion(screen)
    const resume = () => {
      previous = 0
    }
    const off = subscribeWorldPlayback({ onResume: resume, onPause: resume })
    // Some drivers drop the very first context while the browser's GPU
    // process starts. Give that case one full-quality restart. If a running
    // scene is interrupted, switch straight to the cheaper render path.
    // Both retries are bounded. Only an explicit tap retries economy mode.
    const economy = version >= 2
    let failed = false,
      firstPaint = 0,
      nextVersion = 2,
      retry: number | undefined
    const restart = () => {
      if (dead || !failed || document.hidden) return
      dead = true
      window.clearTimeout(retry)
      refresh(nextVersion)
    }
    const interrupted = (e?: Event) => {
      e?.preventDefault()
      if (failed || dead) return
      failed = true
      cancelWorldFrame(frame)
      pins([])
      audio.mix(0, 0, 0)
      setLost(version)
      if (economy) return
      const startup = e && version === 0 && (!firstPaint || performance.now() - firstPaint < 200)
      nextVersion = startup ? 1 : 2
      if (!document.hidden) retry = window.setTimeout(restart, startup ? 150 : 550)
    }
    const animate = (now: number) => {
      if (dead || failed || document.hidden || !el.isConnected) return
      const dt = previous ? Math.min(0.115, (now - previous) / 1000) : 0
      previous = now
      try {
        app.current?.draw(dt, reduced)
        if (!firstPaint && !failed) {
          firstPaint = performance.now()
          if (version > 0) setLost(null)
        }
        frame = requestWorldFrame(animate)
      } catch (error) {
        console.error('Supermarket frame', error)
        interrupted()
      }
    }
    const visible = () => {
      cancelWorldFrame(frame)
      previous = 0
      if (document.hidden || dead) return
      if (failed) {
        if (!economy) restart()
        return
      }
      frame = requestWorldFrame(animate)
    }
    el.addEventListener('webglcontextlost', interrupted)
    if (!economy) el.addEventListener('webglcontextrestored', restart)
    try {
      app.current = createMarket(el, session, en, audio, notify, pins, economy)
      frame = requestWorldFrame(animate)
    } catch (error) {
      console.error('Supermarket WebGL', error)
      interrupted()
    }
    document.addEventListener('visibilitychange', visible)
    return () => {
      dead = true
      window.clearTimeout(retry)
      el.removeEventListener('webglcontextlost', interrupted)
      el.removeEventListener('webglcontextrestored', restart)
      document.removeEventListener('visibilitychange', visible)
      off()
      stopMotion()
      cancelWorldFrame(frame)
      app.current?.dispose()
      app.current = null
    }
  }, [session, audio, en, notify, pins, version])
  return (
    <>
      <canvas key={version} ref={ref} className="sm-canvas" aria-label={tx('超市三维剖面，可转动、缩放并点选')} />
      {lost !== null && (
        <div className="sm-fallback">
          <img alt="" src="/assets/posters/supermarket.webp" />
          {lost === version && version >= 2 && (
            <div data-experience-overlay="true">
              <Action outline onClick={() => refresh((n) => n + 1)}>
                {tx('重新加载三维画面')}
              </Action>
            </div>
          )}
        </div>
      )}
    </>
  )
}
