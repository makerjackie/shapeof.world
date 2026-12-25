import { describe, expect, it, vi } from 'vitest'

import { cachedAnonymousHtmlFetch } from '~/lib/anonymous-html-cache'
import { keepPickedLanguage, languageRedirect } from './language'

const browsers = {
  english: 'en-US,en;q=0.9',
  french: 'fr-FR,fr;q=0.9,zh-CN;q=0.5',
  mainland: 'zh-CN,zh;q=0.9,en;q=0.8',
  taiwan: 'zh-TW,zh;q=0.9,en-US;q=0.8',
}

function visit(path: string, language?: string, headers: Record<string, string> = {}, method = 'GET') {
  return new Request(`https://shapeof.world${path}`, { method, headers: { ...(language ? { 'accept-language': language } : {}), ...headers } })
}

/** Where a visitor ends up, and how: "302 /zh/eye", or undefined when the page opens right there. */
function moved(...input: Parameters<typeof visit>) {
  const answer = languageRedirect(visit(...input))
  return answer && `${answer.status} ${answer.headers.get('location')}`
}

describe('who gets which language', () => {
  it('opens old plain links in Chinese for Chinese readers, query kept', () => {
    for (const language of [browsers.mainland, browsers.taiwan, 'zh-HK', 'zh']) {
      expect(moved('/', language)).toBe('302 /zh')
      expect(moved('/black-hole-flyby', language)).toBe('302 /zh/black-hole-flyby')
      expect(moved('/rainbow?utm_source=xhs&utm_campaign=a%20b&s=x_1', language)).toBe('302 /zh/rainbow?utm_source=xhs&utm_campaign=a%20b&s=x_1')
      expect(moved('/films/house', language)).toBe('302 /zh/films/house')
    }
  })

  it('opens old plain links in Chinese inside WeChat, also on a phone set to English', () => {
    const wechat = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/116.0 Mobile Safari/537.36 XWEB/1160117 MMWEBSDK/20240404 MicroMessenger/8.0.49.2600(0x2800315A) WeChat/arm64 Weixin NetType/WIFI Language/zh_CN ABI/arm64'
    expect(moved('/heartbeat', browsers.mainland, { 'user-agent': wechat })).toBe('302 /zh/heartbeat')
    expect(moved('/heartbeat', browsers.english, { 'user-agent': wechat })).toBe('302 /zh/heartbeat')
  })

  it('settles even older addresses in the same step', () => {
    expect(moved('/explore/rainbow?utm_source=wechat', browsers.mainland)).toBe('302 /zh/rainbow?utm_source=wechat')
    expect(moved('/w/living-earth', browsers.mainland)).toBe('302 /zh/global-flight-network')
    expect(moved('/index.html', browsers.mainland)).toBe('302 /zh')
  })

  it('leaves everyone else, and search engines, on the English page', () => {
    for (const language of [browsers.english, browsers.french, 'ja', undefined]) {
      expect(moved('/', language)).toBeUndefined()
      expect(moved('/black-hole-flyby', language)).toBeUndefined()
    }
  })

  it('never moves anyone away from /zh', () => {
    for (const language of Object.values(browsers)) {
      expect(moved('/zh', language)).toBeUndefined()
      expect(moved('/zh/eye', language, { cookie: 'sow.language=en' })).toBeUndefined()
    }
  })

  it('moves /en for good, for every reader', () => {
    for (const language of [...Object.values(browsers), undefined]) {
      expect(moved('/en', language)).toBe('301 /')
      expect(moved('/en/', language)).toBe('301 /')
      expect(moved('/en/worlds?q=moon&category=physics', language)).toBe('301 /worlds?q=moon&category=physics')
      expect(moved('/en/explore/photon', language)).toBe('301 /photon')
    }
    expect(moved('/en//example.com/x', browsers.english)).toBe('301 /example.com/x')
  })

  it('follows a language picked by hand over the browser, and not the old cookie of every page', () => {
    expect(moved('/eye', browsers.mainland, { cookie: 'a=1; sow.language=en' })).toBeUndefined()
    expect(moved('/eye', browsers.english, { cookie: 'sow.language=zh' })).toBe('302 /zh/eye')
    expect(moved('/eye', browsers.english, { cookie: 'oneworld.locale.v1=zh; PARAGLIDE_LOCALE=zh' })).toBeUndefined()
    expect(moved('/eye', browsers.mainland, { cookie: 'oneworld.locale.v1=en' })).toBe('302 /zh/eye')
  })

  it('lets the page settle ?lang= and touches nothing that is not a page', () => {
    expect(moved('/eye?lang=en', browsers.mainland)).toBeUndefined()
    for (const path of ['/api/health', '/_serverFn/abc', '/generated/world-artifacts/home.json', '/missing.js', '/sitemap.xml']) {
      expect(moved(path, browsers.mainland), path).toBeUndefined()
    }
    expect(moved('/eye', browsers.mainland, {}, 'POST')).toBeUndefined()
    expect(moved('/eye', browsers.mainland, {}, 'HEAD')).toBe('302 /zh/eye')
  })
})

describe('one visitor never gets the redirect of another', () => {
  it('keeps the Chinese redirect out of every cache', () => {
    const answer = languageRedirect(visit('/', browsers.mainland))!
    expect(answer.headers.get('cache-control')).toBe('private, no-store')
    expect(answer.headers.get('vary')).toContain('Accept-Language')
  })

  it('stores the English page for the next English visitor while Chinese readers go on to theirs', async () => {
    const store = new Map<string, Response>()
    const cache = {
      match: vi.fn(async (key: Request) => store.get(key.url)?.clone()),
      put: vi.fn(async (key: Request, response: Response) => { store.set(key.url, response) }),
    }
    // The order of src/server.ts.
    const open = async (request: Request) => languageRedirect(request) ?? cachedAnonymousHtmlFetch(request, async () => (
      new Response(`page ${new URL(request.url).pathname}`, { headers: { 'content-type': 'text/html' } })
    ), cache, undefined, 'build')

    for (const language of [browsers.mainland, browsers.english, browsers.mainland, browsers.french, undefined, browsers.taiwan]) {
      const answer = await open(visit('/eye', language))
      if (language === browsers.mainland || language === browsers.taiwan) expect(answer.headers.get('location')).toBe('/zh/eye')
      else expect(await answer.text()).toBe('page /eye')
    }
    expect(await (await open(visit('/zh/eye', browsers.mainland))).text()).toBe('page /zh/eye')
    expect([...store.keys()].map((key) => new URL(key).pathname)).toEqual(['/eye', '/zh/eye'])
  })
})

describe('keeping the choice', () => {
  const page = () => new Response('<html></html>', { headers: { 'content-type': 'text/html' } })

  it('sends a picked language back so that Safari does not drop it after a week', () => {
    const kept = keepPickedLanguage(visit('/eye', browsers.english, { cookie: 'sow.language=zh' }), page())
    expect(kept.headers.get('set-cookie')).toMatch(/^sow\.language=zh; Path=\/; Max-Age=\d{8}; SameSite=Lax$/)
  })

  it('writes nothing for a visitor who never picked one', () => {
    expect(keepPickedLanguage(visit('/eye', browsers.english, { cookie: 'a=1' }), page()).headers.has('set-cookie')).toBe(false)
    expect(keepPickedLanguage(visit('/api/health', browsers.english, { cookie: 'sow.language=zh' }), page()).headers.has('set-cookie')).toBe(false)
  })
})
