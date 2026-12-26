/**
 * JPL, https://ssd.jpl.nasa.gov/planets/approx_pos.html, tables 1, 2a & 2b.
 * AU, degrees, Julian centuries from J2000. Mean ecliptic and equinox of J2000.
 * The Earth entry is the Earth–Moon barycentre. Civil days stand in for TDB
 * here, a roughly minute-scale offset far below the graphical resolution.
 */
import type { PlanetId } from './bodies'
import type { OrbitalElements } from './orbital-model'

type Row = readonly [number, number, number, number, number, number]
type Table = Record<PlanetId, Row>
// a, e, inclination, mean longitude, longitude of perihelion, ascending node
const SHORT: Table = {
  mercury: [0.38709927, 0.20563593, 7.00497902, 252.2503235, 77.45779628, 48.33076593],
  venus: [0.72333566, 0.00677672, 3.39467605, 181.9790995, 131.60246718, 76.67984255],
  earth: [1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0],
  mars: [1.52371034, 0.0933941, 1.84969142, -4.55343205, -23.94362959, 49.55953891],
  jupiter: [5.202887, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909],
  saturn: [9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448],
  uranus: [19.18916464, 0.04725744, 0.77263783, 313.23810451, 170.9542763, 74.01692503],
  neptune: [30.06992276, 0.00859048, 1.77004347, -55.12002969, 44.96476227, 131.78422574],
}
const SHORT_RATE: Table = {
  mercury: [3.7e-7, 0.00001906, -0.00594749, 149472.67411175, 0.16047689, -0.12534081],
  venus: [0.0000039, -0.00004107, -0.0007889, 58517.81538729, 0.00268329, -0.27769418],
  earth: [0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0],
  mars: [0.00001847, 0.00007882, -0.00813131, 19140.30268499, 0.44441088, -0.29257343],
  jupiter: [-0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106],
  saturn: [-0.0012506, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794],
  uranus: [-0.00196176, -0.00004397, -0.00242939, 428.48202785, 0.40805281, 0.04240589],
  neptune: [0.00026291, 0.00005105, 0.00035372, 218.45945325, -0.32241464, -0.00508664],
}
const LONG: Table = {
  mercury: [0.38709843, 0.20563661, 7.00559432, 252.25166724, 77.45771895, 48.33961819],
  venus: [0.72332102, 0.00676399, 3.39777545, 181.9797085, 131.76755713, 76.67261496],
  earth: [1.00000018, 0.01673163, -0.00054346, 100.46691572, 102.93005885, -5.11260389],
  mars: [1.52371243, 0.09336511, 1.85181869, -4.56813164, -23.91744784, 49.71320984],
  jupiter: [5.20248019, 0.0485359, 1.29861416, 34.33479152, 14.27495244, 100.29282654],
  saturn: [9.54149883, 0.05550825, 2.49424102, 50.07571329, 92.86136063, 113.63998702],
  uranus: [19.18797948, 0.0468574, 0.77298127, 314.20276625, 172.43404441, 73.96250215],
  neptune: [30.06952752, 0.00895439, 1.7700552, 304.22289287, 46.68158724, 131.78635853],
}
const LONG_RATE: Table = {
  mercury: [0, 0.00002123, -0.00590158, 149472.67486623, 0.15940013, -0.12214182],
  venus: [-2.6e-7, -0.00005107, 0.00043494, 58517.8156026, 0.05679648, -0.27274174],
  earth: [-3e-8, -0.00003661, -0.01337178, 35999.37306329, 0.3179526, -0.24123856],
  mars: [9.7e-7, 0.00009149, -0.00724757, 19140.29934243, 0.45223625, -0.26852431],
  jupiter: [-0.00002864, 0.00018026, -0.00322699, 3034.90371757, 0.18199196, 0.13024619],
  saturn: [-0.00003065, -0.00032044, 0.00451969, 1222.11494724, 0.54179478, -0.25015002],
  uranus: [-0.00020455, -0.0000155, -0.00180155, 428.49512595, 0.09266985, 0.05739699],
  neptune: [0.00006447, 0.00000818, 0.000224, 218.46515314, 0.01009938, -0.00606302],
}
// b, c, s, f. The last three contribute periodic terms to the mean anomaly.
const EXTRA: Partial<Record<PlanetId, readonly [number, number, number, number]>> = {
  jupiter: [-0.00012452, 0.0606406, -0.35635438, 38.35125],
  saturn: [0.00025899, -0.13434469, 0.87320147, 38.35125],
  uranus: [0.00058331, -0.97731848, 0.17689245, 7.67025],
  neptune: [-0.00041348, 0.68346318, -0.10162547, 7.67025],
}

export const longSpan = (start: number, days = 0) => start < -2 * 36525 || start + days >= .5 * 36525

/** Select one fit for a whole experiment. Switching fits in 2050 creates a visible discontinuity. */
export function elementsAt(id: PlanetId, days: number, long = longSpan(days)): OrbitalElements {
  const t = days / 36525
  const p = (long ? LONG : SHORT)[id], rate = (long ? LONG_RATE : SHORT_RATE)[id]
  let L = p[3] + rate[3] * t
  const terms = long && EXTRA[id]
  if (terms) {
    const [b, c, s, f] = terms, angle = f * t * Math.PI / 180
    L += b * t * t + c * Math.cos(angle) + s * Math.sin(angle)
  }
  return { a: p[0] + rate[0] * t, e: p[1] + rate[1] * t, i: p[2] + rate[2] * t, L, lp: p[4] + rate[4] * t, node: p[5] + rate[5] * t }
}
