import { act, createElement, useState } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Eye } from '@phosphor-icons/react'

import { I18nProvider } from '~/i18n'
import { NextWorldContext } from '../next-world'
import { GUIDE_AUTOPLAY_EVENT, GUIDE_LAST_STEP_EVENT } from '../guide-events'
import { SoundBank } from '~/lib/sound-bank'
import { WorldFeedback } from './feedback'
import { StepBar } from './StepBar'
import { chapterStrip, openChapter, press, type Step } from './steps'

type Chapter = 'sky' | 'drop' | 'walk'
const LIST: ReadonlyArray<[id: string, chapter: Chapter, tries: boolean]> = [['bows', 'sky', false], ['once', 'drop', false], ['twice', 'drop', true], ['band', 'drop', false], ['side', 'walk', true]]
const way = LIST.map(([id, chapter, tries]) => ({ id, chapter, show: tries ? () => {} : undefined }))

describe('the way through a world', () => {
  it('shows what there is to try before it goes on, and leaves after the last step', () => {
    expect(press(way, 'bows', false)).toBe(1)
    expect(press(way, 'twice', false)).toBe('show')
    expect(press(way, 'twice', true)).toBe(3)
    expect(press(way, 'side', false)).toBe('show')
    expect(press(way, 'side', true)).toBe('leave')
  })
  it('fits complete chapter labels on a phone, including the narrower last step', () => {
    const titles = [80,81,85]
    expect(chapterStrip(260, titles, 3, 2)).toEqual({ count:3, start:0 })
    expect(chapterStrip(201, titles, 3, 1)).toEqual({ count:2, start:1 })
    expect(chapterStrip(201, titles, 3, 2)).toEqual({ count:2, start:1 })
    expect(chapterStrip(100, titles, 3, 2)).toEqual({ count:1, start:2 })
    expect(chapterStrip(74,[130,164],3,0)).toEqual({ count:1, start:0 })
  })
  it('keeps the selected chapter in view after rotation, font load and a locale change', () => {
    for (const sizes of [[52,52,52,52,52],[57,71,47,37,61],[80,81,85]]) {
      for (let width = 72; width <= 400; width += 7) for (let i = 0; i < sizes.length; i++) {
        const { count, start } = chapterStrip(width, sizes, 3, i)
        expect(start <= i && i < start + count && start + count <= sizes.length).toBe(true)
        if (count > 1 && count < sizes.length) expect(count * (Math.max(...sizes)+3)-3).toBeLessThanOrEqual(width)
      }
    }
  })
  it('opens a chapter where the visitor left it, and from the start once it is finished or already open', () => {
    expect(openChapter(way, 'drop', 'bows')).toBe(1)
    expect(openChapter(way, 'drop', 'bows', 'twice')).toBe(2)
    expect(openChapter(way, 'drop', 'bows', 'band')).toBe(1)
    expect(openChapter(way, 'drop', 'band', 'twice')).toBe(1)
    expect(openChapter(way, 'walk', 'bows', 'nonsense')).toBe(4)
  })
})

