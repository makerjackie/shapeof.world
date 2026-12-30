import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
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
