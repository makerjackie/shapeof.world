import { readBoolean, readNumber } from '~/lib/share-state'
import { celsiusAt, ROOM } from './looks'

export function captureCabinet(): boolean {
  if (typeof window === 'undefined') return false
  return readBoolean(Object.fromEntries(new URLSearchParams(window.location.search)), 'capture', false)
}

export function sharedHeat(incoming: Record<string, string>) {
  // Old links rounded the top end of the dial up to 5730.
  return readNumber(incoming, 't', ROOM, { min: celsiusAt(0), max: celsiusAt(1) })
}

/** Everyone starts at the cabinet, first visit or fiftieth. Only a link into the lamp bench opens there. */
export function opensAtBench(step: string, capture: boolean): boolean {
  return !capture && (step === 'tubes' || step === 'scan' || step === 'sign')
}
