import { validZone, type Site } from './calendar'
import type { Coordinates } from './earth'
import { RAD, wrap } from './model'
import directory from './art/places.json'
import { padua } from './visits'

export const places = directory.map(([zh, en, pinyin, lat, lon, zone]) => ({
  zh: String(zh),
  en: String(en),
  pinyin: String(pinyin),
  lat: +lat,
  lon: +lon,
  zone: String(zone),
}))
places.push({ ...padua, pinyin: 'paduowa' })
export function normalise(text: string) {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f\s.'’·-]/g, '')
    .replaceAll('ø', 'o')
    .replaceAll('ł', 'l')
    .replaceAll('ß', 'ss')
}
const nameCounts = new Map<string, number>()
for (const p of places) {
  const key = p.zh + p.en
  nameCounts.set(key, (nameCounts.get(key) ?? 0) + 1)
}
export const disambiguate = (city: Site) => ((nameCounts.get(city.zh + city.en) ?? 0) > 1 ? coordinateLabel(city) : '')

const keys = places.map(({ zh, en, pinyin }) =>
  [zh, en, pinyin, ...(en === 'Padua' ? ['Padova'] : [])].map(normalise),
)
export function search(text: string) {
  const q = normalise(text)
  if (!q) return []
  return places
    .map((place, i) => {
      const rank = Math.max(
        ...keys[i].map(value => (value === q ? 3 : value.startsWith(q) ? 2 : value.includes(q) ? 1 : 0)),
      )
      return { place, rank }
    })
    .filter(v => v.rank > 0)
    .sort((a, b) => b.rank - a.rank)
    .map(v => v.place)
}

export function coordinateLabel({ lat, lon }: Coordinates) {
  const part = (x: number, pos: string, neg: string) => Math.abs(x).toFixed(1) + '°' + (x < 0 ? neg : pos)
  return part(lat, 'N', 'S') + ' ' + part(lon, 'E', 'W')
}
export const resolveSite = (site: Site) =>
  site.zh
    ? site
    : (places.find(p => Math.abs(p.lat - site.lat) < 0.00001 && Math.abs(p.lon - site.lon) < 0.00001) ?? site)

/** An actual tapped coordinate, not the centre of the nearest city.
 * Away from the directory we give a longitude-based clock explicitly. */
export function pointSite(point: Coordinates): Site {
  let nearest: Site | undefined,
    best = 0.55
  for (const item of places) {
    const d = Math.hypot(item.lat - point.lat, (wrap(item.lon - point.lon + 180) - 180) * Math.cos(point.lat * RAD))
    if (d < best) {
      best = d
      nearest = item
    }
  }
  return { ...point, zone: nearest ? validZone(nearest.zone) : '', zh: '', en: '' }
}
