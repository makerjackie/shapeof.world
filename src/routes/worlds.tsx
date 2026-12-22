import { createFileRoute, notFound } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'

import { WorldsDirectory } from '~/components/WorldsDirectory'
import { languageDiscoveryLinks, localeFromRouteMatches, getLocalizedSeo } from '~/i18n/seo'
import { localizedPublicUrl } from '~/lib/share-url'
import { seo } from '~/utils/seo'

const getDirectory = createServerFn({ method: 'GET' }).handler(async () => {
  const { loadHomeBootstrap } = await import('~/data/world-artifacts.server')
  const home = await loadHomeBootstrap()
  if (!home) return undefined
  const first = new Set(home.initialPageIds)
  return { ...home, worlds: home.worlds.filter((world) => first.has(world.id)) }
})

type DirectorySearch = { q?: string; category?: string; viewed?: 'all' | 'unviewed' | 'viewed' }

export const Route = createFileRoute('/worlds')({
  validateSearch: (search: Record<string, unknown>): DirectorySearch => ({
    ...(['all', 'unviewed', 'viewed'].includes(String(search.viewed)) ? { viewed: search.viewed as DirectorySearch['viewed'] } : {}),
    ...(typeof search.category === 'string' && /^[a-z-]+$/.test(search.category) ? { category: search.category } : {}),
    ...(typeof search.q === 'string' && search.q.trim() ? { q: search.q } : {}),
  }),
  loader: async ({ context }) => {
    const bootstrap = await getDirectory()
    if (!bootstrap) throw notFound()
    return { bootstrap, locale: context.locale }
  },
  head: ({ loaderData, matches }) => {
    const locale = loaderData?.locale ?? localeFromRouteMatches(matches)
    const pageUrl = 'https://shapeof.world/worlds'
    return {
      meta: seo({
        ...getLocalizedSeo('worlds', locale),
        image: 'https://shapeof.world/assets/oneworld-og.jpg',
        locale,
        url: localizedPublicUrl(pageUrl, locale),
      }),
      links: languageDiscoveryLinks(pageUrl, locale),
    }
  },
  component: WorldsPage,
})

function WorldsPage() {
  const { bootstrap } = Route.useLoaderData()
  return <WorldsDirectory bootstrap={bootstrap} />
}
