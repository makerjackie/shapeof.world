import type { LatitudeId } from './places'

export const MODES = ['day', 'year', 'clocks', 'sky'] as const
export type ModeId = (typeof MODES)[number]

export type OldScene = { mode: ModeId; epoch: number; lat: number; lon: number }
/** Links shared before this version carried `?earth={…}` with one of seven topics. Each opens the closest view. */
const TOPICS: Record<string, ModeId> = { explore: 'day', coordinates: 'day', daylight: 'day', seasons: 'year', zones: 'year', solar: 'sky', time: 'clocks' }
export function readOldLink(search: string): OldScene | null {
  const raw = new URLSearchParams(search).get('earth')
  if (!raw || raw.length > 4000) return null
  try {
    const s = JSON.parse(raw) as { topic?: unknown; epoch?: unknown; lat?: unknown; lon?: unknown }
    const mode = typeof s.topic === 'string' && Object.hasOwn(TOPICS, s.topic) ? TOPICS[s.topic] : null
    if (!mode || typeof s.epoch !== 'number' || !(s.epoch >= Date.UTC(1900, 0, 1) && s.epoch <= Date.UTC(2101, 0, 1))) return null
    if (typeof s.lat !== 'number' || typeof s.lon !== 'number' || !(Math.abs(s.lat) <= 90) || !(Math.abs(s.lon) <= 180)) return null
    return { mode, epoch: s.epoch, lat: s.lat, lon: s.lon }
  } catch { return null }
}
/** The one of the four watched latitudes that is most like this one. */
export const closestLatitude = (lat: number): LatitudeId => lat > 66.5 ? 'pole' : lat > 15 ? 'beijing' : lat < -15 ? 'sydney' : 'singapore'
