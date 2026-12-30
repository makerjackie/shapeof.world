import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { haptic, markWorldContact, markWorldSound, TimedHaptics } from '~/lib/app-bridge'
import { SoundBank } from '~/lib/sound-bank'
import { resetWorldPlaybackForTests, setWorldAudioMuted } from '~/lib/world-playback'
import { useCorrectAnswer, useWorldCue, WorldFeedback } from './feedback'

const stage = { current: document.createElement('div') }
let root: ReturnType<typeof createRoot>
let play: ReturnType<typeof useWorldCue>
function Answer({ result }: { result: boolean | null }) {
  play = useWorldCue()
  useCorrectAnswer(result !== null, result === true)
  return null
}
function render(world: string, result: boolean | null = null) {
  const children = createElement(Answer, { result })
  act(() => root.render(createElement(WorldFeedback, { world, stage, children })))
}
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  root = createRoot(stage.current)
})
afterEach(() => {
  act(() => root.unmount())
  stage.current.remove()
  stage.current.replaceChildren()
  resetWorldPlaybackForTests()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('marks a correct reveal once, never a wrong, shared or re-rendered result', () => {
  const audio = vi.spyOn(SoundBank.prototype, 'play')
  render('quiz', true)
  render('quiz')
  render('quiz', false)
  render('quiz', true)
  expect(audio).not.toHaveBeenCalled()
  render('quiz')
  render('quiz', true)
  render('quiz', true)
  expect(audio.mock.calls).toEqual([['correct']])
})

it('forgets the old world, never preloads at mount, and keeps feedback tactile when muted', () => {
  const request = vi.fn(), postMessage = vi.fn()
  vi.stubGlobal('fetch', request)
  vi.stubGlobal('ShapeOfWorldApp', { postMessage })
  const close = vi.spyOn(SoundBank.prototype, 'close')
  const audio = vi.spyOn(SoundBank.prototype, 'play')
  render('one')
  play('enter')
  play('enter')
  play('next')
  render('two')
  expect(close).toHaveBeenCalledOnce()
  setWorldAudioMuted(true)
  play('next')
  render('two', true)
  expect(audio.mock.calls.map(args => args[0])).toEqual(['enter', 'next', 'enter', 'correct'])
  expect(audio.mock.results.every(r => r.value === false)).toBe(true)
  expect(request).not.toHaveBeenCalled()
  expect(JSON.parse(postMessage.mock.calls.at(-1)![0])).toMatchObject({ type: 'haptic', payload: { kind: 'tap' } })
})

it('gives a moving part priority over the bar, with a single fallback tick even when muted', () => {
  const postMessage = vi.fn()
  vi.stubGlobal('ShapeOfWorldApp', { postMessage })
  const clock = vi.spyOn(performance, 'now').mockReturnValue(800_000)
  const audio = vi.spyOn(SoundBank.prototype, 'play')
  document.body.appendChild(stage.current)
  render('workshop')
  const button = stage.current.appendChild(document.createElement('button'))
  button.className = 'wk-action'
  button.onclick = () => { play('next'); haptic('tap', .75) }
  button.click()
  clock.mockReturnValue(801_000)
  button.onclick = () => { play('next'); markWorldContact() }
  button.click()
  expect(audio).not.toHaveBeenCalled()
  expect(postMessage).toHaveBeenCalledOnce()
  setWorldAudioMuted(true)
  button.onclick = () => play('next')
  button.click()
  expect(audio.mock.calls).toEqual([['next']])
  expect(postMessage.mock.calls.map(([text]) => JSON.parse(text).payload)).toEqual([
    { kind: 'tap', strength: .75 }, { kind: 'tick', strength: .6 },
  ])
})

it('remembers contacts made on pointer down and clears that claim on the following click', () => {
  const audio = vi.spyOn(SoundBank.prototype, 'play')
  document.body.appendChild(stage.current)
  render('hand')
  const button = stage.current.appendChild(document.createElement('button'))
  button.onclick = () => play('next')
  button.dispatchEvent(new Event('pointerdown', { bubbles: true }))
  markWorldContact()
  button.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }))
  expect(audio).not.toHaveBeenCalled()
  button.click()
  expect(audio.mock.calls).toEqual([['next']])
})

it('lets a scheduled landing own the click before the card reaches the table', () => {
  const audio = vi.spyOn(SoundBank.prototype, 'play')
  const landing = new TimedHaptics()
  document.body.appendChild(stage.current)
  render('specimens')
  const button = stage.current.appendChild(document.createElement('button'))
  button.onclick = () => { play('next'); landing.after(340, 'tap') }
  button.click()
  expect(audio).not.toHaveBeenCalled()
  button.onclick = () => play('next')
  button.click()
  expect(audio.mock.calls).toEqual([['next']])
})

it('retains a single bar vibration when an arrival note already covers the sound', () => {
  const postMessage = vi.fn()
  vi.stubGlobal('ShapeOfWorldApp', { postMessage })
  vi.spyOn(performance, 'now').mockReturnValue(900_000)
  const audio = vi.spyOn(SoundBank.prototype, 'play')
  document.body.appendChild(stage.current)
  render('planets')
  const button = stage.current.appendChild(document.createElement('button'))
  button.className = 'wk-action'
  button.onclick = () => { play('next'); markWorldSound() }
  button.click()
  expect(audio).not.toHaveBeenCalled()
  expect(postMessage).toHaveBeenCalledOnce()
  expect(JSON.parse(postMessage.mock.calls[0][0]).payload).toEqual({ kind: 'tick', strength: .6 })
})
