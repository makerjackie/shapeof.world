/** Where the camera stands and which way it looks, for the three kinds of view. Upright screens stand further back. */
import { FOOT, TOP } from '../model'
import { crest, heightAt, LOOKOUT, reach, smooth } from './terrain'

export type Shot = 'foot' | 'climb' | 'far'
export type V = [number, number, number]
export type Pose = { at: V; to: V; lens: number }
const RAD = Math.PI / 180, mix = (a: number, b: number, t: number) => a + (b - a) * t

const aim = (at: V, turn: number, tilt: number): V => [at[0] + Math.sin(turn * RAD) * Math.cos(tilt * RAD) * 100, at[1] + Math.sin(tilt * RAD) * 100, at[2] - Math.cos(turn * RAD) * Math.cos(tilt * RAD) * 100]

export function pose(shot: Shot, height: number, tall: boolean): Pose {
  if (shot === 'foot') { const x = tall ? -1700 : -1500, z = 3900, at: V = [x, heightAt(x, z) + 46, z]; return { at, to: tall ? [3500, 1900, -900] : [3000, 1700, -900], lens: tall ? 46 : 33 } }
  if (shot === 'far') { const at: V = tall ? [1500, 2420, 900] : [1750, 2400, 760]; return { at, to: tall ? [3500, 2270, -900] : [3300, 2230, -900], lens: tall ? 46 : 36 } }
  // The last steps go over the edge of the rim, to where the lake comes into sight.
  const top = smooth(2560, 2688, height), c = crest(mix(reach(Math.min(TOP, Math.max(FOOT, height))), 4143, top * top))
  const clear = mix(mix(mix(23, 14, smooth(1100, 1500, height)), 3.3, smooth(1550, 1960, height)), 2.7, smooth(2010, 2200, height)) + .5 * top, at: V = [c.x, heightAt(c.x, c.z) + clear, c.z + 2]
  return { at, to: aim(at, mix(mix(34, 41, smooth(1000, 2100, height)), LOOKOUT.turn + 2, top), mix(mix(3, 2, smooth(900, 2000, height)), -9, top)), lens: tall ? 54 : 44 }
}
