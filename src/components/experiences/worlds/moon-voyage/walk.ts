/** The guide's marks are derived from the playhead. Scrubbing, sharing,
 * free playback and pressing Next must always agree about the current step. */
import { chapterAt, chapters, rideSeconds, startOf, type ChapterId } from './mission'
import { rideWords } from './words'

export type Section = 'launch' | 'moon' | 'pilot' | 'return' | 'parts'
type Watch = { id: string; chapter: Section; title: string; ride: number; seek: number; seconds: number }

/** The camera cuts and the short captions already tell us where to pause.
 * Limit each chapter to a handful of marks, also usable on touch screens. */
const marks: Record<ChapterId, [Section, number[]]> = {
  pad: ['launch', [0, 1]], climb: ['launch', [0]], stage: ['launch', [0, 2]], orbit: ['launch', [0]],
  tli: ['moon', [0, 1]], coast: ['moon', [0]], moon: ['moon', [0, 2]], land: ['moon', [0, 2, 3]],
  lift: ['return', [0]], meet: ['return', [0, 1]], home: ['return', [0, 3]], entry: ['return', [0, 3, 4]],
}

export const watch: Watch[] = chapters.flatMap(({ id }) => {
  const [chapter, points] = marks[id]
  return points.map(i => {
    const line = rideWords[id].lines[i]
    const offset = id === 'land' && i === 2 ? 16.01 : line.from
    const ride = startOf(id) + offset / rideSeconds
    return { chapter, id: id + '-' + i, title: line.title, ride, seek: ride, seconds: 0 }
  })
})

// Jump just past the cut when selecting a mark. Playback itself always runs
// through the preceding darkness, engine start or parachute deployment.
const reveal: Record<string, number> = {
  'stage-0': 2.97, 'stage-2': 23.15, 'tli-0': 1.81, 'tli-1': 13.92,
  'moon-0': 3.61, 'moon-2': 21.62, 'land-0': 3.41,
  'meet-1': 8.65, 'home-0': 1.51, 'home-3': 20.91,
  'entry-0': 4.52, 'entry-3': 22.6, 'entry-4': 32.44,
}

for (const [index, point] of watch.entries()) {
  const time = reveal[point.id]
  if (time !== undefined) point.seek = startOf(chapterAt(point.ride).chapter.id) + time / rideSeconds
  // Allow the scene's own playback to carry a guided tour to the next mark.
  point.seconds = Math.ceil(((watch[index + 1]?.ride ?? 1) - point.ride) * rideSeconds) + 2
}

export function watching(ride: number) {
  const id = chapterAt(ride).chapter.id
  return watch.filter(step => step.id.startsWith(id + '-')).reduce((at, step) => ride >= step.ride - 0.0011 / rideSeconds ? step : at).id
}
