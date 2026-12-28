import type { CSSProperties } from 'react'
import { Link } from '@tanstack/react-router'
import { ArrowRight, Check } from '@phosphor-icons/react'

import { homeSpreads, type HomePick } from '~/data/home-curation'
import type { WorldSummary } from '~/data/world-summaries'
import { useI18n } from '~/i18n'
import { SPREAD_TALL_MEDIA, heroPoster, pickPoster } from '~/lib/home-hero'
import { worldIntentHandlers } from '~/lib/world-prefetch'
import { worldRoute } from '~/lib/world-urls'

import './HomePicks.css'

function PickPicture({ id, shape }: Pick<HomePick, 'id' | 'shape'>) {
  const lazy = { alt: '', loading: 'lazy', decoding: 'async', fetchPriority: 'low' } as const
  if (shape !== 'full') {
    const [width, height] = { wide: [1080, 675], square: [900, 900], tall: [720, 1080] }[shape]
    return <img src={pickPoster(id)} width={width} height={height} {...lazy} />
  }
  return (
    <picture>
      <source media={SPREAD_TALL_MEDIA} srcSet={heroPoster(id, true)} width={1170} height={2532} />
      <img src={heroPoster(id)} width={2560} height={1600} {...lazy} />
    </picture>
  )
}

/** The editor's picks, laid out like the pages of a magazine: a full picture, two of different shapes, a strip. */
export function HomePicks({ worldById, visited }: {
  worldById: ReadonlyMap<string, WorldSummary>
  visited: ReadonlySet<string>
}) {
  const { t, locale, worldText } = useI18n()
  return homeSpreads.map(({ kind, paper, words, tint, tallY, picks }) => {
    const worlds = picks.flatMap((pick) => {
      const world = worldById.get(pick.id)
      return world ? [{ pick, world }] : []
    })
    if (!worlds.length) return null
    return (
      <section key={picks[0].id} className={`home-spread home-spread--${kind}${paper ? ' is-paper' : ''}`} data-words={words}
        style={{ '--spread-tint': tint, '--spread-tall-y': tallY } as CSSProperties}>
        {worlds.map(({ pick, world }) => (
          <Link key={pick.id} to={worldRoute} params={{ worldId: pick.id }} className="home-pick" data-shape={pick.shape}
            {...worldIntentHandlers(pick.id)}>
            <span className="home-pick-media"><PickPicture id={pick.id} shape={pick.shape} /></span>
            <span className="home-pick-copy">
              <strong>{worldText(world, 'posterTitle')}</strong>
              <span>{pick.line?.[locale] ?? worldText(world, 'posterHook')}</span>
              {visited.has(pick.id) && <small><Check aria-hidden="true" />{t('home.viewed')}</small>}
              {kind === 'full' && <em>{t('home.hero.enter')}<ArrowRight aria-hidden="true" /></em>}
            </span>
          </Link>
        ))}
      </section>
    )
  })
}
