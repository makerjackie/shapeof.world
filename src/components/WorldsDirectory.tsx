import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import { ArrowDown, ArrowRight, MagnifyingGlass, X } from '@phosphor-icons/react'

import { SiteFooter } from '~/components/SiteFooter'
import { SiteHeader } from '~/components/SiteHeader'
import { getWorldFirstSeen } from '~/data/world-order'
import {
  worldArtifactManifest,
  type HomeBootstrapArtifact,
  type WorldCatalogSort,
} from '~/data/world-artifacts'
import { isReleaseCategory, releaseSelection, type ReleaseCategory } from '~/data/home-release'
import { getRootCategory, rootCategories, type CategoryId } from '~/data/content-graph'
import type { WorldSummary } from '~/data/world-summaries'
import { useI18n } from '~/i18n'
import { useLocalizedRouteSeo } from '~/i18n/seo'
import { formatCompactMonthDay } from '~/lib/path-progress'
import { isChinaSite } from '~/lib/china-site'
import { loadExplorationIds } from '~/lib/exploration'
import { safeLocalStorage, safeSessionStorage } from '~/lib/storage'
import { parseWorldPath } from '~/lib/world-urls'
import { normalizeWorldSearch, searchWorlds } from '~/lib/world-search'
import { searchFilms, useSearchableFilms } from '~/lib/film-search'
import { useWorldSearchIndex } from '~/lib/world-search-index'
import { useWorldCatalog } from '~/lib/use-world-catalog'
import { useScrollReveal } from '~/lib/useScrollReveal'
import { useAtlas } from '~/state/atlas'
import { FilmCatalogCard } from '~/components/FilmCard'
import { SearchTries, SearchWish } from '~/components/SearchHelp'
import { WorldCard } from '~/components/WorldCard'
import { trackEvent } from '~/lib/analytics'

import './HomeDiscovery.css'

const rootCategoryById = new Map(rootCategories.map((category) => [category.id, category]))
const CATEGORY_FILTER_KEY = 'oneworld.home.category.v1'
const VIEW_FILTER_KEY = 'oneworld.home.viewed.v1'
const SORT_KEY = 'oneworld.home.sort.v1'
const RETURN_POSITION_KEY = 'oneworld.worlds.return.v1'

function rootCategoryId(world: Pick<WorldSummary, 'primaryCategoryId'>): CategoryId {
  return getRootCategory(world.primaryCategoryId).id
}

type HomeSortOrder = WorldCatalogSort

function readSavedCategory(): CategoryId | 'all' {
  const saved = safeLocalStorage.get(CATEGORY_FILTER_KEY)
  if (saved === 'all') return 'all'
  return rootCategories.some((item) => item.id === saved) ? (saved as CategoryId) : 'all'
}

function HomeWorldCard({
  world,
  position = 0,
  viewed = false,
  searched = false,
  releasedOn,
  launch,
  missingThumbnail,
}: {
  world: WorldSummary
  position?: number
  viewed?: boolean
  searched?: boolean
  releasedOn?: string
  launch?: boolean
  missingThumbnail?: boolean
}) {
  const { t, worldText, categoryText } = useI18n()
  const worldCategory = rootCategoryById.get(rootCategoryId(world))

  return (
    <WorldCard
      world={world}
      viewed={viewed}
      image={missingThumbnail ? null : undefined}
      delay={(position % 9) * 45}
      label={releasedOn ? (
        <time className="home-recent-date" dateTime={releasedOn}>
          {t((launch ?? (releasedOn === getWorldFirstSeen(world.id))) ? 'home.fresh.added' : 'home.fresh.updated')} · {formatCompactMonthDay(releasedOn)}
        </time>
      ) : worldCategory ? categoryText(worldCategory, 'title') : worldText(world, 'topicLabel')}
      onClick={() => { if (searched) trackEvent({ event: 'search_result_click', worldId: world.id, value: 'home' }) }}
    />
  )
}

