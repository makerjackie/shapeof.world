import { isReservedWorldName } from './world-route-names.ts'

/** The only world URL builder. Router links use the same route template. */
export const worldRoute = '/$worldId' as const
export type WorldUrlLocale = 'zh' | 'en'
const worldIdPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

export function worldPath(worldId: string, locale: WorldUrlLocale = 'en', options: { legacy?: boolean } = {}): string {
  if (!worldIdPattern.test(worldId)) throw new Error(`Invalid world id: ${worldId}`)
  return `${locale === 'zh' ? '/zh' : ''}${options.legacy ? '/explore' : ''}/${worldId}`
}

/** Also parses historical URLs (`/en/...`, `/explore/...`), including worlds since withdrawn from discovery. */
export function parseWorldPath(path: string): { worldId: string; locale: WorldUrlLocale; legacy: boolean } | undefined {
  const pathname = path.split(/[?#]/, 1)[0]
  const match = /^\/(zh\/|en\/)?(explore\/)?([a-z0-9]+(?:-[a-z0-9]+)*)\/?$/.exec(pathname)
  if (!match || match[3].length > 80 || isReservedWorldName(match[3])) return undefined
  return { worldId: match[3], locale: match[1] === 'zh/' ? 'zh' : 'en', legacy: Boolean(match[2]) }
}
