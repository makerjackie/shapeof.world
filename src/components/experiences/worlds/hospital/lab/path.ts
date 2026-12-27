/** Normalized story time. The model and its foley share these contact frames.
 * This is a wayfinding animation, not a timetable for clinical equipment. */
export const LAB = {
  reader: 0.2,
  read: 0.265,
  depart: 0.3,
  dock: 0.55,
  transfer: 0.72,
  parked: 0.86,
  checked: 0.96,
  tubeY: 0.952,
  laneZ: 0.43,
} as const

export function ease(a: number, b: number, p: number) {
  const u = Math.max(0, Math.min(1, (p - a) / (b - a)))
  return u * u * (3 - 2 * u)
}

/** Sample remains in its dock after the report is sent. Only information moves on. */
export function sampleX(progress: number) {
  return -3.02 + 1.16 * ease(0, LAB.reader, progress)
    + 1.98 * ease(LAB.depart, LAB.dock, progress)
    + 1.52 * ease(LAB.transfer, LAB.parked, progress)
}
