import { dayNumber, instant, local, type Site } from './calendar'
import type { View } from './camera'
import { direction, horizontal, RAD, rotate, wrap, type Sky, type lightsAt } from './model'

export const visits = ['none', 'birth', 'sydney', 'tromso', 'padua', 'quito'] as const
export type Visit = Exclude<(typeof visits)[number], 'none'>
export type Stop = Exclude<Visit, 'birth'>

// Rebuild from the local civil clock, including daylight saving in Sydney.
// Padua uses the proleptic Gregorian calendar and modern standard time.
export const padua = { zh: '帕多瓦', en: 'Padua', zone: 'Europe/Rome', lat: 45.4, lon: 11.86667 }
const itinerary: Record<Stop, [Site, number, number, number, number]> = {
  sydney: [{ zh: '悉尼', en: 'Sydney', zone: 'Australia/Sydney', lat: -33.91806, lon: 151.18323 }, 2027, 2, 6, 21 * 60 + 27],
  tromso: [{ zh: '特罗姆瑟', en: 'Tromsø', zone: 'Europe/Oslo', lat: 69.63508, lon: 18.99203 }, 2026, 12, 21, 12 * 60],
  padua: [padua, 1610, 1, 7, 18 * 60],
  quito: [{ zh: '基多', en: 'Quito', zone: 'America/Guayaquil', lat: -0.21304, lon: -78.502 }, 2026, 11, 9, 22 * 60],
}

export function destination(visit: Stop) {
  const [site, year, month, day, minute] = itinerary[visit]
  return { visit, site, ms: instant(site, dayNumber({ year, month, day }), minute) }
}

// A modified link can always show the specified sky. Only caption it
// when the position and local time still describe the same observation.
export function matchingVisit(id: (typeof visits)[number], site: Site, ms: number): Visit | undefined {
  if (id === 'none') return
  if (id === 'birth') return local(site, ms).minute === 21 * 60 ? id : undefined
  const stop = destination(id)
  return stop.ms === ms && site.zone === stop.site.zone && site.lat === stop.site.lat && site.lon === stop.site.lon
    ? id : undefined
}

export function frameVisit(id: Stop, sky: Sky, lights: ReturnType<typeof lightsAt>, portrait: boolean): View {
  // Preserve the horizon as we move between a broad polar landscape,
  // the feet of Orion high overhead, and the eastern sky in Padua.
  const point = (az: number, alt: number, focal: number, x = 0.634) => ({
    az, alt, focal, x: portrait ? 0.5 : x, y: (portrait ? 0.883 : 0.907) - 2 * focal * Math.tan(alt * RAD / 2),
  })
  if (id === 'tromso') return point(lights.sun.az, 21, portrait ? 0.94 : 1.19, 0.574)
  if (id === 'quito') return point(90, 30, portrait ? 0.87 : 0.96, 0.601)
  if (id === 'padua') return point(96, 23, portrait ? 0.713 : 0.785)
  const belt = horizontal(rotate(sky.rotation, direction(-84, -1)))
  return point(belt.az, 37, portrait ? 0.475 : 0.54, 0.613)
}

type Lights = ReturnType<typeof lightsAt>
// During a flight keep both disks on the sphere. The endpoints are always
// the actual topocentric ephemerides, also used for picking and sharing.
export function flightLight(from: Lights, to: Lights, k: number): Lights {
  if (from === to || k === 1) return to
  if (k === 0) return from
  const blend = (a: number, b: number) => a + k * (b - a)
  const disk = (a: Lights['sun'], b: Lights['sun']) => {
    const az = a.az + k * (wrap(b.az - a.az + 180) - 180)
    const apparent = blend(a.apparent, b.apparent)
    return { ...b, az, alt: blend(a.alt, b.alt), apparent, ray: direction(az, apparent) }
  }
  const sun = disk(from.sun, to.sun), moon = disk(from.moon, to.moon)
  // Avoid sending the planets across unrelated constellations during the flight.
  const planets = (k < 0.5 ? from : to).planets.slice()
  for (let i = 3; i < planets.length; i += 5) planets[i] += 12 * Math.sin(k * Math.PI) ** 2
  return {
    sun, moon, planets, towardSun: sun.ray,
    fraction: blend(from.fraction, to.fraction),
    moonRadius: blend(from.moonRadius, to.moonRadius),
    sunRadius: blend(from.sunRadius, to.sunRadius),
  }
}
