/** Real eclipses to try, and places to watch them from. */
import type { EclipseId } from './besselian'
import type { Ground } from './sky'

export type PlaceId = string
export type Place = { id: PlaceId; name: string; lat: number; lon: number; ground: Ground; height?: number }
const at = (id: string, name: string, lat: number, lon: number, ground: Ground = 'land', height = 60): Place => ({ id, name, lat, lon, ground, height })

export const TARIFA = at('tarifa', '塔里法', 36.013, -5.606, 'sea', 340)
export const PLACES: Record<EclipseId, readonly Place[]> = {
  '2027': [
    TARIFA, at('luxor', '卢克索', 25.687, 32.640, 'desert', 60), at('mecca', '麦加', 21.423, 39.826, 'desert', 90), at('cadiz', '加的斯', 36.527, -6.289, 'sea', 40),
    at('cairo', '开罗', 30.044, 31.236, 'desert', 60), at('madrid', '马德里', 40.417, -3.704), at('london', '伦敦', 51.507, -0.128), at('beijing', '北京', 39.904, 116.407),
  ],
  '2026': [at('reykjavik', '雷克雅未克', 64.147, -21.94, 'sea', 60), at('burgos', '布尔戈斯', 42.341, -3.704), at('palma', '帕尔马', 39.570, 2.650, 'sea', 120), at('madrid', '马德里', 40.417, -3.704), at('london', '伦敦', 51.507, -0.128)],
  '2028': [at('sydney', '悉尼', -33.868, 151.209, 'sea', 80), at('dunedin', '达尼丁', -45.879, 170.503, 'sea', 120), at('melbourne', '墨尔本', -37.814, 144.963), at('auckland', '奥克兰', -36.848, 174.763, 'sea', 80)],
  '2030': [at('sapporo', '札幌', 43.062, 141.354), at('istanbul', '伊斯坦布尔', 41.008, 28.978, 'sea', 80), at('athens', '雅典', 37.984, 23.728, 'sea', 150), at('beijing', '北京', 39.904, 116.407), at('tokyo', '东京', 35.677, 139.65)],
  '2035': [at('beijing', '北京', 39.904, 116.407), at('pyongyang', '平壤', 39.039, 125.762), at('nagano', '长野', 36.649, 138.195), at('tokyo', '东京', 35.677, 139.65, 'sea', 60), at('shanghai', '上海', 31.230, 121.474)],
  '2024': [at('mazatlan', '马萨特兰', 23.249, -106.411, 'sea', 80), at('dallas', '达拉斯', 32.777, -96.797), at('niagara', '尼亚加拉瀑布', 43.083, -79.074), at('newyork', '纽约', 40.713, -74.006, 'sea', 60)],
  '2009': [at('shanghai', '上海', 31.230, 121.474), at('hangzhou', '杭州', 30.274, 120.155), at('wuhan', '武汉', 30.593, 114.306), at('chongqing', '重庆', 29.563, 106.551), at('beijing', '北京', 39.904, 116.407)],
}
/** Nearest upcoming first, then two that many people remember. */
export const ECLIPSE_LIST: readonly { id: EclipseId; name: string }[] = [
  { id: '2027', name: '2027 年 8 月 2 日 · 全食' }, { id: '2028', name: '2028 年 7 月 22 日 · 全食' }, { id: '2030', name: '2030 年 6 月 1 日 · 环食' }, { id: '2035', name: '2035 年 9 月 2 日 · 全食' },
  { id: '2026', name: '2026 年 8 月 12 日 · 全食' }, { id: '2024', name: '2024 年 4 月 8 日 · 全食' }, { id: '2009', name: '2009 年 7 月 22 日 · 全食' },
]

/** Places named on the globe while the shadow of 2027 goes by. */
export const ALONG: readonly { id: string; name: string; lat: number; lon: number }[] = [
  { id: 'tarifa', name: '直布罗陀海峡', lat: 35.97, lon: -5.6 }, { id: 'sfax', name: '斯法克斯', lat: 34.74, lon: 10.76 }, { id: 'benghazi', name: '班加西', lat: 32.12, lon: 20.07 },
  { id: 'luxor', name: '卢克索', lat: 25.687, lon: 32.64 }, { id: 'mecca', name: '麦加', lat: 21.423, lon: 39.826 }, { id: 'aden', name: '亚丁湾', lat: 13, lon: 48.5 },
]
