import { useEffect, useRef } from 'react'
import { haptic } from '~/lib/app-bridge'
import { useWorldSounds } from '~/lib/use-world-sounds'
import { recordings } from './recordings'

export const treeLevel = (night: boolean) => night ? 1 : .29

export function useAmbience(night: boolean, dark: boolean | null) {
  const bank = useWorldSounds(recordings)
  const previous = useRef(dark)
  useEffect(() => {
    bank.bed('trees', treeLevel(night))
    if (dark != null && previous.current != null && dark !== previous.current) {
      haptic('tick', .54)
      bank.play('switch', .92, dark ? .94 : 1.03)
    }
    previous.current = dark
  }, [bank, night, dark])
}
