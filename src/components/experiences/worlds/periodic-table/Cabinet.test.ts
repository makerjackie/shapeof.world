import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Cabinet } from './Cabinet'
import { elements, type Element } from './element-model'

const by = (symbol: string) => elements.find(e => e.symbol === symbol)!
let host: HTMLDivElement, root: Root, preview: Element
const chosen: string[] = []

/** `size` is what the browser would measure for one case. */
function draw(size: number, extra: Partial<Parameters<typeof Cabinet>[0]> = {}) {
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(size)
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(size)
  const render = () => root.render(createElement(Cabinet, {
    look: 'all', preview, celsius: 20, en: false, nameOf: e => e.name, matches: null, opening: false, inert: false,
    onPreview: e => { preview = e; render() }, onChoose: e => { chosen.push(e.symbol) }, onTouched: () => {}, children: null, ...extra,
  }))
  act(render)
}
const cell = (symbol: string) => host.querySelector<HTMLButtonElement>(`.pm-cell[data-element="${symbol}"]`)!
const tap = (symbol: string) => act(() => cell(symbol).click())

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
  chosen.length = 0
  preview = by('Bi')
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
})
afterEach(() => {
  act(() => root.unmount())
  host.remove()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('shows all 118 cases and takes a piece out at the first click', () => {
  draw(72)
  expect(host.querySelectorAll('.pm-cell')).toHaveLength(118)
  tap('Au')
  expect(chosen).toEqual(['Au'])
})

it('lets a fingertip pick first where the cases are tiny, and takes out what is already picked', () => {
  draw(20)
  tap('Au')
  expect(chosen).toEqual([])
  expect(cell('Au').dataset.here).toBe('true')
  tap('Au')
  expect(chosen).toEqual(['Au'])
})

it('keeps two-tap selection on enlarged phone cases and ignores a pan across them', () => {
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (this: HTMLElement) {
    return this.classList.contains('pm-shelves') ? 360 : 0
  })
  draw(44)
  const pointer = (type: string) => Object.assign(new MouseEvent(type, { bubbles: true, buttons: 1 }), { pointerType: 'touch', isPrimary: true })
  act(() => {
    cell('Au').dispatchEvent(pointer('pointerdown'))
    cell('Au').dispatchEvent(pointer('pointermove'))
    cell('Au').dispatchEvent(pointer('pointercancel'))
  })
  expect(preview.symbol).toBe('Bi')
  tap('Au')
  expect(cell('Au').dataset.here).toBe('true')
  expect(chosen).toEqual([])
  tap('Au')
  expect(chosen).toEqual(['Au'])
})

it('walks between cases with the arrow keys and keeps them away from the step bar', () => {
  draw(72)
  act(() => cell('Bi').focus())
  const key = new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true, cancelable: true })
  act(() => { cell('Bi').dispatchEvent(key) })
  expect(key.defaultPrevented).toBe(true)
  expect((document.activeElement as HTMLElement).dataset.element).toBe('Sb')
})

it('dims what a search leaves out and marks what has been taken out', () => {
  draw(72, { matches: new Set(['Fe']), out: 'Au' })
  expect(cell('Fe').dataset.dim).toBeUndefined()
  expect(cell('Cu').dataset.dim).toBe('true')
  expect(cell('Au').dataset.out).toBe('true')
})

it('follows the mouse, but not one left resting where a menu was closed', () => {
  vi.useFakeTimers()
  try {
    draw(72)
    document.elementFromPoint = (x: number) => cell(x < 50 ? 'Au' : 'Cu')
    const mouse = (type: string, x: number) => Object.assign(new MouseEvent(type, { bubbles: true, clientX: x, clientY: 5 }), { pointerType: 'mouse' })
    act(() => { window.dispatchEvent(mouse('pointerdown', 10)); cell('Au').dispatchEvent(mouse('pointerover', 10)); vi.advanceTimersByTime(200) })
    expect(preview.symbol).toBe('Bi')
    act(() => { cell('Cu').dispatchEvent(mouse('pointerover', 80)); vi.advanceTimersByTime(200) })
    expect(preview.symbol).toBe('Cu')
  } finally {
    vi.useRealTimers()
    delete (document as Partial<Document>).elementFromPoint
  }
})

it('keeps the small cases in sync with the enlarged metals and clears them on leaving heat', () => {
  draw(19, { look: 'heat', celsius: 29.7645 })
  expect(cell('Ga').dataset.phase).toBe('solid')
  draw(19, { look: 'heat', celsius: 29.7646 })
  expect(cell('Ga').dataset.phase).toBe('liquid')
  draw(19, { look: 'heat', celsius: 3300 })
  expect(['Ga', 'Pb', 'Au', 'W'].map(k => cell(k).dataset.phase)).toEqual(['gas', 'gas', 'gas', 'solid'])
  draw(19, { look: 'family', celsius: 3300 })
  expect(host.querySelector('[data-phase]')).toBeNull()
})
