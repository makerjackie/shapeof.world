/** Starting places and speeds of orbits that repeat, in the units of the papers: masses near 1 and a pull of 1. */
export type Star = { x: number; y: number; z: number; vx: number; vy: number; vz: number; m: number }

export function collinearStars(v1: number, v2: number, m3 = 1): Array<Star> {
  return [
    { x: -1, y: 0, z: 0, vx: v1, vy: v2, vz: 0, m: 1 },
    { x: 1, y: 0, z: 0, vx: v1, vy: v2, vz: 0, m: 1 },
    { x: 0, y: 0, z: 0, vx: (-2 * v1) / m3, vy: (-2 * v2) / m3, vz: 0, m: m3 },
  ]
}

/** Spatial start of Li and Liao 2025. */
export function spatialStars(z0: number, vx: number, vy: number, vz: number, m3 = 1): Array<Star> {
  return [
    { x: -1, y: 0, z: 0, vx, vy, vz, m: 1 },
    { x: 1, y: 0, z: 0, vx, vy, vz: -vz, m: 1 },
    { x: 0, y: 0, z: z0, vx: (-2 * vx) / m3, vy: (-2 * vy) / m3, vz: 0, m: m3 },
  ]
}

export function figureEightStars(): Array<Star> {
  const vx = 0.466203685, vy = 0.43236573
  return [
    { x: -0.97000436, y: 0.24308753, z: 0, vx, vy, vz: 0, m: 1 },
    { x: 0.97000436, y: -0.24308753, z: 0, vx, vy, vz: 0, m: 1 },
    { x: 0, y: 0, z: 0, vx: -2 * vx, vy: -2 * vy, vz: 0, m: 1 },
  ]
}

export const LAGRANGE_PERIOD = (2 * Math.PI) / 3 ** -0.25
export function lagrangeStars(): Array<Star> {
  const omega = 3 ** -0.25, y = Math.sqrt(3) / 2
  return [
    { x: 1, y: 0, z: 0, vx: 0, vy: omega, vz: 0, m: 1 },
    { x: -0.5, y, z: 0, vx: omega * -y, vy: omega * -0.5, vz: 0, m: 1 },
    { x: -0.5, y: -y, z: 0, vx: omega * y, vy: omega * -0.5, vz: 0, m: 1 },
  ]
}

export const EULER_PERIOD = (2 * Math.PI) / Math.sqrt(1.25)
export function eulerStars(): Array<Star> {
  const omega = Math.sqrt(1.25)
  return [
    { x: -1, y: 0, z: 0, vx: 0, vy: -omega, vz: 0, m: 1 },
    { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, m: 1 },
    { x: 1, y: 0, z: 0, vx: 0, vy: omega, vz: 0, m: 1 },
  ]
}
