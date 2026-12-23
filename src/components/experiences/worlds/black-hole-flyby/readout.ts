import { HOVER } from './director'
import { UNIT_HOURS } from './orbit'

/** How much more time passes far away while an hour passes for you. */
export function extraPerHour(pace: number, en: boolean) {
  const seconds = Math.max(0, (pace - 1) * 3600), whole = Math.round(seconds)
  if (seconds < 1) return en ? 'under 1 s' : '不到 1 秒'
  if (whole < 60) return en ? `${whole} s` : `${whole} 秒`
  if (whole < 3600) return en ? `${Math.floor(whole / 60)} min ${whole % 60} s` : `${Math.floor(whole / 60)} 分 ${whole % 60} 秒`
  const minutes = Math.round(whole / 60)
  return en ? `${Math.floor(minutes / 60)} h ${minutes % 60} min` : `${Math.floor(minutes / 60)} 小时 ${minutes % 60} 分`
}

/** Days that pass near the black hole in one second on screen. */
export const daysPerSecond = (rate: number) => rate * UNIT_HOURS / 24
export const tidy = (value: number) => value < 1.5 ? '1' : String(Math.round(value))

/** The distance slider gives the closest part most of its length: it runs evenly in the height above the horizon. */
const low = Math.log(HOVER.min - 1), high = Math.log(HOVER.max - 1)
export const hoverAt = (share: number) => Math.round((1 + Math.exp(low + (high - low) * share)) * 100) / 100
export const hoverShare = (r: number) => (Math.log(Math.max(r, HOVER.min) - 1) - low) / (high - low)
