// Representative coordinates from IANA zone.tab. Never request a device location.
type City = [zone: string, name: string, latitude: number, longitude: number]
export const cities: City[] = [
  ['Asia/Shanghai', '上海', 31.23333, 121.46667],
  ['Asia/Urumqi', '乌鲁木齐', 43.8, 87.58333],
  ['Asia/Tokyo', '东京', 35.65444, 139.74472],
  ['Asia/Seoul', '首尔', 37.55, 126.96667],
  ['Asia/Taipei', '台北', 25.05, 121.5],
  ['Asia/Hong_Kong', '香港', 22.28333, 114.15],
  ['Asia/Macau', '澳门', 22.19722, 113.54167],
  ['Asia/Singapore', '新加坡', 1.28333, 103.85],
  ['Asia/Bangkok', '曼谷', 13.75, 100.51667],
  ['Asia/Manila', '马尼拉', 14.58667, 120.96778],
  ['Asia/Jakarta', '雅加达', -6.16667, 106.8],
  ['Asia/Ho_Chi_Minh', '胡志明市', 10.75, 106.66667],
  ['Asia/Kuala_Lumpur', '吉隆坡', 3.16667, 101.7],
  ['Asia/Dubai', '迪拜', 25.3, 55.3],
  ['Asia/Kolkata', '加尔各答', 22.53333, 88.36667],
  ['Asia/Karachi', '卡拉奇', 24.86667, 67.05],
  ['Asia/Kathmandu', '加德满都', 27.71667, 85.31667],
  ['Asia/Dhaka', '达卡', 23.71667, 90.41667],
  ['Asia/Yangon', '仰光', 16.78333, 96.16667],
  ['Asia/Kabul', '喀布尔', 34.51667, 69.2],
  ['Asia/Tehran', '德黑兰', 35.66667, 51.43333],
  ['Asia/Jerusalem', '耶路撒冷', 31.78056, 35.22389],
  ['Australia/Sydney', '悉尼', -33.86667, 151.21667],
  ['Australia/Melbourne', '墨尔本', -37.81667, 144.96667],
  ['Australia/Brisbane', '布里斯班', -27.46667, 153.03333],
  ['Australia/Adelaide', '阿德莱德', -34.91667, 138.58333],
  ['Australia/Perth', '珀斯', -31.95, 115.85],
  ['Pacific/Auckland', '奥克兰', -36.86667, 174.76667],
  ['Pacific/Chatham', '查塔姆', -43.95, -176.55],
  ['Pacific/Honolulu', '檀香山', 21.30694, -157.85833],
  ['America/New_York', '纽约', 40.71417, -74.00639],
  ['America/Detroit', '底特律', 42.33139, -83.04583],
  ['America/Chicago', '芝加哥', 41.85, -87.65],
  ['America/Denver', '丹佛', 39.73917, -104.98417],
  ['America/Phoenix', '菲尼克斯', 33.44833, -112.07333],
  ['America/Los_Angeles', '洛杉矶', 34.05222, -118.24278],
  ['America/Anchorage', '安克雷奇', 61.21806, -149.90028],
  ['America/Vancouver', '温哥华', 49.26667, -123.11667],
  ['America/Toronto', '多伦多', 43.65, -79.38333],
  ['America/Halifax', '哈利法克斯', 44.65, -63.6],
  ['America/St_Johns', '圣约翰斯', 47.56667, -52.71667],
  ['America/Mexico_City', '墨西哥城', 19.4, -99.15],
  ['America/Lima', '利马', -12.05, -77.05],
  ['America/Santiago', '圣地亚哥', -33.45, -70.66667],
  ['America/Sao_Paulo', '圣保罗', -23.53333, -46.61667],
  ['America/Argentina/Buenos_Aires', '布宜诺斯艾利斯', -34.6, -58.45],
  ['America/Bogota', '波哥大', 4.6, -74.08333],
  ['Europe/London', '伦敦', 51.50833, -0.12528],
  ['Europe/Paris', '巴黎', 48.86667, 2.33333],
  ['Europe/Berlin', '柏林', 52.5, 13.36667],
  ['Europe/Madrid', '马德里', 40.4, -3.68333],
  ['Europe/Lisbon', '里斯本', 38.71667, -9.13333],
  ['Europe/Rome', '罗马', 41.9, 12.48333],
  ['Europe/Amsterdam', '阿姆斯特丹', 52.36667, 4.9],
  ['Europe/Prague', '布拉格', 50.08333, 14.43333],
  ['Europe/Vienna', '维也纳', 48.21667, 16.33333],
  ['Europe/Helsinki', '赫尔辛基', 60.16667, 24.96667],
  ['Europe/Zurich', '苏黎世', 47.38333, 8.53333],
  ['Europe/Istanbul', '伊斯坦布尔', 41.01667, 28.96667],
  ['Europe/Athens', '雅典', 37.96667, 23.71667],
  ['Europe/Kyiv', '基辅', 50.43333, 30.51667],
  ['Europe/Moscow', '莫斯科', 55.75583, 37.61778],
  ['Europe/Oslo', '奥斯陆', 59.91667, 10.75],
  ['Europe/Stockholm', '斯德哥尔摩', 59.33333, 18.05],
  ['Atlantic/Reykjavik', '雷克雅未克', 64.15, -21.85],
  ['Africa/Cairo', '开罗', 30.05, 31.25],
  ['Africa/Nairobi', '内罗毕', -1.28333, 36.81667],
  ['Africa/Johannesburg', '约翰内斯堡', -26.25, 28],
  ['Africa/Accra', '阿克拉', 5.55, -0.21667],
  ['Africa/Lagos', '拉各斯', 6.45, 3.4],
  ['Africa/Casablanca', '卡萨布兰卡', 33.65, -7.58333],
  ['Australia/Darwin', '达尔文', -12.46667, 130.83333],
  ['Pacific/Apia', '阿皮亚', -13.83333, -171.73333],
  ['Pacific/Kiritimati', '基里蒂马蒂', 1.86667, -157.33333],
  ['Pacific/Pago_Pago', '帕果帕果', -14.26667, -170.7],
  ['Pacific/Fiji', '斐济', -18.13333, 178.41667],
  ['Pacific/Marquesas', '马克萨斯群岛', -9, -139.5],
]

