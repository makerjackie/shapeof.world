/** A few homes to start from. Any other place is a tap on the globe. */
export const CITY_IDS = ['chengdu', 'beijing', 'shanghai', 'guangzhou', 'newyork', 'london', 'mumbai', 'sydney', 'saopaulo', 'none'] as const
export type CityId = (typeof CITY_IDS)[number]
export type City = { name: string; lat: number; lon: number }
export const CITIES: Record<Exclude<CityId, 'none'>, City> = {
  chengdu: { name: '成都', lat: 30.66, lon: 104.07 }, beijing: { name: '北京', lat: 39.9, lon: 116.4 }, shanghai: { name: '上海', lat: 31.2, lon: 121.5 }, guangzhou: { name: '广州', lat: 23.13, lon: 113.26 },
  newyork: { name: '纽约', lat: 40.7, lon: -74 }, london: { name: '伦敦', lat: 51.5, lon: -0.1 }, mumbai: { name: '孟买', lat: 19.08, lon: 72.88 }, sydney: { name: '悉尼', lat: -33.9, lon: 151 }, saopaulo: { name: '圣保罗', lat: -23.55, lon: -46.63 },
}
export const SHOWN: Record<'zh' | 'en', Exclude<CityId, 'none'>[]> = { zh: ['chengdu', 'beijing', 'shanghai', 'guangzhou', 'newyork', 'sydney'], en: ['newyork', 'london', 'mumbai', 'shanghai', 'saopaulo', 'sydney'] }

/** Cities of today, to say how far from the equator a home was: north is positive. */
export const TWINS: readonly (readonly [number, string])[] = [
  [78, '北极的斯瓦尔巴'], [69, '摩尔曼斯克'], [64, '冰岛'], [60, '赫尔辛基'], [56, '莫斯科'], [51.5, '伦敦'], [45.8, '哈尔滨'], [39.9, '北京'], [35.7, '东京'], [31.2, '上海'], [23.1, '广州'], [19, '孟买'], [13.8, '曼谷'], [10.8, '胡志明市'], [3.1, '吉隆坡'], [1.3, '新加坡'],
  [-6.2, '雅加达'], [-12.5, '达尔文'], [-17.6, '塔希提'], [-22.9, '里约热内卢'], [-27.5, '布里斯班'], [-33.9, '悉尼'], [-37.8, '墨尔本'], [-43.5, '新西兰的基督城'], [-54.8, '南美洲最南端'], [-63.5, '南极半岛'], [-77.8, '南极的罗斯海'], [-90, '南极点'],
]
export const twinOf = (lat: number, home: string) => TWINS.filter(([, name]) => name !== home).reduce((best, next) => (Math.abs(next[0] - lat) < Math.abs(best[0] - lat) ? next : best))[1]

/**
 * The southernmost and northernmost latitude that three plate models give for a city: PALEOMAP, Merdith 2021, Torsvik and Cocks 2017,
 * asked from the GPlates web service on 2026-12-29. For Sydney 480 million years ago only PALEOMAP has an answer, so the
 * range of 450 is kept. See SOURCE.md.
 */
const ASKED = [0, 50, 100, 150, 200, 250, 300, 350, 400, 450, 480]
const RANGE: Record<Exclude<CityId, 'none'>, readonly (readonly [number, number])[]> = {
  chengdu: [[31, 31], [28, 33], [31, 35], [28, 35], [15, 56], [4, 11], [-11, 11], [-15, 7], [-27, -3], [-24, 12], [-25, 21]],
  beijing: [[40, 40], [41, 44], [44, 45], [41, 47], [22, 61], [28, 38], [18, 37], [-9, 28], [-22, 27], [-18, 6], [-8, 28]],
  shanghai: [[31, 31], [34, 37], [36, 39], [33, 41], [14, 51], [12, 20], [3, 25], [-10, 12], [-12, 10], [-10, -1], [-15, 9]],
  guangzhou: [[23, 23], [24, 27], [27, 29], [24, 31], [6, 47], [2, 10], [-7, 15], [-5, 1], [-19, 0], [-19, 9], [-22, 19]],
  newyork: [[41, 41], [37, 41], [33, 39], [28, 33], [15, 21], [2, 9], [-7, -4], [-26, -24], [-45, -38], [-29, -22], [-33, -20]],
  london: [[51, 51], [41, 50], [40, 45], [33, 43], [35, 39], [15, 20], [1, 7], [-16, -5], [-29, -4], [-46, 4], [-74, -18]],
  mumbai: [[19, 19], [-6, 0], [-39, -34], [-42, -32], [-27, -22], [-48, -43], [-63, -57], [-75, -58], [-76, -53], [-62, -31], [-48, -25]],
  sydney: [[-34, -34], [-57, -50], [-65, -64], [-77, -75], [-75, -61], [-70, -67], [-61, -55], [-40, -29], [-17, -15], [17, 22], [17, 22]],
  saopaulo: [[-24, -24], [-31, -25], [-31, -25], [-27, -20], [-30, -17], [-44, -37], [-52, -48], [-73, -56], [-82, -60], [-72, -38], [-74, -44]],
}
/** For any other place: half of what the models differ by for the city in the middle of the list. */
const USUAL = [0, 2.5, 1.5, 3.5, 7, 3, 3.5, 8, 11, 14.5, 16.5]
export function rangeOf(city: CityId, lat: number, age: number): [number, number] {
  const k = Math.min(ASKED.length - 2, ASKED.filter(a => a <= age).length - 1), at = Math.min(1, (age - ASKED[k]) / (ASKED[k + 1] - ASKED[k])), mix = (a: number, b: number) => a + (b - a) * at
  if (city === 'none') { const half = mix(USUAL[k], USUAL[k + 1]); return [Math.max(-90, lat - half), Math.min(90, lat + half)] }
  const r = RANGE[city]; return [Math.min(lat, mix(r[k][0], r[k + 1][0])), Math.max(lat, mix(r[k][1], r[k + 1][1]))]
}
