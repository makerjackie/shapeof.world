import { createRouter } from '@tanstack/react-router'
import { routeTree } from './routeTree.gen'
import { DefaultCatchBoundary } from './components/DefaultCatchBoundary'
import { NotFound } from './components/NotFound'
import { deLocalizeUrl, localizeUrl } from './paraglide/runtime'
import { installChunkLoadRecovery } from './lib/chunk-load-recovery'
import { isChinaSite, openPagesAsFiles } from './lib/china-site'

export function getRouter() {
  installChunkLoadRecovery()
  const inChina = typeof window !== 'undefined' && isChinaSite(window.location.hostname)
  const router = createRouter({
    routeTree,
    defaultPreload: inChina ? false : 'intent',
    ...(inChina ? { defaultStaleTime: Infinity } : {}),
    defaultErrorComponent: DefaultCatchBoundary,
    defaultNotFoundComponent: () => <NotFound />,
    scrollRestoration: true,
    rewrite: {
      input: ({ url }) => deLocalizeUrl(url),
      output: ({ url }) => localizeUrl(url),
    },
  })

  if (inChina) openPagesAsFiles(router, () => window.location.pathname)
  return router
}
