import { nightStops, type NightStop } from './night/story'

/** Rooms with a story of their own, reached through a door in the building. */
export const roomStops = ['lab', 'ct', 'projections', 'stack', 'pharmacy', 'ward', 'theatre'] as const
export type RoomStop = typeof roomStops[number]
export type HospitalStop = NightStop | RoomStop
export const isRoom = (stop: HospitalStop): stop is RoomStop => (roomStops as readonly string[]).includes(stop)
/** The scanner leads on to how a picture is made from it. The other rooms are one step each. */
export const tour = (stop: RoomStop): readonly RoomStop[] => stop === 'ct' || stop === 'projections' || stop === 'stack' ? ['ct', 'projections', 'stack'] : [stop]

/** Links shared before the hospital had one story still open at the nearest part of it. */
const moved: Record<string, HospitalStop> = {
  identity: 'triage', fork: 'exam', report: 'exam', timeline: 'morning', load: 'change', capacity: 'change', network: 'rooms', supply: 'rooms',
}
export function arriveAt(step: string | undefined): HospitalStop {
  const known = [...nightStops, ...roomStops].find(id => id === step)
  return known ?? (step && Object.hasOwn(moved, step) ? moved[step] : undefined) ?? 'hospital'
}
export const isOldLink = (step: string | undefined) => !!step && Object.hasOwn(moved, step)
