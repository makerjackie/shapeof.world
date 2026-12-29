import {
  AstroTime,
  Body,
  C_AUDAY,
  DeltaT_EspenakMeeus,
  e_tilt,
  Equator,
  SiderealTime,
  GeoMoon,
  HelioVector,
  type Observer,
} from 'astronomy-engine'
import { ecliptic, equatorial, harmonics } from './orbitBasis.ts'
import coefficients from './secular.json' with { type: 'json' }

// Horizons quantity 30 in seconds, every Julian century from J−3000 to
// J1800. The much less certain ancient rotations are a convention, not
// observations. TDB−TT (milliseconds) is negligible for this application.
// prettier-ignore
const offsets = [
  73314.39,70309.91,67368.35,64489.71,61673.98,58921.16,56231.26,53604.28,
  51040.21,48539.05,46100.81,43725.49,41413.08,39163.59,36977.01,34853.35,
  32792.60,30794.76,28859.85,26987.84,25178.75,23432.58,21749.32,20125.15,
  18538.01,17003.84,15532.92,14135.55,12822.05,11602.70,10482.08,9441.76,
  8457.58,7505.39,6561,5609.30,4671.38,3777.37,2957.41,2241.64,1660.21,
  1230.74,920.73,685.76,485.61,294.60,110.47,14.79,18.62,
]
export function clockOffset(ut: number) {
  // As in the Horizons observer table, no speculative leap seconds.
  if (ut >= 6209.5) return 69.184
  const u = Math.max(0, ut / 36525 + 50),
    i = Math.floor(u),
    t = u - i
  if (i >= 47) return DeltaT_EspenakMeeus(ut)
  const a = offsets[i],
    b = offsets[i + 1]
  const da = i ? 0.5 * (b - offsets[i - 1]) : b - a - 0.5 * (offsets[2] - 2 * b + a)
  const db = 0.5 * (offsets[i + 2] - a)
  const interpolated = a + (b - a) * t * t * (3 - 2 * t) + t * (1 - t) * ((1 - t) * da - t * db)
  return i === 46 ? interpolated * (1 - t) + t * DeltaT_EspenakMeeus(ut) : interpolated
}

// Keep this choice of TT local. A global SetDeltaTFunction would affect
// other experiences loaded in the same browser.
export class Epoch extends AstroTime {
  constructor(utc: Date | number) {
    super(utc)
    this.tt = this.ut + clockOffset(this.ut) / 86400
  }
  override AddDays(days: number) {
    return new Epoch(this.ut + days)
  }
}

// The Horizons observer convention and Astronomy Engine use different
// polynomials for mean sidereal time. Keep the engine's equation of the
// equinoxes and apply the difference in mean angle to the local meridian.
// Use the same meridian for both diurnal parallax and the sky rotation.
export function meridianOffset(time: AstroTime) {
  const centuries = time.ut / 36525
  const blend = Math.min(1, (Math.abs(centuries) - 2.5) / 2.5)
  if (blend <= 0) return 0
  const meanSeconds =
    67310.548 + (3155760000 + 8640184.812866) * centuries + (0.093104 - 0.0000062 * centuries) * centuries * centuries
  const difference = (meanSeconds + e_tilt(time).ee) / 240 - SiderealTime(time) * 15
  return (difference - 360 * Math.round(difference / 360)) * blend
}

function correction(body: Body, time: AstroTime) {
  const rows = coefficients[body as keyof typeof coefficients]
  if (!rows) return [0, 0, 0]
  const p = body === Body.Moon ? GeoMoon(time) : HelioVector(body, time)
  const [x, y] = ecliptic(p.x, p.y, p.z)
  const lon = Math.atan2(y, x),
    c = Math.cos(lon),
    s = Math.sin(lon)
  const terms = harmonics(body, time.tt, lon)
  let u = 0,
    v = 0,
    z = 0
  for (let i = 0; i < terms.length; ++i) {
    const a = terms[i] * 1e-10
    u += a * rows[i][0]
    v += a * rows[i][1]
    z += a * rows[i][2]
  }
  return equatorial(u * c - v * s, u * s + v * c, z)
}

/** Topocentric apparent direction in J2000 axes. For remote epochs, add
 * the small secular residuals of the heliocentric orbits (geocentric for
 * the Moon) without touching the observer, aberration or nutation. */
export function topocentric(body: Body, time: AstroTime, observer: Observer) {
  const { vec, dist } = Equator(body, time, observer, false, true)
  const years = Math.abs(time.tt) / 365.25
  if (years <= 250) return { vec, dist }
  const factor = Math.min(1, (years - 250) / 250)
  const lunar = body === Body.Moon
  const a = correction(body, lunar ? time : time.AddDays(-dist / C_AUDAY))
  const b = lunar ? [0, 0, 0] : correction(Body.Earth, time)
  const x = vec.x + factor * (a[0] - b[0]),
    y = vec.y + factor * (a[1] - b[1]),
    z = vec.z + factor * (a[2] - b[2])
  return { vec: { x, y, z }, dist: Math.hypot(x, y, z) }
}
