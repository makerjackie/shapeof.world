import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { ArrowRight } from '@phosphor-icons/react'

import { HomeFilms } from '~/components/HomeFilms'
import { HomeHero } from '~/components/HomeHero'
import { HomeShelf } from '~/components/HomeShelf'
import { SiteFooter } from '~/components/SiteFooter'
import type { FilmCatalogItem } from '~/data/films'
import { homeFields } from '~/data/home-fields'
import { worldArtifactManifest, type HomeShelfArtifact } from '~/data/world-artifacts'
import { useI18n } from '~/i18n'
import { useLocalizedRouteSeo } from '~/i18n/seo'
import { trackEvent } from '~/lib/analytics'
import { useChinaSite } from '~/lib/china-site'
import { loadExplorationIds, selectUnvisitedId } from '~/lib/exploration'
import { homeRandomIds } from '~/lib/home-featured'
import { HERO_WORLD_IDS } from '~/lib/home-hero'
import { safeSessionStorage } from '~/lib/storage'
import { useResumeWorld } from '~/lib/use-resume-world'
import { parseWorldPath, worldRoute } from '~/lib/world-urls'
import { useAtlas } from '~/state/atlas'

import './HomeDiscovery.css'

const RETURN_POSITION_KEY = 'oneworld.home.return.v1'
const saveHomePosition = () => safeSessionStorage.set(RETURN_POSITION_KEY, String(window.scrollY))

export function HomeDiscovery({ shelf, films }: { shelf: HomeShelfArtifact; films: FilmCatalogItem[] }) {
  const { t } = useI18n()
  useLocalizedRouteSeo('home')
  const navigate = useNavigate()
  const inChina = useChinaSite()
  const worldById = useMemo(() => new Map(shelf.worlds.map((world) => [world.id, world])), [shelf.worlds])
  const heroWorlds = useMemo(() => HERO_WORLD_IDS.flatMap((id) => {
    const world = worldById.get(id)
    return world ? [world] : []
  }), [worldById])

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

  useEffect(() => {
    const saved = safeSessionStorage.get(RETURN_POSITION_KEY)
    if (!saved) return
    safeSessionStorage.remove(RETURN_POSITION_KEY)
    const frame = requestAnimationFrame(() => window.scrollTo({ top: Number(saved), behavior: 'instant' }))
    return () => cancelAnimationFrame(frame)
  }, [])

  const release = shelf.release
  const fields = useMemo(() => shelf.fields?.flatMap(({ id, worldIds, hasLead }) => {
    const field = homeFields.find((item) => item.id === id)
    return field ? [{ ...field, worldIds, hasLead }] : []
  }) ?? homeFields.map((field) => ({ ...field, hasLead: true })), [shelf.fields])

  const visitRandomWorld = async () => {
    if (choosingRandom.current || !atlasReady) return
    choosingRandom.current = true
    setRandomBusy(true)
    setRandomError(false)
    try {
      // A flaky connection may still have the server-rendered list of public picks.
      const ids = await loadExplorationIds().catch(() => [...worldById.keys()])
      const candidates = homeRandomIds(ids, release?.ids)
      const id = selectUnvisitedId(candidates, visited, candidates.length > 1 ? lastId : undefined)
      if (!id) return setRandomError(true)
      trackEvent({ event: 'random_world_click', value: id })
      // The mirror has only the standard world file, without a collection toolbar.
      await navigate({ to: worldRoute, params: { worldId: id }, search: inChina ? {} : { collection: 'featured' } })
    } catch { setRandomError(true) }
    finally { choosingRandom.current = false; setRandomBusy(false) }
  }

  return (
    <main className="home-page home-landing" onClickCapture={(event) => {
      const link = (event.target as Element).closest('a')
      if (link && parseWorldPath(link.pathname) && !event.metaKey && !event.ctrlKey && !event.shiftKey) saveHomePosition()
    }}>
      <HomeHero worlds={heroWorlds} total={worldArtifactManifest.total} onRandom={visitRandomWorld}
        randomBusy={!atlasReady || randomBusy} resumeWorld={resumeWorld}
        release={release && { newCount: release.newIds.length, updatedCount: release.updatedIds.length }} />
      {randomError && <p role="alert" className="home-exploration-error">{t('exploration.loadError')}</p>}

      {fields.map((field) => (
        <HomeShelf key={field.id} field={field} worldById={worldById} release={release} visited={visitedSet}
          count={worldArtifactManifest.categories.find((item) => item.id === field.categoryId)?.count ?? 0} />
      ))}

      {heroWorlds.length > 0 && <div className="home-all">
        <Link to="/worlds" className="btn-secondary">{t('home.all', { value: worldArtifactManifest.total })}<ArrowRight aria-hidden="true" /></Link>
      </div>}

      <HomeFilms films={films} />
      <SiteFooter />
    </main>
  )
}
