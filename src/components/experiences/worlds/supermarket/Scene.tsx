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
  const [lost, setLost] = useState(false)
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
    let failed = false,
      retry: number | undefined
    const restart = () => {
      if (dead) return
      dead = true
      window.clearTimeout(retry)
      setLost(false)
      refresh((n) => n + 1)
    }
    // An interrupted driver can return an unusable context on the same
    // canvas. Try one fresh canvas with a cheaper render path. The session,
    // clock, basket choices and sound preferences live outside the renderer.
    const interrupted = (e?: Event) => {
      e?.preventDefault()
      if (failed || dead) return
      failed = true
      cancelWorldFrame(frame)
      pins([])
      audio.mix(0, 0, 0)
      setLost(true)
      if (!version && !document.hidden) retry = window.setTimeout(restart, 550)
    }
    const animate = (now: number) => {
      if (dead || failed || document.hidden || !el.isConnected) return
      const dt = previous ? Math.min(0.115, (now - previous) / 1000) : 0
      previous = now
      try {
        app.current?.draw(dt, reduced)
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
        if (!version) restart()
        return
      }
      frame = requestWorldFrame(animate)
    }
    el.addEventListener('webglcontextlost', interrupted)
    if (!version) el.addEventListener('webglcontextrestored', restart)
    try {
      app.current = createMarket(el, session, en, audio, notify, pins, version > 0)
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
      {lost && (
        <div className="sm-fallback">
          <img alt="" src="/assets/posters/supermarket.webp" />
          <div data-experience-overlay="true">
            <Action
              outline
              onClick={() => {
                setLost(false)
                refresh((n) => n + 1)
              }}
            >
              {tx('重新加载三维画面')}
            </Action>
          </div>
        </div>
      )}
    </>
  )
}
