import { resolveLegacyEntryHref, settledHref } from '~/lib/legacy-entry-paths'
import { isChinesePath, isPublicPagePath, localeCookie, localizePathname, preferredLocale, readLocaleCookie, readLocaleSearch } from '~/lib/locale'

function isPageRequest(request: Request, pathname: string): boolean {
  if (request.method !== 'GET' && request.method !== 'HEAD') return false
  return isPublicPagePath(pathname) && !/\.(?!html?$)[a-z0-9]+$/iu.test(pathname)
}

/**
 * Decides the language before anything is rendered or cached, so that one visitor's
 * redirect is never handed to another.
 *
 * - `/en/...` moved for good to the plain address.
 * - A plain address opens in Chinese for whoever picked Chinese, or picked nothing and has a
 *   browser that asks for Chinese first. Links from before December 2026 were Chinese at
 *   those addresses and stay Chinese for their readers this way.
 * - `/zh/...` is always Chinese and `?lang=` is settled by the page itself.
 */
export function languageRedirect(request: Request): Response | undefined {
  const { pathname, search } = new URL(request.url)
  if (!isPageRequest(request, pathname)) return undefined

  if (/^\/en(?:\/|$)/i.test(pathname)) {
    return new Response(null, {
      status: 301,
      headers: { location: resolveLegacyEntryHref(pathname, search) ?? '/', 'cache-control': 'public, max-age=86400' },
    })
  }
  if (isChinesePath(pathname) || readLocaleSearch(search)) return undefined

  const picked = readLocaleCookie(request.headers.get('cookie'))
  if ((picked ?? preferredLocale(request.headers.get('accept-language'), request.headers.get('user-agent'))) !== 'zh') return undefined
  const to = new URL(settledHref(pathname, search), 'https://shapeof.world')
  return new Response(null, {
    status: 302,
    headers: {
      location: `${localizePathname(to.pathname, 'zh')}${to.search}`,
      'cache-control': 'private, no-store',
      vary: 'Accept-Language, Cookie, User-Agent',
    },
  })
}

/** Safari forgets a cookie written by a script after a week; the same one sent by the server stays. */
export function keepPickedLanguage(request: Request, response: Response): Response {
  const picked = readLocaleCookie(request.headers.get('cookie'))
  if (!picked || !isPageRequest(request, new URL(request.url).pathname) || response.headers.has('set-cookie')) return response
  const kept = new Response(response.body, response)
  kept.headers.append('set-cookie', localeCookie(picked))
  return kept
}