const aliases: Record<string, string> = {
  'Asia/Calcutta': 'Asia/Kolkata', 'Asia/Katmandu': 'Asia/Kathmandu', 'Asia/Rangoon': 'Asia/Yangon',
  'Asia/Saigon': 'Asia/Ho_Chi_Minh', 'Europe/Kiev': 'Europe/Kyiv', 'America/Buenos_Aires': 'America/Argentina/Buenos_Aires',
}
function offset(zone: string, date: Date) {
  try {
    const part = new Intl.DateTimeFormat('en', { timeZone: zone, timeZoneName: 'longOffset' })
      .formatToParts(date).find(p => p.type === 'timeZoneName')?.value
    if (part === 'GMT') return 0
    const match = part?.match(/^GMT([+-])(\d+):(\d+)$/)
    if (match) return (match[1] === '+' ? 1 : -1) * (60 * Number(match[2]) + Number(match[3]))
  } catch { /* A newer zone name than this browser's time zone database. */ }
  return Infinity
}

export function tonight(now = new Date(), zone = Intl.DateTimeFormat().resolvedOptions().timeZone) {
  const date = new Date(now)
  date.setHours(21, 0, 0, 0)
  let city = cities.find(c => c[0] === (aliases[zone] ?? zone))
  if (!city) {
    // Prefer a city in the same region whose civil clock agrees tonight, including DST.
    const area = zone.split('/')[0], target = -date.getTimezoneOffset()
    let best = Infinity
    for (const c of cities) {
      const score = Math.abs(offset(c[0], date) - target) + (c[0].startsWith(area + '/') ? 0 : 1)
      if (score < best) { city = c; best = score }
      if (score === 0) break
    }
  }
  const [, name, lat, lon] = city ?? cities[0]
  return { name, lat, lon, date }
}
