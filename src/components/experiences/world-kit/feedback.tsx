import { createContext, useContext, useEffect, useMemo, useRef, type ReactNode, type RefObject } from 'react'
import { haptic } from '~/lib/app-bridge'
import { SoundBank } from '~/lib/sound-bank'
import { recordings } from './recordings'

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
    function play(cue: Cue) {
      if (cue === 'enter' && entered) return
      const name = cue === 'next' && !entered ? 'enter' : cue
      entered = true
      if (cue !== 'enter') haptic(cue === 'correct' ? 'tap' : 'tick', cue === 'correct' ? .4 : .24)
      bank.play(name)
    }
    return { bank, play }
  }, [world])

  useEffect(() => {
    const element = stage.current
    const close = ui.bank.listen()
    // Older stages have no Start button. Recognise the first plain stage
    // tap and explicitly marked controls inside scoped (shadow DOM) worlds.
    const enter = (event: MouseEvent) => {
      if (!event.isTrusted || event.defaultPrevented) return
      for (const node of event.composedPath()) {
        if (node === element) break
        if (!(node instanceof Element)) continue
        if (node.hasAttribute('data-world-next')) return ui.play('next')
        if (node.matches('button, a, input, select, textarea, [role="slider"], [role="button"]')) return
      }
      ui.play('enter')
    }
    element?.addEventListener('click', enter)
    return () => {
      element?.removeEventListener('click', enter)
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
