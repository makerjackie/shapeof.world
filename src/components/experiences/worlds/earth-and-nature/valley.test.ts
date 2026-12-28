import { afterEach, describe, expect, it, vi } from 'vitest'

import type { FromPage } from './loop'
import { STILL, type Frame } from './simulation'
import { openValley } from './valley'

afterEach(() => vi.unstubAllGlobals())

describe('talking to the worker', () => {
  it('sends back late pictures of the land that was there before', () => {
    const sent: FromPage[] = []
    const late: { deliver?: (event: { data: Frame }) => void } = {}
    vi.stubGlobal('Worker', class {
      set onmessage(listen: (event: { data: Frame }) => void) { late.deliver = listen }
      postMessage(message: FromPage) { sent.push(message) }
      terminate() {}
    })
    const picture = (ground: number, years: number): { data: Frame } => ({
      data: { ground, years, land: new Float32Array(4), river: new Float32Array(4), summit: 0, peak: [0, 0], erodedM3: 0, history: [] },
    })
    const seen: number[] = []
    const valley = openValley(frame => seen.push(frame.years))
    valley.start('flat', STILL)
    late.deliver?.(picture(1, 3_000_000))
    valley.start('flat', STILL)
    late.deliver?.(picture(1, 3_020_000))
    expect(sent[sent.length - 1].spare).toBeDefined()
    late.deliver?.(picture(2, 0))
    expect(seen).toEqual([3_000_000, 0])
  })
})
