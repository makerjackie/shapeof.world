import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { listenToCard, returnToTrigger } from './card'

describe('airport information card', () => {
  const stage = document.createElement('section')
  const dismiss = vi.fn()
  let release: () => void
  function escape() {
    const key = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true, bubbles: true })
    document.activeElement?.dispatchEvent(key)
    return key.defaultPrevented
  }
  beforeEach(() => {
    stage.innerHTML = '<aside class="wk-card-head"><button>Close</button></aside>'
    document.body.appendChild(stage)
    dismiss.mockClear()
    release = listenToCard(stage, dismiss)
  })
  afterEach(() => { release(); stage.remove(); stage.removeAttribute('data-panel-open') })

  it('consumes the first Escape before the shell can focus the home link', () => {
    expect(document.activeElement).toBe(stage.querySelector('button'))
    expect(escape()).toBe(true)
    expect(dismiss).toHaveBeenCalledOnce()
    release()
    expect(escape()).toBe(false)
  })
  it('leaves a source or share panel above the card in control of Escape', () => {
    stage.setAttribute('data-panel-open', 'true')
    expect(escape()).toBe(false)
    expect(dismiss).not.toHaveBeenCalled()
  })
  it('returns from the sources button after two Escapes, respecting any later focus change', () => {
    stage.innerHTML = '<button>Sources</button><div class="wk-tools"><button aria-label="Info"></button></div><button class="wk-next"></button>'
    const [book, info, next] = Array.from(stage.querySelectorAll('button'))
    book.focus()
    returnToTrigger(stage, 'Info', book)
    expect(document.activeElement).toBe(info)
    next.focus()
    returnToTrigger(stage, 'Info', book)
    expect(document.activeElement).toBe(next)
  })
  it('finds the remounted vehicle without taking focus from another control', () => {
    stage.innerHTML = '<div class="airport-jobs"><button aria-label="Belt"></button><button aria-label="Fuel"></button></div><button class="wk-next"></button>'
    returnToTrigger(stage, 'Fuel')
    expect(document.activeElement).toBe(stage.querySelector('[aria-label="Fuel"]'))
    returnToTrigger(stage, 'Belt')
    expect(document.activeElement).toBe(stage.querySelector('[aria-label="Fuel"]'))
    stage.querySelector('.airport-jobs')?.remove()
    returnToTrigger(stage, 'Fuel')
    expect(document.activeElement).toBe(stage.querySelector('.wk-next'))
  })
})
