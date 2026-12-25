import { localizePathname } from './locale'
import { parseWorldPath, worldPath } from './world-urls'
import { legacyWorldRedirects, legacyWorldSceneRedirects } from '../data/legacy-redirects'
import firstSeen from '../data/generated/world-first-seen.json'

export const legacyHomeEntryNames = ['index.html', 'index.htm', 't', 'lab', 'history'] as const
export const legacyWorldEntryPrefix = 'w'

/**
 * Old-site URLs, and the `/en` prefix English pages had until December 2026.
 * Send them into the current site. Never send them to v1.
 */

function normalizePathname(pathname: string): string {
  const collapsed = pathname.replace(/\/{2,}/g, '/')
  if (collapsed.length > 1 && collapsed.endsWith('/')) return collapsed.slice(0, -1)
  return collapsed || '/'
}

const shortWorldPath = new RegExp(`^/${legacyWorldEntryPrefix}/([a-z0-9]+(?:-[a-z0-9]+)*)$`, 'i')

/**
 * Where a path without a language leads today. `entry` marks the old names that no
 * route answers any more; old world names are answered by their routes as well.
 */
function settle(path: string): { path: string; scene?: string; entry: boolean } {
  if ((legacyHomeEntryNames as readonly string[]).includes(path.slice(1))) return { path: '/', entry: true }
  const short = shortWorldPath.exec(path)
  const world = short ? { worldId: short[1].toLowerCase(), legacy: true } : parseWorldPath(path)
  if (!world) return { path, entry: false }
  const merged = Object.hasOwn(legacyWorldSceneRedirects, world.worldId) ? legacyWorldSceneRedirects[world.worldId] : undefined
  if (merged) return { path: worldPath(merged.worldId), scene: merged.scene, entry: true }
  const moved = Object.hasOwn(legacyWorldRedirects, world.worldId)
  const target = moved ? legacyWorldRedirects[world.worldId] : world.worldId
  // An unknown world stays where it is and gets its 404 there.
  if ((!world.legacy && !moved) || !Object.hasOwn(firstSeen, target)) return { path, entry: false }
  return { path: worldPath(target), entry: Boolean(short) }
}

function withQuery(path: string, search: string, scene?: string): string {
  const query = !search || search.startsWith('?') ? search : `?${search}`
  if (!scene) return `${path}${query}`
  const parameters = new URLSearchParams(query)
  parameters.set('scene', scene)
  return `${path}?${parameters}`
}

/** The present address for a path without a language, all moves in one step. */
export function settledHref(pathname: string, search = ''): string {
  const { path, scene } = settle(normalizePathname(pathname))
  return withQuery(path, search, scene)
}

/**
 * Returns a same-origin href when the incoming path is a known leftover from
 * the previous site or carries the former `/en` prefix. Query strings, including
 * UTM, are preserved. Returns null when the router should answer as usual.
 */
export function resolveLegacyEntryHref(pathname: string, search = ''): string | null {
  const original = normalizePathname(pathname)
  const prefix = /^\/(zh|en)(?=\/|$)/i.exec(original)
  const locale = prefix?.[1].toLowerCase() === 'zh' ? 'zh' : 'en'
  const bare = normalizePathname(original.slice(prefix?.[0].length ?? 0))
  const settled = settle(bare)
  if (!settled.entry && localizePathname(bare, locale) === original) return null
  return withQuery(localizePathname(settled.path, locale), search, settled.scene)
}
