/** A few homes to start from. Any other place is a tap on the globe. */
export const CITY_IDS = ['chengdu', 'beijing', 'shanghai', 'guangzhou', 'newyork', 'london', 'mumbai', 'sydney', 'saopaulo', 'none'] as const
export type CityId = (typeof CITY_IDS)[number]
export type City = { name: string; lat: number; lon: number }
export const CITIES: Record<Exclude<CityId, 'none'>, City> = {
  chengdu: { name: '成都', lat: 30.66, lon: 104.07 }, beijing: { name: '北京', lat: 39.9, lon: 116.4 }, shanghai: { name: '上海', lat: 31.2, lon: 121.5 }, guangzhou: { name: '广州', lat: 23.13, lon: 113.26 },
  newyork: { name: '纽约', lat: 40.7, lon: -74 }, london: { name: '伦敦', lat: 51.5, lon: -0.1 }, mumbai: { name: '孟买', lat: 19.08, lon: 72.88 }, sydney: { name: '悉尼', lat: -33.9, lon: 151 }, saopaulo: { name: '圣保罗', lat: -23.55, lon: -46.63 },
}
export const SHOWN: Record<'zh' | 'en', Exclude<CityId, 'none'>[]> = { zh: ['chengdu', 'beijing', 'shanghai', 'guangzhou', 'newyork', 'sydney'], en: ['newyork', 'london', 'mumbai', 'shanghai', 'saopaulo', 'sydney'] }
