import { createFileRoute, notFound, redirect } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { HomeDiscovery } from '~/components/HomeDiscovery'
import { HOME_FILM_LIMIT } from '~/data/films'
import type { Locale } from '~/i18n'
import { HERO_TALL_MEDIA, HERO_WIDE_MEDIA, HERO_WORLD_IDS, heroPoster } from '~/lib/home-hero'
import { languageDiscoveryLinks, localeFromRouteMatches } from '~/i18n/seo'
import { homeStructuredData, jsonLdScript } from '~/lib/structured-data'

const getHomeShelf = createServerFn({ method: 'GET' }).handler(async () => {
  const { loadHomeShelf } = await import('~/data/world-artifacts.server')
  return loadHomeShelf()
})

const getHomeFilms = createServerFn({ method: 'GET' }).validator((locale: Locale) => locale).handler(async ({ data }) => {
  const { loadFilmCatalog } = await import('~/data/films.server')
  return loadFilmCatalog(data).slice(0, HOME_FILM_LIMIT)
})

export const Route = createFileRoute('/')({
  // Both lists ship with the site. Back can reuse them while visitors
  // explore several worlds, without racing a second pair of requests.
  staleTime: 5 * 60 * 1000,
  validateSearch: (search: Record<string, unknown>): { issue?: string; q?: string; viewed?: 'all' | 'unviewed' | 'viewed' } => ({
    ...(['all', 'unviewed', 'viewed'].includes(String(search.viewed)) ? { viewed: search.viewed as 'all' | 'unviewed' | 'viewed' } : {}),
    ...(typeof search.issue === 'string' ? { issue: search.issue } : {}),
    ...(typeof search.q === 'string' && search.q.trim() ? { q: search.q } : {}),
  }),
  // Searches used to live on this page.
  beforeLoad: ({ search }) => {
    if (search.q || search.viewed) throw redirect({ to: '/worlds', search: { q: search.q, viewed: search.viewed }, statusCode: 301 })
  },
  loader: async ({ context }) => {
    const [shelf, films] = await Promise.all([getHomeShelf(), getHomeFilms({ data: context.locale })])
    if (!shelf) throw notFound()
    return { shelf, films, locale: context.locale }
  },
  head: ({ loaderData, matches }) => {
    const locale = loaderData?.locale ?? localeFromRouteMatches(matches)
    return {
      links: [
        ...languageDiscoveryLinks('https://shapeof.world/', locale),
        // One of the two, never both: the media queries exclude each other.
        { rel: 'preload', as: 'image', href: heroPoster(HERO_WORLD_IDS[0]), media: HERO_WIDE_MEDIA, fetchPriority: 'high' },
        { rel: 'preload', as: 'image', href: heroPoster(HERO_WORLD_IDS[0], true), media: HERO_TALL_MEDIA, fetchPriority: 'high' },
      ],
      scripts: [jsonLdScript(homeStructuredData(locale))],
    }
  },
  component: Home,
})

function Home() {
  const { shelf, films } = Route.useLoaderData()
  return <HomeDiscovery shelf={shelf} films={films} />
}
