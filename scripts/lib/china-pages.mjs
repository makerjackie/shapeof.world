/**
 * How the pages of a build are saved as files for the copy of the site in mainland China
 * (world.01mvp.cn, see src/lib/china-site.ts). The release script reads this.
 *
 * On the main site a plain address is English and /zh is Chinese. The copy is made for
 * Chinese readers and its plain addresses have been shared as Chinese pages, so there a
 * plain address holds the Chinese page too, and English has its files under /en. A line at
 * the top of every page then puts the address the site's own code expects into the address
 * bar. Nobody waits for a redirect, and whoever reads the page without scripts gets Chinese.
 */

export const chinaLanguageCookie = 'sow.language'

/** The files, without .html, that hold the page the main site serves at `path`. */
export function chinaFiles(path) {
  const [, prefix, rest] = /^(\/zh(?=\/|$))?(.*)$/.exec(path)
  const bare = rest === '/' ? '' : rest
  return prefix ? [bare.slice(1) || 'index', `zh${bare}`] : [`en${bare}`]
}

/**
 * Runs before anything else on the page. `language` is that of the file it stands in.
 * Links on an English page lead to plain addresses, so the tab remembers to go on in English.
 */
function settleAddress(language, cookieName) {
  const { pathname, search, hash } = location
  const prefix = /^\/(?:zh|en)(?=\/|$)/.exec(pathname)?.[0] ?? ''
  const path = pathname.slice(prefix.length).replace(/^\/$/, ''), rest = search + hash
  const kept = (store) => { try { return store() } catch { return undefined } }
  if (language === 'en') {
    kept(() => sessionStorage.setItem(cookieName, 'en'))
    history.replaceState(history.state, '', (path || '/') + rest)
    return
  }
  if (prefix) return
  const picked = document.cookie.split('; ').find((part) => part.startsWith(`${cookieName}=`))?.slice(cookieName.length + 1)
  if ((picked || kept(() => sessionStorage.getItem(cookieName))) === 'en') {
    document.documentElement.style.visibility = 'hidden'
    location.replace(`/en${path}${rest}`)
    return
  }
  history.replaceState(history.state, '', `/zh${path}${rest}`)
}

export function chinaHeadScript(language) {
  return `<script>(${settleAddress})(${JSON.stringify(language)},${JSON.stringify(chinaLanguageCookie)})</script>`
}
