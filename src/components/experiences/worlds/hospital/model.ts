import { readBoolean, readNumber, readOption, type ShareState } from '~/lib/share-state'
import type { RoomStop } from './stops'

/** The rooms behind the doors. Positions are metres in a building of their own, one storey for each pair of rooms. */
export const FLOOR = 4.32
export const LAB_X = -9.15
export const LAB_Z = 0.02
export const CT_X = 7.85
export const CT_Z = -1.64
export const PHARMACY_X = 8.35
export const PHARMACY_Z = -0.38
export const TAU = Math.PI * 2
export const clamp = (n: number, low = 0, high = 1) => Math.max(low, Math.min(high, n))
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export function smooth(a: number, b: number, x: number) {
  const u = clamp((x - a) / (b - a))
  return u * u * (3 - 2 * u)
}
export function randomSeed(seed: number) {
  let n = seed | 0
  return () => {
    n = (Math.imul(n, 1664525) + 1013904223) >>> 0
    return n / 4294967296
  }
}

/** Rooms that play by themselves, in seconds. */
export const durations: Partial<Record<RoomStop, number>> = { lab: 14, pharmacy: 11 }
/** Rooms where the button moves the part the reader can also drag. */
export const automatic: Partial<Record<RoomStop, number>> = { ct: 2.5, projections: 5, stack: 4.5, theatre: 3.6 }
export const isVolume = (step: RoomStop) => step === 'stack' || step === 'projections'
export const exhibits = ['read', 'test', 'release', 'source', 'receiver', 'bed', 'beam', 'anatomy', 'dispenser', 'check', 'vitals', 'pump', 'light', 'air'] as const
export type Exhibit = typeof exhibits[number]
export const parts: Record<RoomStop, readonly Exhibit[]> = {
  lab: ['read', 'test', 'release'], ct: ['source', 'receiver', 'bed'], projections: ['beam'], stack: ['anatomy'],
  pharmacy: ['dispenser', 'check'], ward: ['vitals', 'pump'], theatre: ['light', 'air'],
}

export type View = { yaw: number; pitch: number; zoom: number; panX: number; panY: number }
export const home: View = { yaw: 0, pitch: 0, zoom: 1, panX: 0, panY: 0 }
export type Story = {
  step: RoomStop
  p: number
  running: boolean
  demonstrated: boolean
  layer: number
  exhibit: Exhibit | ''
  camera: View
  revision: number
}

export function enter(step: RoomStop, revision = 0): Story {
  return { step, p: step === 'projections' ? 2 / 179 : 0, running: !!durations[step], demonstrated: false, layer: .51, exhibit: '', camera: { ...home }, revision }
}
export function restore(step: RoomStop, link: Record<string, string>): Story {
  const state = enter(step), unit = (key: string, fallback: number) => readNumber(link, key, fallback, { min: 0, max: 1 })
  state.p = unit('p', state.p)
  state.running = !!durations[step] && readBoolean(link, 'play', state.running) && state.p < 1
  state.layer = unit('z', state.layer)
  state.demonstrated = readBoolean(link, 'done', false)
  state.exhibit = readOption(link, 'item', ['', ...parts[step]] as const, '')
  state.camera = {
    yaw: readNumber(link, 'yaw', 0, { min: -TAU, max: TAU }),
    pitch: readNumber(link, 'pitch', 0, { min: -1.4, max: 1.4 }),
    zoom: readNumber(link, 'zoom', 1, { min: .22, max: 6 }),
    panX: readNumber(link, 'x', 0, { min: -.55, max: .55 }),
    panY: readNumber(link, 'y', 0, { min: -.5, max: .5 }),
  }
  return state
}
export function publish(s: Story): ShareState {
  const out: ShareState = { step: s.step }
  if (durations[s.step] || automatic[s.step]) out.p = s.p
  if (durations[s.step]) out.play = s.running
  if (s.demonstrated) out.done = true
  if (s.step === 'stack') out.z = s.layer
  if (s.exhibit) out.item = s.exhibit
  const { yaw, pitch, zoom, panX, panY } = s.camera
  if (yaw || pitch || zoom !== 1 || panX || panY) Object.assign(out, { yaw, pitch, zoom, x: panX, y: panY })
  return out
}
