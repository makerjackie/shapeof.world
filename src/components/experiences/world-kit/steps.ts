/**
 * The way through a world: a list of steps in order, grouped into chapters. One button leads from the
 * first step to the last and the tabs jump between chapters; a world only writes the list. See StepBar.tsx.
 */
export type Step<Chapter extends string = string> = {
  id: string
  chapter: Chapter
  /** Its title, already translated. Shown when pointing at its mark under the tab. */
  title: string
  /** Sets the picture up for this step, from wherever the visitor was. */
  enter: () => void
  /** The thing to try here. The button does it for anyone who has not, and moves on at the next press. */
  show?: () => void
  /** How long to stay when the world plays by itself. */
  seconds?: number
}
type Way = ReadonlyArray<Pick<Step, 'id' | 'chapter' | 'show'>>

/** What one press of the button does: shows the thing to try, goes to a step, or leaves for the next world. */
export function press(steps: Way, now: string, shown: boolean): 'show' | 'leave' | number {
  const at = steps.findIndex(step => step.id === now)
  if (steps[at]?.show && !shown) return 'show'
  return at + 1 < steps.length ? at + 1 : 'leave'
}

/** Where a tab leads: to the step at which the visitor left that chapter, or to its start if they had finished it or are in it now. */
export function openChapter(steps: Way, chapter: string, now: string, left?: string): number {
  const was = steps.findIndex(step => step.id === left)
  const unfinished = was >= 0 && steps[was].chapter === chapter && steps[was + 1]?.chapter === chapter
  const here = steps.find(step => step.id === now)?.chapter === chapter
  return unfinished && !here ? was : steps.findIndex(step => step.chapter === chapter)
}

/** Show whole chapter names at rest. When all titles fit, keep the natural
 * flex widths. Otherwise every snap position exposes the same number of tabs. */
export function chapterStrip(width: number, sizes: readonly number[], gap: number, selected: number) {
  const total = sizes.reduce((sum, w) => sum + w + gap, -gap)
  if (width <= 0 || total <= width) return { count: sizes.length, start: 0 }
  const count = Math.max(1, Math.floor((width + gap) / (Math.max(...sizes) + gap)))
  const start = Math.max(0, Math.min(sizes.length - count, selected - Math.floor((count - 1) / 2)))
  return { count, start }
}
