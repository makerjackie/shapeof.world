import manifest from './generated/world-artifact-manifest.json'
import type { OfflineWorldRecord, PublicWorldCard, PublicWorldDetail, WorldSearchDocument as CompiledWorldSearchDocument } from './world-compiler/types'
import type { HomeRelease } from './home-release'
import type { WorldState } from './world-state'
import type { WorldSummary } from './world-summaries'
import type { EvidenceLevel, WorldExperience, WorldSource } from './worlds/types'

export type WorldArtifactManifestCategory = {
  id: string
  count: number
  pageCount: number
}

export type WorldArtifactManifest = {
  schemaVersion: 1
  pageSize: number
  tailAbsorb: number
  bucketCount: number
  total: number
  pageCount: number
  categories: ReadonlyArray<WorldArtifactManifestCategory>
  fallbackWorlds: ReadonlyArray<WorldSummary>
  heroWorldIds: readonly string[]
}

export type WorldCatalogSort = 'recommended' | 'newest' | 'catalogue'

export type WorldArtifact = {
  schemaVersion: 1
  state: WorldState
  world: WorldExperience
  card?: PublicWorldCard
  detail?: PublicWorldDetail
  search?: CompiledWorldSearchDocument
  offline?: OfflineWorldRecord
  sourceCommit?: string
  contentRevision?: string
  releaseId?: string
  navigation?: {
    previousWorldId?: string
    nextWorldId?: string
    randomWorldIds: ReadonlyArray<string>
  }
}

export const worldArtifactManifest = manifest as WorldArtifactManifest

function hashWorldId(worldId: string): number {
  let hash = 0x811c9dc5
  for (let index = 0; index < worldId.length; index += 1) {
    hash ^= worldId.charCodeAt(index)
    hash = Math.imul(hash, 0x01000193)
  }
  return hash >>> 0
}

export function worldArtifactBucketPath(worldId: string): string {
  const bucket = hashWorldId(worldId) % worldArtifactManifest.bucketCount
  return `/generated/world-artifacts/details/${bucket.toString(16).padStart(2, '0')}.json`
}

export function worldCatalogPagePath(
  page: number,
  categoryId?: string,
  sort: WorldCatalogSort = 'catalogue',
): string {
  const pageFile = `${String(page).padStart(4, '0')}.json`
  return categoryId
    ? `/generated/world-artifacts/pages/categories/${encodeURIComponent(categoryId)}/${sort}/${pageFile}`
    : `/generated/world-artifacts/pages/${sort}/${pageFile}`
}

export function worldSearchIndexPath(locale: 'zh' | 'en'): string {
  return `/generated/world-artifacts/search/${locale}.json`
}

export type WorldSummaryPage = ReadonlyArray<WorldSummary>

export type WorldSearchDocument = {
  /** Other words for the world and its categories; its own copy is in `world`. */
  text: string
  world: WorldSummary
}

export type HomeBootstrapArtifact = {
  /** Set by the request loader so SSR and hydration share the same week. */
  featuredWeek?: number
  worlds: ReadonlyArray<WorldSummary>
  initialPageIds: ReadonlyArray<string>
  /** Full order, shared with paginated and filtered newest views. */
  freshWorldIds: ReadonlyArray<string>
  release?: HomeRelease
  releaseDates?: Readonly<Record<string, string>>
  /** The route keeps only the first page. Ship just the missing release summaries. */
  releaseExtras?: readonly WorldSummary[]
  missingThumbnails?: readonly string[]
}

/** Only the worlds the home page shows, so the page itself stays small. */
export type HomeShelfArtifact = {
  worlds: ReadonlyArray<WorldSummary>
  /** Every top-level category that has a public world, with how many. */
  subjects: readonly { id: string; title: { zh: string; en: string }; count: number }[]
  release?: HomeRelease
}

export type CuratedWorldArtifacts = {
  about: ReadonlyArray<WorldSummary>
}

export type WorldSourcesArtifact = {
  worldCounts: Record<EvidenceLevel, number>
  worlds: ReadonlyArray<{
    id: string
    title: string
    titleEn: string
    topicLabel: string
    topicLabelEn: string
    evidence: EvidenceLevel
    accent: string
    sources: ReadonlyArray<WorldSource>
  }>
}

export type MakingWorldArtifact = Pick<
  WorldExperience,
  'id' | 'title' | 'poster' | 'posterMobile' | 'primaryCategoryId'
> & {
  translations: { en: Pick<WorldExperience['translations']['en'], 'title'> }
  firstSeen: string
  lastModified: string
}
