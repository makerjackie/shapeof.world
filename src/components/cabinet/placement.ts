import type { Piece } from '~/lib/cabinet'

/** The cabinetmaker's plan is ruled in quarter millimetres. Artefact
 * meshes are in millimetres. The key, glass and coin all use this same
 * conversion, on both leaves of the box. Only the two models depart from it. */
export const divisionsPerMm = 4
export function seat(id: Piece, [x, low, high, span]: number[]) {
  const [size, depth, tilt, turn, roll] = poses[id]
  return {
    x,
    y: id === 'typhoon-eye' ? high - span / 2 - 32 : low + (high - low) * (id === 'snowflake' ? 0.49 : 0.467),
    z: -depth,
    tilt,
    turn,
    roll,
    scale: id === 'watch-movement' || id === 'typhoon-eye' ? span / size : divisionsPerMm,
  }
}

export const poses = {
  lock: [60, 57, -0.16, 0.18, -0.779],
  snowflake: [76, 49, -0.154, 0.094, 0.081],
  'watch-movement': [9.77, 61, -0.195, -0.202, 0.065],
  'qingming-scroll': [35, 49, -0.242, 0.142, -0.103],
  'typhoon-eye': [684, 76.5, 0, -0.258, 0],
} as const