/** Every public world, with search, categories and sorting. The home page only shows a selection. */
export function WorldsDirectory({ bootstrap }: { bootstrap: HomeBootstrapArtifact }) {
  const { locale, t, categoryText } = useI18n()
  useLocalizedRouteSeo('worlds')
  const navigate = useNavigate()
  const bootstrapWorldById = useMemo(
    () => new Map([...bootstrap.worlds, ...(bootstrap.releaseExtras ?? [])].map((world) => [world.id, world])),
    [bootstrap.worlds, bootstrap.releaseExtras],
  )
  const initialPage = useMemo(() => bootstrap.initialPageIds
    .map((id) => bootstrapWorldById.get(id))
    .filter((world): world is WorldSummary => Boolean(world)),
  [bootstrap.initialPageIds, bootstrapWorldById])

  const [preferencesReady, setPreferencesReady] = useState(false)
  const requested = useSearch({ from: '/worlds' })
  // The static mirror saves one unfiltered HTML file per language. On that host
  // match its first paint before applying the query. The main site renders it on the server.
  const openingStaticFile = !preferencesReady && typeof window !== 'undefined' && isChinaSite(window.location.hostname)
  const homeSearch: typeof requested = openingStaticFile ? {} : requested
  const release = bootstrap.release
  // The existing route accepts a lowercase category slug. A shared release is a
  // temporary view, independent of preferences and of the first 48 catalogue cards.
  const releaseView = release?.ids.length ? releaseSelection(homeSearch.category, release) : undefined
  const releaseIds = releaseView?.ids
  const inRelease = Boolean(releaseIds)
  const releaseSet = useMemo(() => new Set(releaseIds), [releaseIds])
  const newestRank = useMemo(() => new Map(bootstrap.freshWorldIds.map((id, index) => [id, index])), [bootstrap.freshWorldIds])
  const { ready: atlasReady, visited } = useAtlas()
  const [publicIds, setPublicIds] = useState<readonly string[]>()
  const visitedSet = useMemo(() => new Set(visited), [visited])
  const scope = releaseIds ?? publicIds
  const exploredCount = atlasReady && scope ? scope.filter((id) => visitedSet.has(id)).length : 0
  const progressReady = atlasReady && Boolean(scope)
  const totalWorlds = scope?.length ?? worldArtifactManifest.total
  useEffect(() => {
    if (!atlasReady || releaseIds) return
    let cancelled = false
    void loadExplorationIds().then((ids) => { if (!cancelled) setPublicIds(ids) }).catch(() => undefined)
    return () => { cancelled = true }
  }, [atlasReady, releaseIds])

  const urlQuery = homeSearch.q ?? ''
  const [savedCategory, setCategoryState] = useState<CategoryId | 'all'>('all')
  const [sortOrder, setSortOrder] = useState<HomeSortOrder>('recommended')
  const [savedView, setViewFilterState] = useState<'all' | 'unviewed' | 'viewed'>('all')
  const [resultLimit, setResultLimit] = useState(worldArtifactManifest.pageSize)

  useEffect(() => {
    setCategoryState(readSavedCategory())
    const view = safeLocalStorage.get(VIEW_FILTER_KEY)
    if (view === 'viewed' || view === 'unviewed') setViewFilterState(view)
    const savedSort = safeLocalStorage.get(SORT_KEY)
    if (savedSort === 'newest' || savedSort === 'catalogue') setSortOrder(savedSort)
    const savedLimit = Number(safeSessionStorage.get('oneworld.home.limit.v1'))
    if (savedLimit > 0) setResultLimit(savedLimit)
    setPreferencesReady(true)
  }, [])

  const category = rootCategories.find((item) => item.id === homeSearch.category)?.id
    ?? (homeSearch.category || urlQuery ? 'all' : savedCategory)
  const viewFilter = homeSearch.viewed ?? (isReleaseCategory(homeSearch.category) || urlQuery ? 'all' : savedView)

  const controlsRef = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLDivElement>(null)
  const transferFocus = useRef(false)
  // A sticky filter can be activated hundreds of cards down. Move to the first
  // result on a deliberate change, without moving the page on browser Back.
  const showStart = () => {
    const search = searchRef.current
    if (search && search.getBoundingClientRect().top < 0) {
      search.scrollIntoView({ block: 'start', behavior: 'instant' })
    }
  }
  useEffect(() => {
    if (!transferFocus.current) return
    transferFocus.current = false
    controlsRef.current?.querySelector<HTMLButtonElement>('button[aria-pressed=true]')?.focus({ preventScroll: true })
  }, [inRelease])

  const [query, setQuery] = useState(urlQuery)
  const queryRef = useRef(query)
  queryRef.current = query
  const isComposingRef = useRef(false)
  const changeScope = () => {
    // Cancel a debounced search even if the previous URL did not yet contain q.
    queryRef.current = ''
    setQuery('')
    transferFocus.current = true
    showStart()
  }
  const syncSearchQuery = useCallback((value: string) => {
    const normalized = value.trim()
    if (normalized === urlQuery.trim()) return
    navigate({
      to: '/worlds',
      search: (prev) => ({
        ...prev, q: normalized || undefined,
        category: prev.category ?? (category !== 'all' ? category : undefined),
        viewed: prev.viewed ?? (viewFilter !== 'all' ? viewFilter : undefined),
      }),
      replace: true,
      resetScroll: false,
    })
  }, [navigate, urlQuery, category, viewFilter])
  useEffect(() => {
    if (isComposingRef.current || queryRef.current.trim() === urlQuery.trim()) return
    // The search box in the header sent a new search to this page.
    setQuery(urlQuery)
  }, [urlQuery, inRelease])
  useEffect(() => {
    if (isComposingRef.current) return
    const normalized = query.trim()
    if (normalized === urlQuery.trim()) return
    const timer = window.setTimeout(() => {
      if (isComposingRef.current || queryRef.current !== query) return
      syncSearchQuery(query)
    }, 160)
    return () => window.clearTimeout(timer)
  }, [query, syncSearchQuery, urlQuery])

  const setViewFilter = (next: 'all' | 'unviewed' | 'viewed') => {
    if (!releaseIds) {
      setViewFilterState(next)
      safeLocalStorage.set(VIEW_FILTER_KEY, next)
    }
    setResultLimit(worldArtifactManifest.pageSize)
    void navigate({ to: '/worlds', search: (prev) => ({ ...prev, viewed: next }), replace: true, resetScroll: false })
  }
  const changeSort = (next: HomeSortOrder) => {
    setSortOrder(next)
    safeLocalStorage.set(SORT_KEY, next)
  }
  const setCategory = (next: CategoryId | 'all') => {
    showStart()
    setCategoryState(next)
    safeLocalStorage.set(CATEGORY_FILTER_KEY, next)
    void navigate({
      to: '/worlds', search: (prev) => ({ ...prev, category: next }),
      replace: true, resetScroll: false,
    })
  }
  const setRelease = (next: ReleaseCategory) => {
    if (inRelease) showStart()
    else changeScope()
    void navigate({
      to: '/worlds', search: (prev) => ({ ...(releaseIds ? prev : {}), category: next }),
      replace: Boolean(releaseIds), resetScroll: false,
    })
  }
  const normalizedQuery = normalizeWorldSearch(query)
  const activeCategory = category
  const catalogKey = releaseView?.category ?? `${activeCategory}\u0000${sortOrder}`
  const catalogTotal = activeCategory === 'all'
    ? worldArtifactManifest.total
    : worldArtifactManifest.categories.find((item) => item.id === activeCategory)?.count ?? 0

  const catalog = useWorldCatalog({
    category: activeCategory, sort: sortOrder, initialPage,
    enabled: !releaseIds && !normalizedQuery && viewFilter === 'all', total: catalogTotal,
  })
  const useIndexedResults = Boolean(normalizedQuery) || (!releaseIds && viewFilter !== 'all')
  const searchIndex = useWorldSearchIndex(locale, useIndexedResults)
  const films = useSearchableFilms(locale, Boolean(normalizedQuery) && !releaseIds)
  const matchingFilms = useMemo(() => normalizedQuery && !releaseIds ? searchFilms(films, normalizedQuery) : [], [films, normalizedQuery, releaseIds])
  const found = useMemo(() => {
    const documents = (searchIndex.documents ?? []).filter(({ world }) =>
      (!releaseIds || releaseSet.has(world.id)) &&
      (activeCategory === 'all' || [world.primaryCategoryId, ...(world.additionalCategoryIds ?? [])]
        .some((id) => getRootCategory(id).id === activeCategory)) &&
      (viewFilter === 'all' || visitedSet.has(world.id) === (viewFilter === 'viewed')))
    return normalizedQuery ? searchWorlds(documents, normalizedQuery) : { items: documents, near: false }
  }, [activeCategory, normalizedQuery, releaseIds, releaseSet, searchIndex.documents, viewFilter, visitedSet])
  const nearWorlds = found.near ? found.items.map(({ world }) => world) : []
  const matchingWorlds = useMemo(() => {
    if (releaseIds && !normalizedQuery) {
      return releaseIds.flatMap((id) => {
        const world = bootstrapWorldById.get(id)
        return world && (viewFilter === 'all' || visitedSet.has(id) === (viewFilter === 'viewed')) ? [world] : []
      })
    }
    if (!useIndexedResults) return catalog.worlds
    // The index is emitted in the same recommended order as the paginated list.
    // Searching it preserves relevance. Don't calculate a second ranking on the client.
    const worlds = (found.near ? [] : found.items).map(({ world }) => world)
    if (releaseIds || sortOrder === 'recommended') return worlds
    return worlds.sort((a, b) => sortOrder === 'newest'
      ? (newestRank.get(a.id) ?? Infinity) - (newestRank.get(b.id) ?? Infinity)
      : Number(a.index) - Number(b.index))
  }, [bootstrapWorldById, catalog.worlds, found, newestRank, normalizedQuery, releaseIds, sortOrder, useIndexedResults, viewFilter, visitedSet])
  const indexedLimit = matchingWorlds.length - resultLimit <= worldArtifactManifest.tailAbsorb ? matchingWorlds.length : resultLimit
  const visibleWorlds = useIndexedResults && !releaseIds ? matchingWorlds.slice(0, indexedLimit) : matchingWorlds
  const matchingTotal = useIndexedResults || releaseIds ? matchingWorlds.length : catalogTotal
  const cardDate = (id: string) => {
    if (release?.ids.includes(id)) return release.date
    const date = bootstrap.releaseDates?.[id]
    if (!date || sortOrder === 'newest') return date
    // A release day is shared by static HTML and the client even across midnight.
    const age = release?.date ? Date.parse(release.date) - Date.parse(date) : -1
    return age >= 0 && age < 30 * 86_400_000 ? date : undefined
  }
  const isLaunch = (id: string) => release?.ids.includes(id) ? release.newIds.includes(id) : undefined
  const hasMoreWorlds = visibleWorlds.length < matchingTotal
  const showResults = !releaseIds || Boolean(normalizedQuery) || viewFilter !== 'all'
  const worldWindowKey = `${catalogKey}\u0000${normalizedQuery}\u0000${viewFilter}`
  const directoryLoading = useIndexedResults ? searchIndex.loading : catalog.loading
  const directoryError = useIndexedResults ? searchIndex.error : catalog.error
  const directoryLoadingText = t('home.collection.loading')
  const directoryErrorText = t('home.collection.unavailable')
  const retryDirectory = useIndexedResults ? searchIndex.retry : catalog.retry
  const revealMoreWorlds = useCallback(() => {
    if (useIndexedResults) setResultLimit((limit) => {
      const next = limit + worldArtifactManifest.pageSize
      safeSessionStorage.set('oneworld.home.limit.v1', String(next))
      return next
    })
    else catalog.loadMore()
  }, [catalog.loadMore, useIndexedResults])

  useEffect(() => {
    if (!preferencesReady || directoryLoading || directoryError) return
    const saved = safeSessionStorage.get(RETURN_POSITION_KEY)
    if (!saved) return
    const frame = requestAnimationFrame(() => {
      if (safeSessionStorage.get(RETURN_POSITION_KEY + '.view') === worldWindowKey) {
        window.scrollTo({ top: Number(saved), behavior: 'instant' })
      }
      safeSessionStorage.remove(RETURN_POSITION_KEY)
      safeSessionStorage.remove(RETURN_POSITION_KEY + '.view')
    })
    return () => cancelAnimationFrame(frame)
  }, [preferencesReady, directoryLoading, directoryError, visibleWorlds.length, worldWindowKey])

  const gridRef = useScrollReveal<HTMLDivElement>('.work-card', {
    contentKey: worldWindowKey,
  })
  const filterRef = useRef<HTMLDivElement>(null)
  const loadMoreRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const filter = filterRef.current
    if (!filter) return
    const keepActiveVisible = () => {
      const active = filter.querySelector<HTMLElement>('button.is-active')
      if (!active) return
      const filterRect = filter.getBoundingClientRect()
      const activeRect = active.getBoundingClientRect()
      const fadeWidth = Number.parseFloat(
        window.getComputedStyle(filter).getPropertyValue('--chip-scroller-fade'),
      )
      const edgePadding = (Number.isFinite(fadeWidth) ? fadeWidth : 0) + 4
      let nextLeft = filter.scrollLeft
      if (activeRect.left < filterRect.left + edgePadding) {
        nextLeft -= filterRect.left + edgePadding - activeRect.left
      } else if (activeRect.right > filterRect.right - edgePadding) {
        nextLeft += activeRect.right - (filterRect.right - edgePadding)
      }
      if (nextLeft !== filter.scrollLeft) {
        filter.scrollTo({ left: nextLeft, behavior: 'auto' })
      }
    }
    keepActiveVisible()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(keepActiveVisible)
    observer.observe(filter)
    return () => observer.disconnect()
  }, [category, locale, releaseIds])

  useEffect(() => {
    const trigger = loadMoreRef.current
    if (!trigger || !hasMoreWorlds || directoryLoading || directoryError || typeof IntersectionObserver === 'undefined') return

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) revealMoreWorlds()
      },
      { rootMargin: '600px 0px', threshold: 0 },
    )
    observer.observe(trigger)
    return () => observer.disconnect()
  }, [directoryError, directoryLoading, hasMoreWorlds, revealMoreWorlds])

  const saveHomePosition = () => {
    safeSessionStorage.set(RETURN_POSITION_KEY, String(window.scrollY))
    safeSessionStorage.set(RETURN_POSITION_KEY + '.view', worldWindowKey)
  }

  return (
    <main className="home-page worlds-page" onClickCapture={(event) => {
      const link = (event.target as Element).closest('a')
      if ((Boolean(link && parseWorldPath(link.pathname)) || link?.pathname.includes('/routes')) && !event.metaKey && !event.ctrlKey && !event.shiftKey) {
        saveHomePosition()
      }
    }}>
      <SiteHeader />
      <section className="home-section" id="home-worlds" aria-labelledby="home-worlds-title">
        <header className="home-section-head">
          <div>
            <h1 id="home-worlds-title" className="page-title" tabIndex={-1}>
              {releaseView ? (locale === 'zh' ? '本期更新' : 'This release') : t('home.collection.title')}
            </h1>
            {releaseView && release && <Link className="directory-release-log" to="/changelog">
              <time dateTime={release.date}>{release.date.replaceAll('-', '.')}</time>
              {locale === 'zh' ? '更新日志' : 'Release notes'}
            </Link>}
          </div>
          {/* Beside the title, so nothing moves when it appears. A first visit has nothing to sort by. */}
          {(exploredCount > 0 || viewFilter !== 'all') && <div className="home-view-filter" role="group" aria-label={t('home.viewStatus')}>
            {(['unviewed', 'viewed'] as const).map((value) => <button key={value} aria-pressed={viewFilter === value} onClick={() => setViewFilter(viewFilter === value ? 'all' : value)}>
              {t(value === 'viewed' ? 'home.viewed' : 'home.unviewed')}
              <span>{progressReady ? value === 'viewed' ? exploredCount : totalWorlds - exploredCount : '—'}</span>
            </button>)}
          </div>}
        </header>
        <div ref={searchRef} className={releaseView ? 'home-discovery-search release-search' : 'home-discovery-search'} role="search">
          <div className="home-search-field">
            <MagnifyingGlass aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onCompositionStart={() => {
                isComposingRef.current = true
              }}
              onCompositionEnd={(event) => {
                isComposingRef.current = false
                const next = event.currentTarget.value
                setQuery(next)
                syncSearchQuery(next)
              }}
              placeholder={t('worlds.search')}
              aria-label={t('worlds.search')}
              autoComplete="off"
            />
            {query && (
              <button type="button" onClick={() => setQuery('')} aria-label={t('worlds.clearSearch')}>
                <X aria-hidden="true" />
              </button>
            )}
          </div>
          <div className={showResults ? 'home-discovery-meta' : 'sr-only'}>
            <span aria-live="polite">{directoryLoading ? directoryLoadingText : directoryError ? directoryErrorText : t('worlds.results', { value: matchingTotal })}</span>
            {!releaseView && <div className="home-sort" role="group" aria-label={t('home.sort.label')}>
              <button
                type="button"
                className={sortOrder === 'recommended' ? 'is-active' : undefined}
                aria-pressed={sortOrder === 'recommended'}
                onClick={() => changeSort('recommended')}
              >
                {t('home.sort.recommended')}
              </button>
              <button
                type="button"
                className={sortOrder === 'newest' ? 'is-active' : undefined}
                aria-pressed={sortOrder === 'newest'}
                onClick={() => changeSort('newest')}
              >
                {t('home.sort.newest')}
              </button>
              <button
                type="button"
                className={sortOrder === 'catalogue' ? 'is-active' : undefined}
                aria-pressed={sortOrder === 'catalogue'}
                onClick={() => changeSort('catalogue')}
              >
                {t('home.sort.catalogue')}
              </button>
            </div>}
          </div>
        </div>
        <div ref={controlsRef} className="home-filter-bar">
          {releaseView && release ? (
            <div className="release-chooser">
              <div className="home-sort release-kinds" role="group" aria-label={locale === 'zh' ? '更新类型' : 'Release type'}>
                {(['release', 'release-new', 'release-updated'] as const).map((slug) => {
                  const option = releaseSelection(slug, release)
                  if (!option || option.category !== slug) return null
                  const active = releaseView.category === slug
                  return <button type="button" key={slug} className={active ? 'is-active' : undefined}
                    aria-pressed={active} onClick={() => setRelease(slug)}>
                    {option.label[locale]} {option.ids.length}
                  </button>
                })}
              </div>
              <Link to="/worlds" search={{ category: 'all', viewed: 'all' }} className="release-all"
                onClick={(event) => {
                  if (!event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) changeScope()
                }}>
                {t('worlds.results', { value: worldArtifactManifest.total })} <ArrowRight aria-hidden="true" />
              </Link>
            </div>
          ) : (
            <div ref={filterRef} className="home-filter chip-scroller" role="group" aria-label={t('home.filter')}>
              <button
                type="button"
                className={activeCategory === 'all' ? 'is-active' : undefined}
                aria-pressed={activeCategory === 'all'}
                onClick={() => setCategory('all')}
              >
                {t('common.all')} <b>{worldArtifactManifest.total}</b>
              </button>
              {release && release.ids.length > 0 && <button type="button" aria-pressed={false}
                onClick={() => setRelease('release')}>
                {locale === 'zh' ? '本期' : 'This release'} <b>{release.ids.length}</b>
              </button>}
              {rootCategories.map((item) => {
                const count = worldArtifactManifest.categories.find((entry) => entry.id === item.id)?.count ?? 0
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={activeCategory === item.id ? 'is-active' : undefined}
                    aria-pressed={activeCategory === item.id}
                    onClick={() => setCategory(item.id)}
                  >
                    {categoryText(item, 'title')} <b>{count}</b>
                  </button>
                )
              })}
            </div>
          )}
        </div>
        {matchingWorlds.length > 0 ? (
          <div className={releaseView ? 'home-collection-layout release-grid' : 'home-collection-layout'}>
            {/* Keep this class stable. The reveal controller attaches its own class to the grid. */}
            <div className="work-card-grid" ref={gridRef}>
              {visibleWorlds.map((world, position) => (
                <HomeWorldCard key={world.id} world={world} position={position} viewed={visitedSet.has(world.id)} releasedOn={cardDate(world.id)} launch={isLaunch(world.id)}
                  missingThumbnail={bootstrap.missingThumbnails?.includes(world.id)} searched={Boolean(normalizedQuery)} />
              ))}
            </div>
          </div>
        ) : directoryLoading ? (
          <div className="home-search-empty" role="status" aria-busy="true">
            <p>{directoryLoadingText}</p>
          </div>
        ) : directoryError ? (
          <div className="home-search-empty" role="status">
            <p>{directoryErrorText}</p>
            <button type="button" onClick={retryDirectory}>{t('system.retry')}</button>
          </div>
        ) : (
          <div className="home-search-empty">
            {found.near ? <>
              <p>{t('search.none', { value: query.trim() })}</p>
              <SearchTries onPick={setQuery} />
              <SearchWish query={query} />
            </> : <>
              <p>{t('worlds.empty')}</p>
              <button type="button" className="btn-secondary" onClick={() => {
                setQuery('')
                if (!releaseIds) {
                  setCategoryState('all')
                  setViewFilterState('all')
                  safeLocalStorage.set(CATEGORY_FILTER_KEY, 'all')
                  safeLocalStorage.set(VIEW_FILTER_KEY, 'all')
                }
                void navigate({ to: '/worlds', search: { category: releaseIds ? 'release' : 'all' }, replace: true, resetScroll: false })
              }}>
                {t('worlds.resetFilters')}
              </button>
            </>}
          </div>
        )}
        {nearWorlds.length > 0 && !directoryLoading && (
          <section className="search-more" aria-labelledby="search-near-title">
            <h2 id="search-near-title" className="section-title">{t('search.near')}</h2>
            <div className="work-card-grid">
              {nearWorlds.map((world) => <HomeWorldCard key={world.id} world={world} viewed={visitedSet.has(world.id)} releasedOn={cardDate(world.id)} launch={isLaunch(world.id)}
                missingThumbnail={bootstrap.missingThumbnails?.includes(world.id)} searched />)}
            </div>
          </section>
        )}
        {matchingFilms.length > 0 && (
          <section className="search-more" aria-labelledby="search-films-title">
            <h2 id="search-films-title" className="section-title">{t('nav.films')}</h2>
            <div className="film-grid">{matchingFilms.map((item) => <FilmCatalogCard key={item.id} item={item} />)}</div>
          </section>
        )}
        {matchingWorlds.length > 0 && (
          <div
            ref={loadMoreRef}
            className={hasMoreWorlds ? 'home-collection-progress has-more' : 'home-collection-progress'}
            aria-label={t('home.collection.progress', {
              current: visibleWorlds.length,
              total: matchingTotal,
            })}
          >
            <span aria-live="polite">
              {t('home.collection.progress', {
                current: visibleWorlds.length,
                total: matchingTotal,
              })}
            </span>
            {hasMoreWorlds && (
              <button type="button" className="btn-secondary home-collection-more-btn" onClick={directoryError ? retryDirectory : revealMoreWorlds} disabled={directoryLoading}>
                {directoryLoading ? directoryLoadingText : directoryError ? t('system.retry') : t('home.collection.more', {
                  value: Math.min(worldArtifactManifest.pageSize, matchingTotal - visibleWorlds.length),
                })}
                <ArrowDown aria-hidden="true" />
              </button>
            )}
          </div>
        )}
      </section>

      <SiteFooter />
    </main>
  )
}
