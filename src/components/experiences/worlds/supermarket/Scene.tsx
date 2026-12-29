import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { Action } from '~/components/experiences/world-kit'
import { useShareCapture } from '~/components/experiences/useShareableState'
import { useExperienceI18n } from '~/i18n/experience'
import { cancelWorldFrame, requestWorldFrame, subscribeWorldPlayback } from '~/lib/world-playback'
import { worldPrefersReducedMotion } from '~/lib/world-motion'
import { createScene } from './stage'
import type { MarketSound } from './sound'
import type { Shop } from './story'

export function Scene({ shop, en, audio, notify, trips, missed, slot }: {
  shop: Shop
  en: boolean
  audio: MarketSound
  notify: () => void
  trips: RefObject<HTMLElement | null>
  missed: RefObject<HTMLElement | null>
  slot: RefObject<HTMLElement | null>
}) {
  const tx = useExperienceI18n()
  const canvas = useRef<HTMLCanvasElement>(null), view = useRef<ReturnType<typeof createScene> | null>(null)
  const [version, again] = useState(0), [lost, setLost] = useState(false)
  useShareCapture(useCallback(() => view.current?.capture() ?? null, []))
  useEffect(() => {
    const el = canvas.current
    if (!el) return
    let frame = 0, before = 0, retry = 0
    const fail = (error?: unknown) => {
      if (error) console.error('Supermarket scene', error)
      cancelWorldFrame(frame)
      setLost(true)
    }
    const run = (now: number) => {
      const dt = before ? Math.min(0.1, (now - before) / 1000) : 0
      before = now
      try {
        view.current?.draw(dt, worldPrefersReducedMotion())
        frame = requestWorldFrame(run)
      } catch (error) { fail(error) }
    }
    const fresh = () => { before = 0 }
    const off = subscribeWorldPlayback({ onPause: fresh, onResume: fresh })
    const drop = (event: Event) => {
      event.preventDefault()
      fail()
      // A driver that drops the first context usually gives the second one.
      if (version === 0) retry = window.setTimeout(() => again(1), 400)
    }
    el.addEventListener('webglcontextlost', drop)
    try {
      view.current = createScene(el, shop, en, audio, notify, () => ({ trips: trips.current, missed: missed.current, slot: slot.current }))
      setLost(false)
      frame = requestWorldFrame(run)
    } catch (error) { fail(error) }
    return () => {
      window.clearTimeout(retry)
      el.removeEventListener('webglcontextlost', drop)
      off()
      cancelWorldFrame(frame)
      view.current?.dispose()
      view.current = null
    }
  }, [shop, en, audio, notify, trips, missed, slot, version])
  return (
    <>
      <canvas key={version} ref={canvas} className="sm-canvas" aria-label={tx('超市的牛奶货架，可以转动、拉近，点一盒拿走')} />
      {lost && (
        <div className="sm-lost" data-experience-overlay="true">
          <p>{tx('画面没能打开')}</p>
          <Action outline onClick={() => again(n => n + 1)}>{tx('再试一次')}</Action>
        </div>
      )}
    </>
  )
}
