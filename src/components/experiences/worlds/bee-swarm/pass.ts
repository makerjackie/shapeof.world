import { clamp, mix, PI, smooth } from './model.ts'
import type { Frame } from './layout'

// The swarm and the camera move together. Each worker crosses the lens once,
// from the far left to beyond the right edge. Size is the projection of a
// 13 mm body. Path times, focal plane and image scale are staging choices.
const tracks = [
  {
    start: 3.31,
    seconds: 2.54,
    from: 0.657,
    to: 0.455,
    rise: 0.047,
    phase: 0.8,
    roll: -0.73,
    yaw: -0.48,
    scale: 0.88,
  },
  {
    start: 4.51,
    seconds: 2.93,
    from: 0.484,
    to: 0.332,
    rise: -0.051,
    phase: 4.1,
    roll: -0.48,
    yaw: 0.52,
    scale: 1.02,
  },
  {
    start: 5.29,
    seconds: 3.18,
    from: 0.601,
    to: 0.61,
    rise: 0.078,
    phase: 2.4,
    roll: -0.995,
    yaw: -0.13,
    scale: 1.13,
  },
  { start: 6.94, seconds: 2.53, from: 0.56, to: 0.396, rise: -0.07, phase: 5.3, roll: -0.65, yaw: 0.24, scale: 0.82 },
]

export function passes(f: Pick<Frame, 'width' | 'height' | 'portrait' | 'low'>, time: number) {
  const { width, height, portrait, low } = f
  const span = Math.min(height, width * 1.16)
  const focal = 1.46 * span
  const poses = []
  for (const path of tracks) {
    const t = (time - path.start) / path.seconds
    if (t < 0 || t > 1) continue
    const { phase, rise } = path
    const beat = t * 9.6 + phase
    const y0 = portrait ? 0.57 + (path.from - 0.55) * 0.88 : path.from
    const y1 = portrait ? 0.524 + (path.to - 0.46) * 0.81 : path.to + (low ? 0.036 : 0)
    const travel = t * (0.81 + 0.19 * t)
    const length = span * (0.049 + 0.125 * t + 0.172 * t ** 5) * path.scale
    const distance = (13 * focal) / length
    const x = width * (1.11 * travel - 0.101) + span * (0.425 * t ** 5 - 0.015)
    const y = height * (mix(y0, y1, travel) + rise * Math.sin(PI * t)) + span * 0.017 * Math.sin(beat)
    const dx = width * 1.11 * (0.81 + 0.38 * t) + span * 2.125 * t ** 4
    const dy = height * ((y1 - y0) * (0.81 + 0.38 * t) + rise * PI * Math.cos(PI * t)) + span * 0.1632 * Math.cos(beat)
    const pitch = clamp(-Math.atan2(dy, dx) * 0.63 + 0.092 + 0.048 * Math.cos(beat * 1.51), -0.324, 0.423)
    const yaw = path.yaw + 0.167 * Math.sin(beat * 0.871) + 0.177 * t
    const bank = path.roll + 0.156 * Math.cos(beat) - 0.077 * Math.sin(2.17 * beat)
    // A thin lens defocuses in proportion to the difference in reciprocal
    // depth. Keep the hairs resolved through the centre of the pass.
    const focus = 154
    const blur = span * Math.max(0, Math.abs(1 / distance - 1 / focus) - 0.002) * 1.01
    poses.push({ x, y, distance, length, blur, pitch, yaw, bank, phase, dx: dx / path.seconds, dy: dy / path.seconds })
  }
  return poses.sort((a, b) => b.distance - a.distance)
}
export type FlybyPose = ReturnType<typeof passes>[number]

// The four passes share one close wing recording. Weight its stereo image
// by each bee's apparent position and inverse distance to the microphone.
export function nearSound(f: Pick<Frame, 'width' | 'height' | 'portrait' | 'low'>, time: number) {
  let energy = 0,
    pan = 0
  for (const p of passes(f, time)) {
    const x = (p.x * 2) / f.width - 1
    const y = (p.y * 2) / f.height - 1
    const level =
      (164 / p.distance) * Math.exp(-1.57 * x * x - 0.76 * y * y) * (1 - smooth((Math.abs(x) - 0.92) / 0.42))
    pan += clamp(x, -1, 1) * level * level
    energy += level * level
  }
  return { sweep: Math.sqrt(energy / (0.56 + energy)), turn: energy ? pan / energy : 0 }
}
