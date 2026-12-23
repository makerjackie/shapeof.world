/** Lengths for the Voyager journey, where everything shares one scale. */
export const AU_KM = 149597870.7
export const UNITS_PER_AU = 12
export const kmToUnits = (km: number) => (km / AU_KM) * UNITS_PER_AU
