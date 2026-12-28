import { homeFields } from './home-fields.ts'
import type { HomeRelease } from './home-release'

/** Editors can nominate a lead. A nomination expires as soon as it leaves the current issue. */
const launchPicks = ['city-cutaway', 'supermarket']
export const classicPicks = ['black-hole-flyby', 'scale-of-everything', 'tiangong', 'eclipses', 'watch-movement']

type CurationInput = {
  release: HomeRelease
  publicIds: ReadonlySet<string>
  /** The route preloads one of the two real posters, depending on orientation. */
  hasHero: (id: string) => boolean
  hasCard: (id: string) => boolean
  hasThumb: (id: string) => boolean
  belongsTo: (id: string, categoryId: string) => boolean
}

function prioritize(ids: readonly string[], picks: readonly string[]) {
  return [...new Set([...picks.filter((id) => ids.includes(id)), ...ids])]
}

export function curateHome({ release, publicIds, hasHero, hasCard, hasThumb, belongsTo }: CurationInput) {
  const current = new Set(release.ids)
  const fresh = new Set(release.newIds)
  const available = (id: string) => publicIds.has(id) && hasThumb(id)
  const eligible = (id: string) => available(id) && hasHero(id)
  const launches = prioritize(release.newIds, launchPicks).filter(eligible)
  const updates = prioritize(release.updatedIds, classicPicks).filter(eligible)
  const classics = [...new Set([...classicPicks, ...publicIds])].filter((id) => !current.has(id) && eligible(id))
  const hero = [...new Set([
    ...launches.slice(0, 2), ...updates.slice(0, 1), ...classics.slice(0, 2),
    ...classics, ...launches, ...updates,
  ])].slice(0, 5)
  // Avoid preloading absent posters. Keep one playable link if no public
  // work has both orientations.
  let heroFallback: 'thumbnail' | 'text' | undefined
  if (!hero.length && publicIds.size) {
    const options = [...new Set([...release.ids, ...classicPicks, ...publicIds])].filter((id) => publicIds.has(id))
    const thumbnail = options.find(hasThumb)
    hero.push(thumbnail ?? options[0])
    heroFallback = thumbnail ? 'thumbnail' : 'text'
  }

  // A world belongs to at most one shelf. Keep deliberate cross-category choices
  // (e.g. eclipses on Earth) even when a world has several catalogue parents.
  const pinned = new Map(homeFields.flatMap((field) => field.worldIds.map((id) => [id, field.id] as const)))
  const used = new Set(hero)
  const fields = homeFields.map((field) => {
    const matches = (id: string) => pinned.has(id)
      ? pinned.get(id) === field.id
      : [field.categoryId, ...(field.alsoFrom ?? [])].some((category) => belongsTo(id, category))
    const eligibleIds = (ids: readonly string[]) => ids.filter((id) => !used.has(id) && matches(id) && available(id))
    const ordered = [...new Set([
      ...eligibleIds(release.newIds), ...eligibleIds(release.updatedIds), ...eligibleIds(field.worldIds),
    ])]
    // Only some worlds ship a 1080-wide shelf lead. Never invent a URL for one.
    const fallback = eligibleIds([...publicIds])
    const lead = ordered.find(hasCard) ?? (ordered.length < field.worldIds.length ? fallback.find(hasCard) : undefined)
    const worldIds = [...new Set([
      ...(lead ? [lead] : []), ...ordered, ...fallback,
    ])].slice(0, field.worldIds.length)
    for (const id of worldIds) used.add(id)
    return { id: field.id, worldIds, hasLead: Boolean(lead) }
  }).filter((field) => field.worldIds.length)
  const additions = (field: typeof fields[number]) => field.worldIds.filter((id) => fresh.has(id)).length
  fields.sort((a, b) => additions(b) - additions(a))
  return { hero, fields, heroFallback }
}
