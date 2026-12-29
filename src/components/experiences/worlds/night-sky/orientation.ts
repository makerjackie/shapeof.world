import { RAD, wrap } from './model'

/** W3C device orientation Z-X′-Y″. Project the rear-facing normal -Z
 * into east, north, up. Screen orientation doesn't change the normal. */
export function aimAt(alpha: number, beta: number, gamma: number) {
  const a = alpha * RAD,
    b = beta * RAD,
    g = gamma * RAD
  const east = -Math.cos(a) * Math.sin(g) - Math.sin(a) * Math.sin(b) * Math.cos(g)
  const north = -Math.sin(a) * Math.sin(g) + Math.cos(a) * Math.sin(b) * Math.cos(g)
  const up = -Math.cos(b) * Math.cos(g)
  return { az: wrap(Math.atan2(east, north) / RAD), alt: Math.atan2(up, Math.hypot(east, north)) / RAD }
}
type Sensor = typeof DeviceOrientationEvent & { requestPermission?: (absolute?: boolean) => Promise<PermissionState> }
export function supported() {
  return (
    window.isSecureContext &&
    typeof DeviceOrientationEvent !== 'undefined' &&
    (matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0) &&
    ('ondeviceorientationabsolute' in window ||
      !!(DeviceOrientationEvent as Sensor).requestPermission ||
      'webkitCompassHeading' in DeviceOrientationEvent.prototype)
  )
}

export async function watchSky(signal: AbortSignal, point: (az: number, alt: number) => void, unavailable: () => void) {
  try {
    const api = DeviceOrientationEvent as Sensor
    if (api.requestPermission && (await api.requestPermission(true)) !== 'granted') {
      if (!signal.aborted) unavailable()
      return
    }
    if (signal.aborted) return
    const timer = window.setTimeout(unavailable, 3000)
    signal.addEventListener('abort', () => clearTimeout(timer), { once: true })
    const sensor = (event: Event) => {
      const { alpha, beta, gamma, absolute, webkitCompassHeading } = event as DeviceOrientationEvent & {
        webkitCompassHeading?: number
      }
      if (document.hidden || beta === null || gamma === null || alpha === null) return
      if (!absolute && event.type !== 'deviceorientationabsolute' && !Number.isFinite(webkitCompassHeading)) return
      const { az, alt } = aimAt(
        absolute || webkitCompassHeading === undefined ? alpha : -webkitCompassHeading,
        beta,
        gamma,
      )
      if (!Number.isFinite(az) || !Number.isFinite(alt)) return
      clearTimeout(timer)
      point(az, alt)
    }
    window.addEventListener('deviceorientationabsolute', sensor, { signal })
    window.addEventListener('deviceorientation', sensor, { signal })
  } catch {
    if (!signal.aborted) unavailable()
  }
}
