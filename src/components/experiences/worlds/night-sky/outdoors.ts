import { airSamples } from '~/lib/ambient-audio'

/** Wind in the trees. The loop has no insect calls or rhythmic gusts. */
export function outdoors(sampleRate: number, duration: number, seed = 5129) {
  const length = Math.round(duration * sampleRate)
  return [airSamples(sampleRate, length, seed), airSamples(sampleRate, length, seed + 1)]
}
