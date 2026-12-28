/** One idealized 15-minute storm for both catchments. Each pair is an
 * exclusive end time in model seconds and a constant intensity in mm/h.
 * The hyetograph integrates to 28.2 mm. Each catchment applies its own losses. */
export const STORM_SECONDS = 900

const bands = [
  [120, 84],
  [300, 132],
  [540, 156],
  [720, 120],
  [STORM_SECONDS, 48],
] as const

export function rainAt(seconds: number): number {
  if (seconds >= 0) {
    for (const [end, rate] of bands) if (seconds < end) return rate
  }
  return 0
}
