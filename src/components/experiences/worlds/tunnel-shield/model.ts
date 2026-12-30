/** Metres, minutes and in-situ volumes. Measurements and design assumptions in SOURCES.md. */
export const shield = {
  diameter: 6.48,
  length: 8.05,
  liningOD: 6.2,
  liningID: 5.5,
  width: 1.2,
  segments: [20, 68.75, 67.5, 67.5, 67.5, 68.75],
  cutterRpm: 1.3,
  advance: 0.05,
  pressureKPa: 240,
  screwDiameter: 0.8,
  screwRpm: 12,
  flights: 12,
  jacks: 40,
} as const
export const TABLE_X = -3.16
export const screwFrom = [-9.306, 1.167, 0.175] as const
export const screwTo = [-1.257, -2.18, 0.175] as const
export const FACE_AREA = Math.PI * (shield.diameter / 2) ** 2
export const VOLUME = shield.width * FACE_AREA
export const RING_MINUTES = shield.width / shield.advance
export const TROUGH = 0.5 * 14 // i = K z₀, at 14 m axis depth in the example
export const MAGNIFICATION = 100
// Scenario assumptions. The screw is adjusted for one minute of one ring.
export const TRIM = 0.15
export const PRESSURE_SWING = 20
export const TRIM_MINUTES = 1
export const clamp = (value: number, lo = -1, hi = 1) => Math.max(lo, Math.min(hi, value))

/**
 * Compare identical rings. The operator changes the screw setting for ONE minute
 * of a stroke. For the rest, discharge matches the excavated volume. With no net
 * change of chamber inventory, excess discharge is drawn from the surrounding
 * soil. A deficit has the opposite sign. Repeating this comparison isn't undoing
 * settlement on the same street. Ignore additives, bulking, grout and creep.
 */
export function balance(setting: number) {
  const u = clamp(setting)
  const inlet = FACE_AREA * shield.advance
  const rate = inlet * (1 + TRIM * u)
  // Linearised exchange at the face. At steady chamber volume, the pressure
  // adjusts until incoming soil plus this exchange equals the discharge.
  const flowPerKPa = (inlet * TRIM) / PRESSURE_SWING
  const pressure = shield.pressureKPa - (rate - inlet) / flowPerKPa
  const exchange = (shield.pressureKPa - pressure) * flowPerKPa
  const extra = exchange * TRIM_MINUTES
  const lossArea = extra / shield.width
  const peak = lossArea / (Math.sqrt(2 * Math.PI) * TROUGH)
  return {
    pressure,
    exchange,
    inlet,
    rate,
    discharged: VOLUME + extra,
    lossArea,
    peak,
    screwRpm: (shield.screwRpm * rate) / inlet,
  }
}

/** Peck transverse profile. Positive is down. The mirror image for heave is illustrative. */
export function transverse(peak: number, y: number) {
  return peak * Math.exp(-0.5 * (y / TROUGH) ** 2)
}

// Standard normal CDF, Abramowitz & Stegun 26.2.17. The side view runs along
// the drive. The street behind the head has experienced more of the movement.
export function passed(x: number) {
  if (x === 0) return 0.5
  const d = Math.abs(x) / TROUGH,
    t = 1 / (1 + 0.2316419 * d)
  const tail =
    (Math.exp((-d * d) / 2) / Math.sqrt(2 * Math.PI)) *
    t *
    (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))))
  return x < 0 ? 1 - tail : tail
}

export function surface(peak: number, x: number, y = 0) {
  return transverse(peak, y) * passed(x)
}
