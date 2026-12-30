import { useEffect, useState } from 'react'
import { SoundBank, type SoundSet } from './sound-bank'

/** For scenes without a Web Audio clock. Mounting and preloading a route
 * must never request sound files. The first gesture unlocks, never waits. */
export function useWorldSounds<K extends string>(clips: Record<K, SoundSet[string]>) {
  const [bank] = useState(() => new SoundBank(clips))
  useEffect(() => bank.listen(), [bank])
  return bank
}
