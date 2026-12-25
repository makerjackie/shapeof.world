export type SupportedLocale = 'en' | 'zh'

/**
 * The language a visitor picked by hand (the menu, or a `?lang=` link), and nothing else.
 * The older `oneworld.locale.v1` was written on every page, so it only ever said which page
 * came last. It is not read any more.
 */
export const localeCookieName = 'sow.language'
export const localeCookieMaxAge = 34560000

/** English lives at the plain address, Chinese under `/zh`. */
export function isChinesePath(pathname: string): boolean {
  return pathname === '/zh' || pathname.startsWith('/zh/')
}

export function localeFromPathname(pathname: string): SupportedLocale {
  return isChinesePath(pathname) ? 'zh' : 'en'
}

export function isPublicPagePath(pathname: string): boolean {
  return !pathname.startsWith('/api/') && !pathname.startsWith('/_')
}

/**
 * Pathname of the user-facing URL.
 *
 * TanStack Router `rewrite.input` delocalizes `location.pathname` and
 * `location.href` (`/zh/x` → `/x`). Locale must be read
 * from `location.publicHref`, which keeps the `/zh` prefix.
 */
export function publicPathnameFromHref(href: string | undefined, fallback = '/'): string {
  if (!href) return fallback
  try {
    return new URL(href, 'https://shapeof.world').pathname || fallback
  } catch {
    const path = href.split(/[?#]/, 1)[0]
    return path.startsWith('/') ? path : fallback
  }
}

/**
 * Resolve the document locale from the public URL.
 *
 * An explicit supported `lang` query wins and redirects to a clean localized URL.
 * Otherwise the address decides: `/zh` and `/zh/...` are Chinese, every other page is
 * English. Sending Chinese readers from a plain address to `/zh` happens earlier, before
 * any page is rendered or cached (`src/worker/language.ts`). The cookie only fills in the
 * locale when the request URL is not a public page (server functions).
 */
export function resolveRequestLocale(input: {
  publicPathname?: string | null
  requestPathname: string
  search?: string
  hash?: string
  cookie?: SupportedLocale
}): { locale: SupportedLocale; redirectTo?: string } {
  const pagePath = input.publicPathname && isPublicPagePath(input.publicPathname)
    ? input.publicPathname
    : isPublicPagePath(input.requestPathname)
      ? input.requestPathname
      : undefined

  if (!pagePath) return { locale: input.cookie ?? 'en' }

  const explicitLocale = readLocaleSearch(input.search)
  if (explicitLocale) {
    const query = new URLSearchParams(input.search)
    query.delete('lang')
    const search = query.size ? `?${query.toString()}` : ''
    const hash = input.hash ? `#${input.hash.replace(/^#/, '')}` : ''
    return {
      locale: explicitLocale,
      redirectTo: `${localizePathname(pagePath, explicitLocale)}${search}${hash}`,
    }
  }
  return { locale: localeFromPathname(pagePath) }
}

/** Also drops `/en`, where English lived until December 2026. */
export function stripLocalePrefix(pathname: string): string {
  return pathname.replace(/^\/(?:zh|en)(?=\/|$)/, '') || '/'
}

export function localizePathname(pathname: string, locale: SupportedLocale): string {
  const path = stripLocalePrefix(pathname)
  if (locale !== 'zh') return path
  return path === '/' ? '/zh' : `/zh${path}`
}

export function readLocaleSearch(search: string | null | undefined): SupportedLocale | undefined {
  if (!search) return
  const value = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search).get('lang')
  return value === 'zh' || value === 'en' ? value : undefined
}

/**
 * The language for someone who never picked one: Chinese when that is the browser's first
 * choice, English for everybody else. WeChat adds its own display language to the user
 * agent; plenty of people read WeChat in Chinese on a phone set to another language.
 */
export function preferredLocale(
  acceptLanguage: string | null | undefined,
  userAgent?: string | null,
): SupportedLocale {
  if (/MicroMessenger\/.*\bLanguage\/zh/i.test(userAgent ?? '')) return 'zh'
  let first = { tag: '', quality: 0 }
  for (const entry of (acceptLanguage ?? '').split(',')) {
    const [tag, ...parameters] = entry.trim().toLowerCase().split(/\s*;\s*/)
    const weight = parameters.find((parameter) => parameter.startsWith('q='))
    const quality = weight ? Number(weight.slice(2)) : 1
    if (tag && quality <= 1 && quality > first.quality) first = { tag, quality }
  }
  return /^zh(?:-|$)/.test(first.tag) ? 'zh' : 'en'
}

export function readLocaleCookie(cookieHeader: string | null | undefined): SupportedLocale | undefined {
  for (const part of (cookieHeader ?? '').split(';')) {
    const [name, value] = part.trim().split('=')
    if (name === localeCookieName && (value === 'zh' || value === 'en')) return value
  }
  return undefined
}

export function localeCookie(locale: SupportedLocale): string {
  return `${localeCookieName}=${locale}; Path=/; Max-Age=${localeCookieMaxAge}; SameSite=Lax`
}
