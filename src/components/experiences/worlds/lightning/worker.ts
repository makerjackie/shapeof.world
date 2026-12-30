import { simulate } from './discharge'
import type { Flash, Layout } from './model'

export type Trial = { request: number; seed: number; layout: Layout }
export type Result = { request: number; flash: Flash }
let last: Flash | undefined
self.onmessage = ({ data: { request, seed, layout } }: MessageEvent<Trial>) => {
  const flash = simulate(seed, layout, last?.seed === seed ? last.air : undefined)
  last = flash
  self.postMessage({ request, flash } satisfies Result)
}
