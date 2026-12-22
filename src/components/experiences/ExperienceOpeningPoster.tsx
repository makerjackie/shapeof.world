import { assetUrl } from '~/lib/asset-host'
import type { WorldExperience } from '~/data/worlds/types'
import { useI18n } from '~/i18n/index'
import type { LoadProgress } from '~/lib/world-load-progress'
import { WorldLoadProgress } from './WorldLoadProgress'

/** First paint for a world page: the poster is the LCP image, not a blank stage. It is on screen for a
 * moment, so wide screens get the 2560 px picture and not the 3200 px one. */
export function ExperienceOpeningPoster({ world, progress }: { world: WorldExperience; progress?: LoadProgress }) {
  const { t, worldText } = useI18n()
  return (
    <div className="canvas-loading canvas-loading--poster">
      {world.poster && <picture>
        {world.posterMobile ? (
          <source media="(max-width: 720px)" srcSet={assetUrl(world.posterMobile)} type="image/webp" />
        ) : null}
        <img
          src={assetUrl(world.poster)}
          alt=""
          width={1280}
          height={800}
          fetchPriority="high"
          decoding="async"
        />
      </picture>}
      <div className="world-opening-status">
        {progress ? <WorldLoadProgress {...progress} label={t('experience.opening')} /> :
          <p className="world-opening-label">{t('experience.opening')} · {worldText(world, 'title')}</p>}
      </div>
    </div>
  )
}
