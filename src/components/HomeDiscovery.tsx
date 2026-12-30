import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { ArrowDown, ArrowRight } from '@phosphor-icons/react'

import { HomeFilms } from '~/components/HomeFilms'
import { HomeHero } from '~/components/HomeHero'
import { HomeShelf, HomeWall, NewArrivals } from '~/components/HomeShelf'
import { SiteFooter } from '~/components/SiteFooter'
import type { FilmCatalogItem } from '~/data/films'
import type { HomeRelease } from '~/data/home-release'
import type { HomeShelfArtifact } from '~/data/world-artifacts'
import { useI18n } from '~/i18n'
import { useLocalizedRouteSeo } from '~/i18n/seo'
import { trackEvent } from '~/lib/analytics'
import { useChinaSite } from '~/lib/china-site'
import { selectUnvisitedId } from '~/lib/exploration'
import { homeRandomIds } from '~/lib/home-featured'
import { HOME_RETURN_KEY, restoreHomePosition, saveHomePosition } from '~/lib/home-hero'
import { worldRoute } from '~/lib/world-urls'
import { useAtlas } from '~/state/atlas'

import './HomeDiscovery.css'

function ReleaseLink({ newIds, updatedIds }: HomeRelease) {
  const { t } = useI18n()
  const counts = [
    newIds.length && t('home.release.new', { value: newIds.length }),
    updatedIds.length && t('home.release.updated', { value: updatedIds.length }),
  ].filter(Boolean)
  if (!counts.length) return null
  return (
    <Link to="/worlds" search={{ category: 'release' }} className="home-release">
      <strong>{t('home.release')}</strong> {counts.join(t('home.release.and'))}<ArrowRight aria-hidden="true" />
    </Link>
  )
}

export function HomeDiscovery({ shelf, films }: { shelf: HomeShelfArtifact; films: FilmCatalogItem[] }) {
  const { t } = useI18n()
  useLocalizedRouteSeo('home')
  const navigate = useNavigate()
  const inChina = useChinaSite()
  const worldById = useMemo(() => new Map(shelf.worlds.map((world) => [world.id, world])), [shelf.worlds])
  const total = shelf.worlds.length

  const { ready: atlasReady, visited, lastVisitedWorldId } = useAtlas()
  const visitedSet = useMemo(() => new Set(atlasReady ? visited : []), [atlasReady, visited])
  const choosingRandom = useRef(false)
  const [randomBusy, setRandomBusy] = useState(false)
  const [randomError, setRandomError] = useState(false)
  const lastId = atlasReady ? lastVisitedWorldId ?? visited.at(-1) : undefined
  const resumeWorld = lastId ? worldById.get(lastId) : undefined

  // Old links pointed at the list on this page; it has its own page now.
  useEffect(() => {
    const followOldLink = () => {
      if (window.location.hash === '#home-worlds') void navigate({ to: '/worlds', replace: true })
    }
    followOldLink()
    window.addEventListener('hashchange', followOldLink)
    return () => window.removeEventListener('hashchange', followOldLink)
  }, [navigate])

  useEffect(() => restoreHomePosition(HOME_RETURN_KEY), [])

  const visitRandomWorld = async () => {
    if (choosingRandom.current || !atlasReady) return
    choosingRandom.current = true
    setRandomBusy(true)
    setRandomError(false)
    try {
      const ids = [...worldById.keys()]
      const candidates = homeRandomIds(ids, shelf.release?.ids)
      const id = selectUnvisitedId(candidates, visited, candidates.length > 1 ? lastId : undefined)
      if (!id) return setRandomError(true)
      trackEvent({ event: 'random_world_click', value: id })
      saveHomePosition(HOME_RETURN_KEY, '', document.querySelector<HTMLButtonElement>('.home-random') ?? undefined)
      // The mirror has only the standard world file, without a collection toolbar.
      await navigate({ to: worldRoute, params: { worldId: id }, search: inChina ? {} : { collection: 'featured' } })
    } catch { setRandomError(true) }
    finally { choosingRandom.current = false; setRandomBusy(false) }
  }

  return (
    <main className="home-page home-landing" onClickCapture={(event) => {
      const link = (event.target as Element).closest('a')
      if (link && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey
        && link.origin === location.origin && !link.hash) saveHomePosition(HOME_RETURN_KEY, '', link)
    }}>
      <HomeHero worldById={worldById} total={total} resumeWorld={resumeWorld} onRandom={visitRandomWorld}
        randomBusy={!atlasReady || randomBusy} randomError={randomError} />

      <section id="home-new" className="home-section home-new" aria-labelledby="home-new-title">
        <header className="home-section-head">
          <h2 id="home-new-title">{t('home.new')}</h2>
          {shelf.release?.ids.length ? <ReleaseLink {...shelf.release} /> :
            <a className="home-section-more" href="#home-wall">{t('home.all', { value: total })}<ArrowDown aria-hidden="true" /></a>}
        </header>
        <NewArrivals ids={shelf.newIds} strip={shelf.newStrip} worldById={worldById} visited={visitedSet} />
      </section>

      {shelf.subjects.map((field, index) => (
        <HomeShelf key={field.id} field={field} reverse={index % 2 === 1} worldById={worldById} visited={visitedSet} />
      ))}

      <HomeWall worlds={shelf.worlds} />

      <HomeFilms films={films} />
      <SiteFooter />
    </main>
  )
}
