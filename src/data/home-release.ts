import type { ChangelogRelease } from './changelog'

type Entry = Pick<ChangelogRelease, 'id' | 'date' | 'worldIds' | 'majorUpdateWorldIds' | 'previewWorldIds'>

export type HomeRelease = {
  version: string
  date: string
  /** Public launches and major updates, in the editor's order across both kinds. */
  ids: readonly string[]
  newIds: readonly string[]
  updatedIds: readonly string[]
}

type ReleaseInput = {
  manifest: { version: string; date: string; changelogIds: readonly string[] }
  releases: readonly Entry[]
  firstSeen: Readonly<Record<string, string>>
  /** Use the public catalogue. A launch with a missing poster still belongs in the directory. */
  publicIds: Iterable<string>
}

function validDay(day: string | undefined): day is string {
  if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return false
  const time = Date.parse(day)
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === day
}

/**
 * Use the release manifest to select the edition. Crossing midnight leaves it intact.
 * Both the directory pages and client-side searches can reuse the same chronological order.
 */
export function buildHomeRelease({ manifest, releases, firstSeen, publicIds }: ReleaseInput) {
  const { version, date, changelogIds } = manifest
  const byId = new Map(releases.filter((entry) => entry.date === date).map((entry) => [entry.id, entry]))
  const selected = new Set<Entry>()
  for (const key of changelogIds) {
    const entry = byId.get(key)
    if (entry) selected.add(entry)
  }

  const catalogue = new Set(publicIds)
  const dates = new Map<string, string>()
  for (const id of catalogue) {
    if (validDay(firstSeen[id])) dates.set(id, firstSeen[id])
  }

  // The manifest points at the latest edition. A launch announced in an
  // earlier edition on the same date is not new a second time.
  const alreadyAnnounced = new Set<string>()
  for (const entry of releases) {
    if (entry.date !== date || selected.has(entry)) continue
    for (const id of entry.worldIds ?? entry.majorUpdateWorldIds ?? []) {
      if (!entry.previewWorldIds?.includes(id)) alreadyAnnounced.add(id)
    }
  }
  const current = new Set<string>()
  const rank = new Map<string, number>()
  let position = 0
  // Visit this edition first so a second release on the same day cannot displace it.
  for (const entry of new Set([...selected, ...releases])) {
    if (!validDay(entry.date)) continue
    for (const id of entry.worldIds ?? entry.majorUpdateWorldIds ?? []) {
      if (!catalogue.has(id) || entry.previewWorldIds?.includes(id)) continue
      if (firstSeen[id] !== entry.date && !entry.majorUpdateWorldIds?.includes(id)) continue
      if (selected.has(entry)) {
        if (alreadyAnnounced.has(id) && !entry.majorUpdateWorldIds?.includes(id)) continue
        current.add(id)
      }
      const previous = dates.get(id)
      if (!previous || previous < entry.date || (previous === entry.date && !rank.has(id))) {
        dates.set(id, entry.date)
        rank.set(id, position++)
      }
    }
  }

  // Stable sort leaves unannounced ties in catalogue order, even with incomplete history.
  const newestIds = [...catalogue].sort((left, right) =>
    (dates.get(right) ?? '').localeCompare(dates.get(left) ?? '') ||
    (rank.get(left) ?? position) - (rank.get(right) ?? position),
  )
  const ids = [...current]
  const isLaunch = (id: string) => firstSeen[id] === date && !alreadyAnnounced.has(id)
  const release: HomeRelease = {
    version, date, ids,
    newIds: ids.filter(isLaunch),
    updatedIds: ids.filter((id) => !isLaunch(id)),
  }
  return { release, newestIds, releaseDates: Object.fromEntries(dates) }
}

export type ReleaseCategory = 'release' | 'release-new' | 'release-updated'

export function isReleaseCategory(category?: string): category is ReleaseCategory {
  return category === 'release' || category === 'release-new' || category === 'release-updated'
}

/** The category query is preserved by both the app router and the static mirror. */
export function releaseSelection(category: string | undefined, release: HomeRelease) {
  if (!release.ids.length) return undefined
  if (category === 'release-new' && release.newIds.length) return { category, ids: release.newIds, label: { zh: '新作', en: 'New' } }
  if (category === 'release-updated' && release.updatedIds.length) return { category, ids: release.updatedIds, label: { zh: '改版', en: 'Updated' } }
  // A bookmarked filter may outlive an edition with both kinds of updates.
  if (isReleaseCategory(category)) {
    return { category: 'release' as const, ids: release.ids, label: { zh: '全部', en: 'All' } }
  }
}
