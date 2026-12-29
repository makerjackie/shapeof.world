import { RAD, type Vec } from './model.ts'

// Astronomical years include year zero. 2800 BCE is an easy date to
// remember, three years from the model's closest approach to Thuban.
export const thubanYear = -2799
export function poleStar(year: number) {
  if (Math.abs(year + 2796) < 950) return { hip: 68756, zh: '右枢', en: 'Thuban' }
  if (Math.abs(year - 2102) < 950) return { hip: 11767, zh: '勾陈一', en: 'Polaris' }
  if (Math.abs(year - 13597) < 1180) return { hip: 91262, zh: '织女一', en: 'Vega' }
}

// Vondrák, Capitaine & Wallace 2011, eq. (9), table 2. Periods in Julian
// centuries followed by the cosine and sine amplitudes of X,Y in arcseconds.
// prettier-ignore
const coefficients = [
  [256.75,-819.940624,75004.344875,81491.287984,1558.515853],
  [708.15,-8444.676815,624.033993,787.163481,7774.939698],
  [274.20,2600.009459,1251.136893,1251.296102,-2219.534038],
  [241.45,2755.175630,-1102.212834,-1257.950837,-2523.969396],
  [2309,-167.659835,-2660.664980,-2966.799730,247.850422],
  [492.20,871.855056,699.291817,639.744522,-846.485643],
  [396.10,44.769698,153.167220,131.600209,-1393.124055],
  [288.90,-512.313065,-950.865637,-445.040117,368.526116],
  [231.10,-819.415595,499.754645,584.522874,749.045012],
  [1610,-538.071099,-145.188210,-89.756563,444.704518],
  [620,-189.793622,558.116553,524.429630,235.934465],
  [157.87,-402.922932,-23.923029,-13.549067,374.049623],
  [220.30,179.516345,-165.405086,-210.157124,-171.330180],
  [1200,-9.814756,9.344131,-44.919798,-22.899655],
]
/** Mean equator pole in J2000 axes. In this chapter we keep the same
 * inertial field on screen, not the present-day pole at a fixed altitude. */
export function northPole(year: number): Vec {
  const t = (year - 2000) / 100
  let x = 5453.282155 + t * (0.4252841 - t * (0.00037173 + t * 0.000000152))
  let y = -73750.93035 - t * (0.7675452 + t * (0.00018725 - t * 0.000000231))
  for (const [period, cx, cy, sx, sy] of coefficients) {
    const a = (2 * Math.PI * t) / period,
      c = Math.cos(a),
      s = Math.sin(a)
    x += c * cx + s * sx
    y += c * cy + s * sy
  }
  x *= RAD / 3600
  y *= RAD / 3600
  return [x, y, Math.sqrt(1 - x * x - y * y)]
}
