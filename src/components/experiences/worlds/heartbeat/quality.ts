type Hints = {
  hardwareConcurrency?: number; deviceMemory?: number
  connection?: { saveData?: boolean; effectiveType?: string }
}

/** Keep all four valves, both cuts and the clock on small devices. Forgo the
 * second, larger texture set and supersampling before sacrificing anatomy. */
export function limitedHeart(hints: Hints) {
  const { hardwareConcurrency: cores, deviceMemory: gib, connection } = hints
  return !!connection?.saveData || !!connection?.effectiveType?.endsWith('2g')
    || (cores !== undefined && cores > 0 && cores <= 4)
    || (gib !== undefined && gib > 0 && gib <= 4)
}
