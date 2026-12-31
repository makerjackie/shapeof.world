import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, type ReactNode, type RefObject } from 'react'
import { haptic, worldContacts } from '~/lib/app-bridge'
import { SoundBank } from '~/lib/sound-bank'
import { leaveWorldAudio } from '~/lib/world-playback'
import { recordings } from './recordings'

type FeedbackState = ReturnType<typeof worldContacts>
type Cue = keyof typeof recordings
const Feedback = createContext<(cue: Cue) => void>(() => {})
export const useWorldCue = () => useContext(Feedback)

/** A tap to start, a lighter step, and two taps only for a correct answer.
 * The website and the offline stage mount this below their navigation. */
export function WorldFeedback({ world, stage, children }: {
  world: string
  stage: RefObject<HTMLElement | null>
  children: ReactNode
}) {
  const ui = useMemo(() => {
    const bank = new SoundBank(recordings, { action: .96 }, 1)
    let entered = false
    let gesture: { before: FeedbackState; bar: boolean; cue?: Cue } | undefined
    let timer = 0
    function send(cue?: Cue, bar = false, before?: FeedbackState) {
      if (cue === 'enter' && entered) return
      const name = cue === 'next' && !entered ? 'enter' : cue
      if (cue) entered = true
      const current = worldContacts()
      if (before && before.contacts !== current.contacts) return
      if (cue === 'correct') haptic('tap', .4)
      else if (bar || cue === 'next') haptic('tick', bar ? .6 : .24)
      if (name && (!before || before.sounds === current.sounds)) bank.play(name)
    }
    function flush() {
      if (!gesture) return
      const { before, bar, cue } = gesture
      gesture = undefined
      window.clearTimeout(timer)
      send(cue, bar, before)
    }
    return {
      bank,
      play(cue: Cue) {
        if (!gesture) return send(cue)
        if (gesture.cue !== 'correct') gesture.cue = cue
      },
      begin(before: FeedbackState | undefined, bar: boolean, cue?: Cue) {
        flush()
        gesture = { before: before ?? worldContacts(), bar, cue }
        // React, canvas and shadow DOM handlers run after capture. Let a
        // physical contact take priority, even if propagation stops there.
        timer = window.setTimeout(flush, 0)
      },
      flush,
      cancel() { gesture = undefined; window.clearTimeout(timer) },
    }
  }, [world])

  // React clears up from the outside in, so this comes before the world stops its own voices.
  useLayoutEffect(() => leaveWorldAudio, [])

  useEffect(() => {
    const element = stage.current
    const close = ui.bank.listen()
    let down: FeedbackState | undefined
    const press = () => { down = worldContacts() }
    const key = () => { down = undefined; ui.begin(undefined, false) }
    const click = (event: MouseEvent) => {
      const before = event.detail ? down : undefined
      down = undefined
      let bar = false, plain = true, next = false
      for (const node of event.composedPath()) {
        if (node === element) break
        if (!(node instanceof Element)) continue
        if (node.matches('.wk-steps button, .wk-action')) bar = true
        if (node.hasAttribute('data-world-next')) next = true
        if (node.matches('button, a, input, select, textarea, [role="slider"], [role="button"]')) plain = false
      }
      const fallback = event.isTrusted && !event.defaultPrevented
      ui.begin(before, bar, fallback && next ? 'next' : fallback && plain ? 'enter' : undefined)
    }
    element?.addEventListener('pointerdown', press, true)
    element?.addEventListener('click', click, true)
    window.addEventListener('keydown', key, true)
    window.addEventListener('click', ui.flush)
    window.addEventListener('pagehide', ui.cancel)
    window.addEventListener('shapeofworld:pause', ui.cancel)
    return () => {
      element?.removeEventListener('pointerdown', press, true)
      element?.removeEventListener('click', click, true)
      window.removeEventListener('keydown', key, true)
      window.removeEventListener('click', ui.flush)
      window.removeEventListener('pagehide', ui.cancel)
      window.removeEventListener('shapeofworld:pause', ui.cancel)
      ui.cancel()
      close()
    }
  }, [stage, ui])
  return <Feedback.Provider value={ui.play}>{children}</Feedback.Provider>
}

/** Only the transition to a newly revealed result counts. Opening a shared
 * result, changing language or re-rendering a completed scene stays quiet. */
export function useCorrectAnswer(revealed: boolean, correct: boolean) {
  const play = useWorldCue()
  const previous = useRef(revealed)
  useEffect(() => {
    if (!previous.current && revealed && correct) play('correct')
    previous.current = revealed
  }, [revealed, correct, play])
}
