import { Link } from '@tanstack/react-router'
import { ArrowRight } from '@phosphor-icons/react'

import { WorldCard } from '~/components/WorldCard'
import type { HomeRelease } from '~/data/home-release'
import type { HomeField } from '~/data/home-fields'
import type { WorldSummary } from '~/data/world-summaries'
import { useI18n } from '~/i18n'
import { shelfPoster } from '~/lib/home-hero'

/** One field of the home page: a big picture and up to four smaller ones beside it. */
export function HomeShelf({ field, count, worldById, release, visited }: {
  field: HomeField & { hasLead: boolean }
  count: number
  worldById: ReadonlyMap<string, WorldSummary>
  release?: HomeRelease
  visited: ReadonlySet<string>
}) {
  const { t, locale, worldText } = useI18n()
  const worlds = field.worldIds.flatMap((id) => {
    const world = worldById.get(id)
    return world ? [world] : []
  })
  if (!worlds.length) return null
  const [lead, ...rest] = worlds
  const label = (world: WorldSummary) => release?.ids.includes(world.id)
    ? <em className="home-new">{t(release.newIds.includes(world.id) ? 'home.fresh.added' : 'home.fresh.updated')}</em>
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
        {/* A desktop at 2x otherwise requests a 2560px poster for every nearby shelf. */}
        <WorldCard world={lead} size="large" className="home-shelf-lead" image={field.hasLead ? shelfPoster(lead.id) : undefined}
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
