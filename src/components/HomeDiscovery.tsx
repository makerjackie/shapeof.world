import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { ArrowRight } from '@phosphor-icons/react'

import { HomeFilms } from '~/components/HomeFilms'
import { HomeHero } from '~/components/HomeHero'
import { HomeShelf } from '~/components/HomeShelf'
import { SiteFooter } from '~/components/SiteFooter'
import type { FilmCatalogItem } from '~/data/films'
import { homeFields } from '~/data/home-fields'
import { recommendedWorldIds } from '~/data/home-recommended'
import { worldArtifactManifest, type HomeShelfArtifact } from '~/data/world-artifacts'
import { useI18n } from '~/i18n'
import { useLocalizedRouteSeo } from '~/i18n/seo'
import { loadExplorationIds, selectUnvisitedId } from '~/lib/exploration'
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
  const worldById = useMemo(() => new Map(shelf.worlds.map((world) => [world.id, world])), [shelf.worlds])
  const heroWorlds = useMemo(() => HERO_WORLD_IDS.flatMap((id) => {
    const world = worldById.get(id)
    return world ? [world] : []
  }), [worldById])

  const { ready: atlasReady, visited, lastVisitedWorldId } = useAtlas()
  const visitedSet = useMemo(() => new Set(atlasReady ? visited : []), [atlasReady, visited])
  const [publicIds, setPublicIds] = useState<readonly string[]>()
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
    if (window.location.hash === '#home-worlds') void navigate({ to: '/worlds', replace: true })
  }, [navigate])

  useEffect(() => {
    const saved = safeSessionStorage.get(RETURN_POSITION_KEY)
    if (!saved) return
    safeSessionStorage.remove(RETURN_POSITION_KEY)
    const frame = requestAnimationFrame(() => window.scrollTo({ top: Number(saved), behavior: 'instant' }))
    return () => cancelAnimationFrame(frame)
  }, [])

  // Decided after mount: the page is cached, so the server's date may be an hour behind.
  const [recentSince, setRecentSince] = useState<string>()
  useEffect(() => setRecentSince(new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10)), [])
  // The newest few only: a label on every card says nothing.
  const newest = useMemo(() => new Set(homeFields.flatMap((field) => field.worldIds)
    .filter((id) => recentSince && (shelf.addedOn[id] ?? '') >= recentSince)
    .sort((a, b) => shelf.addedOn[b]!.localeCompare(shelf.addedOn[a]!)).slice(0, 6)), [recentSince, shelf.addedOn])
  const isNew = (id: string) => newest.has(id)

  const visitRandomWorld = async () => {
    if (randomBusy || !atlasReady) return
    setRandomBusy(true)
    setRandomError(false)
    try {
      const ids = await loadExplorationIds()
      const candidates = recommendedWorldIds.filter((id) => ids.includes(id))
      const id = selectUnvisitedId(candidates, visited)
      if (id) await navigate({ to: worldRoute, params: { worldId: id }, search: { collection: 'featured' } })
    } catch { setRandomError(true) }
    finally { setRandomBusy(false) }
  }

  return (
    <main className="home-page home-landing" onClickCapture={(event) => {
      const link = (event.target as Element).closest('a')
      if (link && parseWorldPath(link.pathname) && !event.metaKey && !event.ctrlKey && !event.shiftKey) saveHomePosition()
    }}>
      <HomeHero worlds={heroWorlds} total={worldArtifactManifest.total} onRandom={visitRandomWorld}
        randomBusy={randomBusy} resumeWorld={resumeWorld} />
      {randomError && <p role="alert" className="home-exploration-error">{t('exploration.loadError')}</p>}

      {homeFields.map((field) => (
        <HomeShelf key={field.id} field={field} worldById={worldById} isNew={isNew} visited={visitedSet}
          count={worldArtifactManifest.categories.find((item) => item.id === field.categoryId)?.count ?? 0} />
      ))}

      <div className="home-all">
        <Link to="/worlds" className="btn-secondary">{t('home.all', { value: worldArtifactManifest.total })}<ArrowRight aria-hidden="true" /></Link>
      </div>

      <HomeFilms films={films} />
      <SiteFooter />
    </main>
  )
}
