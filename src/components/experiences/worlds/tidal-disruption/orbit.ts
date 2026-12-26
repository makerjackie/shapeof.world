/**
 * Numbers for a sunlike star near a black hole. Lengths in radii of the Sun, masses in Suns,
 * G = 1: one unit of time is 1593 seconds. Sources for every number are in SOURCE.md.
 */

export const SUN_KM = 695_700, GM_SUN = 1.32712440018e11, LIGHT = 299_792.458, AU = 149_597_870.7
/** Seconds in one unit of time: √(R³/GM) of the Sun. */
export const UNIT = Math.sqrt(SUN_KM ** 3 / GM_SUN), DAY = 86_400 / UNIT
/** Radius of a hole that does not spin, in radii of the Sun. */
export const holeRadius = (suns: number) => (2 * GM_SUN * suns) / (LIGHT * LIGHT * SUN_KM)
/** Where the tide beats the gravity at the surface of a sunlike star (Hills 1975, Rees 1988). */
export const tearRadius = (suns: number) => Math.cbrt(suns)
/** From here on the tearing line lies inside a hole that does not spin. */
export const EVEN = (1 / holeRadius(1)) ** 1.5
/** When the first pieces come back, in days, for a sunlike star (Rees 1988; Gezari 2021, eq. 4). */
export const firstBack = (suns: number) => (Math.PI * Math.sqrt(suns / 2)) / DAY

/** Brightness of AT2019qiz, t days after its brightest, in erg each second: peak-normalized approximation to the two slopes in Nicholl et al. (2020), section 5.1. */
export const PEAK = 3.6e43, BEFORE = 30.6, SUNLIGHT = 3.828e33
export const bright = (t: number) => { const x = (t + BEFORE) / BEFORE; return x <= 0 ? 0 : PEAK * (x < 1 ? x ** 1.99 : x ** -2.54) }
