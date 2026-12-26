import { CHINA_SITE_HOST, isChinaSite } from './china-site'
import { parseWorldPath, worldPath } from './world-urls'
import { localizePathname, stripLocalePrefix, type SupportedLocale } from './locale'

const campaignParameter = /^(?:utm_.+|gclid|fbclid|msclkid)$/i

export function publicUrlWithoutLocale(rawUrl: string): string {
  const url = new URL(rawUrl)
  url.searchParams.delete('lang')
  url.pathname = stripLocalePrefix(url.pathname)
  const world = parseWorldPath(url.pathname)
  if (world?.legacy) url.pathname = worldPath(world.worldId)
  return url.toString()
}

export function localizedPublicUrl(rawUrl: string, locale: SupportedLocale): string {
  const url = new URL(publicUrlWithoutLocale(rawUrl))
  url.pathname = localizePathname(url.pathname, locale)
  return url.toString()
}

/** English keeps the plain URL. Chinese self-canonicalizes under `/zh`. */
export function languageCanonicalUrl(rawUrl: string, locale: SupportedLocale): string {
  return localizedPublicUrl(rawUrl, locale)
}

export function localizedShareUrl(rawUrl: string, locale: SupportedLocale): string {
  const url = new URL(publicUrlWithoutLocale(rawUrl))
  for (const key of [...url.searchParams.keys()]) {
    if (campaignParameter.test(key)) url.searchParams.delete(key)
  }
  url.searchParams.delete('lang')
  url.pathname = localizePathname(url.pathname, locale)
  return url.toString()
}

/**
 * Outbound share links drop inherited campaign tags, then stamp this share so
 * the next visit is attributed to `share` rather than "direct". A visitor in
 * mainland China shares the copy there: the friends who open it are likely on
 * the same slow line to the main site.
 */
export function attributedShareUrl(
  rawUrl: string,
  locale: SupportedLocale,
  attribution: { worldId: string; content?: string },
): string {
  const url = new URL(localizedShareUrl(rawUrl, locale))
  if (globalThis.__assets && locale === 'zh' && url.hostname === 'shapeof.world') url.hostname = CHINA_SITE_HOST
  // Over there a plain address opens in Chinese.
  if (locale === 'en' && isChinaSite(url.hostname)) url.hostname = 'shapeof.world'
  url.searchParams.set('utm_source', 'share')
  url.searchParams.set('utm_campaign', attribution.worldId)
  url.searchParams.set('utm_content', attribution.content ?? 'moment')
  return url.toString()
}

/** QR payload for the saved card. Trim attribution before any scene state.
 * Colons and commas are safe inside a query value. A literal escaped comma
 * inside a packed value stays double-encoded until the share reader runs. */
export function cardShareUrl(rawUrl: string): string {
  const url = new URL(rawUrl)
  url.searchParams.delete('utm_campaign')
  url.searchParams.set('utm_content', 'qr')
  const compact = () => {
    const query = url.search.replace(/%3A/gi, ':').replace(/%2C/gi, ',')
    return url.origin + url.pathname + query + url.hash
  }
  if (compact().length > 720) {
    // Leave room for a full packed state on links carrying long referrers.
    const state = url.searchParams.get('s')
    url.hash = ''
    if (state && state.length <= 600) {
      url.search = ''
      url.searchParams.set('s', state)
      url.searchParams.set('utm_source', 'share')
      url.searchParams.set('utm_content', 'qr')
    }
  }
  return compact()
}
