import { createFileRoute, notFound } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { HomeDiscovery } from '~/components/HomeDiscovery'
import { HOME_FILM_LIMIT } from '~/data/films'
import type { Locale } from '~/i18n'
import { HERO_TALL_MEDIA, HERO_WIDE_MEDIA, HERO_WORLD_IDS, heroPoster } from '~/lib/home-hero'
import { languageDiscoveryLinks, localeFromRouteMatches } from '~/i18n/seo'
import { homeStructuredData, jsonLdScript } from '~/lib/structured-data'

const getHomeBootstrap = createServerFn({ method: 'GET' }).handler(async () => {
  const { loadHomeBootstrap } = await import('~/data/world-artifacts.server')
  return loadHomeBootstrap()
})

const getHomeFilms = createServerFn({ method: 'GET' }).validator((locale: Locale) => locale).handler(async ({ data }) => {
  const { loadFilmCatalog } = await import('~/data/films.server')
  return loadFilmCatalog(data).slice(0, HOME_FILM_LIMIT)
})

export const Route = createFileRoute('/')({
  validateSearch: (search: Record<string, unknown>): { issue?: string; q?: string; viewed?: 'all' | 'unviewed' | 'viewed' } => ({
    ...(['all', 'unviewed', 'viewed'].includes(String(search.viewed)) ? { viewed: search.viewed as 'all' | 'unviewed' | 'viewed' } : {}),
    ...(typeof search.issue === 'string' ? { issue: search.issue } : {}),
    ...(typeof search.q === 'string' && search.q.trim() ? { q: search.q } : {}),
  }),
  loader: async ({ context }) => {
    const [bootstrap, films] = await Promise.all([getHomeBootstrap(), getHomeFilms({ data: context.locale })])
    if (!bootstrap) throw notFound()
    return { bootstrap, films, locale: context.locale }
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
  const { bootstrap, films } = Route.useLoaderData()
  return <HomeDiscovery bootstrap={bootstrap} films={films} />
}
