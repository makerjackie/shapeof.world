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

/** The normal quality monitor first sheds excess density. A single slow
 * frame (such as waking from a long hold) is never enough to go below
 * one backing pixel per CSS pixel. Text and the ECG use separate layers. */
export function lowerHeartDensity(limit: number, screen: number, samples: readonly number[]) {
  const current = Math.min(limit, Math.max(1, screen || 1))
  const slow = samples.length >= 6 && samples.filter(fps => fps < 25).length > samples.length * .75
  if (current > 1) return Math.max(1, current - (slow ? .65 : .35))
  return slow ? Math.min(.85, current) : limit
}
