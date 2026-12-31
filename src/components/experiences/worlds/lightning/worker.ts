import { simulate, growAir, growReach } from './discharge'
import type { Flash, Layout, Reach, Air } from './model'
import { forkAir } from './sequence'

export type Trial = { request: number; seed: number; layout: Layout; trails?: number[] }
export type Result = { request: number; flash: Flash; fork: Flash; traces?: Reach[] }
let last: Flash | undefined, fork: Air | undefined
self.onmessage = ({ data: { request, seed, layout, trails } }: MessageEvent<Trial>) => {
  const fresh = last?.seed !== seed
  const flash = simulate(seed, layout, fresh ? undefined : last?.air)
  const alt = (seed ^ 0xb9615a40) >>> 0
  if (fresh || !fork) fork = forkAir(flash.air, growAir(alt))
  const side: Flash = { seed: alt, air: fork, reach: growReach(alt, fork.end, layout) }
  // The four-stroke illustration has no human target. The actual trial,
  // including a possible interrupted human approach, is always unchanged.
  if (side.reach.joined === 'person') side.reach = growReach(alt, fork.end, layout, false)
  last = flash
  const traces = trails?.map((s) => simulate(s, layout).reach).filter((t) => t.joined !== 'person')
  self.postMessage({ request, flash, fork: side, traces } satisfies Result)
}
