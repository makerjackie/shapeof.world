import { afterEach, expect, it, vi } from 'vitest'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
})

function idleQueue() {
  let next = 0
  const queue = new Map<number, IdleRequestCallback>()
  vi.stubGlobal('window', {
    requestIdleCallback: (fn: IdleRequestCallback) => {
      queue.set(++next, fn)
      return next
    },
    cancelIdleCallback: (id: number) => queue.delete(id),
  })
  const tick = (ms = 4) => {
    const [id, fn] = Array.from(queue.entries())[0]
    queue.delete(id)
    fn({ timeRemaining: () => ms, didTimeout: false })
  }
  return { queue, tick }
}

it('releases the last warm-up subscriber and ignores a stale idle callback', async () => {
  const { warmDepth } = await import('./readout')
  const { queue, tick } = idleQueue()
  const a = warmDepth('zh')
  const b = warmDepth('zh')
  expect(queue.size).toBe(1)
  tick(0)
  for (let i = 0; i < 13; i++) tick()
  const stale = Array.from(queue.values())[0]
  a()
  a()
  expect(queue.size).toBe(1)
  b()
  expect(queue.size).toBe(0)
  const c = warmDepth('zh')
  stale({ timeRemaining: () => 9, didTimeout: false })
  expect(queue.size).toBe(1)
  c()
  expect(queue.size).toBe(0)
})

it('completes an in-flight fit on direct read and keeps language tasks independent', async () => {
  const { warmDepth, depthReadout } = await import('./readout')
  const { queue, tick } = idleQueue()
  const en = warmDepth('en')
  for (let i = 0; i < 15; i++) tick()
  const zh = warmDepth('zh')
  expect(queue.size).toBe(2)
  const english = depthReadout('en')
  expect(queue.size).toBe(1)
  expect(english).toHaveLength(6)
  expect(english.every(row => row.length === 12 && row.every(Number.isFinite))).toBe(true)
  expect(depthReadout('en')).toBe(english)
  en()
  for (let i = 0; i < 100 && queue.size; i++) tick()
  expect(queue.size).toBe(0)
  const chinese = depthReadout('zh')
  expect(chinese).not.toEqual(english)
  zh()
  warmDepth('zh')()
  expect(queue.size).toBe(0)
  vi.unstubAllGlobals()
  vi.resetModules()
  const cold = await import('./readout')
  expect(cold.depthReadout('en')).toEqual(english)
  expect(cold.depthReadout('zh')).toEqual(chinese)
})

it('releases timer fallbacks and does no warm-up without a browser', async () => {
  const { warmDepth } = await import('./readout')
  const setTimeout = vi.fn(() => 51)
  const clearTimeout = vi.fn()
  vi.stubGlobal('window', { setTimeout, clearTimeout })
  const stop = warmDepth('en')
  expect(setTimeout).toHaveBeenCalledTimes(1)
  stop()
  expect(clearTimeout).toHaveBeenCalledWith(51)
  vi.stubGlobal('window', undefined)
  warmDepth('zh')()
  expect(setTimeout).toHaveBeenCalledTimes(1)
})
