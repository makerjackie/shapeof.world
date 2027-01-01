import type { Bay, Piece } from '~/lib/cabinet'

// Each cabinet division is 1/4 mm. Coordinates on an artefact are in
// millimetres, including the part of a specimen hidden behind the lens.
export const divisionsPerMm = 4
export const tray = (id: Bay) => id === 'qingming-scroll' || id === 'tshirt-world' || id === 'vegetation-atlas'
export const tiny = (id: Bay) => id === 'teeth' || id === 'bee-swarm' || id === 'power-grid'
export const trayDepth = 110
export const trayTravel = 202
export const napBelow = 16
export const trayRise = 0.254
// Side of each square in the silhouette atlas, relative to the long edge.
export const margin = 1.36
export function footWidth(id: Piece, span: number) {
  switch (id) {
    case 'lock':
      return span * 0.78
    case 'snowflake':
      return span * 0.57
    case 'watch-movement':
      return span * 0.71
    case 'moon-voyage':
      return 118
    case 'earth-spin-orbit':
      return 163
    case 'sewing-machine':
      return 174
    case 'ear':
      return 89
    case 'car-teardown':
      return 122
    case 'power-grid':
      return 107
    case 'teeth':
      return 79
    case 'bee-swarm':
      return 88
    default:
      return 0
  }
}
export function seat(id: Piece, [x, low, high, span]: number[]) {
  const [size, depth, tilt, turn, roll] = poses[id]
  const centre = low + (high - low) / 2
  let y = centre
  switch (id) {
    case 'typhoon-eye':
      y = high - span / 2 - 53
      break
    case 'watch-movement':
      y = centre - 2
      break
    case 'sewing-machine':
    case 'ear':
    case 'car-teardown':
      y = low + span / 2 + 15
      break
    case 'campfire':
    case 'deep-dive':
      y = low + span / 2 + 0.116
      break
    case 'earth-spin-orbit':
      y = low + span / 2 + 15.95
      break
    case 'heartbeat':
      y = low + 64.1
      break
    case 'moon-voyage':
      y = low + span / 2 + 16
      break
    case 'rainbow':
      y = low + 43.26
      break
    case 'volcano':
      y = low + 34.91
      break
    case 'power-grid':
      y = centre - 24
      break
    case 'teeth':
    case 'bee-swarm':
      y = centre - 14
      break
    case 'qingming-scroll':
      y = high - napBelow + 5.1
      break
    case 'tshirt-world':
      y = high - napBelow + 4.7
      break
    case 'vegetation-atlas':
      y = high - napBelow + 3.17
      break
  }
  return {
    x,
    y,
    z: -depth,
    tilt,
    turn,
    roll,
    scale: id === 'watch-movement' || id === 'typhoon-eye' ? span / size : divisionsPerMm,
  }
}

// Long side in mm, depth into the box in divisions, XYZ rotations in
// radians. The rotation is applied in YXZ order (intrinsic).
export const poses = {
  lock: [60, 57, -0.16, 0.18, -0.779],
  snowflake: [76, 55, -0.154, 0.094, 0.081],
  'watch-movement': [9.77, 63, -0.195, -0.202, 0.065],
  'qingming-scroll': [35, trayDepth, -Math.PI / 2, 0, -0.103],
  'typhoon-eye': [684, 76.5, 0, -0.258, 0],
  'sewing-machine': [90, 54, -0.024, 0.262, 0.027],
  teeth: [14.55, 101, -0.121, 0.124, -0.084],
  'bee-swarm': [21, 106, -0.08, -0.05, -0.81],
  'power-grid': [24, 97, 0.0, -0.175, -0.126],
  'vegetation-atlas': [73, trayDepth, -Math.PI / 2, 0, -1.566],
  ear: [104, 49, -0.069, -0.245, -0.035],
  'car-teardown': [78, 69, 0, -0.23, 0],
  'moon-voyage': [38, 79, -0.184, -0.221, 0.05],
  rainbow: [31, 75, 0, -0.384, 0],
  volcano: [22, 70, -0.14, 0.012, 0.19],
  'deep-dive': [57, 75, 0, -0.23, 0],
  campfire: [71, 74, 0, 0.158, 0],
  'tshirt-world': [23.25, trayDepth, -Math.PI / 2, 0, 0.305],
  heartbeat: [35, 76, 0, 0.412, 0],
  'earth-spin-orbit': [60, 72, -0.132, 0.114, 0.0],
} as const
export const spanOf = (id: Bay) => {
  switch (id) {
    case 'ev-battery':
      return 280.6
    case 'eye':
      return 152
    case 'hospital':
      return 300
    case 'radio-spectrum':
      return 214
    case 'watch-movement':
      return 174
    case 'typhoon-eye':
      return 369
    default:
      return divisionsPerMm * poses[id][0]
  }
}
