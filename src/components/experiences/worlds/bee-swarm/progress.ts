import { readBoolean, readNumber, readOption, readPattern, type ShareState } from '~/lib/share-state'
import { VOTE_PATTERN } from './court'
import { arrivals, result, type Quorum, type End } from './decision'
import { FIRST, NEAR, FAR, DEG, clamp, shots, smooth, type Shot, type Site } from './model'
import { EMPTY } from './flight'
import { LANDED } from './route'

export type View = {
  shot: Shot
  site: Site
  time: number
  steer: number
  trail: string
  revealed: boolean
  better: End
  votes: string
  need: Quorum
  shown: boolean
}

export function readView(data: Record<string, string>): View {
  const shot = readOption(data, 'step', shots, 'cluster')
  const need = Number(readOption(data, 'need', ['5', '15', '25', '35'], '25')) as Quorum
  const time = readNumber(data, 'time', 0, { min: 0, max: duration(shot, need) })
  const revealed = readBoolean(data, 'inside', false)
  return {
    shot,
    need,
    time,
    revealed,
    site: {
      bearing: readNumber(data, 'angle', FIRST.bearing / DEG, { min: -180, max: 180 }) * DEG,
      metres: readNumber(data, 'metres', FIRST.metres, { min: NEAR, max: FAR }),
    },
    steer: readNumber(data, 'steer', 0, { min: -1, max: 1 }),
    votes: shot === 'vote' ? readPattern(data, 'votes', VOTE_PATTERN, '') : '',
    better: Number(readOption(data, 'best', ['0', '1'], '0')) as End,
    trail: ['wall', 'more', 'end'].map((k) => readPattern(data, k, /^(?:[a-zA-Z0-9_-]{2}){1,32}$/, '')).join(''),
    shown: readBoolean(data, 'seen', false) && (shot === 'dance' || shot === 'vote'),
  }
}

export function share(view: View): ShareState {
  const { shot, site, time, steer, trail, revealed, better, need, shown } = view
  const state: ShareState = { step: shot }
  if (shot === 'scout') return { ...state, time, steer }
  if (shot === 'measure')
    return { ...state, wall: trail.slice(0, 64), more: trail.slice(64, 128), end: trail.slice(128), inside: revealed }
  if (shot === 'dance') return { ...state, angle: site.bearing / DEG, metres: site.metres, seen: shown }
  if (shot === 'vote') return { ...state, best: better, votes: view.votes, seen: shown }
  if (shot === 'quorum') return { ...state, best: better, need, time }
  if (shot === 'flight') return { ...state, time }
  return state
}
const visits = new Map<Quorum, ReturnType<typeof arrivals>>()
export function meeting(need: Quorum, time: number) {
  let log = visits.get(need)
  if (!log) {
    log = arrivals(need)
    visits.set(need, log)
  }
  const reached = log[log.length - 1].at
  const returnHome = reached + 0.42
  let count = 0
  for (const event of log) {
    if (event.at > time) break
    count = event.count
  }
  return {
    log,
    count,
    reached,
    returnHome,
    side: result(need).winner,
    home: smooth((time - returnHome) / 1.21),
    heat: smooth((time - returnHome - 1.05) / 1.38),
    ready: time >= returnHome + 2.43,
  }
}
export function duration(shot: Shot, need: Quorum) {
  if (shot === 'quorum') return meeting(need, 0).returnHome + 2.83
  return shot === 'scout' ? LANDED : shot === 'flight' ? EMPTY : 0
}
export function stage(view: View, reveal: number) {
  const { shot, time, need, revealed, shown } = view
  if (shot === 'quorum') return meeting(need, time).ready
  if (shot === 'scout' || shot === 'flight') return time >= duration(shot, need)
  if (shot === 'measure') return revealed && reveal >= 1
  return shown
}

/** Each press stops on a legible view. With reduced motion the same choices
 * expose stills, with no running camera, particles or automatic navigation. */
export function forward(shot: Shot, need: Quorum, time: number, still: boolean) {
  const end = duration(shot, need)
  const breaks: number[] =
    shot === 'scout'
      ? still
        ? [2.63, 4.47, 7.54]
        : time < 5
          ? [6.18]
          : []
      : shot === 'flight'
        ? [2.41, 6.12, 10.85, 15.49]
        : shot === 'quorum'
          ? [meeting(need, 0).reached]
          : []
  return clamp(breaks.find((v) => v > time + (still ? 0.001 : 0.89)) ?? end, time, end)
}
