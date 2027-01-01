import type { Piece } from '~/lib/cabinet'

/** Coordinates on the shelf in millimetres. The same frame is used for
 * bending the little display mounts and for picking up their cargo. */
export function seat(id: Piece, [x, low, high, span]: number[]) {
  const [size, depth, tilt, turn, roll] = poses[id]
  return {
    x,
    y: id === 'typhoon-eye' ? high - span / 2 - 32 : low + (high - low) * (id === 'snowflake' ? 0.49 : 0.467),
    z: -depth,
    tilt,
    turn,
    roll,
    scale: span / size,
  }
}

export const poses = {
  lock: [52.55, 55, -0.16, 0.18, -0.64],
  snowflake: [76, 59, -0.191, 0.107, 0.102],
  'watch-movement': [9.77, 61, -0.195, -0.202, 0.065],
  'qingming-scroll': [34.3, 49, -0.242, 0.142, -0.103],
  'typhoon-eye': [684, 78, 0, -0.047, 0],
} as const
