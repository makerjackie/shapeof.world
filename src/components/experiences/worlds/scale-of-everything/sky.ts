/**
 * Where everything in the sky is at the moment of the picture: 25 July 2026, 08:40 UTC, looking straight down on the lotus pond.
 * Planets: Standish, "Keplerian Elements for Approximate Positions of the Major Planets" (JPL), Table 1. Moon: Meeus, Astronomical Algorithms, ch. 47.
 * Everything comes out in the directions of the picture: x to the right (east), y up (north), z towards the eye.
 */
export type Vec = [number, number, number]
export const AU = 1.495978707e11, PARSEC = 3.0857e16
const DEG = Math.PI / 180, JD = 2461246.5 + 8.6667 / 24, CENTURY = (JD - 2451545) / 36525
/** Ecliptic (J2000) to the picture; worked out in tools/frame.py. */
const VIEW = [[0.222816, -0.894649, 0.387243], [0.4932, 0.446094, 0.746829], [-0.840896, 0.024583, 0.540637]]
export const turn = (v: Vec): Vec => VIEW.map(r => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]) as Vec
/** Which way the pole of the planets' orbits points in the picture. */
export const POLE: Vec = [VIEW[0][2], VIEW[1][2], VIEW[2][2]]
export const CENTRE_OF_GALAXY: Vec = [0.8395, -0.5425, -0.0304]

