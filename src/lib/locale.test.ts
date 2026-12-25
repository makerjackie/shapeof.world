import { describe, expect, it } from 'vitest'

import {
  isChinesePath,
  isPublicPagePath,
  localeCookie,
  localeCookieName,
  localeFromPathname,
  localizePathname,
  preferredLocale,
  publicPathnameFromHref,
  readLocaleCookie,
  readLocaleSearch,
  resolveRequestLocale,
  stripLocalePrefix,
} from './locale'

describe('the language a browser asks for', () => {
  it('is Chinese for any kind of Chinese in first place', () => {
    for (const header of ['zh-CN,zh;q=0.9,en;q=0.8', 'zh-TW,zh;q=0.9,en-US;q=0.8', 'zh-HK', 'zh', 'zh-Hans-CN,en', 'en;q=0.5, zh-CN;q=0.9', 'ZH-cn']) {
      expect(preferredLocale(header), header).toBe('zh')
    }
  })

  it('is English for every other first choice, and for robots that ask for nothing', () => {
    for (const header of ['en-US,en;q=0.9', 'fr-FR, zh-CN;q=0.8, en-US;q=0.6', 'ja,zh-CN;q=0.9', 'en-US,zh-CN;q=0.9', 'zh;q=0, fr-FR;q=1', 'zh;q=unexpected', 'zho', '*', '', null, undefined]) {
      expect(preferredLocale(header), String(header)).toBe('en')
    }
  })

  it('follows the display language of WeChat on a phone set to another language', () => {
    const wechat = (language: string) => `Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 MicroMessenger/8.0.54(0x18003630) NetType/WIFI Language/${language}`
    expect(preferredLocale('en-US,en;q=0.9', wechat('zh_CN'))).toBe('zh')
    expect(preferredLocale('en-US,en;q=0.9', wechat('zh_TW'))).toBe('zh')
    expect(preferredLocale('en-US,en;q=0.9', wechat('en'))).toBe('en')
    expect(preferredLocale('zh-CN,zh-Hans;q=0.9', wechat('en'))).toBe('zh')
    expect(preferredLocale('en-US', 'Mozilla/5.0 Language/zh_CN')).toBe('en')
  })
})

describe('the language a visitor picked', () => {
  it('reads only its own cookie, never the one the site used to write on every page', () => {
    expect(readLocaleCookie(`session=opaque; ${localeCookieName}=en; theme=dark`)).toBe('en')
    expect(readLocaleCookie(localeCookie('zh').split(';')[0])).toBe('zh')
    expect(readLocaleCookie(`${localeCookieName}=fr`)).toBeUndefined()
    expect(readLocaleCookie('oneworld.locale.v1=zh; PARAGLIDE_LOCALE=zh')).toBeUndefined()
    expect(readLocaleCookie(null)).toBeUndefined()
  })

  it('accepts only supported explicit language queries', () => {
    expect(readLocaleSearch('?issue=today&lang=zh')).toBe('zh')
    expect(readLocaleSearch('lang=en')).toBe('en')
    expect(readLocaleSearch('?lang=fr')).toBeUndefined()
    expect(readLocaleSearch('')).toBeUndefined()
  })
})

describe('public language URLs', () => {
  it('keeps English on the plain address and Chinese under /zh', () => {
    expect(isChinesePath('/zh')).toBe(true)
    expect(isChinesePath('/zh/solar-system')).toBe(true)
    expect(isChinesePath('/zhuangzi')).toBe(false)
    expect(localeFromPathname('/solar-system')).toBe('en')
    expect(localeFromPathname('/zh/solar-system')).toBe('zh')
    expect(localizePathname('/solar-system', 'zh')).toBe('/zh/solar-system')
    expect(localizePathname('/', 'zh')).toBe('/zh')
    expect(localizePathname('/zh/about', 'en')).toBe('/about')
    expect(localizePathname('/zh', 'en')).toBe('/')
  })

  it('also reads the prefix English had before', () => {
    expect(stripLocalePrefix('/en/explore/solar-system')).toBe('/explore/solar-system')
    expect(stripLocalePrefix('/en')).toBe('/')
    expect(stripLocalePrefix('/energy')).toBe('/energy')
    expect(localizePathname('/en/about', 'zh')).toBe('/zh/about')
  })

  it('takes the language of a page from its address alone', () => {
    expect(resolveRequestLocale({ requestPathname: '/moon-voyage', cookie: 'zh' })).toEqual({ locale: 'en' })
    expect(resolveRequestLocale({ requestPathname: '/zh/moon-voyage', cookie: 'en' })).toEqual({ locale: 'zh' })
    expect(resolveRequestLocale({ requestPathname: '/' })).toEqual({ locale: 'en' })
  })

  it('honors explicit share language over the path and saved preference', () => {
    for (const requestPathname of ['/explore/photon', '/zh/explore/photon', '/en/explore/photon']) {
      for (const locale of ['zh', 'en'] as const) {
        expect(resolveRequestLocale({
          requestPathname,
          search: `?lang=${locale}&ghost=0`,
          hash: '#light-clock',
          cookie: locale === 'zh' ? 'en' : 'zh',
        })).toEqual({
          locale,
          redirectTo: `${locale === 'zh' ? '/zh' : ''}/explore/photon?ghost=0#light-clock`,
        })
      }
    }
    expect(resolveRequestLocale({ requestPathname: '/', search: '?lang=zh', cookie: 'en' }))
      .toEqual({ locale: 'zh', redirectTo: '/zh' })
    expect(resolveRequestLocale({ requestPathname: '/zh/about', search: '?lang=invalid', cookie: 'en' }))
      .toEqual({ locale: 'zh' })
  })

  it('uses the cookie when the request URL is not a public page', () => {
    expect(isPublicPagePath('/_serverFn/getInitialLocale')).toBe(false)
    expect(resolveRequestLocale({ requestPathname: '/_serverFn/getInitialLocale', cookie: 'zh' })).toEqual({ locale: 'zh' })
    expect(resolveRequestLocale({ requestPathname: '/_serverFn/getInitialLocale' })).toEqual({ locale: 'en' })
    expect(resolveRequestLocale({
      publicPathname: publicPathnameFromHref('/zh/moon-voyage'),
      requestPathname: '/_serverFn/getInitialLocale',
      cookie: 'en',
    })).toEqual({ locale: 'zh' })
  })

  it('reads Chinese from the public URL, not the delocalized router path', () => {
    expect(publicPathnameFromHref('/zh/explore/moon-voyage')).toBe('/zh/explore/moon-voyage')
    expect(publicPathnameFromHref('https://shapeof.world/zh/about?q=1#top')).toBe('/zh/about')
  })
})