describe('StepBar', () => {
  let box: HTMLDivElement, root: Root, follow: ReturnType<typeof vi.fn<() => void>>, at: string, shown: string[]
  function World() {
    const [now, setNow] = useState('bows'), [done, setDone] = useState<string[]>([])
    at = now; shown = done
    const steps: Step<Chapter>[] = LIST.map(([id, chapter, tries]) => ({
      id, chapter, title: id, enter: () => { setNow(id); setDone(d => d.filter(x => x !== id)) }, show: tries ? () => setDone(d => [...d, id]) : undefined,
    }))
    return createElement('div', null, createElement('input', { type: 'range' }), createElement(StepBar<Chapter>, {
      world: 'test', label: 'Chapters', steps, now, shown: done.includes(now),
      chapters: [{ id: 'sky', label: 'Sky', icon: Eye }, { id: 'drop', label: 'Drop', icon: Eye }, { id: 'walk', label: 'Walk', icon: Eye }],
    }))
  }
  const button = () => box.querySelector<HTMLButtonElement>('.wk-next')!
  const click = (what: Element) => act(() => { (what as HTMLElement).click() })
  const key = (name: string, target: EventTarget = document.body, more: KeyboardEventInit = {}) => act(() => { target.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true, ...more })) })
  const tab = (name: string) => [...box.querySelectorAll('.wk-steps-tab > button')].find(b => b.textContent === name)!

  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    follow = vi.fn<() => void>(); box = document.body.appendChild(document.createElement('div')); root = createRoot(box)
    act(() => root.render(createElement(I18nProvider, { initialLocale: 'en', children: createElement(NextWorldContext.Provider, { value: { title: 'Aurora', image: '/a.webp', follow } }, createElement(World)) })))
  })
  afterEach(() => { act(() => root.unmount()); box.remove(); vi.unstubAllGlobals(); vi.useRealTimers() })

  it('marks entry and manual advances once, leaving automatic movement quiet', () => {
    vi.useFakeTimers()
    const audio = vi.spyOn(SoundBank.prototype, 'play')
    try {
      act(() => root.render(createElement(I18nProvider, { initialLocale: 'en',
        children: createElement(WorldFeedback, { world: 'test', stage: { current: box }, children: createElement(World) }),
      })))
      expect(audio).not.toHaveBeenCalled()
      click(button())
      key('ArrowRight')
      key('ArrowLeft')
      key('ArrowRight', box.querySelector('input')!)
      act(() => { window.dispatchEvent(new CustomEvent(GUIDE_AUTOPLAY_EVENT, { detail: { worldId: 'test', playing: true } })) })
      act(() => { vi.advanceTimersByTime(7100) })
      expect(at).toBe('twice')
      expect(audio.mock.calls.map(args => args[0])).toEqual(['enter', 'next'])
    } finally { audio.mockRestore() }
  })

  it('reaches every step with one button and then the next world', () => {
    expect(button().textContent).toBe('Start')
    const seen = [at]
    for (let i = 0; i < 20 && !button().textContent!.includes('Next world'); i++) { click(button()); seen.push(at) }
    expect([...new Set(seen)]).toEqual(LIST.map(([id]) => id))
    expect(seen).toHaveLength(LIST.length + 2)
    expect(button().textContent).toContain('Aurora')
    expect(follow).not.toHaveBeenCalled()
    click(button()); expect(follow).toHaveBeenCalledOnce()
  })

  it('changes Start to Next after a hands-on first step without advancing twice', () => {
    const enter = vi.fn()
    function Clock() {
      const [tried, setTried] = useState(false)
      return createElement(StepBar, {
        world: 'clock', label: 'Time', now: 'night', shown: tried,
        chapters: [{ id: 'evening', label: 'Evening', icon: Eye }],
        steps: [
          { id: 'night', title: 'Park', chapter: 'evening', enter: () => setTried(false), show: () => setTried(true) },
          { id: 'scan', title: 'Read temperature', chapter: 'evening', enter },
        ],
      })
    }
    act(() => root.render(createElement(I18nProvider, { initialLocale: 'en', children: createElement(Clock) })))
    expect(button().textContent).toBe('Start')
    click(button())
    expect(enter).not.toHaveBeenCalled()
    expect(button().textContent).toBe('Next')
    click(button())
    expect(enter).toHaveBeenCalledOnce()
  })

  it('goes back step by step and stops at the first', () => {
    click(tab('Walk')); const back = box.querySelector('.wk-steps-back')!
    const seen = []; for (let i = 0; i < 6; i++) { click(back); seen.push(at) }
    expect(seen).toEqual(['band', 'twice', 'once', 'bows', 'bows', 'bows'])
    expect((back as HTMLButtonElement).disabled).toBe(true)
  })

  it('carries on from wherever a tab leads', () => {
    click(tab('Drop')); expect(at).toBe('once')
    click(button()); expect(at).toBe('twice')
    click(tab('Sky')); expect(at).toBe('bows')
    click(tab('Drop')); expect(at).toBe('twice')
    click(button()); expect([at, shown.includes('twice')]).toEqual(['twice', true])
    click(button()); expect(at).toBe('band')
  })

  it('listens to the arrows and the space bar, but leaves focused controls their own keys', () => {
    key('ArrowRight'); expect(at).toBe('once')
    key(' '); expect(at).toBe('twice')
    key('ArrowLeft'); expect(at).toBe('once')
    key('ArrowRight', box.querySelector('input')!); expect(at).toBe('once')
    key(' ', button()); expect(at).toBe('once')
    key('ArrowRight', document.body, { repeat: true }); expect(at).toBe('once')
    key('ArrowRight', document.body, { metaKey: true }); expect(at).toBe('once')
    key('ArrowRight', button()); expect(at).toBe('twice')
  })

  it('leaves sliders, text composition, dialogs and toolbar controls alone', () => {
    key(' ', box.querySelector('input')!)
    key('ArrowRight', document.body, { isComposing: true })
    const slider = box.appendChild(document.createElement('div'))
    slider.setAttribute('role', 'slider')
    key('ArrowRight', slider)
    const popup = box.appendChild(document.createElement('dialog'))
    popup.setAttribute('open', '')
    key('ArrowRight')
    popup.remove()
    const outer = document.body.appendChild(document.createElement('button'))
    box.className = 'experience-stage'
    try {
      key('ArrowRight', outer)
      expect(at).toBe('bows')
      key('ArrowRight', button())
      expect(at).toBe('once')
    } finally { outer.remove() }
  })

  it('labels each selectable tick and announces completion once, after the last experiment', () => {
    const ended = vi.fn()
    window.addEventListener(GUIDE_LAST_STEP_EVENT, ended)
    try {
      click(tab('Drop'))
      const marks = box.querySelectorAll<HTMLButtonElement>('.wk-steps-marks button')
      expect(Array.from(marks, m => m.getAttribute('aria-label'))).toEqual(['once', 'twice', 'band'])
      click(marks[2]); expect(at).toBe('band')
      expect(box.querySelector('[aria-live]')?.textContent).toContain('4 / 5')
      click(button()); expect(at).toBe('side')
      expect(ended).not.toHaveBeenCalled()
      click(button()); expect(ended).toHaveBeenCalledOnce()
      expect(ended.mock.calls[0][0].detail).toEqual({ worldId: 'test', stepCount: LIST.length })
      key('ArrowLeft'); key('ArrowRight'); key('ArrowRight')
      expect(ended).toHaveBeenCalledOnce()
      expect(follow).not.toHaveBeenCalled()
    } finally { window.removeEventListener(GUIDE_LAST_STEP_EVENT, ended) }
  })

  it('replaces a dense row of marks with a single accessible list and restores keyboard focus', () => {
    const enter = vi.fn()
    const items = Array.from({ length: 23 }, (_, i) => ({
      id: 'beat' + i, title: 'Moment ' + i, chapter: 'walk' as const, enter: () => enter(i),
    }))
    act(() => root.render(createElement(I18nProvider, { initialLocale: 'en', children: createElement(StepBar<Chapter>, {
      world: 'long', label: 'Chapters', chapters: [{ id:'walk', label:'Walk', icon:Eye }], steps: items, now:'beat10',
    }) })))
    const trigger = tab('Walk') as HTMLButtonElement
    expect(trigger.getAttribute('aria-haspopup')).toBe('dialog')
    expect(box.querySelector('.wk-steps-marks')).toBeNull()
    expect(box.querySelector<HTMLElement>('.wk-long-progress i')?.style.transform).toBe('scaleX(' + 11 / 23 + ')')
    trigger.focus()
    click(trigger)
    expect(document.activeElement?.textContent).toContain('Moment 10')
    expect(box.querySelectorAll('.wk-step-choices button')).toHaveLength(23)
    key('ArrowRight')
    expect(enter).not.toHaveBeenCalled()
    click(box.querySelectorAll('.wk-step-choices button')[21])
    expect(enter).toHaveBeenCalledWith(21)
    expect(box.querySelector('dialog')).toBeNull()
    expect(document.activeElement).toBe(trigger)
    click(trigger)
    click(box.querySelector('.wk-step-list header button')!)
    expect(enter).toHaveBeenCalledOnce()
  })

  it('fades only edges with more chapters to scroll to', () => {
    const row = box.querySelector('.wk-steps-tabs')!
    Object.defineProperties(row, { clientWidth: { value: 200 }, scrollWidth: { value: 300 } })
    const scroll = (left: number) => {
      row.scrollLeft = left
      row.dispatchEvent(new Event('scroll'))
      return [row.hasAttribute('data-left'), row.hasAttribute('data-right')]
    }
    expect(scroll(0)).toEqual([false, true])
    expect(scroll(40)).toEqual([true, true])
    expect(scroll(99.5)).toEqual([true, false])
    expect(scroll(-8)).toEqual([false, true])
  })

  it('keeps the current experiment visible for a full interval on returning to the page', () => {
    vi.useFakeTimers()
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false)
    const visibility = (value: boolean) => {
      hidden.mockReturnValue(value)
      document.dispatchEvent(new Event('visibilitychange'))
    }
    try {
      act(() => { window.dispatchEvent(new CustomEvent(GUIDE_AUTOPLAY_EVENT, { detail: { worldId: 'test', playing: true } })) })
      act(() => { vi.advanceTimersByTime(5000) })
      visibility(true)
      act(() => { vi.advanceTimersByTime(60000) }); expect(at).toBe('bows')
      visibility(false)
      act(() => { vi.advanceTimersByTime(6900) }); expect(at).toBe('bows')
      act(() => { vi.advanceTimersByTime(200) }); expect(at).toBe('once')
    } finally { hidden.mockRestore() }
  })

  it('walks through by itself when the page asks for it, and stops when someone takes over', () => {
    vi.useFakeTimers()
    const play = (playing: boolean) => act(() => { window.dispatchEvent(new CustomEvent(GUIDE_AUTOPLAY_EVENT, { detail: { worldId: 'test', playing } })) })
    play(true); act(() => { vi.advanceTimersByTime(7100) }); expect(at).toBe('once')
    key('ArrowRight'); expect(at).toBe('twice')
    act(() => { vi.advanceTimersByTime(30000) }); expect([at, shown.includes('twice')]).toEqual(['twice', false])
    play(true); for (let i = 0; i < 12; i++) act(() => { vi.advanceTimersByTime(7100) })
    expect(at).toBe('side'); expect(follow).not.toHaveBeenCalled()
  })
})
