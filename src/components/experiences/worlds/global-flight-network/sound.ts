import { useCallback, useEffect, useRef } from 'react'
import { haptic } from '~/lib/app-bridge'
import { useWorldSounds } from '~/lib/use-world-sounds'
import { recordings } from './recordings'
import type { Scene } from './journey'

/** Only a route change or an explicit closure leaves a mark on this map. */
export function useFlightSound(paused: boolean) {
  const bank = useWorldSounds(recordings)
  const key = useRef('')
  useEffect(() => { if (paused) bank.stop() }, [bank, paused])
  return useCallback((_time: number, scene: Scene) => {
    const next = [scene.page.id, scene.origin.code, scene.end.code, scene.page.tried, scene.closed?.code].join('/')
    const changed = key.current && key.current !== next
    key.current = next
    if (!changed || paused) return
    haptic('tick', .3)
    const low = scene.closed || (scene.page.id === 'records' && scene.page.tried)
    bank.play('point', .69, low ? .81 : 1.07)
  }, [bank, paused])
}
