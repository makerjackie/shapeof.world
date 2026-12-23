/** Cities with a clock on the globe. Coordinates are rounded to 0.1°. */
export type City = { id: string; name: string; lat: number; lon: number; zone: string; /** Shown first when labels crowd. */ first?: number }
export const CITIES: City[] = [
  { id: 'beijing', name: '北京', lat: 39.9, lon: 116.4, zone: 'Asia/Shanghai', first: 9 },
  { id: 'kashgar', name: '喀什', lat: 39.5, lon: 76, zone: 'Asia/Shanghai', first: 7 },
  { id: 'tokyo', name: '东京', lat: 35.7, lon: 139.7, zone: 'Asia/Tokyo', first: 5 },
  { id: 'delhi', name: '新德里', lat: 28.6, lon: 77.2, zone: 'Asia/Kolkata', first: 6 },
  { id: 'kathmandu', name: '加德满都', lat: 27.7, lon: 85.3, zone: 'Asia/Kathmandu', first: 4 },
  { id: 'singapore', name: '新加坡', lat: 1.3, lon: 103.8, zone: 'Asia/Singapore', first: 5 },
  { id: 'dubai', name: '迪拜', lat: 25.2, lon: 55.3, zone: 'Asia/Dubai', first: 3 },
  { id: 'sydney', name: '悉尼', lat: -33.9, lon: 151.2, zone: 'Australia/Sydney', first: 8 },
  { id: 'auckland', name: '奥克兰', lat: -36.8, lon: 174.8, zone: 'Pacific/Auckland', first: 5 },
  { id: 'moscow', name: '莫斯科', lat: 55.8, lon: 37.6, zone: 'Europe/Moscow', first: 5 },
  { id: 'cairo', name: '开罗', lat: 30, lon: 31.2, zone: 'Africa/Cairo', first: 6 },
  { id: 'nairobi', name: '内罗毕', lat: -1.3, lon: 36.8, zone: 'Africa/Nairobi', first: 4 },
  { id: 'capetown', name: '开普敦', lat: -33.9, lon: 18.4, zone: 'Africa/Johannesburg', first: 6 },
  { id: 'london', name: '伦敦', lat: 51.5, lon: -.1, zone: 'Europe/London', first: 8 },
  { id: 'reykjavik', name: '雷克雅未克', lat: 64.1, lon: -21.9, zone: 'Atlantic/Reykjavik', first: 3 },
  { id: 'saopaulo', name: '圣保罗', lat: -23.6, lon: -46.6, zone: 'America/Sao_Paulo', first: 6 },
  { id: 'newyork', name: '纽约', lat: 40.7, lon: -74, zone: 'America/New_York', first: 8 },
  { id: 'mexico', name: '墨西哥城', lat: 19.4, lon: -99.1, zone: 'America/Mexico_City', first: 4 },
  { id: 'losangeles', name: '洛杉矶', lat: 34.1, lon: -118.2, zone: 'America/Los_Angeles', first: 7 },
  { id: 'honolulu', name: '檀香山', lat: 21.3, lon: -157.9, zone: 'Pacific/Honolulu', first: 6 },
  { id: 'pagopago', name: '帕果帕果', lat: -14.3, lon: -170.7, zone: 'Pacific/Pago_Pago', first: 7 },
  { id: 'kiritimati', name: '圣诞岛', lat: 1.9, lon: -157.4, zone: 'Pacific/Kiritimati', first: 8 },
]
export const cityOf = (id: string) => CITIES.find(c => c.id === id)!

export type Spot = { lat: number; lon: number; name?: string; zone?: string }
/** The nearest known city, if it is close enough to share its clock. */
export function nearestCity(lat: number, lon: number, within = 3): City | null {
  const near = CITIES.map(c => ({ c, gap: Math.hypot(c.lat - lat, (((c.lon - lon + 540) % 360) - 180) * Math.cos(lat * Math.PI / 180)) })).sort((a, b) => a.gap - b.gap)[0]
  return near.gap < within ? near.c : null
}

/** Where the year is watched, and where the visitor can stand and look up. */
export const LATITUDES = ['beijing', 'sydney', 'singapore', 'pole'] as const
export type LatitudeId = (typeof LATITUDES)[number]
export const spotOf = (id: LatitudeId): Spot & { name: string } => id === 'pole' ? { name: '北极点', lat: 90, lon: 0, zone: 'Etc/UTC' } : cityOf(id)
