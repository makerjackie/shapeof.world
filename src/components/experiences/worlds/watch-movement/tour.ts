import { STEPS, TOUR, type StepId } from './content'

/** A link can land on any of the original stops. Picking up a part adds
 * just that close-up. The four dial views form a continuous optional chapter. */
export const DIAL = STEPS.filter(id => TOUR[id].chapter === 'hands')
export function tourAt(here: string) {
  const hands = DIAL.some(id => id === here)
  const how = hands ? STEPS : STEPS.filter(id => TOUR[id].chapter !== 'hands')
  return [
    'worn', 'held', 'apart', ...(here === 'part' ? ['part' as const] : []),
    ...how, 'stalled', 'trace', 'contact',
  ] as const
}
export type Stop = ReturnType<typeof tourAt>[number]

/** Extra presses are reserved for seeing a cause and its result. The
 * regulator, crown test and single-beat controls are available immediately. */
export const demonstrates = (id: Stop) =>
  id === 'spring' || id === 'train' || id === 'trace' || DIAL.some(hand => hand === id)

export const isMechanism = (id: Stop): id is StepId => STEPS.some(step => step === id)
