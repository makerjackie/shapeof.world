import { readNumber, readOption, type ShareState } from '~/lib/share-state'
import { PRICE, TOP, type Group } from './model'

export const STEPS = ['shirt', 'guess', 'split', 'raise', 'wage'] as const
export type StepId = (typeof STEPS)[number]
export type State = {
  at: StepId
  /** Euros the visitor thinks the workers get; null until the chalk has been moved. */
  guess: number | null
  /** The answer is on the table. */
  told: boolean
  /** The price on the tag while it is being pulled up. */
  price: number
  /** The wage has gone up and everyone else adds a percentage to it. */
  climb: boolean
  /** The piece of cloth being looked at. */
  open: Group | null
}
/** Where the chalk lies before anyone has moved it, and how far it goes. */
export const START = 5, LEAST = 0.05, MOST = 26

export const enter = (at: StepId): State => ({ at, guess: null, told: false, price: PRICE, climb: false, open: null })
/** Everything there was to try at this step has been tried. */
export const done = (s: State) => (s.at === 'guess' ? s.told : s.at === 'raise' ? s.price >= PRICE + 5 : s.at === 'wage' ? s.climb : true)
/** Fine steps near the hem, coarse ones across the shirt. */
export const chalked = (euros: number) => {
  const unit = euros < 1 ? 0.05 : euros < 5 ? 0.1 : 0.5
  return Math.min(MOST, Math.max(LEAST, Number((Math.round(euros / unit) * unit).toFixed(2))))
}
export const priced = (euros: number) => Math.min(TOP, Math.max(PRICE, Math.round(euros * 10) / 10))

/** Links from before this version carry nothing we know: they open at the start. */
export function restore(data: Record<string, string>): State {
  const s = enter(readOption(data, 'at', STEPS, 'shirt'))
  if (s.at === 'guess') {
    const guess = readNumber(data, 'guess', 0, { min: 0, max: MOST })
    return { ...s, guess: guess > 0 ? chalked(guess) : null, told: data.told === '1' }
  }
  if (s.at === 'raise') return { ...s, price: priced(readNumber(data, 'price', PRICE, { min: PRICE, max: TOP })) }
  if (s.at === 'wage') return { ...s, climb: data.climb === '1' }
  return s
}

export const publish = (s: State): ShareState => ({
  at: s.at,
  ...(s.at === 'guess' && s.guess !== null ? { guess: s.guess } : {}),
  ...(s.at === 'guess' && s.told ? { told: 1 } : {}),
  ...(s.at === 'raise' && s.price !== PRICE ? { price: s.price } : {}),
  ...(s.at === 'wage' && s.climb ? { climb: 1 } : {}),
})
