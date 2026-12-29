import { cases, ZHOU, type Night } from './model'
import type { Shot } from './engine'
import { FLOORS } from './places'
import type { NightStop } from './story'

// 0 keeps the light of that hour. .5 halves the displayed brightness.
// CT, emergency, laboratory and pharmacy, theatre, two wards, roof.
const opening  = [.28, 0, .24, .24, .12, .12, .25]
const triage   = [.5, 0, .5, .5, .5, .5, .5]
const draw     = [.44, 0, .3, .5, .5, .5, .5]
const lab      = [.45, .49, 0, .5, .5, .5, .5]
const scan     = [0, .64, .55, .5, .5, .5, .5]
const upstairs = [.46, .32, .5, .5, 0, 0, .41]
const linked   = [.5, 0, .5, .5, 0, 0, .42]
const rooms    = [0, .42, 0, 0, .42, 0, .37]
const isolated = FLOORS.map((_, k) => opening.map((_, i) => i === k ? 0 : .56))

export const showsWard = (shot: Shot) => shot.y + shot.h / 2 >= FLOORS[4] + 1.5

/** Follow the same events as the trolley and sample. At handover both the
 * bed that was vacated and the bay it frees are part of the explanation. */
export function floorFocus(stop: NightStop, night: Night, minute: number, picked?: number, shot?: Shot): readonly number[] {
  if (picked !== undefined && isolated[picked]) return isolated[picked]
  const z = night.paths[ZHOU]
  switch (stop) {
    case 'hospital': return opening
    case 'triage': return triage
    case 'exam':
      if (z.scan && minute >= z.scan[0] && minute < z.scan[1]) return scan
      if (minute >= z.enter + cases[ZHOU].see && minute < z.decided - cases[ZHOU].decide) return lab
      return draw
    // The close-up begins at Zhou's bed. Let the light move upstairs
    // once at least the first row of ward beds has entered the frame.
    case 'board': return shot && !showsWard(shot) ? linked : upstairs
    case 'morning': return linked
    case 'change':
      if (night.change === 'bay') return triage
      if (night.change === 'bed') return upstairs
      if (night.change === 'early') return lab
      return linked
    case 'rooms': return rooms
  }
}

export function fadeFloors(weights: Float32Array, target: readonly number[], dt: number, snap: boolean) {
  const k = snap ? 1 : 1 - Math.exp(-4.6 * dt)
  for (let i = 0; i < target.length; i++) {
    const remaining = target[i] - weights[i]
    weights[i] = Math.abs(remaining) < .002 ? target[i] : weights[i] + k * remaining
  }
}
