import legacyWorldIds from '~/data/legacy-world-ids.json'
import { stripLocalePrefix, type SupportedLocale } from './locale'

/**
 * The site as it stood before 2026-10-21 (Worker `oneworld`), kept as an
 * unindexed archive. Its worlds stay at /explore/<id> (Chinese) and /en/explore/<id>.
 */
export const LEGACY_SITE_HOST = 'v2.shapeof.world'
export const LEGACY_SITE_ORIGIN = `https://${LEGACY_SITE_HOST}`

const legacyIds = new Set<string>(legacyWorldIds)

/**
 * For a path that no longer exists here but named a world on the old site,
 * the same world in the archive; otherwise null.
 */
export function legacyArchiveUrl(pathname: string, locale: SupportedLocale = 'en'): string | null {
  const match = /^\/(?:explore\/)?([a-z0-9]+(?:-[a-z0-9]+)*)\/?$/.exec(stripLocalePrefix(pathname))
  if (!match || !legacyIds.has(match[1])) return null
  return `${LEGACY_SITE_ORIGIN}/${locale === 'en' ? 'en/' : ''}explore/${match[1]}`
}
