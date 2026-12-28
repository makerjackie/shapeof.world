import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it } from 'vitest'
import { useIncomingShareState } from './journey'

const url = location.href
const entryKey = 'oneworld.storm.reload'
const descriptor = Object.getOwnPropertyDescriptor(performance, 'getEntriesByType')

function readAt(path: string, reload = false) {
  history.replaceState({}, '', path)
  Object.defineProperty(performance, 'getEntriesByType', {
    configurable: true,
    value: () => [{ type: reload ? 'reload' : 'navigate' }],
  })
  let result: Record<string, string> = {}
  function Probe() {
    result = useIncomingShareState()
    return null
  }
  renderToStaticMarkup(createElement(Probe))
  return result
}

afterEach(() => {
  history.replaceState(null, '', url)
  sessionStorage.removeItem(entryKey)
  if (descriptor) Object.defineProperty(performance, 'getEntriesByType', descriptor)
  else Reflect.deleteProperty(performance, 'getEntriesByType')
})

describe('storm route entry', () => {
  it('uses the right scene in both locales and on a legacy URL', () => {
    expect(readAt('/zh/city-cutaway?path=storm-to-garage')).toEqual({ step: 'storm' })
    expect(readAt('/inside-a-neighborhood?path=storm-to-garage')).toMatchObject({ t: '480', spot: 'ramp' })
    expect(readAt('/en/explore/typhoon-eye?path=storm-to-garage')).toMatchObject({ mode: 'wind' })
    expect(readAt('/zh/rainbow?path=storm-to-garage')).toEqual({})
    expect(readAt('/zh/city-cutaway')).toEqual({})
  })

  it('preserves a shared moment and only bridges a matching reload on this stop', () => {
    sessionStorage.setItem(entryKey, JSON.stringify({ stop: 'city', from: 'step:tide', to: 'step:tide,t:603' }))
    const path = '/city-cutaway?path=storm-to-garage&s=step:tide'
    expect(readAt(path)).toEqual({ step: 'tide' })
    expect(readAt(path, true)).toEqual({ step: 'tide', t: '603' })
    expect(readAt(path.replace('tide', 'storm'), true)).toEqual({ step: 'storm' })
    expect(readAt(path.replace('city-cutaway', 'typhoon-eye'), true)).toEqual({ step: 'tide' })
  })
})
