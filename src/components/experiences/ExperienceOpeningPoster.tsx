import { useEffect, useRef, useState } from 'react'
import { assetUrl } from '~/lib/asset-host'
import type { WorldExperience } from '~/data/worlds/types'
import { useI18n } from '~/i18n/index'
import type { LoadProgress } from '~/lib/world-load-progress'
import { WorldLoadProgress } from './WorldLoadProgress'
import { watchFirstFrame } from './first-frame'

/** Keep the same LCP image through hydration, both lazy imports and scene setup.
 * Only the small progress note belongs to the Suspense fallbacks. */
export function ExperienceOpeningPoster({ world }: { world: WorldExperience }) {
  const ref = useRef<HTMLDivElement>(null)
  const [phase, setPhase] = useState<'hold' | 'fade' | 'done'>('hold')
  useEffect(() => {
    const stage = ref.current?.parentElement
    if (!stage) return
    let stop: (() => void) | undefined
    const onCommit = () => {
      if (stage.querySelector('[data-opening-note]')) return
      loading.disconnect()
      stop = watchFirstFrame(stage, setPhase)
    }
    const loading = new MutationObserver(onCommit)
    loading.observe(stage, { childList: true })
    onCommit()
    return () => { loading.disconnect(); stop?.() }
  }, [])

  if (!world.poster || phase === 'done') return null
  return (
    <div className="canvas-loading canvas-loading--poster" ref={ref} aria-hidden="true" data-phase={phase}>
      <picture>
        {world.posterMobile ? (
          <source media={world.posterMobileMedia ?? '(max-width: 720px)'} srcSet={assetUrl(world.posterMobile)} type="image/webp" />
        ) : null}
        <img
          src={assetUrl(world.poster)}
          alt=""
          width={1280}
          height={800}
          fetchPriority="high"
          decoding="async"
        />
      </picture>
    </div>
  )
}

export function OpeningNote({ progress }: { progress?: LoadProgress }) {
  const { t } = useI18n()
  return <div className="world-note wk-glass" data-opening-note="" aria-hidden="true">
    {progress ? <WorldLoadProgress {...progress} label={t('experience.opening')} /> : <p>{t('experience.opening')}</p>}
  </div>
}
