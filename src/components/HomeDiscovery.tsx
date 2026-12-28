import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { ArrowRight, Shuffle } from '@phosphor-icons/react'

import { HomeFilms } from '~/components/HomeFilms'
import { HomeHero } from '~/components/HomeHero'
import { HomePicks } from '~/components/HomePicks'
import { SiteFooter } from '~/components/SiteFooter'
import type { FilmCatalogItem } from '~/data/films'
import type { HomeRelease } from '~/data/home-release'
import { worldArtifactManifest, type HomeShelfArtifact } from '~/data/world-artifacts'
import { useI18n } from '~/i18n'
import { useLocalizedRouteSeo } from '~/i18n/seo'
import { trackEvent } from '~/lib/analytics'
import { useChinaSite } from '~/lib/china-site'
import { loadExplorationIds, selectUnvisitedId } from '~/lib/exploration'
import { homeRandomIds } from '~/lib/home-featured'
import { restoreHomePosition, saveHomePosition } from '~/lib/home-hero'
import { useResumeWorld } from '~/lib/use-resume-world'
import { parseWorldPath, worldRoute } from '~/lib/world-urls'
import { useAtlas } from '~/state/atlas'

import './HomeDiscovery.css'

const RETURN_POSITION_KEY = 'oneworld.home.return.v1'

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
  const { t, locale } = useI18n()
  useLocalizedRouteSeo('home')
  const navigate = useNavigate()
  const inChina = useChinaSite()
  const worldById = useMemo(() => new Map(shelf.worlds.map((world) => [world.id, world])), [shelf.worlds])
  const { total } = worldArtifactManifest

  const { ready: atlasReady, visited, lastVisitedWorldId } = useAtlas()
  const visitedSet = useMemo(() => new Set(atlasReady ? visited : []), [atlasReady, visited])
  const [publicIds, setPublicIds] = useState<readonly string[]>()
  const choosingRandom = useRef(false)
  const [randomBusy, setRandomBusy] = useState(false)
  const [randomError, setRandomError] = useState(false)
  const lastId = atlasReady ? lastVisitedWorldId ?? visited.at(-1) : undefined
  const resumeWorld = useResumeWorld(lastId, publicIds, worldById)

  // Only returning visitors need the full list of public ids up front.
  useEffect(() => {
    if (!lastId) return
    let cancelled = false
    void loadExplorationIds().then((ids) => { if (!cancelled) setPublicIds(ids) }).catch(() => undefined)
    return () => { cancelled = true }
  }, [lastId])

  // Old links pointed at the list on this page; it has its own page now.
  useEffect(() => {
    const followOldLink = () => {
      if (window.location.hash === '#home-worlds') void navigate({ to: '/worlds', replace: true })
    }
    followOldLink()
    window.addEventListener('hashchange', followOldLink)
    return () => window.removeEventListener('hashchange', followOldLink)
  }, [navigate])

  useEffect(() => restoreHomePosition(RETURN_POSITION_KEY), [])

  const visitRandomWorld = async () => {
    if (choosingRandom.current || !atlasReady) return
    choosingRandom.current = true
    setRandomBusy(true)
    setRandomError(false)
    try {
      // A flaky connection may still have the server-rendered list of public picks.
      const ids = await loadExplorationIds().catch(() => [...worldById.keys()])
      const candidates = homeRandomIds(ids, shelf.release?.ids)
      const id = selectUnvisitedId(candidates, visited, candidates.length > 1 ? lastId : undefined)
      if (!id) return setRandomError(true)
      trackEvent({ event: 'random_world_click', value: id })
      saveHomePosition(RETURN_POSITION_KEY)
      // The mirror has only the standard world file, without a collection toolbar.
      await navigate({ to: worldRoute, params: { worldId: id }, search: inChina ? {} : { collection: 'featured' } })
    } catch { setRandomError(true) }
    finally { choosingRandom.current = false; setRandomBusy(false) }
  }

  return (
    <main className="home-page home-landing" onClickCapture={(event) => {
      const link = (event.target as Element).closest('a')
      if (link && !event.metaKey && !event.ctrlKey && !event.shiftKey
        && (parseWorldPath(link.pathname) || link.closest('.home-subjects, .home-release'))) {
        saveHomePosition(RETURN_POSITION_KEY)
      }
    }}>
      <HomeHero worldById={worldById} total={total} resumeWorld={resumeWorld} />

      <div className="home-intro">
        <h2>{t('home.intro', { value: total })}</h2>
        {shelf.release && <ReleaseLink {...shelf.release} />}
      </div>

      <HomePicks worldById={worldById} visited={visitedSet} />

      <section className="home-subjects" aria-labelledby="home-subjects-title">
        <h2 id="home-subjects-title">{t('home.subjects')}</h2>
        <ul>
          {shelf.subjects.map(({ id, title, count }) => (
            <li key={id}><Link to="/worlds" search={{ category: id }}>{title[locale]} <small>{count}</small></Link></li>
          ))}
        </ul>
        <div className="home-subjects-more">
          <Link to="/worlds" className="btn-secondary">{t('home.all', { value: total })}<ArrowRight aria-hidden="true" /></Link>
          <button type="button" className="btn-text home-random" onClick={visitRandomWorld} disabled={!atlasReady || randomBusy}>
            <Shuffle aria-hidden="true" />{t('home.random')}
          </button>
          {randomError && <p role="alert">{t('exploration.loadError')}</p>}
        </div>
      </section>

      <HomeFilms films={films} />
      <SiteFooter />
    </main>
  )
}
