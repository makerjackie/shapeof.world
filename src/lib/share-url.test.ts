import { describe, expect, it } from 'vitest'

import {
  attributedShareUrl,
  cardShareUrl,
  languageCanonicalUrl,
  localizedPublicUrl,
  localizedShareUrl,
  publicUrlWithoutLocale,
} from './share-url'

describe('localized public URLs', () => {
  it('gives social crawlers a stable language URL', () => {
    expect(localizedPublicUrl('https://shapeof.world/explore/seasons?issue=today', 'zh'))
      .toBe('https://shapeof.world/zh/seasons?issue=today')
  })

  it('strips an inherited lang, /zh or former /en prefix before restamping the public URL', () => {
    expect(publicUrlWithoutLocale('https://shapeof.world/en?lang=en')).toBe('https://shapeof.world/')
    expect(publicUrlWithoutLocale('https://shapeof.world/zh/about')).toBe('https://shapeof.world/about')
    expect(localizedPublicUrl('https://shapeof.world/about?lang=zh', 'en'))
      .toBe('https://shapeof.world/about')
  })

  it('keeps English on the plain URL and self-canonicalizes Chinese under /zh', () => {
    expect(languageCanonicalUrl('https://shapeof.world/', 'en')).toBe('https://shapeof.world/')
    expect(languageCanonicalUrl('https://shapeof.world/zh/', 'en')).toBe('https://shapeof.world/')
    expect(languageCanonicalUrl('https://shapeof.world/', 'zh')).toBe('https://shapeof.world/zh')
    expect(languageCanonicalUrl('https://shapeof.world/explore/solar-system?issue=today', 'zh'))
      .toBe('https://shapeof.world/zh/solar-system?issue=today')
  })

  it('keeps experience state while removing inherited campaign attribution', () => {
    expect(localizedShareUrl(
      'https://shapeof.world/explore/impact-simulator?diameter=100&utm_source=launch&gclid=opaque#result',
      'en',
    )).toBe('https://shapeof.world/impact-simulator?diameter=100#result')
  })

  it('stamps a share so the next visit is not recorded as direct', () => {
    expect(attributedShareUrl(
      'https://shapeof.world/explore/ferrofluid?utm_source=xhs&s=abc',
      'zh',
      { worldId: 'ferrofluid', content: 'moment' },
    )).toBe('https://shapeof.world/zh/ferrofluid?s=abc&utm_source=share&utm_campaign=ferrofluid&utm_content=moment')
  })

  it('hands out the mainland copy to Chinese readers in mainland China only', () => {
    const share = (address: string, locale: 'zh' | 'en') => new URL(attributedShareUrl(address, locale, { worldId: 'rainbow' })).host
    expect(share('https://shapeof.world/rainbow', 'zh')).toBe('shapeof.world')
    globalThis.__assets = 'https://sow-assets.01mvp.cn'
    try {
      expect(share('https://shapeof.world/rainbow?sun=20', 'zh')).toBe('world.01mvp.cn')
      expect(share('https://shapeof.world/rainbow', 'en')).toBe('shapeof.world')
      expect(share('http://localhost:3000/rainbow', 'zh')).toBe('localhost:3000')
      expect(share('https://world.01mvp.cn/zh/rainbow', 'zh')).toBe('world.01mvp.cn')
      expect(share('https://world.01mvp.cn/rainbow', 'en')).toBe('shapeof.world')
    } finally { delete globalThis.__assets }
  })
})

describe('saved card URLs', () => {
  it('keeps both links on the same screen after the old length cutoff', () => {
    const original = new URL('https://shapeof.world/zh/global-flight-network?issue=today#test')
    const state = 'at:plan,a:JFK,b:ENH,done:0,x:117.11756,y:-6.9739,z:0.80969,map:1,tag:a%2Cb%3Ac%26d'
    original.searchParams.set('s', state)
    const link = attributedShareUrl(original.href, 'zh', { worldId: 'global-flight-network' })
    expect(link.length).toBeGreaterThan(160)
    const qr = new URL(cardShareUrl(link))
    expect(qr.searchParams.get('s')).toBe(state)
    expect(qr.searchParams.get('issue')).toBe('today')
    expect(qr.searchParams.get('utm_content')).toBe('qr')
    expect(qr.hash).toBe('#test')
    expect(qr.href).toContain('s=at:plan,a:JFK')
  })

  it('gives a long scene priority over unrelated parameters', () => {
    const original = new URL('https://world.01mvp.cn/zh/solar-system')
    const state = Array.from({ length: 23 }, (_, i) => 't' + i + ':' + 'v'.repeat(21)).join(',')
    original.searchParams.set('s', state)
    original.searchParams.set('ref', 'x'.repeat(1200))
    const qr = new URL(cardShareUrl(original.href))
    expect(qr.origin + qr.pathname).toBe(original.origin + original.pathname)
    expect(qr.searchParams.get('s')).toBe(state)
    expect(qr.href.length).toBeLessThan(720)
  })
})