type Orbit = [a: number, e: number, incline: number, node: number, peri: number, anomaly: number]
const TABLE: Record<string, [number[], number[]]> = {
  mercury: [[0.38709927, 0.20563593, 7.00497902, 252.2503235, 77.45779628, 48.33076593], [0.00000037, 0.00001906, -0.00594749, 149472.67411175, 0.16047689, -0.12534081]],
  venus: [[0.72333566, 0.00677672, 3.39467605, 181.9790995, 131.60246718, 76.67984255], [0.0000039, -0.00004107, -0.0007889, 58517.81538729, 0.00268329, -0.27769418]],
  earth: [[1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0], [0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0]],
  mars: [[1.52371034, 0.0933941, 1.84969142, -4.55343205, -23.94362959, 49.55953891], [0.00001847, 0.00007882, -0.00813131, 19140.30268499, 0.44441088, -0.29257343]],
  jupiter: [[5.202887, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909], [-0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106]],
  saturn: [[9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448], [-0.0012506, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794]],
  uranus: [[19.18916464, 0.04725744, 0.77263783, 313.23810451, 170.9542763, 74.01692503], [-0.00196176, -0.00004397, -0.00242939, 428.48202785, 0.40805281, 0.04240589]],
  neptune: [[30.06992276, 0.00859048, 1.77004347, -55.12002969, 44.96476227, 131.78422574], [0.00026291, 0.00005105, 0.00035372, 218.45945325, -0.32241464, -0.02508219]],
}
const elements = (name: string): Orbit => { const [at, rate] = TABLE[name], v = at.map((x, i) => x + rate[i] * CENTURY); return [v[0], v[1], v[2], v[5], v[4] - v[5], v[3] - v[4]] }
function spin([, , incline, node, peri]: Orbit, x: number, y: number): Vec {
  const cw = Math.cos(peri * DEG), sw = Math.sin(peri * DEG), cO = Math.cos(node * DEG), sO = Math.sin(node * DEG), cI = Math.cos(incline * DEG), sI = Math.sin(incline * DEG)
  return turn([(cw * cO - sw * sO * cI) * x + (-sw * cO - cw * sO * cI) * y, (cw * sO + sw * cO * cI) * x + (-sw * sO + cw * cO * cI) * y, sw * sI * x + cw * sI * y])
}
function kepler(m: number, e: number) { let M = (m * DEG) % (2 * Math.PI); if (M > Math.PI) M -= 2 * Math.PI; if (M < -Math.PI) M += 2 * Math.PI; let E = e > 0.8 ? Math.PI * Math.sign(M || 1) : M + e * Math.sin(M); for (let i = 0; i < 60; i++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E)); return E }
const point = (o: Orbit, E: number) => spin(o, o[0] * (Math.cos(E) - o[1]), o[0] * Math.sqrt(1 - o[1] * o[1]) * Math.sin(E))
/** From the Sun, in astronomical units. */
export const planet = (name: string): Vec => { const o = elements(name); return point(o, kepler(o[5], o[1])) }
/** The way it has come, starting where it is now and going back once around. */
export function path(o: Orbit, n: number): Vec[] { const E = kepler(o[5], o[1]); return Array.from({ length: n + 1 }, (_, i) => point(o, E - (i / n) * 2 * Math.PI)) }
export const planetPath = (name: string, n: number) => path(elements(name), n)
/** Far travellers, rounded from the JPL Small-Body Database: Sedna, comets Hale-Bopp, Hyakutake and Bernardinelli-Bernstein. The last number, where they are along the way, is rough. */
export const FAR: Record<string, Orbit> = { sedna: [506, 0.8496, 11.93, 144.4, 311.3, -1.6], bopp: [182, 0.99498, 89.43, 282.47, 130.59, 4.2], hyakutake: [1700, 0.99989, 124.92, 188.05, 130.17, 0.16], unnamed: [21000, 0.99948, 95.47, 190, 326.25, -0.001] }
/** From the Earth, in metres. */
export function moon(): Vec {
  const T = CENTURY, D = (297.8501921 + 445267.1114034 * T) * DEG, M = (357.5291092 + 35999.0502909 * T) * DEG, P = (134.9633964 + 477198.8675055 * T) * DEG, F = (93.272095 + 483202.0175233 * T) * DEG, { sin, cos } = Math
  const l = (218.3164477 + 481267.88123421 * T + 6.289 * sin(P) + 1.274 * sin(2 * D - P) + 0.658 * sin(2 * D) + 0.214 * sin(2 * P) - 0.186 * sin(M) - 0.114 * sin(2 * F) - 1.39697 * T) * DEG, b = (5.128 * sin(F) + 0.281 * sin(P + F) + 0.278 * sin(P - F) + 0.173 * sin(2 * D - F)) * DEG
  const r = (385001 - 20905 * cos(P) - 3699 * cos(2 * D - P) - 2956 * cos(2 * D) - 570 * cos(2 * P)) * 1000; return turn([r * cos(b) * cos(l), r * cos(b) * sin(l), r * sin(b)])
}
/** Voyager 1 in July 2026: about 171 times as far from the Sun as we are. */
export const VOYAGER: Vec = [0.8866 * 171, -0.026 * 171, 0.4619 * 171]
/** Near stars and neighbours, from us; stars in parsecs, galaxies in millions of them. */
export const STARS: [string, Vec][] = [['比邻星', [0.2489, -1.2719, -0.1161]], ['天狼星', [-2.5242, -0.6202, -0.4447]], ['巴纳德星', [1.772, -0.084, 0.441]], ['织女星', [5.9718, 3.9607, 2.7628]], ['牛郎星', [4.8996, 1.3405, -0.7171]], ['大角星', [3.8161, -1.827, 10.4349]], ['毕宿五', [-16.2386, 10.5096, -6.4819]], ['昴星团', [-86.19, 93.294, -49.17]], ['北极星', [-0.8, 114.64, 65.44]], ['参宿四', [-161.6, 39.1, -24.06]]]
export const GALAXIES: [string, Vec][] = [['仙女座星系', [0.022, 0.7364, -0.2439]], ['三角座星系', [-0.136, 0.7452, -0.4051]], ['大麦哲伦云', [-0.016, -0.0371, -0.0293]], ['小麦哲伦云', [-0.0001, -0.0416, -0.0455]], ['M81 星系', [-0.9027, 2.4522, 2.5196]], ['室女座星系团', [-1.4439, -5.0343, 15.5413]]]
export function random(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }
