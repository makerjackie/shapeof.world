import { POSES, ZOOM_CHAIN, type Shot } from './shots'

/** The world opens on a corner of the chip: the power ring's 45° corner and the motto “Sailing
 * The ICs”. The whole die is what zooming out from it shows. */
export const OPENING_SHOT: Shot = 'corner'
/** The shot buttons, the opening first; the whole die after it, as the view zoomed out. */
export const SHOT_BUTTONS: Shot[] = ['corner', 'die', 'cells', 'scan']
/** What the opening asks the user to try next: zoom out to see the whole chip. */
export const NEXT_FROM_OPENING: Shot = 'die'

/** Seconds a flight between two shots can take (see `flightSeconds` in shots.ts), with a margin. */
const FLIGHT = 3.6
const gap = (exag: number, shot: Shot) => Math.abs(Math.log(exag / POSES[shot].exag))

/** Which shot the camera is showing, judged by the vertical exaggeration (each shot has its own,
 * and it eases between them along every path). While the wheel rides from a shot toward its
 * neighbour along die → corner → cell, the nearer one; during a flight after a button, the
 * nearer of where it left and where it goes. `null` while flying: the buttons keep the target. */
export function shotOnScreen(shot: Shot, exag: number, flight: { from: Shot; at: number } | null, now: number): { near: Shot; flying: boolean } {
  if (flight && flight.from !== shot && now - flight.at < FLIGHT * 1000 && gap(exag, shot) > 0.02) {
    return { near: gap(exag, flight.from) < gap(exag, shot) ? flight.from : shot, flying: true }
  }
  const i = ZOOM_CHAIN.indexOf(shot)
  if (i < 0) return { near: shot, flying: false }
  let near = shot
  for (const n of [ZOOM_CHAIN[i - 1], ZOOM_CHAIN[i + 1]]) if (n && gap(exag, n) < gap(exag, near)) near = n
  return { near, flying: false }
}
