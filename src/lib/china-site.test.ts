import { createMemoryHistory, createRootRoute, createRoute, createRouter } from '@tanstack/react-router'
import { describe, expect, it, vi } from 'vitest'

import { CHINA_SITE_HOST, CHINA_SITE_ICP, isChinaSite, openPagesAsFiles } from './china-site'

describe('the copy of the site in mainland China', () => {
  it('is told apart from the main site', () => {
    expect(isChinaSite(CHINA_SITE_HOST)).toBe(true)
    for (const host of ['shapeof.world', 'music.shapeof.world', 'localhost', `${CHINA_SITE_HOST}.example.com`]) expect(isChinaSite(host)).toBe(false)
  })
  it('carries a registration number', () => expect(CHINA_SITE_ICP).toMatch(/^.ICP备\d{8,10}号-\d+$/u))
  it('opens another page as a file and stays in the app for a change within the page', async () => {
    const root = createRootRoute()
    const page = createRoute({ getParentRoute: () => root, path: '/$worldId' })
    const router = createRouter({ routeTree: root.addChildren([page]), history: createMemoryHistory({ initialEntries: ['/worlds'] }) })
    const navigate = vi.fn(async () => undefined)
    router.navigate = navigate as typeof router.navigate
    openPagesAsFiles(router, () => '/worlds')

    await router.navigate({ to: '/$worldId', params: { worldId: 'eye' }, search: { from: 'home' } } as never)
    expect(navigate).toHaveBeenLastCalledWith(expect.objectContaining({ reloadDocument: true }))

    await router.navigate({ to: '/$worldId', params: { worldId: 'worlds' }, search: { q: 'moon' } } as never)
    expect(navigate).toHaveBeenLastCalledWith(expect.not.objectContaining({ reloadDocument: true }))
  })
})
