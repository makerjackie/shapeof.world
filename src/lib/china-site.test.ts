import { createMemoryHistory, createRootRoute, createRoute, createRouter } from '@tanstack/react-router'
import { describe, expect, it, vi } from 'vitest'

import { chinaFiles, chinaHeadScript, chinaLanguageCookie } from '../../scripts/lib/china-pages.mjs'
import { CHINA_SITE_HOST, CHINA_SITE_ICP, isChinaSite, openPagesAsFiles } from './china-site'
import { localeCookieName } from './locale'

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

describe('pages saved for the copy', () => {
  it('keeps every address shared before December 2026, plain in Chinese and /en in English', () => {
    expect(chinaFiles('/zh')).toEqual(['index', 'zh'])
    expect(chinaFiles('/zh/films/house')).toEqual(['films/house', 'zh/films/house'])
    expect(chinaFiles('/')).toEqual(['en'])
    expect(chinaFiles('/films/house')).toEqual(['en/films/house'])
    expect(chinaLanguageCookie).toBe(localeCookieName)
  })

  /** Opens an address of the copy the way a browser does, and says what ends up on screen. */
  function open(address: string, { cookie = '', tab = new Map<string, string>() } = {}) {
    for (let loads = 1; loads < 4; loads++) {
      const url = new URL(address, `https://${CHINA_SITE_HOST}`)
      const language = /^\/en(?:\/|$)/.test(url.pathname) ? 'en' : 'zh'
      let shown = url.pathname + url.search + url.hash, next = ''
      new Function('location', 'history', 'document', 'sessionStorage', chinaHeadScript(language).replace(/<\/?script>/g, ''))(
        { pathname: url.pathname, search: url.search, hash: url.hash, replace: (to: string) => { next = to } },
        { state: null, replaceState: (_state: unknown, _title: string, to: string) => { shown = to } },
        { cookie, documentElement: { style: {} } },
        { getItem: (key: string) => tab.get(key) ?? null, setItem: (key: string, value: string) => tab.set(key, value) },
      )
      if (!next) return { language, shown, loads }
      address = next
    }
    throw new Error('It keeps loading')
  }

  it('opens an old link in Chinese at once, whatever the browser speaks, and shows its /zh address', () => {
    expect(open('/')).toEqual({ language: 'zh', shown: '/zh', loads: 1 })
    expect(open('/rainbow?s=a%20b#top')).toEqual({ language: 'zh', shown: '/zh/rainbow?s=a%20b#top', loads: 1 })
    expect(open('/zh/rainbow')).toEqual({ language: 'zh', shown: '/zh/rainbow', loads: 1 })
    expect(open('/rainbow', { cookie: 'a=1; sow.language=zh', tab: new Map([['sow.language', 'en']]) })).toEqual({ language: 'zh', shown: '/zh/rainbow', loads: 1 })
  })

  it('goes on in English from an English page and after English was picked', () => {
    const tab = new Map<string, string>()
    expect(open('/en/rainbow?s=1', { tab })).toEqual({ language: 'en', shown: '/rainbow?s=1', loads: 1 })
    expect(open('/worlds', { tab })).toEqual({ language: 'en', shown: '/worlds', loads: 2 })
    expect(open('/en')).toEqual({ language: 'en', shown: '/', loads: 1 })
    expect(open('/', { cookie: 'sow.language=en' })).toEqual({ language: 'en', shown: '/', loads: 2 })
  })
})
