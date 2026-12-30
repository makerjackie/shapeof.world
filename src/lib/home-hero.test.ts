import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { HOME_RETURN_KEY, restoreHomePosition, returningCoverId, saveHomePosition } from './home-hero'

describe('returning to the homepage', () => {
  const originalState = history.state
  const render = () => {
    document.body.innerHTML = `
      <section id="home-cover" data-world="watch-movement"></section>
      <section id="home-new">
        <div id="home-arrivals"><a href="/lock">Lock</a><a href="/night-sky">Sky</a></div>
      </section>
      <section id="home-wall"><a href="/night-sky">Sky</a></section>`
    return document.getElementById('home-arrivals')!
  }

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame'] })
    vi.stubGlobal('navigation', undefined)
    vi.stubGlobal('scrollY', 612)
    vi.stubGlobal('scrollTo', vi.fn())
    history.replaceState({ __TSR_key: 'a' }, '')
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    history.replaceState(originalState, '')
    document.body.replaceChildren()
    sessionStorage.removeItem(HOME_RETURN_KEY)
  })

  it('restores the cover, both offsets and the right occurrence of a link exactly once', () => {
    const rail = render()
    rail.scrollLeft = 246
    const link = rail.querySelectorAll('a')[1]
    link.focus()
    saveHomePosition(HOME_RETURN_KEY, '', link)

    const back = render()
    expect(returningCoverId()).toBe('watch-movement')
    restoreHomePosition(HOME_RETURN_KEY)
    vi.runAllTimers()
    expect(window.scrollTo).toHaveBeenCalledWith({ top: 612, behavior: 'instant' })
    expect(back.scrollLeft).toBe(246)
    expect(document.activeElement).toBe(back.querySelectorAll('a')[1])
    expect(returningCoverId()).toBeUndefined()
    expect(restoreHomePosition(HOME_RETURN_KEY)).toBeUndefined()
  })

  it('leaves a return pending for its own history entry and view', () => {
    saveHomePosition(HOME_RETURN_KEY, 'physics')
    expect(restoreHomePosition(HOME_RETURN_KEY, 'cosmos')).toBeUndefined()
    history.replaceState({ __TSR_key: 'b' }, '')
    expect(restoreHomePosition(HOME_RETURN_KEY, 'physics')).toBeUndefined()
    history.replaceState({ __TSR_key: 'a' }, '')
    restoreHomePosition(HOME_RETURN_KEY, 'physics')
    vi.runAllTimers()
    expect(window.scrollTo).toHaveBeenCalledTimes(1)
  })

  it('uses the browser entry across a redirect, but never consumes a newer position', () => {
    vi.stubGlobal('navigation', { currentEntry: { key: 'stable' } })
    render()
    saveHomePosition(HOME_RETURN_KEY)
    history.replaceState({ __TSR_key: 'changed' }, '')
    expect(returningCoverId()).toBe('watch-movement')
    restoreHomePosition(HOME_RETURN_KEY)
    document.getElementById('home-cover')!.dataset.world = 'bianzhong'
    saveHomePosition(HOME_RETURN_KEY)
    vi.runAllTimers()
    expect(window.scrollTo).not.toHaveBeenCalled()
    expect(returningCoverId()).toBe('bianzhong')
  })
})
