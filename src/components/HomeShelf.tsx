import { Link } from '@tanstack/react-router'
import { ArrowRight } from '@phosphor-icons/react'

import { WorldCard } from '~/components/WorldCard'
import type { HomeField } from '~/data/home-fields'
import type { WorldSummary } from '~/data/world-summaries'
import { useI18n } from '~/i18n'
import { heroPoster, shelfPoster } from '~/lib/home-hero'

/** One field of the home page: a big picture and up to four smaller ones beside it. */
export function HomeShelf({ field, count, worldById, isNew, visited }: {
  field: HomeField
  count: number
  worldById: ReadonlyMap<string, WorldSummary>
  isNew: (id: string) => boolean
  visited: ReadonlySet<string>
}) {
  const { t, locale, worldText } = useI18n()
  const worlds = field.worldIds.flatMap((id) => {
    const world = worldById.get(id)
    return world ? [world] : []
  })
  if (!worlds.length) return null
  const [lead, ...rest] = worlds
  const label = (world: WorldSummary) => isNew(world.id)
    ? <em className="home-new">{t('home.fresh.added')}</em>
    : undefined
  return (
    <section className="home-section home-shelf" id={`home-${field.id}`} aria-labelledby={`home-${field.id}-title`} data-count={rest.length}>
      <header className="home-section-head">
        <div><h2 id={`home-${field.id}-title`}>{field.title[locale]}</h2></div>
        {count > worlds.length && <Link to="/worlds" search={{ category: field.categoryId }} className="home-section-more">
          {t('home.field.all', { value: count })}<ArrowRight aria-hidden="true" />
        </Link>}
      </header>
      <div className="home-shelf-grid">
        <WorldCard world={lead} size="large" className="home-shelf-lead" image={shelfPoster(lead.id)} imageLarge={heroPoster(lead.id)}
          label={label(lead) ?? worldText(lead, 'posterHook')} viewed={visited.has(lead.id)} />
        <div className="home-shelf-rest">
          {rest.map((world) => (
            <WorldCard key={world.id} world={world} size="small" label={label(world)} viewed={visited.has(world.id)} />
          ))}
        </div>
      </div>
    </section>
  )
}
