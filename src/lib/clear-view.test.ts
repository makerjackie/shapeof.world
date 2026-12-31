// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { clearView, LINGER, type ClearView } from './clear-view'

class Press extends MouseEvent {
  pointerId: number; pointerType: string; isPrimary: boolean
  constructor(type: string, init: PointerEventInit) { super(type, init); this.pointerId = init.pointerId ?? 1; this.pointerType = init.pointerType ?? 'touch'; this.isPrimary = init.isPrimary ?? true }
}

describe('the clear view', () => {
  let page: HTMLElement, canvas: HTMLElement, view: ClearView, heard: string[], around: boolean[], bare: boolean[]
  const touch = (type: string, x = 100, y = 100, pointerId = 1) => canvas.dispatchEvent(new Press(type, { bubbles: true, composed: true, cancelable: true, clientX: x, clientY: y, pointerId, isPrimary: pointerId === 1 }))
  const tap = () => { touch('pointerdown'); touch('pointerup'); canvas.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })) }

  beforeEach(() => {
    vi.useFakeTimers()
    vi.stubGlobal('PointerEvent', Press)
    vi.stubGlobal('matchMedia', () => ({ matches: false }))
    document.body.innerHTML = '<main class="experience-page"><div class="wk"><canvas></canvas><div class="wk-title"></div></div></main>'
    page = document.querySelector('main')!
    canvas = document.querySelector('canvas')!
    heard = []; around = []; bare = []
    for (const type of ['pointerdown', 'pointermove', 'pointerup', 'click']) canvas.addEventListener(type, () => heard.push(type))
    view = clearView(page, { around: (on) => around.push(on), bare: (on) => bare.push(on) })
  })
  afterEach(() => { view.stop(); vi.useRealTimers(); vi.unstubAllGlobals() })

  it('gives an opening world to the finger at once', () => {
    view.arrive()
    expect(page.dataset.words).toBe('away')
    view.come(1900)
    tap()
    expect(page.dataset.words).toBeUndefined()
    expect(heard).toEqual(['pointerdown', 'pointerup', 'click'])
  })

  it('brings the words of an opening world without a touch', () => {
    view.arrive(); view.come(1900)
    vi.advanceTimersByTime(1899); expect(page.dataset.words).toBe('away')
    vi.advanceTimersByTime(1); expect(page.dataset.words).toBeUndefined()
    expect(around).toEqual([false, true])
  })

  it('takes a single tap for itself, and lets the next one through', () => {
    view.alive(); view.clear(true); vi.advanceTimersByTime(400)
    expect(page.dataset.words).toBe('away'); expect(bare).toEqual([true])
    tap()
    expect(heard).toEqual([]); expect(page.dataset.words).toBeUndefined(); expect(bare).toEqual([true, false])
    vi.advanceTimersByTime(700)
    tap()
    expect(heard).toEqual(['pointerdown', 'pointerup', 'click'])
  })

  it('leaves again when nobody has touched anything, but not under a finger', () => {
    view.clear(true); vi.advanceTimersByTime(400); tap()
    vi.advanceTimersByTime(LINGER - 100); touch('pointerdown'); vi.advanceTimersByTime(LINGER * 2)
    expect(page.dataset.words).toBeUndefined()
    touch('pointerup'); vi.advanceTimersByTime(LINGER + 400)
    expect(page.dataset.words).toBe('away')
  })

  it('hands a drag, a long press and a second finger over to the world', () => {
    view.clear(true); vi.advanceTimersByTime(400)
    touch('pointerdown'); touch('pointermove', 104); touch('pointermove', 120); touch('pointermove', 140); touch('pointerup', 140)
    expect(heard).toEqual(['pointerdown', 'pointermove', 'pointermove', 'pointerup'])
    heard.length = 0; touch('pointerdown'); vi.advanceTimersByTime(300); expect(heard).toEqual(['pointerdown']); touch('pointerup')
    heard.length = 0; touch('pointerdown'); touch('pointerdown', 200, 100, 2); expect(heard).toEqual(['pointerdown', 'pointerdown']); touch('pointerup'); touch('pointerup', 200, 100, 2)
    expect(page.dataset.words).toBe('away')
  })

  it('stays for whoever has the screen read out', () => {
    view.patient(true); view.clear(true); vi.advanceTimersByTime(400); tap()
    vi.advanceTimersByTime(LINGER * 3)
    expect(page.dataset.words).toBeUndefined()
  })

  it('knows the same words in the script and in the styles', () => {
    const at = (file: string) => readFileSync(resolve(import.meta.dirname, file), 'utf8').replaceAll('"', "'")
    const script = at('clear-view.ts'), styles = at('clear-view.css')
    for (const name of [...script.match(/const WORDS = '(.*)'\n/u)![1]!.split(', '), ...script.match(/const PINS = '(.*)'\n/u)![1]!.split(', ')]) if (name !== '.opening-alone') expect(styles, name).toContain(name)
  })
})
